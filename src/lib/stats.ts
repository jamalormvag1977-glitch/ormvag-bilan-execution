import type { EngagementRow } from "./types";
import { safeDiv } from "./format";

export interface Aggregat {
  cp: number;
  eng: number;
  ord: number;
  pay: number;
  credOuverts: number;
  count: number;
  prestataires: number;
  tauxEng: number | null;
  tauxOrd: number | null;
  tauxPay: number | null;
}

const sum = (rows: EngagementRow[], f: (r: EngagementRow) => number | null) =>
  rows.reduce((acc, r) => acc + (f(r) ?? 0), 0);

export function aggregate(rows: EngagementRow[]): Aggregat {
  const cp = sum(rows, (r) => r.cpTotal);
  const eng = sum(rows, (r) => r.engTotal);
  const ord = sum(rows, (r) => r.ordonTotal);
  const pay = sum(rows, (r) => r.payTotal);
  const credOuverts = sum(rows, (r) => r.credOuverts);
  const prestataires = new Set(
    rows.map((r) => (r.prestataire || "").toUpperCase().trim()).filter(Boolean)
  );
  return {
    cp,
    eng,
    ord,
    pay,
    credOuverts,
    count: rows.length,
    prestataires: prestataires.size,
    tauxEng: safeDiv(eng, cp),
    tauxOrd: safeDiv(ord, cp),
    tauxPay: safeDiv(pay, cp),
  };
}

export interface GroupStat {
  name: string;
  cp: number;
  eng: number;
  ord: number;
  pay: number;
  count: number;
  tauxPay: number | null;
}

export function groupStats(
  rows: EngagementRow[],
  keyFn: (r: EngagementRow) => string
): GroupStat[] {
  const map = new Map<string, GroupStat>();
  for (const r of rows) {
    const name = (keyFn(r) || "Non renseigné").trim();
    let g = map.get(name);
    if (!g) {
      g = { name, cp: 0, eng: 0, ord: 0, pay: 0, count: 0, tauxPay: null };
      map.set(name, g);
    }
    g.cp += r.cpTotal ?? 0;
    g.eng += r.engTotal ?? 0;
    g.ord += r.ordonTotal ?? 0;
    g.pay += r.payTotal ?? 0;
    g.count += 1;
  }
  for (const g of map.values()) g.tauxPay = safeDiv(g.pay, g.cp);
  return [...map.values()].sort((a, b) => b.cp - a.cp);
}

export function uniqueSorted(rows: EngagementRow[], keyFn: (r: EngagementRow) => string): string[] {
  const s = new Set<string>();
  for (const r of rows) {
    const v = (keyFn(r) || "").trim();
    if (v) s.add(v);
  }
  return [...s].sort((a, b) => a.localeCompare(b, "fr"));
}

/* ------------------------------------------------------------------ */
/* Analyses pluriannuelles (toutes années confondues)                  */
/* ------------------------------------------------------------------ */

export interface FlatRow extends EngagementRow {
  exercice: string;
}

/** Aplatisit les jeux annuels en un flux unique en marquant l'exercice de chaque ligne. */
export function flattenDatasets(
  datasets: Record<string, EngagementRow[]>,
  years: string[]
): FlatRow[] {
  return years.flatMap((y) => (datasets[y] ?? []).map((r) => ({ ...r, exercice: y })));
}

export interface DimYearStat {
  year: string;
  count: number;
  cp: number;
  eng: number;
  ord: number;
  pay: number;
  ce: number;
  ceOpen: number;
  ceEngaged: number;
}

export interface DimGroup {
  key: string;
  label: string;
  /** Libellé secondaire (ex. intitulé de la rubrique) le plus fréquent du groupe */
  sublabel: string | null;
  rows: FlatRow[];
  perYear: DimYearStat[];
  count: number;
  cp: number;
  eng: number;
  ord: number;
  pay: number;
  ce: number;
  ceOpen: number;
  ceEngaged: number;
  prestataires: number;
  tauxEng: number | null;
  tauxOrd: number | null;
  tauxPay: number | null;
  tauxCeEngaged: number | null;
  /** Part du groupe dans le total des crédits de paiement, en % */
  part: number;
}

