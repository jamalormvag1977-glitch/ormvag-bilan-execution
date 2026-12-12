"use client";

import { useMemo, useState } from "react";
import type { EngagementRow } from "@/lib/types";
import { fmtMAD, fmtMDH, fmtPct, fmtInt, safeDiv } from "@/lib/format";
import { canonicalProjectLabel, projectClassificationRank } from "@/lib/project-order";

type SortDir = "asc" | "desc";
interface SortState {
  key: keyof EngagementRow | null;
  dir: SortDir;
}

const NATURE_TONES: Record<string, string> = {
  MARCHE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  BC: "bg-sky-50 text-sky-700 ring-sky-200",
  CVT: "bg-violet-50 text-violet-700 ring-violet-200",
  AUTRES: "bg-amber-50 text-amber-700 ring-amber-200",
  "NON ENGAGE": "bg-slate-100 text-slate-500 ring-slate-200",
};

const PROG_TONES: Record<string, string> = {
  "415": "bg-amber-50 text-amber-700 ring-amber-200",
  "418": "bg-teal-50 text-teal-700 ring-teal-200",
};

interface DataTableProps {
  rows: EngagementRow[];
  year?: string;
  /** Légende personnalisée (mode analyse pluriannuelle) */
  caption?: string;
  /** Afficher la colonne « Exercice » (lignes multi-exercices) */
  showExercice?: boolean;
  /** Ouvrir directement le tableau avec toutes les colonnes financières détaillées. */
  showAllColumns?: boolean;
}

type ShareMetric =
  | "tauxEngReports" | "tauxOrdonReports"
  | "tauxEngNouveaux" | "tauxOrdonNouveaux"
  | "tauxEngTotal" | "tauxOrdonTotal";

interface ColDef {
  key: keyof EngagementRow;
  id?: string;
  label: string;
  type: "text" | "num" | "pct" | "badge";
  computed?: ShareMetric;
  width?: string;
  detail?: boolean; // colonne affichée uniquement en mode détail
}

const COLUMNS: ColDef[] = [
  // Informations de la prestation
  { key: "programme", label: "Programme", type: "badge", width: "w-[2.5%]" },
  { key: "projets", label: "Projets", type: "text", width: "w-[4.5%]" },
  { key: "rubrique", label: "Rubrique", type: "text", width: "w-[2.5%]" },
  { key: "intituleRubrique", label: "Intitulé rubrique", type: "text", width: "w-[5.5%]" },
  { key: "numEngagement", label: "N° Engagement", type: "text", width: "w-[3.5%]" },
  { key: "objet", label: "Désignation", type: "text", width: "w-[12%]" },
  { key: "anneeDemarrage", label: "Année", type: "text", width: "w-[2.5%]" },
  { key: "prestataire", label: "Prestataire", type: "text", width: "w-[6%]" },
  { key: "nature", label: "Nature", type: "badge", width: "w-[3%]" },
  { key: "entite", label: "Entité", type: "badge", width: "w-[2.5%]" },

  // Ordre financier demandé : CP, CE, puis trois blocs d'exécution.
  { key: "cpReports", label: "Reports", type: "num" },
  { key: "cpConsolides", label: "Consolidés", type: "num" },
  { key: "cpNouveaux", label: "Nouveaux", type: "num" },
  { key: "cp", label: "CP", type: "num" },
  { key: "cpTotal", label: "Total CP", type: "num" },
  { key: "ceConsolides", label: "CE CONS", type: "num" },
  { key: "ceNouveaux", label: "CE NOUV", type: "num" },
  { key: "ceTotal", label: "TOTAL CE", type: "num" },

  { key: "engReports", id: "engReports", label: "ENGAG. REPORTS", type: "num" },
  { key: "engReports", id: "tauxEngReports", label: "TAUX ENG", type: "pct", computed: "tauxEngReports" },
  { key: "ordonReports", id: "ordonReports", label: "ORDON. REPORTS", type: "num" },
  { key: "ordonReports", id: "tauxOrdonReports", label: "TAUX ORD", type: "pct", computed: "tauxOrdonReports" },

  { key: "engNouveaux", id: "engNouveaux", label: "ENGAG. NOUVEAUX", type: "num" },
  { key: "engNouveaux", id: "tauxEngNouveaux", label: "TAUX ENG", type: "pct", computed: "tauxEngNouveaux" },
  { key: "ordonNouveaux", id: "ordonNouveaux", label: "ORDON. NOUVEAUX", type: "num" },
  { key: "ordonNouveaux", id: "tauxOrdonNouveaux", label: "TAUX ORD", type: "pct", computed: "tauxOrdonNouveaux" },

  { key: "engTotal", id: "engTotal", label: "ENGAG. TOTAL", type: "num" },
  { key: "engTotal", id: "tauxEngTotal", label: "TAUX ENG", type: "pct", computed: "tauxEngTotal" },
  { key: "ordonTotal", id: "ordonTotal", label: "ORDON. TOTAL", type: "num" },
  { key: "ordonTotal", id: "tauxOrdonTotal", label: "TAUX ORD", type: "pct", computed: "tauxOrdonTotal" },

  // Colonnes complémentaires accessibles par le bouton « Colonnes détaillées ».
  { key: "payReports", label: "Payé Reports", type: "num", detail: true },
  { key: "payNouveaux", label: "Payé Nouveaux", type: "num", detail: true },
  { key: "payTotal", label: "Payé total", type: "num", detail: true },
  { key: "tauxPay", label: "Taux P/CP", type: "pct", detail: true },
  { key: "credOuverts", label: "Crédits N+1", type: "num", detail: true },
  { key: "credEngages", label: "Crédits engagés", type: "num", detail: true },
  { key: "tauxCredEngages", label: "Taux crédits engagés", type: "pct", detail: true },
  { key: "source", label: "Source", type: "text", detail: true, width: "max-w-[110px]" },
  { key: "beneficiaire", label: "Bénéficiaire", type: "text", detail: true, width: "max-w-[160px]" },
  { key: "beneficiaire2", label: "Autre bénéficiaire", type: "text", detail: true, width: "max-w-[160px]" },
];

