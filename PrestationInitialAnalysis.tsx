"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngagementRow } from "@/lib/types";
import { buildPrestationInitialAnalysis, type PrestationInitialRecord } from "@/lib/prestation-initial";
import { fmtInt, fmtMDH, fmtPct, safeDiv } from "@/lib/format";

interface Props {
  datasets: Record<string, EngagementRow[]>;
  years: string[];
}

type SortMode = "initial" | "future" | "ord" | "year";

function sumRows(rows: PrestationInitialRecord[], field: keyof PrestationInitialRecord): number {
  return rows.reduce((total, row) => {
    const value = row[field];
    return total + (typeof value === "number" ? value : 0);
  }, 0);
}

function Kpi({
  label,
  value,
  note,
  tone = "slate",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "slate" | "emerald" | "sky" | "amber";
}) {
  const styles = {
    slate: "border-slate-200 bg-white text-slate-900",
    emerald: "border-emerald-200 bg-emerald-50/70 text-emerald-950",
    sky: "border-sky-200 bg-sky-50/70 text-sky-950",
    amber: "border-amber-200 bg-amber-50/70 text-amber-950",
  };
  return (
    <div className={`rounded-xl border p-3 shadow-sm ${styles[tone]}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</p>
      <p className="tnum mt-1 text-[19px] font-bold">{value}</p>
      <p className="mt-1 text-[10px] opacity-65">{note}</p>
    </div>
  );
}

function Rate({ value }: { value: number | null }) {
  if (value === null) return <span className="text-slate-400">—</span>;
  const tone = value >= 100
    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
    : value >= 70
      ? "bg-sky-50 text-sky-700 ring-sky-200"
      : value >= 40
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-rose-50 text-rose-700 ring-rose-200";
  return <span className={`tnum inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${tone}`}>{fmtPct(value)}</span>;
}

function AnnualDetails({ row }: { row: PrestationInitialRecord }) {
  return (
    <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-emerald-900">Détail annuel de la prestation — année de démarrage et exercices suivants</p>
        <p className="text-[10px] text-slate-500">Montants en MDH · CE engagé sans ordonnancement</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-emerald-200 text-left text-[9px] uppercase tracking-wide text-slate-500">
              <th className="px-2 py-2">Exercice</th>
              <th className="px-2 py-2 text-right">ENG CP reports</th>
              <th className="px-2 py-2 text-right">ENG CP nouveaux</th>
              <th className="px-2 py-2 text-right">ENG CE</th>
              <th className="px-2 py-2 text-right">ORD reports</th>
              <th className="px-2 py-2 text-right">ORD nouveaux</th>
              <th className="px-2 py-2 text-right">ORD total</th>
            </tr>
          </thead>
          <tbody>
            {row.detailsAnnuels.map((item) => (
              <tr key={item.year} className="border-b border-emerald-100 last:border-0">
                <td className="px-2 py-1.5 font-bold text-slate-700">{item.year}</td>
                <td className="tnum px-2 py-1.5 text-right">{fmtMDH(item.engReports)}</td>
                <td className="tnum px-2 py-1.5 text-right font-semibold text-emerald-800">{fmtMDH(item.engNouveaux)}</td>
                <td className="tnum px-2 py-1.5 text-right">{fmtMDH(item.engCE)}</td>
                <td className="tnum px-2 py-1.5 text-right">{fmtMDH(item.ordReports)}</td>
                <td className="tnum px-2 py-1.5 text-right">{fmtMDH(item.ordNouveaux)}</td>
                <td className="tnum px-2 py-1.5 text-right font-semibold text-sky-800">{fmtMDH(item.ordTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PrestationInitialAnalysis({ datasets, years }: Props) {
  const analysis = useMemo(() => buildPrestationInitialAnalysis(datasets, years), [datasets, years]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [programmeFilter, setProgrammeFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [onlyFuture, setOnlyFuture] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("initial");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const programmes = useMemo(
    () => [...new Set(analysis.rows.map((row) => row.programme).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    [analysis.rows]
  );
  const entities = useMemo(
    () => [...new Set(analysis.rows.map((row) => row.entite).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    [analysis.rows]
  );

  const shownRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("fr");
    const filtered = analysis.rows.filter((row) => {
      if (yearFilter && row.anneeDemarrage !== yearFilter) return false;
      if (programmeFilter && row.programme !== programmeFilter) return false;
      if (entityFilter && row.entite !== entityFilter) return false;
      if (onlyFuture && row.engagementCPFuturSansReports <= 0) return false;
      if (q) {
        const haystack = [
          row.programme, row.projet, row.rubrique, row.numEngagement,
          row.designation, row.prestataire, row.entite, row.anneeDemarrage,
        ].join(" ").toLocaleLowerCase("fr");
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    switch (sortMode) {
      case "future":
        return filtered.sort((a, b) => b.engagementCPFuturSansReports - a.engagementCPFuturSansReports);
      case "ord":
        return filtered.sort((a, b) => b.ordonnancementsCumules - a.ordonnancementsCumules);
      case "year":
        return filtered.sort((a, b) => a.anneeDemarrage.localeCompare(b.anneeDemarrage) || b.engagementInitialTotal - a.engagementInitialTotal);
      default:
        return filtered.sort((a, b) => b.engagementInitialTotal - a.engagementInitialTotal);
    }
  }, [analysis.rows, search, yearFilter, programmeFilter, entityFilter, onlyFuture, sortMode]);

  const totals = useMemo(() => {
    const initialCP = sumRows(shownRows, "engagementCPInitial");
    const initialCE = sumRows(shownRows, "engagementCEInitial");
    const initialTotal = initialCP + initialCE;
    const futureCP = sumRows(shownRows, "engagementCPFuturSansReports");
    const futureCE = sumRows(shownRows, "engagementCEFuturInfo");
    const ord = sumRows(shownRows, "ordonnancementsCumules");
    return {
      count: shownRows.length,
      initialCP,
      initialCE,
      initialTotal,
      futureCP,
      futureCE,
      ord,
      futureRate: safeDiv(futureCP, initialTotal),
      ordRate: safeDiv(ord, initialTotal),
    };
  }, [shownRows]);

  const chartRows = useMemo(
    () => [...shownRows]
      .sort((a, b) => b.engagementInitialTotal - a.engagementInitialTotal)
      .slice(0, 8)
      .map((row) => ({
        label: row.numEngagement.length > 15 ? `${row.numEngagement.slice(0, 14)}…` : row.numEngagement,
        designation: row.designation,
        initial: row.engagementInitialTotal / 1_000_000,
        future: row.engagementCPFuturSansReports / 1_000_000,
        ord: row.ordonnancementsCumules / 1_000_000,
      })),
    [shownRows]
  );

  const quality = analysis.quality;

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-4xl">
            <h2 className="text-[14px] font-bold text-slate-900">Analyse de l'engagement initial et des engagements futurs par prestation</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Pour chaque prestation, comparaison du montant engagé à son démarrage (ENG CP + ENG CE) avec les ENG CP nouveaux des exercices suivants, sans reports, et avec les ordonnancements cumulés.
            </p>
          </div>
          <span className="rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
            {years[0] ?? ""}–{years[years.length - 1] ?? ""} · MDH · taux arrondis
          </span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Prestations analysées" value={fmtInt(totals.count)} note="Après rapprochement des identifiants" tone="slate" />
        <Kpi label="ENG initial CP + CE" value={`${fmtMDH(totals.initialTotal)} MDH`} note="Année de démarrage" tone="emerald" />
        <Kpi label="ENG CP futurs sans reports" value={`${fmtMDH(totals.futureCP)} MDH`} note="Exercices postérieurs" tone="sky" />
        <Kpi label="Taux ENG futurs / initial" value={fmtPct(totals.futureRate)} note="Futurs CP nouveaux ÷ initial CP + CE" tone="amber" />
        <Kpi label="Ordonnancements cumulés" value={`${fmtMDH(totals.ord)} MDH`} note="Reports + nouveaux, depuis le démarrage" tone="slate" />
        <Kpi label="Taux ORD / initial" value={fmtPct(totals.ordRate)} note="ORD cumulés ÷ initial CP + CE" tone="emerald" />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher prestation, engagement, projet, prestataire…"
              className="h-8 w-full rounded-lg border border-slate-300 px-3 text-[11px] outline-none focus:border-emerald-500"
            />
          </div>
          <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-[11px]">
            <option value="">Toutes les années de démarrage</option>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <select value={programmeFilter} onChange={(event) => setProgrammeFilter(event.target.value)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-[11px]">
            <option value="">Tous les programmes</option>
            {programmes.map((programme) => <option key={programme} value={programme}>{programme}</option>)}
          </select>
          <select value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-[11px]">
            <option value="">Toutes les entités</option>
            {entities.map((entity) => <option key={entity} value={entity}>{entity}</option>)}
          </select>
          <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-[11px]">
            <option value="initial">Tri : montant initial</option>
            <option value="future">Tri : engagements futurs</option>
            <option value="ord">Tri : ordonnancements</option>
            <option value="year">Tri : année de démarrage</option>
          </select>
          <label className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2 text-[10.5px] text-slate-600">
            <input type="checkbox" checked={onlyFuture} onChange={(event) => setOnlyFuture(event.target.checked)} />
            Avec ENG futurs
          </label>
        </div>
        <p className="text-[10px] text-slate-500">
          {fmtInt(shownRows.length)} prestation(s) affichée(s) sur {fmtInt(analysis.rows.length)} analysée(s). Cliquez sur une prestation pour afficher son détail annuel.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-slate-800">Comparaison des principales prestations</h3>
            <p className="text-[10px] text-slate-500">Les huit prestations les plus importantes selon leur engagement initial · MDH</p>
          </div>
        </div>
        <div className="h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartRows} margin={{ top: 8, right: 12, left: 4, bottom: 38 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" angle={-22} textAnchor="end" interval={0} height={54} tick={{ fontSize: 9, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 9, fill: "#94a3b8" }} tickFormatter={(value: number) => `${value.toFixed(0)}`} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="initial" name="ENG initial CP + CE" fill="#059669" radius={[3, 3, 0, 0]} />
              <Bar dataKey="future" name="ENG CP futurs sans reports" fill="#0284c7" radius={[3, 3, 0, 0]} />
              <Bar dataKey="ord" name="ORD cumulés" fill="#d97706" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {quality.numerosEngagementManquants + quality.anneesDemarrageManquantes + quality.demarragesHorsPeriode + quality.anneeInitialeAbsente + quality.lignesAnneeDemarrageAmbigue + quality.montantsInitiauxNuls + quality.prestationsAvecReportsAuDemarrage > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-amber-700">⚠</span>
            <div className="min-w-0">
              <h3 className="text-[11px] font-bold text-amber-900">Contrôle de qualité du rapprochement</h3>
              <p className="mt-1 text-[10.5px] leading-relaxed text-amber-900/80">
                Certaines prestations ne sont pas intégrées au calcul : {quality.numerosEngagementManquants} ligne(s) sans numéro d'engagement ; {quality.anneesDemarrageManquantes} groupe(s) sans année de démarrage ; {quality.demarragesHorsPeriode} prestation(s) démarrées hors période ; {quality.anneeInitialeAbsente} prestation(s) sans ligne dans l'exercice de démarrage ; {quality.lignesAnneeDemarrageAmbigue} ligne(s) sans année non rapprochées car le numéro d'engagement est réutilisé pour plusieurs années de démarrage.
              </p>
              {quality.prestationsAvecReportsAuDemarrage > 0 && (
                <p className="mt-1 text-[10px] text-amber-900/80">
                  {quality.prestationsAvecReportsAuDemarrage} prestation(s) présentent des engagements sur reports dès l'année de démarrage : vérifier leur caractère initial.
                </p>
              )}
              {quality.montantsInitiauxNuls > 0 && (
                <p className="mt-1 text-[10px] text-amber-900/80">
                  {quality.montantsInitiauxNuls} prestation(s) ont un montant initial nul ; leurs taux ne sont pas calculables.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-3">
          <h3 className="text-[13px] font-semibold text-slate-800">Tableau détaillé — engagement initial, engagements futurs et ordonnancements</h3>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Identification : programme + projet + rubrique + N° d'engagement + année de démarrage. Montants en MDH ; pourcentages arrondis sans décimales.
          </p>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[3400px] border-collapse text-[10px] leading-tight">
            <thead>
              <tr className="bg-slate-100 text-[9px] uppercase tracking-wide text-slate-600">
                <th rowSpan={2} className="sticky left-0 z-20 min-w-[310px] border-b border-r border-slate-200 bg-slate-100 px-2.5 py-2 text-left">Identification de la prestation</th>
                <th rowSpan={2} className="border-b border-r border-slate-200 px-2 py-2 text-center">Année</th>
                <th colSpan={3} className="border-b border-r border-slate-200 bg-emerald-50 px-2 py-2 text-center text-emerald-800">Engagement initial</th>
                <th colSpan={3} className="border-b border-r border-slate-200 bg-sky-50 px-2 py-2 text-center text-sky-800">Exercices futurs</th>
                <th colSpan={years.length * 4} className="border-b border-r border-slate-200 bg-teal-50 px-2 py-2 text-center text-teal-800">Engagements annuels par exercice</th>
                <th colSpan={years.length} className="border-b border-slate-200 bg-violet-50 px-2 py-2 text-center text-violet-800">Ordonnancements par année</th>
                <th colSpan={2} className="border-b border-slate-200 bg-amber-50 px-2 py-2 text-center text-amber-800">Ordonnancements cumulés</th>
              </tr>
              <tr className="bg-slate-50 text-[9px] font-semibold text-slate-600">
                <th className="border-b border-slate-200 px-2 py-2 text-right">ENG CP</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right">ENG CE</th>
                <th className="border-b border-r border-slate-200 bg-emerald-50/70 px-2 py-2 text-right">TOTAL CP + CE</th>
                <th className="border-b border-slate-200 bg-sky-50/60 px-2 py-2 text-right">ENG CP nouveaux<br/>sans reports</th>
                <th className="border-b border-slate-200 bg-sky-50/60 px-2 py-2 text-right">Taux / initial</th>
                <th className="border-b border-r border-slate-200 bg-sky-50/60 px-2 py-2 text-right">ENG CE futurs<br/><span className="font-normal">info séparée</span></th>
                {years.flatMap((year) => ([
                  <th key={`${year}-eng-reports`} className="min-w-[88px] border-b border-slate-200 bg-teal-50/60 px-2 py-2 text-right">ENG CP reports {year}</th>,
                  <th key={`${year}-eng-new`} className="min-w-[88px] border-b border-slate-200 bg-teal-50/60 px-2 py-2 text-right">ENG CP nouveaux {year}</th>,
                  <th key={`${year}-eng-total`} className="min-w-[88px] border-b border-slate-200 bg-teal-50/60 px-2 py-2 text-right font-bold">TOTAL CP {year}</th>,
                  <th key={`${year}-eng-ce`} className="min-w-[88px] border-b border-slate-200 bg-teal-50/60 px-2 py-2 text-right">ENG CE {year}</th>,
                ]))}
                {years.map((year) => (
                  <th key={year} className="min-w-[88px] border-b border-slate-200 bg-violet-50/60 px-2 py-2 text-right">
                    ORD {year}
                  </th>
                ))}
                <th className="border-b border-slate-200 bg-amber-50/60 px-2 py-2 text-right">ORD cumulés</th>
                <th className="border-b border-slate-200 bg-amber-50/60 px-2 py-2 text-right">Taux / initial</th>
              </tr>
            </thead>
            <tbody>
              {shownRows.map((row) => {
                const expanded = expandedId === row.id;
                return (
                  <Fragment key={row.id}>
                    <tr
                      onClick={() => setExpandedId(expanded ? null : row.id)}
                      className={`cursor-pointer border-b border-slate-100 transition hover:bg-emerald-50/50 ${expanded ? "bg-emerald-50/50" : ""}`}
                    >
                      <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-2.5 py-2.5 hover:bg-emerald-50/50">
                        <div className="flex items-start gap-1.5">
                          <span className="mt-0.5 text-[10px] text-emerald-700">{expanded ? "▼" : "▶"}</span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800">{row.numEngagement}</p>
                            <p className="mt-0.5 line-clamp-2 max-w-[430px] text-[10px] leading-snug text-slate-700" title={row.designation}>{row.designation || "Désignation non renseignée"}</p>
                            <p className="mt-1 truncate text-[9px] text-slate-400" title={`${row.programme} · ${row.projet} · ${row.rubrique}`}>
                              P{row.programme} · {row.projet} · Rub. {row.rubrique}
                            </p>
                            {(row.prestataire || row.entite) && (
                              <p className="mt-0.5 truncate text-[9px] text-slate-400">{[row.prestataire, row.entite].filter(Boolean).join(" · ")}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="tnum border-r border-slate-100 px-2 py-2.5 text-center font-semibold text-slate-700">{row.anneeDemarrage}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(row.engagementCPInitial)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(row.engagementCEInitial)}</td>
                      <td className="tnum border-r border-slate-100 bg-emerald-50/40 px-2 py-2.5 text-right font-bold text-emerald-900">{fmtMDH(row.engagementInitialTotal)}</td>
                      <td className="tnum bg-sky-50/30 px-2 py-2.5 text-right font-semibold text-sky-900">{fmtMDH(row.engagementCPFuturSansReports)}</td>
                      <td className="px-2 py-2.5 text-right"><Rate value={row.tauxEngagementFutur} /></td>
                      <td className="tnum border-r border-slate-100 bg-sky-50/30 px-2 py-2.5 text-right text-slate-600">{fmtMDH(row.engagementCEFuturInfo)}</td>
                      {years.flatMap((year) => {
                        const annual = row.detailsAnnuels.find((item) => item.year === year);
                        const cpTotal = annual ? annual.engReports + annual.engNouveaux : null;
                        return [
                          <td key={`${year}-eng-reports`} className="tnum bg-teal-50/25 px-2 py-2.5 text-right text-slate-700">{annual ? fmtMDH(annual.engReports) : "—"}</td>,
                          <td key={`${year}-eng-new`} className="tnum bg-teal-50/25 px-2 py-2.5 text-right text-slate-700">{annual ? fmtMDH(annual.engNouveaux) : "—"}</td>,
                          <td key={`${year}-eng-total`} className="tnum bg-teal-50/50 px-2 py-2.5 text-right font-bold text-teal-900">{cpTotal === null ? "—" : fmtMDH(cpTotal)}</td>,
                          <td key={`${year}-eng-ce`} className="tnum border-r border-slate-100 bg-teal-50/25 px-2 py-2.5 text-right text-slate-700">{annual ? fmtMDH(annual.engCE) : "—"}</td>,
                        ];
                      })}
                      {years.map((year) => {
                        const annual = row.detailsAnnuels.find((item) => item.year === year);
                        return (
                          <td key={year} className="tnum bg-violet-50/30 px-2 py-2.5 text-right text-violet-900">
                            {annual ? fmtMDH(annual.ordTotal) : "—"}
                          </td>
                        );
                      })}
                      <td className="tnum bg-amber-50/30 px-2 py-2.5 text-right font-semibold text-amber-900">{fmtMDH(row.ordonnancementsCumules)}</td>
                      <td className="px-2 py-2.5 text-right"><Rate value={row.tauxOrdonnancement} /></td>
                    </tr>
                    {expanded && (
                      <tr className="border-b border-emerald-100 bg-white">
                        <td colSpan={10 + years.length * 5} className="px-3 py-2.5">
                          <AnnualDetails row={row} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {shownRows.length > 0 && (
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-800">
                  <td className="sticky left-0 z-10 bg-slate-100 px-2.5 py-2.5">TOTAL DES PRESTATIONS FILTRÉES</td>
                  <td className="px-2 py-2.5 text-center">—</td>
                  <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.initialCP)}</td>
                  <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.initialCE)}</td>
                  <td className="tnum bg-emerald-50 px-2 py-2.5 text-right">{fmtMDH(totals.initialTotal)}</td>
                  <td className="tnum bg-sky-50 px-2 py-2.5 text-right">{fmtMDH(totals.futureCP)}</td>
                  <td className="px-2 py-2.5 text-right"><Rate value={totals.futureRate} /></td>
                  <td className="tnum bg-sky-50 px-2 py-2.5 text-right">{fmtMDH(totals.futureCE)}</td>
                  {years.flatMap((year) => {
                    const annualTotals = shownRows.reduce((total, row) => {
                      const annual = row.detailsAnnuels.find((item) => item.year === year);
                      return {
                        reports: total.reports + (annual?.engReports ?? 0),
                        nouveaux: total.nouveaux + (annual?.engNouveaux ?? 0),
                        ce: total.ce + (annual?.engCE ?? 0),
                      };
                    }, { reports: 0, nouveaux: 0, ce: 0 });
                    return [
                      <td key={`${year}-eng-reports-total`} className="tnum bg-teal-50 px-2 py-2.5 text-right">{fmtMDH(annualTotals.reports)}</td>,
                      <td key={`${year}-eng-new-total`} className="tnum bg-teal-50 px-2 py-2.5 text-right">{fmtMDH(annualTotals.nouveaux)}</td>,
                      <td key={`${year}-eng-total-total`} className="tnum bg-teal-100 px-2 py-2.5 text-right font-bold text-teal-900">{fmtMDH(annualTotals.reports + annualTotals.nouveaux)}</td>,
                      <td key={`${year}-eng-ce-total`} className="tnum border-r border-slate-200 bg-teal-50 px-2 py-2.5 text-right">{fmtMDH(annualTotals.ce)}</td>,
                    ];
                  })}
                  {years.map((year) => {
                    const annualOrd = shownRows.reduce((total, row) => {
                      const annual = row.detailsAnnuels.find((item) => item.year === year);
                      return total + (annual?.ordTotal ?? 0);
                    }, 0);
                    return (
                      <td key={year} className="tnum bg-violet-50 px-2 py-2.5 text-right text-violet-900">
                        {fmtMDH(annualOrd)}
                      </td>
                    );
                  })}
                  <td className="tnum bg-amber-50 px-2 py-2.5 text-right">{fmtMDH(totals.ord)}</td>
                  <td className="px-2 py-2.5 text-right"><Rate value={totals.ordRate} /></td>
                </tr>
              )}
              {!shownRows.length && (
                <tr><td colSpan={10 + years.length * 5} className="px-4 py-10 text-center text-[11px] text-slate-400">Aucune prestation ne correspond aux filtres sélectionnés.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-3.5 py-2.5 text-[10px] leading-relaxed text-slate-500">
          <strong>Règles de calcul :</strong> montant initial = ENG CP total de l'année de démarrage + ENG CE engagé cette même année. ENG CP futurs = somme des ENG nouveaux des années postérieures, donc hors reports. Les CE engagés après le démarrage sont présentés séparément à titre d'information et ne sont pas ajoutés aux CP futurs, afin d'éviter un double comptage lorsqu'ils se matérialisent ensuite en CP. ORD cumulés = somme des ordonnancements totaux (reports + nouveaux) depuis l'année de démarrage. Les taux sont calculés sur les totaux, sans moyenne des taux individuels.
        </div>
      </section>
    </div>
  );
}