/**
 * Regroupe les lignes pluriannuelles selon une dimension (programme, projet,
 * rubrique, prestataire, entité, nature) et calcule pour chaque groupe les
 * totaux cumulés et le détail par exercice.
 */
export function groupByDimension(
  flat: FlatRow[],
  keyFn: (r: EngagementRow) => string,
  subFn?: (r: EngagementRow) => string,
  labelFn?: (r: EngagementRow) => string
): DimGroup[] {
  interface Acc {
    key: string;
    labelMap: Map<string, number>;
    subMap: Map<string, number>;
    presSet: Set<string>;
    yearMap: Map<string, DimYearStat>;
    count: number;
    cp: number;
    eng: number;
    ord: number;
    pay: number;
    ce: number;
    ceOpen: number;
    ceEngaged: number;
    rows: FlatRow[];
  }
  const map = new Map<string, Acc>();

  for (const r of flat) {
    const raw = (keyFn(r) || "").trim();
    const key = raw || "Non renseigné";
    let a = map.get(key);
    if (!a) {
      a = {
        key,
        labelMap: new Map(),
        subMap: new Map(),
        presSet: new Set(),
        yearMap: new Map(),
        count: 0,
        cp: 0,
        eng: 0,
        ord: 0,
        pay: 0,
        ce: 0,
        ceOpen: 0,
        ceEngaged: 0,
        rows: [],
      };
      map.set(key, a);
    }
    const displayLabel = (labelFn?.(r) || raw || key).trim() || key;
    a.labelMap.set(displayLabel, (a.labelMap.get(displayLabel) ?? 0) + 1);
    a.count += 1;
    a.cp += r.cpTotal ?? 0;
    a.eng += r.engTotal ?? 0;
    a.ord += r.ordonTotal ?? 0;
    a.pay += r.payTotal ?? 0;
    a.ce += r.ceTotal ?? 0;
    a.ceOpen += r.credOuverts ?? 0;
    a.ceEngaged += r.credEngages ?? 0;
    a.rows.push(r);
    if (subFn) {
      const s = (subFn(r) || "").trim();
      if (s) a.subMap.set(s, (a.subMap.get(s) ?? 0) + 1);
    }
    const p = (r.prestataire || "").trim().toUpperCase();
    if (p) a.presSet.add(p);
    let y = a.yearMap.get(r.exercice);
    if (!y) {
      y = { year: r.exercice, count: 0, cp: 0, eng: 0, ord: 0, pay: 0, ce: 0, ceOpen: 0, ceEngaged: 0 };
      a.yearMap.set(r.exercice, y);
    }
    y.count += 1;
    y.cp += r.cpTotal ?? 0;
    y.eng += r.engTotal ?? 0;
    y.ord += r.ordonTotal ?? 0;
    y.pay += r.payTotal ?? 0;
    y.ce += r.ceTotal ?? 0;
    y.ceOpen += r.credOuverts ?? 0;
    y.ceEngaged += r.credEngages ?? 0;
  }

  const totalCp = [...map.values()].reduce((s, a) => s + a.cp, 0);

  const groups: DimGroup[] = [...map.values()].map((a) => {
    const perYear = [...a.yearMap.values()].sort((x, z) => x.year.localeCompare(z.year));
    const label = [...a.labelMap.entries()].sort(
      (x, z) =>
        z[1] - x[1] ||
        x[0].length - z[0].length ||
        x[0].localeCompare(z[0], "fr", { sensitivity: "base" })
    )[0]?.[0] ?? a.key;
    const sublabel = [...a.subMap.entries()].sort((x, z) => z[1] - x[1])[0]?.[0] ?? null;
    const rows = [...a.rows].sort(
      (x, z) =>
        x.exercice.localeCompare(z.exercice) ||
        String(x.numEngagement).localeCompare(String(z.numEngagement), "fr", { numeric: true })
    );
    return {
      key: a.key,
      label,
      sublabel,
      rows,
      perYear,
      count: a.count,
      cp: a.cp,
      eng: a.eng,
      ord: a.ord,
      pay: a.pay,
      ce: a.ce,
      ceOpen: a.ceOpen,
      ceEngaged: a.ceEngaged,
      prestataires: a.presSet.size,
      tauxEng: safeDiv(a.eng, a.cp),
      tauxOrd: safeDiv(a.ord, a.cp),
      tauxPay: safeDiv(a.pay, a.cp),
      tauxCeEngaged: safeDiv(a.ceEngaged, a.ceOpen),
      part: totalCp ? (a.cp / totalCp) * 100 : 0,
    };
  });

  return groups.sort((a, b) => b.cp - a.cp);
}

