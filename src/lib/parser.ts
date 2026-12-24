import * as XLSX from "xlsx";
import type { EngagementRow, ParseResult, SheetParseReport } from "./types";

/** Normalise un libellé d'en-tête : minuscules, sans accents ni ponctuation. */
export function norm(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  const s = String(v).replace(/[\s\u00a0]/g, "").replace(",", ".");
  if (!s || s.startsWith("#") || /^(n\/?a|na|-|--)$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function toStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  return String(v).replace(/\s+/g, " ").trim();
}

/** Champs d'identification mappés par nom d'en-tête (12 premières colonnes). */
const NAMED_FIELDS: Array<[keyof EngagementRow, RegExp]> = [
  ["programme", /^programme$/],
  ["projets", /^projets?/],
  ["rubrique", /^rubrique$/],
  ["intituleRubrique", /^intitule/],
  ["numEngagement", /(engagement|^n°?$|^numero)/],
  ["anneeDemarrage", /^annee|^annee de demarrage/],
  ["prestataire", /^prestataire/],
  ["nature", /^nature/],
  ["entite", /^entite/],
  ["source", /^source/],
  ["objet", /^(designation|objet)/],
];

/**
 * Bloc financier : positionnel après la colonne "Objet/Designation".
 * Ordre standard des colonnes financières des feuilles annuelles historiques (2020 → 2025).
 */
const FIN_FIELDS: Array<[keyof EngagementRow, RegExp | null]> = [
  ["cpReports", /reports?/],
  ["cpConsolides", /consolid/],
  ["cpNouveaux", /nouveaux/],
  ["cp", /^cp$/],
  ["cpTotal", /total ?cp/],
  ["ceConsolides", /(ce cons|^consolid)/],
  ["ceNouveaux", /(ce nouv|^nouveaux)/],
  ["ceTotal", /(total ?ce|^total$)/],
  ["engReports", /engag/],
  ["tauxEngReports", /taux|%/],
  ["ordonReports", /ordonn/],
  ["tauxOrdonReports", /taux|%/],
  ["engNouveaux", /engag/],
  ["tauxEngNouveaux", /taux|%/],
  ["ordonNouveaux", /ordonn/],
  ["tauxOrdonNouveaux", /taux|%/],
  ["engTotal", /engag/],
  ["tauxEngTotal", /taux|%/],
  ["ordonTotal", /ordonn/],
  ["tauxOrdonTotal", /taux|%/],
  ["payReports", /reports?/],
  ["payNouveaux", /nouveaux/],
  ["payTotal", /total/],
  ["tauxPay", /taux|%/],
  ["credOuverts", /ouverts?/],
  ["credEngages", /engag/],
  ["tauxCredEngages", /%|taux/],
  ["beneficiaire", /beneficiaire/],
  ["beneficiaire2", /beneficiaire/],
];

/** Champs optionnels pour enrichir les analyses physiques, territoriales et de versions budgétaires.
 * Ils sont reconnus par intitulé lorsqu'ils sont présents dans un classeur enrichi.
 */
const EXTRA_FIELDS: Array<[keyof EngagementRow, RegExp]> = [
  ["province", /^province$/],
  ["commune", /^commune$/],
  ["secteurIrrigation", /secteur.*irrigation/],
  ["station", /^station/],
  ["localisation", /(localisation|lieu.*intervention|site.*intervention)/],
  ["superficieHa", /(superficie|surface).*(ha|hectare)/],
  ["beneficiairesCount", /(nombre|nb).*(beneficiaire)/],
  ["unitePhysique", /(unite physique|unite de mesure)/],
  ["ciblePhysique", /(cible physique|objectif physique|quantite prevue|prevision physique)/],
  ["realisationPhysique", /(realisation physique|quantite realisee|quantite executee|realise cumule)/],
  ["tauxPhysique", /(taux.*avancement physique|avancement physique)/],
  ["dateDebut", /(date.*debut|date.*commencement|date os commencement)/],
  ["dateFinPrevisionnelle", /(date.*fin.*previsionnelle|echeance previsionnelle|date.*fin.*prevue)/],
  ["dateReception", /(date.*reception|reception definitive)/],
  ["coutGlobal", /(cout global|montant global projet)/],
  ["coutContractuel", /(montant contractuel|cout contractuel)/],
  ["sourceFinancement", /(source.*financement|bailleur|financement externe)/],
  ["versionBudget", /version.*budget/],
  ["imputationOrigine", /(imputation.*origine|ligne.*origine|origine credits)/],
  ["imputationDestination", /(imputation.*destination|ligne.*destination|destination credits)/],
  ["montantReamenagement", /(montant reamenagement|montant transfert|montant transfere)/],
  ["motifReamenagement", /(motif reamenagement|motif transfert)/],
  ["dateReamenagement", /(date.*reamenagement|date.*transfert)/],
];

const EXTRA_NUMERIC_FIELDS = new Set<keyof EngagementRow>([
  "superficieHa", "beneficiairesCount", "ciblePhysique", "realisationPhysique",
  "tauxPhysique", "coutGlobal", "coutContractuel", "montantReamenagement",
]);

const MAX_COLS = 80;

function yearFromSheetName(name: string): string | null {
  const m = name.trim().match(/(19|20)\d{2}/);
  return m ? m[0] : null;
}

/** Extrait l'année depuis les titres "SITUATION AU 31/12/YYYY". */
function yearFromTitle(matrix: unknown[][]): string | null {
  for (let i = 0; i < Math.min(matrix.length, 8); i++) {
    for (let j = 0; j < Math.min((matrix[i] || []).length, 20); j++) {
      const t = norm(matrix[i][j]);
      const m = t.match(/situation au 31 12 ((19|20)\d{2})/);
      if (m) return m[1];
    }
  }
  return null;
}

function parseSheet(ws: XLSX.WorkSheet, sheetName: string): { year: string; rows: EngagementRow[]; warnings: string[] } | null {
  const warnings: string[] = [];

  // Limite le nombre de colonnes (certaines feuilles déclarent 16 000+ colonnes vides)
  let rangeOpt: { header: 1; raw: true; defval: null; range: string } | { header: 1; raw: true; defval: null };
  if (ws["!ref"]) {
    const range = XLSX.utils.decode_range(ws["!ref"]);
    range.e.c = Math.min(range.e.c, MAX_COLS - 1);
    range.e.r = Math.min(range.e.r, 5000);
    rangeOpt = { header: 1, raw: true, defval: null, range: XLSX.utils.encode_range(range) };
  } else {
    rangeOpt = { header: 1, raw: true, defval: null };
  }
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, rangeOpt as never);

  // Repère la ligne d'en-tête (colonne A = "Programme")
  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 25); i++) {
    if (norm(matrix[i]?.[0]) === "programme") {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) return null;

  const header = matrix[headerIdx] || [];

  // Mapping par nom des colonnes d'identification
  const map = new Map<keyof EngagementRow, number>();
  for (let c = 0; c < Math.min(header.length, 12); c++) {
    const h = norm(header[c]);
    if (!h) continue;
    for (const [field, re] of NAMED_FIELDS) {
      if (map.get(field) === undefined && re.test(h)) {
        map.set(field, c);
        break;
      }
    }
  }
  if (map.get("programme") === undefined || map.get("entite") === undefined) return null;

  const extraMap = new Map<keyof EngagementRow, number>();
  for (let c = 0; c < header.length; c++) {
    const h = norm(header[c]);
    if (!h) continue;
    for (const [field, re] of EXTRA_FIELDS) {
      if (!extraMap.has(field) && re.test(h)) {
        extraMap.set(field, c);
        break;
      }
    }
  }

  const namedIdx = [...map.values()];
  const objetIdx = map.get("objet");
  let finStart = (objetIdx !== undefined ? objetIdx : Math.max(...namedIdx)) + 1;
  if (finStart + FIN_FIELDS.length > MAX_COLS + 12) {
    warnings.push("Nombre de colonnes financières inhabituel : lecture partielle.");
    finStart = Math.min(finStart, MAX_COLS - FIN_FIELDS.length);
  }

  // Ancrages de contrôle
  const anchor = (off: number, re: RegExp) => re.test(norm(header[finStart + off]));
  if (!anchor(0, /reports?/) || !anchor(4, /cp/)) {
    warnings.push("En-têtes financiers non reconnus : positions standards appliquées.");
  }

  const rows: EngagementRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const progRaw = toStr(row[map.get("programme") as number]);
    if (!/^\d+$/.test(progRaw)) continue; // ignore lignes vides, totaux, #N/A
    const numEng = toStr(row[map.get("numEngagement") ?? -1]);
    if (/total/i.test(numEng)) continue;

    const rec: Record<string, unknown> = {};
    for (const [field, c] of map.entries()) rec[field] = toStr(row[c]);
    for (let k = 0; k < FIN_FIELDS.length; k++) {
      const [field] = FIN_FIELDS[k];
      const v = row[finStart + k];
      if (field === "beneficiaire" || field === "beneficiaire2") {
        rec[field] = toStr(v);
      } else {
        rec[field] = toNum(v);
      }
    }
    for (const [field, c] of extraMap.entries()) {
      const v = row[c];
      rec[field] = EXTRA_NUMERIC_FIELDS.has(field) ? toNum(v) : toStr(v);
    }
    if (!rec["beneficiaire"] && rec["beneficiaire2"]) rec["beneficiaire"] = rec["beneficiaire2"];
    if (!rec["prestataire"] && rec["beneficiaire"]) rec["prestataire"] = rec["beneficiaire"];
    if (!rec["objet"] && rec["intituleRubrique"]) rec["objet"] = rec["intituleRubrique"];
    rows.push(rec as unknown as EngagementRow);
  }

  const year = yearFromSheetName(sheetName) ?? yearFromTitle(matrix) ?? "????";
  return { year, rows, warnings };
}


