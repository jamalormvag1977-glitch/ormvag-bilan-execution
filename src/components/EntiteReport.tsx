"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import type { EngagementRow } from "@/lib/types";
import { fmtInt, fmtPct, safeDiv } from "@/lib/format";

interface Props {
  datasets: Record<string, EngagementRow[]>;
  years: string[];
  /** Critère principal du rapport (obligatoire) : entité, programme, projet ou sous-projet. */
  dimension?: Level;
}

/** Niveaux de filtre, dans l'ordre de la cascade. L'entité est le critère principal du rapport. */
type Level = "programme" | "projet" | "sousProjet" | "rubrique" | "entite";
const LEVELS: Level[] = ["programme", "projet", "sousProjet", "rubrique", "entite"];
type Filters = Record<Level, string>;
const EMPTY_FILTERS: Filters = { programme: "", projet: "", sousProjet: "", rubrique: "", entite: "" };

const PLACEHOLDER_ALL: Record<Level, string> = {
  programme: "— Tous les programmes —",
  projet: "— Tous les projets —",
  sousProjet: "— Tous les sous-projets —",
  rubrique: "— Toutes les rubriques —",
  entite: "— Toutes les entités —",
};

const LEVEL_LABEL: Record<Level, string> = {
  programme: "Programme",
  projet: "Projet",
  sousProjet: "Sous-projet",
  rubrique: "Rubrique",
  entite: "Entité",
};

interface Totals {
  cp: number;
  cpReports: number;
  cpNouveaux: number;
  ce: number;
  eng: number;
  ord: number;
  pay: number;
}

interface Ligne {
  key: string;
  numEngagement: string;
  designation: string;
  prestataire: string;
  programmes: string[];
  projets: string[];
  sousProjets: string[];
  rubriques: string[];
  annees: string[];
  byYear: Record<string, Totals>;
  total: Totals;
}

const n = (v: number | null | undefined) => (typeof v === "number" && !Number.isNaN(v) ? v : 0);

function zero(): Totals {
  return { cp: 0, cpReports: 0, cpNouveaux: 0, ce: 0, eng: 0, ord: 0, pay: 0 };
}

function addTo(t: Totals, r: EngagementRow) {
  t.cp += n(r.cpTotal); // CP + reports (base des taux)
  t.cpReports += n(r.cpReports);
  t.cpNouveaux += n(r.cpNouveaux);
  t.ce += n(r.ceTotal);
  t.eng += n(r.engTotal);
  t.ord += n(r.ordonTotal);
  t.pay += n(r.payTotal);
}

function normText(s: string | null | undefined): string {
  return (s || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Numéros d'engagement génériques : une même valeur couvre des prestations différentes. */
function isGenericEngagement(e: string): boolean {
  return e === "" || e === "NON ENGAGE";
}

function uniqueNonEmpty(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => (v || "").trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "fr", { numeric: true })
  );
}

function mostFrequent(values: string[]): string {
  const count = new Map<string, number>();
  for (const v of values) {
    const t = (v || "").trim();
    if (t) count.set(t, (count.get(t) ?? 0) + 1);
  }
  let best = "";
  let bestN = 0;
  count.forEach((c, v) => {
    if (c > bestN) {
      best = v;
      bestN = c;
    }
  });
  return best;
}

function rowValue(r: EngagementRow, lvl: Level): string {
  switch (lvl) {
    case "programme":
      return (r.programme || "").trim();
    case "projet":
      return (r.projets || "").trim();
    case "sousProjet":
      return (r.sousProjet ?? "").trim();
    case "rubrique":
      return (r.rubrique || "").trim();
    case "entite":
      return (r.entite || "").trim();
  }
}

/** Vrai si la ligne respecte les filtres des niveaux 0 à count-1. */
function rowMatchesUpTo(r: EngagementRow, f: Filters, count: number): boolean {
  for (let i = 0; i < count; i++) {
    const lvl = LEVELS[i];
    if (f[lvl] && rowValue(r, lvl) !== f[lvl]) return false;
  }
  return true;
}

