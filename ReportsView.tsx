"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import type { EngagementRow, Datasets } from "@/lib/types";
import { flattenDatasets, reportsByYear, reportsByDimension } from "@/lib/stats";
import { fmtMDH, fmtInt, fmtPct, safeDiv } from "@/lib/format";

/* Dimensions disponibles pour l'analyse des crédits reportés */
const BREAKDOWN_DIMS: { id: string; label: string }[] = [
  { id: "programme", label: "Programme" },
  { id: "projets", label: "Projet" },
  { id: "rubrique", label: "Rubrique" },
  { id: "entite", label: "Entité" },
  { id: "prestataire", label: "Prestataire" },
];

const BREAKDOWN_KEY: Record<string, (r: EngagementRow) => string> = {
  programme: (r) => r.programme,
  projets: (r) => r.projets,
  rubrique: (r) => r.rubrique,
  entite: (r) => r.entite,
  prestataire: (r) => r.prestataire,
};

type BreakSort = "cp" | "eng" | "ord" | "alpha";

const BREAK_SORTS: { id: BreakSort; label: string }[] = [
  { id: "cp", label: "Crédits de reports" },
  { id: "eng", label: "Engagements sur reports" },
  { id: "ord", label: "Ordonnancements sur reports" },
  { id: "alpha", label: "Ordre alphabétique" },
];

function axisFmtMDH(v: number): string {
  const value = v / 1_000_000;
  if (Math.abs(value) >= 1) return `${Math.round(value)} M`;
  return `${value.toFixed(2)} M`;
}

function ReportTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[12px] shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">Exercice {label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tnum flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
          <span>{p.name} :</span>
          <span className="ml-auto pl-3 font-semibold text-slate-900">{fmtMDH(p.value)} MDH</span>
        </p>
      ))}
    </div>
  );
}

function TauxBadge({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[11px] text-slate-400">—</span>;
  const tone =
    value >= 70
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : value >= 40
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-rose-50 text-rose-700 ring-rose-200";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${tone}`}>
      {fmtPct(value)}
    </span>
  );
}

interface ReportsViewProps {
  datasets: Datasets["years"];
  years: string[];
}