const COMPACT_COLUMNS: ColDef[] = [
  { key: "projets", id: "compactPrestation", label: "Prestation / projet", type: "text", width: "34%" },
  { key: "numEngagement", label: "N° engagement", type: "text", width: "7%" },
  { key: "anneeDemarrage", label: "Démarrage", type: "text", width: "5%" },
  { key: "prestataire", label: "Prestataire", type: "text", width: "11%" },
  { key: "nature", id: "compactNatureEntite", label: "Nature / entité", type: "text", width: "9%" },
  { key: "cpTotal", label: "Total CP", type: "num", width: "8%" },
  { key: "ceTotal", label: "Total CE", type: "num", width: "7%" },
  { key: "engTotal", id: "compactEngagement", label: "Engagement", type: "num", width: "9%" },
  { key: "ordonTotal", id: "compactOrdonnancement", label: "Ordonnancement", type: "num", width: "10%" },
];

const EXERCICE_COL: ColDef = {
  key: "exercice",
  label: "Exercice",
  type: "badge",
  width: "w-[2.5%]",
};

const INFO_COLUMN_WIDTHS: Record<string, string> = {
  exercice: "2.5%",
  programme: "2.5%",
  projets: "4.5%",
  rubrique: "2.5%",
  intituleRubrique: "5.5%",
  numEngagement: "3.5%",
  objet: "12%",
  anneeDemarrage: "2.5%",
  prestataire: "6%",
  nature: "3%",
  entite: "2.5%",
};