/** Regroupe les lignes en prestations (programme + projet + n° d'engagement ; désignation pour les n° génériques). */
function buildLignes(entries: { year: string; row: EngagementRow }[]): Ligne[] {
  const groups = new Map<string, { year: string; row: EngagementRow }[]>();
  for (const e of entries) {
    const programme = (e.row.programme || "").trim();
    const projet = (e.row.projets || "").trim();
    const numEng = (e.row.numEngagement || "").trim().toUpperCase();
    const key = [programme, projet, numEng, isGenericEngagement(numEng) ? normText(e.row.objet) : ""].join("|");
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }

  const out: Ligne[] = [];
  groups.forEach((list, key) => {
    const rows = list.map((x) => x.row);
    const byYear: Record<string, Totals> = {};
    const total = zero();
    for (const { year, row } of list) {
      if (!byYear[year]) byYear[year] = zero();
      addTo(byYear[year], row);
      addTo(total, row);
    }
    out.push({
      key,
      numEngagement: (rows[0].numEngagement || "").trim().toUpperCase(),
      designation: mostFrequent(rows.map((r) => r.objet)),
      prestataire: mostFrequent(rows.map((r) => r.prestataire)),
      programmes: uniqueNonEmpty(rows.map((r) => r.programme)),
      projets: uniqueNonEmpty(rows.map((r) => r.projets)),
      sousProjets: uniqueNonEmpty(rows.map((r) => r.sousProjet ?? "")),
      rubriques: uniqueNonEmpty(rows.map((r) => r.rubrique)),
      annees: Object.keys(byYear).sort(),
      byYear,
      total,
    });
  });

  return out.sort(
    (a, b) =>
      a.programmes.join(",").localeCompare(b.programmes.join(","), "fr", { numeric: true }) ||
      a.projets.join(",").localeCompare(b.projets.join(","), "fr") ||
      a.numEngagement.localeCompare(b.numEngagement, "fr", { numeric: true })
  );
}

const fmtDH = (v: number) => (v === 0 ? "0" : fmtInt(Math.round(v)));
const pct = (num: number, den: number) => safeDiv(num, den);

