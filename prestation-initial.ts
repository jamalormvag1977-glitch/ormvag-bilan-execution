import type { EngagementRow } from "./types";
import { safeDiv } from "./format";

export interface PrestationYearBreakdown {
  year: string;
  engReports: number;
  engNouveaux: number;
  engCE: number;
  ordReports: number;
  ordNouveaux: number;
  ordTotal: number;
}

export interface PrestationInitialRecord {
  id: string;
  programme: string;
  projet: string;
  rubrique: string;
  numEngagement: string;
  designation: string;
  prestataire: string;
  entite: string;
  anneeDemarrage: string;
  engagementCPInitial: number;
  engagementCEInitial: number;
  engagementInitialTotal: number;
  engagementCPFuturSansReports: number;
  engagementCEFuturInfo: number;
  ordonnancementsCumules: number;
  tauxEngagementFutur: number | null;
  tauxOrdonnancement: number | null;
  ecartEngagementFutur: number;
  ecartOrdonnancement: number;
  reportsCPAnneeDemarrage: number;
  detailsAnnuels: PrestationYearBreakdown[];
}

export interface PrestationInitialQuality {
  prestationsAnalysees: number;
  numerosEngagementManquants: number;
  anneesDemarrageManquantes: number;
  demarragesHorsPeriode: number;
  anneeInitialeAbsente: number;
  lignesAnneeDemarrageAmbigue: number;
  montantsInitiauxNuls: number;
  prestationsAvecReportsAuDemarrage: number;
}

export interface PrestationInitialAnalysis {
  rows: PrestationInitialRecord[];
  quality: PrestationInitialQuality;
}

type FlatRow = EngagementRow & { exercice: string };

function normalizePart(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleUpperCase("fr");
}

/** Normalise uniquement la présentation du numéro (ex. 03/2021 = 3/2021). */
function normalizeEngagementNumber(value: string | null | undefined): string {
  let result = String(value ?? "").trim().toLocaleUpperCase("fr");
  result = result.replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ");
  result = result.replace(/^0*(\d+)(?=\/)/, (_match, digits: string) => String(Number(digits)));
  return result;
}

function readYear(value: string | null | undefined): string | null {
  const match = String(value ?? "").trim().match(/^(19|20)\d{2}$/);
  return match?.[0] ?? null;
}

function sum(rows: FlatRow[], field: keyof EngagementRow): number {
  return rows.reduce((total, row) => total + (typeof row[field] === "number" ? (row[field] as number) : 0), 0);
}

function mostFrequent(rows: FlatRow[], field: keyof EngagementRow): string {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = String(row[field] ?? "").trim();
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))[0]?.[0] ?? "";
}

/**
 * Rapproche une prestation par Programme + Projet + Rubrique + N° d'engagement
 * et ajoute l'année de démarrage comme discriminant pour les numéros génériques
 * réutilisés chaque année (par ex. ONEE ou INSERTIONS).
 *
 * Le CP initial est pris sur l'ENG CP de l'année de démarrage.
 * Les CP futurs sont calculés avec ENG nouveaux uniquement (hors reports).
 * Les CE engagés futurs restent affichés séparément pour éviter leur double
 * comptabilisation avec les CP des exercices ultérieurs.
 */