/** Parse le classeur consolidé à plat : une colonne Année d'exercice et une colonne Sous projets. */
function parseConsolidatedSheet(ws: XLSX.WorkSheet, sheetName: string): { years: Record<string, EngagementRow[]>; reports: SheetParseReport[] } | null {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });
  const headerIdx = matrix.findIndex((row) => {
    const headers = (row || []).map(norm);
    return headers.includes("annee d exercice") && headers.includes("sous projets") && headers.includes("programme");
  });
  if (headerIdx < 0) return null;
  const header = matrix[headerIdx].map(norm);
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const idx = {
    year: col(/^annee d exercice$/), programme: col(/^programme$/), projets: col(/^projet$/), sousProjet: col(/^sous projets?$/),
    rubrique: col(/^rubrique nomenclature$/), intituleRubrique: col(/^intitule rubrique$/), numEngagement: col(/^n engagement$/),
    anneeDemarrage: col(/^annee de demarrage$/), prestataire: col(/^prestataire$/), nature: col(/^nature$/), entite: col(/^entite$/),
    source: col(/^source$/), objet: col(/^objet designation$/), cpReports: col(/^reports cp$/), cpConsolides: col(/^consolides cp$/),
    cpNouveaux: col(/^nouveaux cp$/), cp: col(/^cp$/), cpTotal: col(/^total cp$/), ceConsolides: col(/^ce consolides$/),
    ceNouveaux: col(/^ce nouveaux$/), ceTotal: col(/^total ce$/), engReports: col(/^engagements sur reports$/),
    ordonReports: col(/^ordonnancements sur reports$/), engNouveaux: col(/^engagements sur nouveaux$/),
    ordonNouveaux: col(/^ordonnancements sur nouveaux$/), engTotal: col(/^engagements totaux$/),
    ordonTotal: col(/^ordonnancements totaux$/), payReports: col(/^paiements sur reports$/),
    payNouveaux: col(/^paiements sur nouveaux$/), payTotal: col(/^total paiements$/), credOuverts: col(/^credits ouverts$/),
    credEngages: col(/^credits engages$/),
  } as const;
  const years: Record<string, EngagementRow[]> = {};
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const year = toStr(row[idx.year]);
    if (!/^20\d{2}$/.test(year)) continue;
    const rec: Record<string, unknown> = {};
    for (const key of ["programme", "projets", "sousProjet", "rubrique", "intituleRubrique", "numEngagement", "anneeDemarrage", "prestataire", "nature", "entite", "source", "objet"] as const) {
      rec[key] = toStr(row[idx[key]]);
    }
    for (const key of ["cpReports", "cpConsolides", "cpNouveaux", "cp", "cpTotal", "ceConsolides", "ceNouveaux", "ceTotal", "engReports", "ordonReports", "engNouveaux", "ordonNouveaux", "engTotal", "ordonTotal", "payReports", "payNouveaux", "payTotal", "credOuverts", "credEngages"] as const) {
      rec[key] = toNum(row[idx[key]]);
    }
    rec.tauxEngReports = null; rec.tauxOrdonReports = null; rec.tauxEngNouveaux = null;
    rec.tauxOrdonNouveaux = null; rec.tauxEngTotal = null; rec.tauxOrdonTotal = null;
    rec.tauxPay = null; rec.tauxCredEngages = null;
    rec.beneficiaire = ""; rec.beneficiaire2 = "";
    if (!rec.prestataire && rec.beneficiaire) rec.prestataire = rec.beneficiaire;
    if (!years[year]) years[year] = [];
    years[year].push(rec as unknown as EngagementRow);
  }
  const reports = Object.entries(years).map(([year, rows]) => ({ year, sheetName, rowCount: rows.length, warnings: [] }));
  return { years, reports };
}