export default function ReportsView({ datasets, years }: ReportsViewProps) {
  const [breakDim, setBreakDim] = useState<string>("programme");
  const [breakSort, setBreakSort] = useState<BreakSort>("cp");
  const [breakSearch, setBreakSearch] = useState("");

  const flat = useMemo(() => flattenDatasets(datasets, years), [datasets, years]);
  const perYear = useMemo(() => reportsByYear(flat), [flat]);

  const totals = useMemo(
    () =>
      perYear.reduce(
        (a, y) => ({
          count: a.count + y.count,
          cpReports: a.cpReports + y.cpReports,
          engReports: a.engReports + y.engReports,
          ordReports: a.ordReports + y.ordReports,
        }),
        { count: 0, cpReports: 0, engReports: 0, ordReports: 0 }
      ),
    [perYear]
  );

  const chartData = useMemo(
    () =>
      perYear.map((y) => ({
        year: y.year,
        "Crédits de reports": y.cpReports,
        "Engagements sur reports": y.engReports,
        "Ordonnancements sur reports": y.ordReports,
      })),
    [perYear]
  );

  const breakLabel = BREAKDOWN_DIMS.find((d) => d.id === breakDim)?.label ?? "Programme";
  const breakGroups = useMemo(
    () => reportsByDimension(flat, BREAKDOWN_KEY[breakDim] ?? ((r) => r.programme)),
    [flat, breakDim]
  );

  const shownBreak = useMemo(() => {
    const q = breakSearch.trim().toLowerCase();
    const arr = q ? breakGroups.filter((g) => g.key.toLowerCase().includes(q)) : [...breakGroups];
    switch (breakSort) {
      case "eng":
        return arr.sort((a, b) => b.engReports - a.engReports);
      case "ord":
        return arr.sort((a, b) => b.ordReports - a.ordReports);
      case "alpha":
        return arr.sort((a, b) => a.key.localeCompare(b.key, "fr"));
      default:
        return arr.sort((a, b) => b.cpReports - a.cpReports);
    }
  }, [breakGroups, breakSearch, breakSort]);

  const breakdownTotals = useMemo(
    () =>
      shownBreak.reduce(
        (a, g) => ({
          count: a.count + g.count,
          cpReports: a.cpReports + g.cpReports,
          engReports: a.engReports + g.engReports,
          ordReports: a.ordReports + g.ordReports,
        }),
        { count: 0, cpReports: 0, engReports: 0, ordReports: 0 }
      ),
    [shownBreak]
  );

  return (
    <div className="space-y-3">
      {/* Indicateurs cumulés : uniquement les crédits reportés */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          {
            label: "Crédits de reports",
            value: `${fmtMDH(totals.cpReports)} MDH`,
            detail: "CP reportés",
            tone: "border-amber-200 bg-amber-50/60",
            valueTone: "text-amber-800",
          },
          {
            label: "Engagements sur reports",
            value: `${fmtMDH(totals.engReports)} MDH`,
            detail: "Montant engagé sur les CP reportés",
            tone: "border-emerald-200 bg-emerald-50/60",
            valueTone: "text-emerald-800",
          },
          {
            label: "Taux d'engagement",
            value: fmtPct(safeDiv(totals.engReports, totals.cpReports)),
            detail: "Engagements reports / CP reports",
            tone: "border-slate-200 bg-white",
            valueTone: "text-slate-900",
          },
          {
            label: "Ordonnancements sur reports",
            value: `${fmtMDH(totals.ordReports)} MDH`,
            detail: "Montant ordonnancé sur les CP reportés",
            tone: "border-sky-200 bg-sky-50/60",
            valueTone: "text-sky-800",
          },
          {
            label: "Taux d'ordonnancement",
            value: fmtPct(safeDiv(totals.ordReports, totals.cpReports)),
            detail: "Ordonnancements reports / CP reports",
            tone: "border-slate-200 bg-white",
            valueTone: "text-slate-900",
          },
        ].map((card) => (
          <div key={card.label} className={`rounded-xl border p-3.5 shadow-sm ${card.tone}`}>
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
            <p className={`tnum mt-1 text-[17px] font-bold ${card.valueTone}`}>{card.value}</p>
            <p className="mt-1 text-[10px] text-slate-400">{card.detail}</p>
          </div>
        ))}
      </div>

      {/* Évolution annuelle des trois indicateurs sur reports */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-slate-800">
            Évolution des crédits et de leur exécution sur reports
          </h2>
          <span className="text-[11px] text-slate-400">Montants en MDH</span>
        </div>
        <div style={{ height: 290 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} />
              <YAxis tickFormatter={axisFmtMDH} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={48} />
              <Tooltip content={<ReportTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
              <Bar dataKey="Crédits de reports" fill="#d97706" maxBarSize={34} radius={[3, 3, 0, 0]} />
              <Bar dataKey="Engagements sur reports" fill="#059669" maxBarSize={34} radius={[3, 3, 0, 0]} />
              <Bar dataKey="Ordonnancements sur reports" fill="#0284c7" maxBarSize={34} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tableau annuel des seuls crédits reportés */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <h2 className="text-[13px] font-semibold text-slate-800">
            Analyse annuelle des crédits de reports
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            CP reports, engagements et ordonnancements sur reports — montants en MDH, taux arrondis sans décimales.
          </p>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[11px] leading-tight">
            <thead className="bg-slate-50/95">
              <tr className="border-b border-slate-200">
                {["Exercice", "Crédits de reports", "Engagements sur reports", "Taux ENG", "Ordonnancements sur reports", "Taux ORD"].map((h, i) => (
                  <th key={h} className={`whitespace-normal px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ${i === 0 ? "text-left" : "text-right"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {perYear.map((y) => (
                <tr key={y.year} className="border-b border-slate-100 hover:bg-slate-50/70">
                  <td className="px-3 py-2 font-bold text-slate-800">{y.year}</td>
                  <td className="tnum px-3 py-2 text-right font-semibold text-amber-700">{fmtMDH(y.cpReports)}</td>
                  <td className="tnum px-3 py-2 text-right font-semibold text-emerald-700">{fmtMDH(y.engReports)}</td>
                  <td className="px-3 py-2 text-right"><TauxBadge value={safeDiv(y.engReports, y.cpReports)} /></td>
                  <td className="tnum px-3 py-2 text-right font-semibold text-sky-700">{fmtMDH(y.ordReports)}</td>
                  <td className="px-3 py-2 text-right"><TauxBadge value={safeDiv(y.ordReports, y.cpReports)} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50/95">
              <tr className="border-t-2 border-slate-200 font-bold">
                <td className="px-3 py-2.5 text-slate-800">Total période</td>
                <td className="tnum px-3 py-2.5 text-right text-amber-800">{fmtMDH(totals.cpReports)}</td>
                <td className="tnum px-3 py-2.5 text-right text-emerald-800">{fmtMDH(totals.engReports)}</td>
                <td className="px-3 py-2.5 text-right"><TauxBadge value={safeDiv(totals.engReports, totals.cpReports)} /></td>
                <td className="tnum px-3 py-2.5 text-right text-sky-800">{fmtMDH(totals.ordReports)}</td>
                <td className="px-3 py-2.5 text-right"><TauxBadge value={safeDiv(totals.ordReports, totals.cpReports)} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Ventilation par programme, projet, rubrique, entité ou prestataire */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-3.5 py-2.5">
          <div>
            <h2 className="text-[13px] font-semibold text-slate-800">Analyse des reports par dimension</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">Uniquement CP reports, engagements reports et ordonnancements reports — montants en MDH.</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {BREAKDOWN_DIMS.map((d) => (
              <button
                key={d.id}
                onClick={() => setBreakDim(d.id)}
                className={`h-7 rounded-lg px-2.5 text-[11px] font-medium ring-1 transition ${
                  breakDim === d.id
                    ? "bg-emerald-600 text-white ring-emerald-600 hover:bg-emerald-700"
                    : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input
              value={breakSearch}
              onChange={(e) => setBreakSearch(e.target.value)}
              placeholder={`Rechercher ${breakLabel.toLowerCase()}…`}
              className="h-7 w-44 rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-emerald-500"
            />
            <select
              value={breakSort}
              onChange={(e) => setBreakSort(e.target.value as BreakSort)}
              className="h-7 rounded-lg border border-slate-300 bg-white px-1.5 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              title="Ordre de tri des lignes"
            >
              {BREAK_SORTS.map((s) => (
                <option key={s.id} value={s.id}>Tri : {s.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-[10.5px] leading-tight">
            <thead className="bg-slate-50/95">
              <tr className="border-b border-slate-200">
                <th className="w-[28%] px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-500">{breakLabel}</th>
                <th className="px-2 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-amber-700">CP reports</th>
                <th className="px-2 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Engagements reports</th>
                <th className="px-2 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-slate-500">Taux ENG</th>
                <th className="px-2 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-sky-700">Ordonnancements reports</th>
                <th className="px-2 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wide text-slate-500">Taux ORD</th>
              </tr>
            </thead>
            <tbody>
              {shownBreak.map((g) => (
                <tr key={g.key} className="border-b border-slate-100 hover:bg-slate-50/70">
                  <td className="max-w-[320px] px-3 py-2">
                    <span className="block truncate font-medium text-slate-700" title={g.key}>{g.key}</span>
                  </td>
                  <td className="tnum px-2 py-2 text-right font-semibold text-amber-700">{fmtMDH(g.cpReports)}</td>
                  <td className="tnum px-2 py-2 text-right font-semibold text-emerald-700">{fmtMDH(g.engReports)}</td>
                  <td className="px-2 py-2 text-right"><TauxBadge value={safeDiv(g.engReports, g.cpReports)} /></td>
                  <td className="tnum px-2 py-2 text-right font-semibold text-sky-700">{fmtMDH(g.ordReports)}</td>
                  <td className="px-2 py-2 text-right"><TauxBadge value={safeDiv(g.ordReports, g.cpReports)} /></td>
                </tr>
              ))}
              {shownBreak.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-10 text-center text-[12px] text-slate-400">Aucun {breakLabel.toLowerCase()} ne correspond à la recherche.</td></tr>
              )}
            </tbody>
            <tfoot className="bg-slate-50/95">
              <tr className="border-t-2 border-slate-200 font-bold">
                <td className="px-3 py-2.5 text-slate-800">Total affiché</td>
                <td className="tnum px-2 py-2.5 text-right text-amber-800">{fmtMDH(breakdownTotals.cpReports)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtMDH(breakdownTotals.engReports)}</td>
                <td className="px-2 py-2.5 text-right"><TauxBadge value={safeDiv(breakdownTotals.engReports, breakdownTotals.cpReports)} /></td>
                <td className="tnum px-2 py-2.5 text-right text-sky-800">{fmtMDH(breakdownTotals.ordReports)}</td>
                <td className="px-2 py-2.5 text-right"><TauxBadge value={safeDiv(breakdownTotals.ordReports, breakdownTotals.cpReports)} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
