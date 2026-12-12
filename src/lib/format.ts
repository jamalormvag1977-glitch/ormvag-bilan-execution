const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtMAD(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf0.format(v) + " DH";
}

/** Format compact : 12,4 M DH — 940 k DH */
export function fmtCompactMAD(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1_000_000) return nf1.format(v / 1_000_000) + " M DH";
  if (a >= 10_000) return nf0.format(Math.round(v / 1000)) + " k DH";
  return nf0.format(v) + " DH";
}

export function fmtAmount2(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf2.format(v);
}

export function fmtInt(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf0.format(v);
}

/** Taux stocké 0–100 en base — affichage arrondi à l'entier, sans décimales. */
export function fmtPct(v: number | null | undefined, _digits = 0): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return nf0.format(v) + " %";
}

export function safeDiv(a: number, b: number): number | null {
  if (!b) return null;
  return (a / b) * 100;
}


/**
 * Affichage des montants de tableaux en millions de dirhams.
 * La précision s'adapte au montant pour ne pas masquer les petites valeurs.
 * L'unité MDH est indiquée dans l'en-tête ou la légende du tableau.
 */
export function fmtMDH(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const value = v / 1_000_000;
  if (value === 0) return "0,00";
  const abs = Math.abs(value);
  const digits = abs >= 1 ? 2 : abs >= 0.01 ? 4 : abs >= 0.001 ? 6 : 8;
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}