export function buildPrestationInitialAnalysis(
  datasets: Record<string, EngagementRow[]>,
  years: string[]
): PrestationInitialAnalysis {
  const flat: FlatRow[] = years.flatMap((year) =>
    (datasets[year] ?? []).map((row) => ({ ...row, exercice: year }))
  );

  const quality: PrestationInitialQuality = {
    prestationsAnalysees: 0,
    numerosEngagementManquants: 0,
    anneesDemarrageManquantes: 0,
    demarragesHorsPeriode: 0,
    anneeInitialeAbsente: 0,
    lignesAnneeDemarrageAmbigue: 0,
    montantsInitiauxNuls: 0,
    prestationsAvecReportsAuDemarrage: 0,
  };

  const baseGroups = new Map<string, FlatRow[]>();
  for (const row of flat) {
    const engagementNumber = normalizeEngagementNumber(row.numEngagement);
    if (!engagementNumber) {
      quality.numerosEngagementManquants += 1;
      continue;
    }
    const baseKey = JSON.stringify([
      normalizePart(row.programme),
      normalizePart(row.projets),
      normalizePart(row.rubrique),
      engagementNumber,
    ]);
    const current = baseGroups.get(baseKey) ?? [];
    current.push(row);
    baseGroups.set(baseKey, current);
  }

  const availableYears = new Set(years);
  const result: PrestationInitialRecord[] = [];

  for (const [baseKey, groupRows] of baseGroups) {
    const startYears = [...new Set(
      groupRows.map((row) => readYear(row.anneeDemarrage)).filter((year): year is string => Boolean(year))
    )].sort();
    const blankStartRows = groupRows.filter((row) => !readYear(row.anneeDemarrage));

    if (!startYears.length) {
      quality.anneesDemarrageManquantes += 1;
      continue;
    }

    if (startYears.length > 1) {
      quality.lignesAnneeDemarrageAmbigue += blankStartRows.length;
    }

    for (const startYear of startYears) {
      if (!availableYears.has(startYear)) {
        quality.demarragesHorsPeriode += 1;
        continue;
      }

      const prestationRows = groupRows.filter((row) => readYear(row.anneeDemarrage) === startYear);
      // Les lignes sans année ne sont rattachées que si le numéro désigne
      // une seule prestation dans toute la période. Sinon, le rapprochement
      // serait arbitraire et elles restent signalées comme ambiguës.
      if (startYears.length === 1) prestationRows.push(...blankStartRows);

      const initialRows = prestationRows.filter((row) => row.exercice === startYear);
      if (!initialRows.length) {
        quality.anneeInitialeAbsente += 1;
        continue;
      }

      const rowsFromStart = prestationRows.filter((row) => row.exercice >= startYear);
      const futureRows = rowsFromStart.filter((row) => row.exercice > startYear);

      const engagementCPInitial = sum(initialRows, "engTotal");
      const engagementCEInitial = sum(initialRows, "credEngages");
      const engagementInitialTotal = engagementCPInitial + engagementCEInitial;
      const engagementCPFuturSansReports = sum(futureRows, "engNouveaux");
      const engagementCEFuturInfo = sum(futureRows, "credEngages");
      const ordonnancementsCumules = sum(rowsFromStart, "ordonTotal");
      const reportsCPAnneeDemarrage = sum(initialRows, "engReports");

      if (engagementInitialTotal === 0) quality.montantsInitiauxNuls += 1;
      if (reportsCPAnneeDemarrage > 0) quality.prestationsAvecReportsAuDemarrage += 1;

      const detailsByYear = new Map<string, FlatRow[]>();
      for (const row of rowsFromStart) {
        const bucket = detailsByYear.get(row.exercice) ?? [];
        bucket.push(row);
        detailsByYear.set(row.exercice, bucket);
      }
      const detailsAnnuels: PrestationYearBreakdown[] = [...detailsByYear.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([year, rows]) => ({
          year,
          engReports: sum(rows, "engReports"),
          engNouveaux: sum(rows, "engNouveaux"),
          engCE: sum(rows, "credEngages"),
          ordReports: sum(rows, "ordonReports"),
          ordNouveaux: sum(rows, "ordonNouveaux"),
          ordTotal: sum(rows, "ordonTotal"),
        }));

      const representative = initialRows[0] ?? prestationRows[0];
      const engagementNumber = normalizeEngagementNumber(representative.numEngagement);
      result.push({
        id: `${baseKey}::${startYear}`,
        programme: mostFrequent(initialRows, "programme") || representative.programme || "",
        projet: mostFrequent(initialRows, "projets") || representative.projets || "",
        rubrique: mostFrequent(initialRows, "rubrique") || representative.rubrique || "",
        numEngagement: engagementNumber,
        designation: mostFrequent(initialRows, "objet") || mostFrequent(prestationRows, "objet") || "",
        prestataire: mostFrequent(prestationRows, "prestataire"),
        entite: mostFrequent(prestationRows, "entite"),
        anneeDemarrage: startYear,
        engagementCPInitial,
        engagementCEInitial,
        engagementInitialTotal,
        engagementCPFuturSansReports,
        engagementCEFuturInfo,
        ordonnancementsCumules,
        tauxEngagementFutur: safeDiv(engagementCPFuturSansReports, engagementInitialTotal),
        tauxOrdonnancement: safeDiv(ordonnancementsCumules, engagementInitialTotal),
        ecartEngagementFutur: engagementCPFuturSansReports - engagementInitialTotal,
        ecartOrdonnancement: ordonnancementsCumules - engagementInitialTotal,
        reportsCPAnneeDemarrage,
        detailsAnnuels,
      });
    }
  }

  result.sort(
    (a, b) =>
      b.engagementInitialTotal - a.engagementInitialTotal ||
      a.anneeDemarrage.localeCompare(b.anneeDemarrage) ||
      a.numEngagement.localeCompare(b.numEngagement, "fr", { numeric: true })
  );

  quality.prestationsAnalysees = result.length;
  return { rows: result, quality };
}