/* ------------------------------------------------------------------ */
/* Analyses Reports / Crédits nouveaux (toutes années)                  */
/* ------------------------------------------------------------------ */

export interface ReportsYearStat {
  year: string;
  count: number;
  cpReports: number;
  cpConsolides: number;
  cpNouveaux: number;
  cpTotal: number;
  engReports: number;
  engNouveaux: number;
  ordReports: number;
  ordNouveaux: number;
  engTotal: number;
  ordonTotal: number;
  payReports: number;
  payNouveaux: number;
  payTotal: number;
}

/** Agrège la structure Reports / Consolidés / Nouveaux pour chaque exercice. */
export function reportsByYear(flat: FlatRow[]): ReportsYearStat[] {
  const map = new Map<string, ReportsYearStat>();
  for (const r of flat) {
    let y = map.get(r.exercice);
    if (!y) {
      y = {
        year: r.exercice,
        count: 0,
        cpReports: 0,
        cpConsolides: 0,
        cpNouveaux: 0,
        cpTotal: 0,
        engReports: 0,
        engNouveaux: 0,
        ordReports: 0,
        ordNouveaux: 0,
        engTotal: 0,
        ordonTotal: 0,
        payReports: 0,
        payNouveaux: 0,
        payTotal: 0,
      };
      map.set(r.exercice, y);
    }
    y.count += 1;
    y.cpReports += r.cpReports ?? 0;
    y.cpConsolides += r.cpConsolides ?? 0;
    y.cpNouveaux += r.cpNouveaux ?? 0;
    y.cpTotal += r.cpTotal ?? 0;
    y.engReports += r.engReports ?? 0;
    y.engNouveaux += r.engNouveaux ?? 0;
    y.ordReports += r.ordonReports ?? 0;
    y.ordNouveaux += r.ordonNouveaux ?? 0;
    y.engTotal += r.engTotal ?? 0;
    y.ordonTotal += r.ordonTotal ?? 0;
    y.payReports += r.payReports ?? 0;
    y.payNouveaux += r.payNouveaux ?? 0;
    y.payTotal += r.payTotal ?? 0;
  }
  return [...map.values()].sort((a, b) => a.year.localeCompare(b.year));
}

export interface ReportsDimStat {
  key: string;
  count: number;
  cpReports: number;
  engReports: number;
  ordReports: number;
}

/** Ventile uniquement les crédits, engagements et ordonnancements sur reports. */
export function reportsByDimension(
  flat: FlatRow[],
  keyFn: (r: EngagementRow) => string
): ReportsDimStat[] {
  const map = new Map<string, ReportsDimStat>();
  for (const r of flat) {
    const raw = (keyFn(r) || "").trim();
    const key = raw || "Non renseigné";
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        count: 0,
        cpReports: 0,
        engReports: 0,
        ordReports: 0,
      };
      map.set(key, g);
    }
    g.count += 1;
    g.cpReports += r.cpReports ?? 0;
    g.engReports += r.engReports ?? 0;
    g.ordReports += r.ordonReports ?? 0;
  }
  return [...map.values()].sort((a, b) => b.cpReports - a.cpReports);
}