export default function DataTable({ rows, year, caption, showExercice, showAllColumns = false }: DataTableProps) {
  const [sort, setSort] = useState<SortState>({ key: null, dir: "desc" });
  const [detail, setDetail] = useState(false);
  const [selected, setSelected] = useState<EngagementRow | null>(null);

  const compactMode = showAllColumns && !detail;
  const cols = useMemo(
    () =>
      compactMode
        ? COMPACT_COLUMNS
        : (showExercice ? [EXERCICE_COL, ...COLUMNS] : COLUMNS).filter(
            (c) => !c.detail || detail
          ),
    [compactMode, detail, showExercice]
  );
  const infoColumnCount = showExercice ? 11 : 10;
  const extraColumnCount = Math.max(0, cols.length - infoColumnCount - 20);

  const sorted = useMemo(() => {
    if (!sort.key) {
      if (!showAllColumns) return rows;
      // Dans le tableau complet des prestations, appliquer par défaut le classement métier demandé.
      return [...rows].sort((a, b) => {
        const rankDiff = projectClassificationRank(a.projets) - projectClassificationRank(b.projets);
        if (rankDiff !== 0) return rankDiff;
        const projectDiff = canonicalProjectLabel(a.projets).localeCompare(
          canonicalProjectLabel(b.projets),
          "fr"
        );
        if (projectDiff !== 0) return projectDiff;
        const prestationDiff = String(a.objet ?? "").localeCompare(String(b.objet ?? ""), "fr", {
          sensitivity: "base",
          numeric: true,
        });
        if (prestationDiff !== 0) return prestationDiff;
        return String(a.numEngagement ?? "").localeCompare(String(b.numEngagement ?? ""), "fr", {
          numeric: true,
        });
      });
    }
    const k = sort.key;
    return [...rows].sort((a, b) => {
      const va = a[k];
      const vb = b[k];
      if (typeof va === "number" || typeof vb === "number") {
        const na = typeof va === "number" ? va : -Infinity;
        const nb = typeof vb === "number" ? vb : -Infinity;
        return sort.dir === "asc" ? na - nb : nb - na;
      }
      const sa = String(va ?? "");
      const sb = String(vb ?? "");
      return sort.dir === "asc" ? sa.localeCompare(sb, "fr") : sb.localeCompare(sa, "fr");
    });
  }, [rows, sort, showAllColumns]);

  // Toutes les lignes sont affichées dans un seul tableau continu, sans pagination.
  const pageRows = sorted;
  const financialColumnCount = Math.max(1, cols.length - infoColumnCount);
  const financialColumnWidth = (100 - (showExercice ? 47 : 44.5)) / financialColumnCount;

  // Totaux calculés sur toutes les lignes filtrées, et non uniquement sur la page affichée.
  const totals = useMemo(() => {
    const sum = (key: keyof EngagementRow) =>
      rows.reduce((acc, row) => {
        const value = row[key];
        return acc + (typeof value === "number" ? value : 0);
      }, 0);

    const result: Record<string, number | null> = {};
    for (const col of COLUMNS) {
      if (col.type === "num") result[String(col.key)] = sum(col.key);
    }

    const cpReports = sum("cpReports");
    const cpNouveaux = sum("cpNouveaux");
    const cpTotal = sum("cpTotal");
    const credOuverts = sum("credOuverts");

    result.tauxEngReports = safeDiv(sum("engReports"), cpReports);
    result.tauxOrdonReports = safeDiv(sum("ordonReports"), cpReports);
    result.tauxEngNouveaux = safeDiv(sum("engNouveaux"), sum("cp"));
    result.tauxOrdonNouveaux = safeDiv(sum("ordonNouveaux"), sum("cp"));
    result.tauxEngTotal = safeDiv(sum("engTotal"), cpTotal);
    result.tauxOrdonTotal = safeDiv(sum("ordonTotal"), cpTotal);
    result.tauxPay = safeDiv(sum("payTotal"), cpTotal);
    result.tauxCredEngages = safeDiv(sum("credEngages"), credOuverts);
    return result;
  }, [rows]);

  const toggleSort = (key: keyof EngagementRow) => {
    if (sort.key === key) {
      setSort(sort.dir === "asc" ? { key, dir: "desc" } : { key: null, dir: "desc" });
    } else {
      setSort({ key, dir: "asc" });
    }
  };

  const renderCell = (row: EngagementRow, col: ColDef) => {
    const v = row[col.key];
    if (col.computed) {
      const numerator =
        col.computed === "tauxEngReports" ? row.engReports :
        col.computed === "tauxOrdonReports" ? row.ordonReports :
        col.computed === "tauxEngNouveaux" ? row.engNouveaux :
        col.computed === "tauxOrdonNouveaux" ? row.ordonNouveaux :
        col.computed === "tauxEngTotal" ? row.engTotal :
        row.ordonTotal;
      const denominator =
        col.computed === "tauxEngReports" || col.computed === "tauxOrdonReports" ? row.cpReports :
        col.computed === "tauxEngNouveaux" || col.computed === "tauxOrdonNouveaux" ? row.cp :
        row.cpTotal;
      const rate = safeDiv(numerator ?? 0, denominator ?? 0);
      return <span className="font-semibold text-emerald-700">{fmtPct(rate)}</span>;
    }
    switch (col.type) {
      case "num":
        return v === null || v === undefined || v === "" ? (
          <span className="text-slate-300">—</span>
        ) : (
          <span title={`${fmtMDH(v as number)} MDH`}>{fmtMDH(v as number)}</span>
        );
      case "pct":
        return (
          <span className={(v as number) >= 70 ? "text-emerald-600" : (v as number) >= 40 ? "text-amber-600" : "text-rose-600"}>
            {v === null || v === undefined ? "—" : fmtPct(v as number, 1)}
          </span>
        );
      case "badge": {
        const val = String(v ?? "");
        if (!val) return <span className="text-slate-300">—</span>;
        if (col.key === "exercice") {
          return (
            <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-700 ring-1 ring-emerald-200">
              {val}
            </span>
          );
        }
        if (col.key === "nature") {
          return (
            <span className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] font-semibold ring-1 ${NATURE_TONES[val.toUpperCase()] ?? "bg-slate-100 text-slate-600 ring-slate-200"}`}>
              {val}
            </span>
          );
        }
        if (col.key === "programme") {
          return (
            <span className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] font-bold ring-1 ${PROG_TONES[val] ?? "bg-slate-100 text-slate-600 ring-slate-200"}`}>
              {val}
            </span>
          );
        }
        return <span className="font-semibold text-slate-600">{val}</span>;
      }
      default: {
        const s = String(v ?? "");
        if (!s) return <span className="text-slate-300">—</span>;
        if (col.key === "objet") {
          return <span title={s} className="whitespace-normal break-words leading-5">{s}</span>;
        }
        const displayValue = col.key === "projets" ? canonicalProjectLabel(s) : s;
        return <span title={displayValue}>{displayValue}</span>;
      }
    }
  };

  const renderCompactCell = (row: EngagementRow, col: ColDef) => {
    if (col.id === "compactPrestation") {
      const project = canonicalProjectLabel(row.projets || "");
      return (
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] font-bold ring-1 ${PROG_TONES[row.programme] ?? "bg-slate-100 text-slate-600 ring-slate-200"}`}>
              {row.programme || "—"}
            </span>
            <span className="text-[10px] font-semibold text-emerald-800">{project || "Projet non renseigné"}</span>
          </div>
          <p className="whitespace-normal break-words text-[10.5px] font-medium leading-4 text-slate-800">
            {row.objet || "Désignation non renseignée"}
          </p>
          {(row.rubrique || row.intituleRubrique) && (
            <p className="whitespace-normal break-words text-[9px] leading-3 text-slate-400">
              Rubrique {row.rubrique || "—"}{row.intituleRubrique ? ` · ${row.intituleRubrique}` : ""}
            </p>
          )}
        </div>
      );
    }
    if (col.id === "compactNatureEntite") {
      return (
        <div className="space-y-1">
          <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] font-semibold ring-1 ${NATURE_TONES[String(row.nature ?? "").toUpperCase()] ?? "bg-slate-100 text-slate-600 ring-slate-200"}`}>
            {row.nature || "Nature —"}
          </span>
          <p className="whitespace-normal break-words text-[9.5px] text-slate-600">
            {row.entite || "Entité non renseignée"}
          </p>
        </div>
      );
    }
    if (col.id === "compactEngagement") {
      return (
        <div className="space-y-0.5 text-right">
          <p className="tnum font-semibold text-slate-800" title={`${fmtMDH(row.engTotal)} MDH`}>{fmtMDH(row.engTotal)}</p>
          <p className="tnum text-[9.5px] font-semibold text-emerald-700">{fmtPct(safeDiv(row.engTotal ?? 0, row.cpTotal ?? 0))}</p>
        </div>
      );
    }
    if (col.id === "compactOrdonnancement") {
      return (
        <div className="space-y-0.5 text-right">
          <p className="tnum font-semibold text-slate-800" title={`${fmtMDH(row.ordonTotal)} MDH`}>{fmtMDH(row.ordonTotal)}</p>
          <p className="tnum text-[9.5px] font-semibold text-sky-700">{fmtPct(safeDiv(row.ordonTotal ?? 0, row.cpTotal ?? 0))}</p>
        </div>
      );
    }
    return renderCell(row, col);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-3.5 py-2.5">
        <h2 className="text-[13px] font-semibold text-slate-800">
          Détail des engagements{" "}
          {caption ? (
            <span className="font-normal text-slate-400">— {caption}</span>
          ) : (
            year && <span className="font-normal text-slate-400">— exercice {year}</span>
          )}
        </h2>
        <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
          {fmtInt(rows.length)} prestations · totaux sur toutes les lignes
        </span>
        <span className="rounded-full bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">Montants en MDH</span>
        {showAllColumns && (
          <span className="text-[10.5px] text-slate-500">
            {compactMode
              ? "Vue synthétique · cliquez sur une prestation pour ouvrir sa fiche complète"
              : "Vue détaillée · toutes les colonnes financières sont affichées"}
          </span>
        )}
        <button
          onClick={() => {
            setDetail(!detail);
                  }}
          className={`ml-auto flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium ring-1 transition ${
            detail
              ? "bg-emerald-600 text-white ring-emerald-600 hover:bg-emerald-700"
              : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"
          }`}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            {detail ? (
              <>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
                <circle cx="12" cy="12" r="3" />
              </>
            ) : (
              <>
                <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                <path d="M2 2l20 20" />
              </>
            )}
          </svg>
          {detail ? "Revenir à la vue synthétique" : "Afficher toutes les colonnes"}
        </button>
      </div>

      {/* Tableau synthétique lisible, puis tableau exhaustif sur demande */}
      {compactMode ? (
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[10px] leading-snug">
            <colgroup>
              {COMPACT_COLUMNS.map((col) => <col key={col.id ?? String(col.key)} style={{ width: col.width }} />)}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                <th colSpan={5} className="px-2 py-2 text-left">Identification de la prestation</th>
                <th colSpan={2} className="border-l border-slate-200 px-2 py-2 text-center">Crédits (MDH)</th>
                <th colSpan={2} className="border-l border-slate-200 px-2 py-2 text-center">Exécution (MDH)</th>
              </tr>
              <tr className="border-b border-slate-200 bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                {COMPACT_COLUMNS.map((col) => {
                  const active = sort.key === col.key;
                  return (
                    <th
                      key={col.id ?? String(col.key)}
                      onClick={() => toggleSort(col.key)}
                      className={`cursor-pointer select-none px-2 py-2 ${col.id === "compactPrestation" || col.type === "text" ? "text-left" : "text-right"} ${active ? "text-emerald-700" : ""}`}
                    >
                      {col.label}
                      {active ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row, i) => (
                <tr
                  key={i}
                  onClick={() => setSelected(row)}
                  title="Cliquer pour afficher la fiche financière complète"
                  className={`cursor-pointer border-b border-slate-100 transition hover:bg-emerald-50/70 ${i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}`}
                >
                  {COMPACT_COLUMNS.map((col) => (
                    <td
                      key={col.id ?? String(col.key)}
                      className={`align-top px-2 py-2.5 ${col.id === "compactPrestation" ? "text-left" : col.id === "compactEngagement" || col.id === "compactOrdonnancement" || col.type === "num" ? "text-right" : "text-left"}`}
                    >
                      {renderCompactCell(row, col)}
                    </td>
                  ))}
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr><td colSpan={COMPACT_COLUMNS.length} className="px-3 py-10 text-center text-slate-400">Aucune ligne ne correspond aux filtres sélectionnés.</td></tr>
              )}
            </tbody>
            <tfoot className="bg-emerald-50">
              <tr className="border-t-2 border-emerald-200 text-[9.5px] font-bold text-slate-900">
                <td colSpan={5} className="px-2 py-2">TOTAL GÉNÉRAL · {fmtInt(totals.count ?? rows.length)} prestations</td>
                <td colSpan={2} className="border-l border-emerald-100 px-2 py-2 text-right">
                  <div>Total CP : <span title={`${fmtMDH(rows.reduce((s, r) => s + (r.cpTotal ?? 0), 0))} MDH`}>{fmtMDH(rows.reduce((s, r) => s + (r.cpTotal ?? 0), 0))}</span></div>
                  <div className="mt-1">Total CE : <span title={`${fmtMDH(rows.reduce((s, r) => s + (r.ceTotal ?? 0), 0))} MDH`}>{fmtMDH(rows.reduce((s, r) => s + (r.ceTotal ?? 0), 0))}</span></div>
                </td>
                <td colSpan={2} className="border-l border-emerald-100 px-2 py-2 text-right">
                  <div>Engagé : <span title={`${fmtMDH(rows.reduce((s, r) => s + (r.engTotal ?? 0), 0))} MDH`}>{fmtMDH(rows.reduce((s, r) => s + (r.engTotal ?? 0), 0))}</span> · {fmtPct(safeDiv(rows.reduce((s, r) => s + (r.engTotal ?? 0), 0), rows.reduce((s, r) => s + (r.cpTotal ?? 0), 0)))}</div>
                  <div className="mt-1">Ordonnancé : <span title={`${fmtMDH(rows.reduce((s, r) => s + (r.ordonTotal ?? 0), 0))} MDH`}>{fmtMDH(rows.reduce((s, r) => s + (r.ordonTotal ?? 0), 0))}</span> · {fmtPct(safeDiv(rows.reduce((s, r) => s + (r.ordonTotal ?? 0), 0), rows.reduce((s, r) => s + (r.cpTotal ?? 0), 0)))}</div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="w-full">
                  <table className="w-full table-fixed border-collapse text-[8.5px] leading-tight">
          <colgroup>
            {cols.map((col, index) => (
              <col
                key={`${col.id ?? String(col.key)}-${index}`}
                style={{
                  width: index < infoColumnCount
                    ? (INFO_COLUMN_WIDTHS[String(col.key)] ?? "3%")
                    : `${financialColumnWidth}%`,
                }}
              />
            ))}
          </colgroup>
          <thead className="bg-slate-50/95 backdrop-blur">
            <tr className="border-b border-slate-200 bg-slate-100">
              <th colSpan={infoColumnCount} className="px-1 py-1 text-left text-[8px] font-semibold uppercase tracking-wide text-slate-500">
                Informations sur la prestation
              </th>
              <th colSpan={5} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-600">
                Crédits de paiement (MDH)
              </th>
              <th colSpan={3} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-600">
                Crédits d'engagement (MDH)
              </th>
              <th colSpan={4} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-600">
                Exécution – Reports (MDH)
              </th>
              <th colSpan={4} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-600">
                Exécution – Nouveaux (MDH)
              </th>
              <th colSpan={4} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-600">
                Exécution – Total (MDH)
              </th>
              {extraColumnCount > 0 && (
                <th colSpan={extraColumnCount} className="border-l border-slate-200 px-1 py-1 text-center text-[8px] font-semibold uppercase tracking-wide text-slate-500">
                  Informations complémentaires
                </th>
              )}
            </tr>
            <tr className="border-b border-slate-200">
              {cols.map((col, colIndex) => {
                const active = !col.computed && sort.key === col.key;
                return (
                  <th
                    key={col.id ?? String(col.key)}
                    onClick={() => { if (!col.computed) toggleSort(col.key); }}
                    className={`${col.computed ? "cursor-default" : "cursor-pointer"} select-none whitespace-normal break-words px-1 py-1 text-left text-[8px] font-semibold uppercase tracking-wide transition hover:bg-slate-100 ${
                      (col.type === "num" || col.type === "pct") ? "text-right" : "text-left"
                    } ${colIndex === infoColumnCount || colIndex === infoColumnCount + 5 || colIndex === infoColumnCount + 8 || colIndex === infoColumnCount + 12 || colIndex === infoColumnCount + 16 ? "border-l border-slate-200" : ""} ${active ? "text-emerald-700" : "text-slate-500"} ${col.width ?? ""}`}
                  >
                    <span className="block whitespace-normal break-words leading-tight">
                      {col.label}
                      {active && (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5">
                          {sort.dir === "asc" ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M19 12l-7 7-7-7" />}
                        </svg>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, i) => (
              <tr
                key={i}
                onClick={() => setSelected(row)}
                className="cursor-pointer border-b border-slate-100 transition hover:bg-emerald-50/50"
              >
                {cols.map((col, colIndex) => (
                  <td
                    key={col.id ?? String(col.key)}
                    className="whitespace-normal break-words align-top px-1 py-1 text-[8px] leading-tight text-slate-700"
                  >
                    {renderCell(row, col)}
                  </td>
                ))}
              </tr>
            ))}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={cols.length} className="px-3 py-10 text-center text-[12.5px] text-slate-400">
                  Aucune ligne ne correspond aux filtres sélectionnés.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-emerald-50">
              <tr className="border-t-2 border-emerald-200 text-[8px] font-bold text-slate-900">
                {cols.map((col, index) => {
                  const value = totals[col.computed ?? String(col.key)];
                  return (
                    <td
                      key={col.id ?? String(col.key)}
                        className="whitespace-normal break-words px-1 py-1 text-[8px] leading-tight"
                    >
                      {index === 0
                        ? "TOTAL GÉNÉRAL"
                        : col.type === "num"
                          ? <span title={`${fmtMDH(typeof value === "number" ? value : null)} MDH`}>{fmtMDH(typeof value === "number" ? value : null)}</span>
                          : col.type === "pct"
                            ? fmtPct(value)
                            : ""}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
        </table>
        </div>
      )}

      {/* Fiche détaillée */}
      {selected && <DetailModal row={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Field({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-0.5 text-[12.5px] font-medium text-slate-800 ${mono ? "tnum" : ""}`}>{children}</p>
    </div>
  );
}

function DetailModal({ row, onClose }: { row: EngagementRow; onClose: () => void }) {
  const money = (label: string, v: number | null) => (
    <Field label={label} mono>
      {v === null ? "—" : fmtMAD(v)}
    </Field>
  );
  const pct = (label: string, v: number | null) => (
    <Field label={label} mono>
      {v === null ? "—" : fmtPct(v, 2)}
    </Field>
  );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white/95 px-5 py-3.5 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
              Engagement {row.numEngagement || "—"} · Exercice de démarrage {row.anneeDemarrage || "—"}
            </p>
            <h3 className="mt-0.5 truncate text-[15px] font-semibold text-slate-900">
              {row.prestataire || "Prestataire non renseigné"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="Programme">{row.programme}</Field>
            <Field label="Projet">{row.projets}</Field>
            <Field label="Rubrique">{row.rubrique}</Field>
            <Field label="Entité">{row.entite}</Field>
            <Field label="Nature">{row.nature || "—"}</Field>
            <Field label="Source">{row.source || "—"}</Field>
            <Field label="N° Engagement">{row.numEngagement || "—"}</Field>
            <Field label="Année de démarrage">{row.anneeDemarrage || "—"}</Field>
          </div>

          <Field label="Objet de la prestation">{row.objet || "—"}</Field>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Crédits de paiement
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {money("Reports", row.cpReports)}
              {money("Consolidés", row.cpConsolides)}
              {money("Nouveaux", row.cpNouveaux)}
              {money("Total CP", row.cpTotal)}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Crédits d'engagement et exercices ultérieurs
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {money("CE consolidés", row.ceConsolides)}
              {money("CE nouveaux", row.ceNouveaux)}
              {money("Total CE", row.ceTotal)}
              {money("Crédits ouverts N+1 et ultérieurs", row.credOuverts)}
              {money("Crédits engagés", row.credEngages)}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Engagements &amp; ordonnancements
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {money("Engagé sur reports", row.engReports)}
              {money("Engagé sur nouveaux", row.engNouveaux)}
              {money("Engagé total", row.engTotal)}
              {pct("Taux d'engagement", row.tauxEngTotal)}
              {money("Ordonnancé sur reports", row.ordonReports)}
              {money("Ordonnancé sur nouveaux", row.ordonNouveaux)}
              {money("Ordonnancé total", row.ordonTotal)}
              {pct("Taux d'ordonnancement", row.tauxOrdonTotal)}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Paiements
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {money("Paiements sur reports", row.payReports)}
              {money("Paiements sur nouveaux", row.payNouveaux)}
              {money("Total paiements", row.payTotal)}
              {pct("Taux de paiement", row.tauxPay)}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label="Bénéficiaire (source : ordonnancement)">{row.beneficiaire || "—"}</Field>
            <Field label="Autre bénéficiaire">{row.beneficiaire2 || "—"}</Field>
          </div>
        </div>
      </div>
    </div>
  );
}