const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #rapport-entite-print, #rapport-entite-print * { visibility: visible !important; }
  #rapport-entite-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0 !important; }
  .no-print { display: none !important; }
}`;

function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[12.5px] text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100 disabled:text-slate-400"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function EntiteReport({ datasets, years, dimension = "entite" }: Props) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [exercice, setExercice] = useState("");
  const [anneeDem, setAnneeDem] = useState("");

  /** Change un filtre et réinitialise les niveaux qui en dépendent. */
  const setLevel = (lvl: Level, value: string) => {
    setFilters((prev) => {
      const next = { ...prev, [lvl]: value };
      for (let j = LEVELS.indexOf(lvl) + 1; j < LEVELS.length; j++) next[LEVELS[j]] = "";
      return next;
    });
  };

  /** Lignes de toutes les années qui respectent les filtres. */
  const allEntries = useMemo(() => {
    const out: { year: string; row: EngagementRow }[] = [];
    for (const year of years) {
      for (const row of datasets[year] ?? []) out.push({ year, row });
    }
    return out;
  }, [datasets, years]);

  /** Options d'un niveau = valeurs présentes parmi les lignes qui respectent les niveaux parents. */
  const optionsFor = (lvl: Level): string[] => {
    const i = LEVELS.indexOf(lvl);
    const values: string[] = [];
    for (const { row } of allEntries) {
      if (!rowMatchesUpTo(row, filters, i)) continue;
      const v = rowValue(row, lvl);
      if (v) values.push(v);
    }
    return uniqueNonEmpty(values);
  };

  const programmes = useMemo(() => optionsFor("programme"), [allEntries, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const projets = useMemo(() => optionsFor("projet"), [allEntries, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const sousProjets = useMemo(() => optionsFor("sousProjet"), [allEntries, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const rubriques = useMemo(() => optionsFor("rubrique"), [allEntries, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const entites = useMemo(() => optionsFor("entite"), [allEntries, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const anneesDemarrage = useMemo(
    () => uniqueNonEmpty(allEntries.map((e) => (e.row.anneeDemarrage || "").trim())),
    [allEntries]
  );
  const optionsByLevel: Record<Level, string[]> = {
    programme: programmes,
    projet: projets,
    sousProjet: sousProjets,
    rubrique: rubriques,
    entite: entites,
  };

  /** Rapport : uniquement si une entité est choisie. */
  const lignes = useMemo(() => {
    if (!filters[dimension]) return [];
    const scoped = allEntries.filter(
      (e) =>
        rowMatchesUpTo(e.row, filters, LEVELS.length) &&
        (!exercice || e.year === exercice) &&
        (!anneeDem || (e.row.anneeDemarrage || "").trim() === anneeDem)
    );
    return buildLignes(scoped);
  }, [allEntries, filters, exercice, anneeDem]);

  /* Exercices affichés : tous, ou seulement celui choisi */
  const shownYears = exercice ? [exercice] : years;

  const yearTotals = useMemo(() => {
    const out: Record<string, Totals> = {};
    for (const y of years) out[y] = zero();
    for (const l of lignes) {
      for (const y of Object.keys(l.byYear)) {
        const src = l.byYear[y];
        const dst = out[y];
        dst.cp += src.cp;
        dst.cpReports += src.cpReports;
        dst.cpNouveaux += src.cpNouveaux;
        dst.ce += src.ce;
        dst.eng += src.eng;
        dst.ord += src.ord;
        dst.pay += src.pay;
      }
    }
    return out;
  }, [lignes, years]);

  const grand = useMemo(() => {
    const t = zero();
    for (const l of lignes) {
      t.cp += l.total.cp;
      t.cpReports += l.total.cpReports;
      t.cpNouveaux += l.total.cpNouveaux;
      t.ce += l.total.ce;
      t.eng += l.total.eng;
      t.ord += l.total.ord;
      t.pay += l.total.pay;
    }
    return t;
  }, [lignes]);

  const dimValue = filters[dimension];
  const hasReport = Boolean(dimValue);
  const dimLabel = LEVEL_LABEL[dimension];
  const activeFilters = [
    ...LEVELS.filter((l) => filters[l]).map((l) => `${LEVEL_LABEL[l]} : ${filters[l]}`),
    ...(exercice ? [`Exercice : ${exercice}`] : []),
    ...(anneeDem ? [`Année de démarrage : ${anneeDem}`] : []),
  ];
  const periode = years.length ? `${years[0]}–${years[years.length - 1]}` : "";

  /** Téléchargement Excel : une feuille de synthèse annuelle et une feuille des prestations. */
  const downloadExcel = () => {
    if (!hasReport) return;
    const wb = XLSX.utils.book_new();

    const annual = shownYears.map((y) => {
      const t = yearTotals[y];
      return {
        Exercice: y,
        "CP + Report (DH)": Math.round(t.cp),
        "Report (DH)": Math.round(t.cpReports),
        "CE (DH)": Math.round(t.ce),
        "Engagé (DH)": Math.round(t.eng),
        "Ordonnancé (DH)": Math.round(t.ord),
        "Payé (DH)": Math.round(t.pay),
        "Taux ENG (%)": pct(t.eng, t.cp) ?? "",
        "Taux ORD (%)": pct(t.ord, t.cp) ?? "",
        "Taux PAY (%)": pct(t.pay, t.cp) ?? "",
      };
    });
    annual.push({
      Exercice: "Total",
      "CP + Report (DH)": Math.round(grand.cp),
      "Report (DH)": Math.round(grand.cpReports),
      "CE (DH)": Math.round(grand.ce),
      "Engagé (DH)": Math.round(grand.eng),
      "Ordonnancé (DH)": Math.round(grand.ord),
      "Payé (DH)": Math.round(grand.pay),
      "Taux ENG (%)": pct(grand.eng, grand.cp) ?? "",
      "Taux ORD (%)": pct(grand.ord, grand.cp) ?? "",
      "Taux PAY (%)": pct(grand.pay, grand.cp) ?? "",
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(annual), "Synthèse annuelle");

    const details = lignes.map((l) => ({
      "N° engagement": l.numEngagement,
      Programme: l.programmes.join(", "),
      Projet: l.projets.join(", "),
      "Sous-projet": l.sousProjets.join(", "),
      Rubrique: l.rubriques.join(", "),
      Désignation: l.designation,
      Prestataire: l.prestataire,
      Exercices: l.annees.join(", "),
      "CP + Report (DH)": Math.round(l.total.cp),
      "CE (DH)": Math.round(l.total.ce),
      "Engagé (DH)": Math.round(l.total.eng),
      "Ordonnancé (DH)": Math.round(l.total.ord),
      "Payé (DH)": Math.round(l.total.pay),
      "Taux ENG (%)": pct(l.total.eng, l.total.cp) ?? "",
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(details), "Prestations");

    const safe = (dimValue || dimension).replace(/[^\w-]+/g, "_");
    XLSX.writeFile(wb, `Rapport_${dimension}_${safe}_${years[0]}-${years[years.length - 1]}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <style>{PRINT_CSS}</style>

      {/* Filtres */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-900">Choisir : {LEVEL_LABEL[dimension].toLowerCase()}</h3>
          <p className="text-[11px] text-slate-500">Période {periode}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {LEVELS.map((lvl, i) => {
            const required = lvl === dimension;
            return (
              <Select
                key={lvl}
                label={`${i + 1}. ${LEVEL_LABEL[lvl]} ${required ? "(obligatoire pour le rapport)" : "(facultatif)"}`}
                value={filters[lvl]}
                placeholder={required ? "— Choisir —" : PLACEHOLDER_ALL[lvl]}
                options={optionsByLevel[lvl]}
                onChange={(v) => setLevel(lvl, v)}
              />
            );
          })}
          <Select
            label="6. Exercice (facultatif)"
            value={exercice}
            placeholder="— Toutes les années —"
            options={years}
            onChange={setExercice}
          />
          <Select
            label="7. Année de démarrage (facultatif)"
            value={anneeDem}
            placeholder="— Toutes les années de démarrage —"
            options={anneesDemarrage}
            onChange={setAnneeDem}
          />
        </div>
        {activeFilters.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-500">Filtres actifs : {activeFilters.join(" · ")}</p>
        )}
      </section>

      {!hasReport && (
        <div className="no-print flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center">
          <p className="text-[13px] font-semibold text-slate-700">Aucun rapport affiché</p>
          <p className="mt-1 max-w-md text-[12px] text-slate-500">
            Choisissez un(e) {dimLabel.toLowerCase()} : le rapport de ses prestations, année par année, se génère automatiquement.
            Les autres filtres sont facultatifs et permettent de le restreindre.
          </p>
        </div>
      )}

      {hasReport && (
        <>
          <div className="no-print flex flex-wrap justify-end gap-2">
            <button
              onClick={downloadExcel}
              className="flex h-9 items-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 text-[12.5px] font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 3v12M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 21h16" strokeLinecap="round" />
              </svg>
              Télécharger Excel
            </button>
            <button
              onClick={() => window.print()}
              className="flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="6" y="14" width="12" height="8" strokeLinejoin="round" />
              </svg>
              Télécharger PDF (Imprimer)
            </button>
          </div>

          <article id="rapport-entite-print" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <header className="border-b border-emerald-600 pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Rapport d&apos;exécution par {dimLabel.toLowerCase()} · Bilan d&apos;exécution {periode}
              </p>
              <h3 className="mt-1 text-[17px] font-bold text-slate-900">{dimLabel} : {dimValue}</h3>
              {activeFilters.length > 0 && (
                <p className="mt-1 text-[11.5px] text-slate-600">Filtres : {activeFilters.join(" · ")}</p>
              )}
            </header>

            {/* Indicateurs cumulés */}
            <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
              {[
                ["Prestations", fmtInt(lignes.length), ""],
                ["CP + Report cumulés", fmtDH(grand.cp), "DH"],
                ["Engagé", fmtDH(grand.eng), "DH"],
                ["Ordonnancé", fmtDH(grand.ord), "DH"],
                ["Payé", fmtDH(grand.pay), "DH"],
                ["Taux engagement", fmtPct(pct(grand.eng, grand.cp)), ""],
              ].map(([k, v, u]) => (
                <div key={k} className="rounded-lg bg-emerald-50 px-3 py-2 ring-1 ring-emerald-100">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700">{k}</p>
                  <p className="tnum text-[15px] font-bold text-slate-900">
                    {v} {u && <span className="text-[10px] font-medium text-slate-500">{u}</span>}
                  </p>
                </div>
              ))}
            </div>

            {/* Synthèse annuelle */}
            <h4 className="text-[12.5px] font-bold text-slate-900">Synthèse par exercice</h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-emerald-700 text-white">
                    {["Exercice", "CP + Report (DH)", "Report (DH)", "CE (DH)", "Engagé (DH)", "Ordonnancé (DH)", "Payé (DH)", "Taux ENG", "Taux ORD", "Taux PAY"].map((h, i) => (
                      <th key={h} className={`px-2 py-1.5 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownYears.map((y, idx) => {
                    const t = yearTotals[y];
                    const has = t.cp || t.eng || t.ord || t.pay || t.ce;
                    return (
                      <tr key={y} className={idx % 2 ? "bg-slate-50" : "bg-white"}>
                        <td className="border-b border-slate-100 px-2 py-1.5 font-semibold text-slate-700">{y}</td>
                        {has ? (
                          <>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.cp)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.cpReports)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.ce)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.eng)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.ord)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.pay)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(pct(t.eng, t.cp))}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(pct(t.ord, t.cp))}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(pct(t.pay, t.cp))}</td>
                          </>
                        ) : (
                          <td colSpan={10} className="border-b border-slate-100 px-2 py-1.5 text-center text-slate-400">
                            Aucune ligne pour cet exercice
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr className="bg-emerald-50 font-bold">
                    <td className="px-2 py-1.5 text-slate-900">Total</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.cp)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.cpReports)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.ce)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.eng)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.ord)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.pay)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(pct(grand.eng, grand.cp))}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(pct(grand.ord, grand.cp))}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(pct(grand.pay, grand.cp))}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Détail des prestations */}
            <h4 className="text-[12.5px] font-bold text-slate-900">Détail des prestations ({fmtInt(lignes.length)})</h4>
            {lignes.length === 0 ? (
              <p className="text-[12px] text-slate-500">Aucune prestation pour ces filtres.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-emerald-700 text-white">
                      {["N° engagement", "Désignation", "Prestataire", "Projet / rubrique", "Exercices", "CP + Report (DH)", "Engagé (DH)", "Ordonnancé (DH)", "Payé (DH)", "Taux ENG"].map((h, i) => (
                        <th key={h} className={`px-2 py-1.5 font-semibold ${i >= 5 ? "text-right" : "text-left"}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((l, idx) => (
                      <tr key={l.key} className={idx % 2 ? "bg-slate-50 align-top" : "bg-white align-top"}>
                        <td className="border-b border-slate-100 px-2 py-1.5 font-semibold text-slate-800">{l.numEngagement || "—"}</td>
                        <td className="border-b border-slate-100 px-2 py-1.5 text-slate-800">{l.designation || "—"}</td>
                        <td className="border-b border-slate-100 px-2 py-1.5 text-slate-700">{l.prestataire || "—"}</td>
                        <td className="border-b border-slate-100 px-2 py-1.5 text-slate-700">
                          {l.projets.join(", ")}
                          <br />
                          <span className="text-slate-500">{l.rubriques.join(", ")}</span>
                        </td>
                        <td className="border-b border-slate-100 px-2 py-1.5 text-slate-700">{l.annees.join(", ")}</td>
                        <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(l.total.cp)}</td>
                        <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(l.total.eng)}</td>
                        <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(l.total.ord)}</td>
                        <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(l.total.pay)}</td>
                        <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(pct(l.total.eng, l.total.cp))}</td>
                      </tr>
                    ))}
                    <tr className="bg-emerald-50 font-bold">
                      <td className="px-2 py-1.5 text-slate-900" colSpan={5}>Total</td>
                      <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.cp)}</td>
                      <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.eng)}</td>
                      <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.ord)}</td>
                      <td className="tnum px-2 py-1.5 text-right">{fmtDH(grand.pay)}</td>
                      <td className="tnum px-2 py-1.5 text-right">{fmtPct(pct(grand.eng, grand.cp))}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <p className="text-[10.5px] text-slate-500">
              CP = crédits de paiement · CE = crédits d&apos;engagement · Taux = montant / (CP + Report).
              Les montants ne retiennent que les lignes de la sélection.
            </p>
          </article>
        </>
      )}
    </div>
  );
}