/** Parse un classeur complet (.xlsx). Fonctionne côté navigateur et côté Node. */
export function parseWorkbook(data: ArrayBuffer | Buffer | Uint8Array, _fileName?: string): ParseResult {
  const years: Record<string, EngagementRow[]> = {};
  const reports: SheetParseReport[] = [];
  const errors: string[] = [];

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(data, { type: "array" });
  } catch (e) {
    return { years, reports, errors: ["Fichier illisible : " + (e instanceof Error ? e.message : String(e))] };
  }

  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws["!ref"]) continue;
    try {
      const consolidated = parseConsolidatedSheet(ws, name);
      if (consolidated) {
        for (const [year, rows] of Object.entries(consolidated.years)) years[year] = [...(years[year] ?? []), ...rows];
        reports.push(...consolidated.reports);
        continue;
      }
      const parsed = parseSheet(ws, name);
      if (parsed && parsed.rows.length > 0) {
        if (years[parsed.year]) years[parsed.year].push(...parsed.rows);
        else years[parsed.year] = parsed.rows;
        reports.push({ year: parsed.year, sheetName: name, rowCount: parsed.rows.length, warnings: parsed.warnings });
      }
    } catch (e) {
      errors.push(`Feuille "${name}" : ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (Object.keys(years).length === 0) {
    errors.push(
      "Aucune feuille annuelle exploitable trouvée. Vérifiez que le fichier contient des feuilles 2020…2026 avec une ligne d'en-tête commençant par « Programme » ou un tableau consolidé contenant « Année d'exercice » et « Sous projets »."
    );
  }
  return { years, reports, errors };
}
