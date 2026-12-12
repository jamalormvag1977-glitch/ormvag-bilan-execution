"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import type { Datasets } from "@/lib/types";
import { aggregate } from "@/lib/stats";
import { fmtCompactMAD, fmtMAD, fmtMDH, fmtPct } from "@/lib/format";

interface SyntheseViewProps {
  datasets: Record<string, Datasets["years"][string]>;
  years: string[];
}

function axisFmtM(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (a >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(Math.round(v));
}

function TT({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[12px] shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">Exercice {label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tnum flex items-center gap-1.5 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name} :{" "}
          <span className="font-medium text-slate-900">
            {p.name.includes("Taux") ? fmtPct(p.value, 1) : fmtMAD(p.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

export default function SyntheseView({ datasets, years }: SyntheseViewProps) {
  const data = years.map((year) => {
    const a = aggregate(datasets[year] ?? []);
    return {
      year,
      "Crédits de paiement": Math.round(a.cp),
      Engagements: Math.round(a.eng),
      Ordonnancements: Math.round(a.ord),
      Paiements: Math.round(a.pay),
      "Taux de paiement": a.tauxPay ?? 0,
      count: a.count,
      prestataires: a.prestataires,
    };
  });

  const totalCp = data.reduce((s, d) => s + d["Crédits de paiement"], 0);
  const totalOrd = data.reduce((s, d) => s + d.Ordonnancements, 0);
  const totalPay = data.reduce((s, d) => s + d.Paiements, 0);
  const totalEng = data.reduce((s, d) => s + d.Engagements, 0);
  const totalRows = data.reduce((s, d) => s + d.count, 0);

  return (
    <div className="space-y-3">
      {/* Récapitulatif */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Crédits de paiement cumulés", value: fmtMDH(totalCp) },
          { label: "Engagements cumulés", value: fmtMDH(totalEng) },
          { label: "Paiements cumulés", value: fmtMDH(totalPay) },
          { label: "Engagements suivis", value: `${totalRows} lignes` },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="tnum mt-1 text-[17px] font-bold text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Graphique comparatif */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-slate-800">Évolution de l&apos;exécution par exercice</h2>
          <span className="text-[11px] text-slate-400">montants en DH · taux de paiement en %</span>
        </div>
        <div style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} />
              <YAxis
                yAxisId="m"
                tickFormatter={axisFmtM}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <YAxis
                yAxisId="t"
                orientation="right"
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                width={38}
              />
              <Tooltip content={<TT />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
              <Bar yAxisId="m" dataKey="Crédits de paiement" fill="#94a3b8" radius={[3, 3, 0, 0]} maxBarSize={30} />
              <Bar yAxisId="m" dataKey="Engagements" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={30} />
              <Bar yAxisId="m" dataKey="Paiements" fill="#0284c7" radius={[3, 3, 0, 0]} maxBarSize={30} />
              <Line
                yAxisId="t"
                type="monotone"
                dataKey="Taux de paiement"
                stroke="#d97706"
                strokeWidth={2.4}
                dot={{ r: 4, fill: "#d97706", strokeWidth: 0 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tableau comparatif */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <div><h2 className="text-[13px] font-semibold text-slate-800">Tableau comparatif par exercice</h2><p className="mt-0.5 text-[10px] text-slate-400">Montants en MDH · Taux en %.</p></div>
        </div>
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[10px] leading-tight">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                {[
                  "Exercice",
                  "Engagements suivis",
                  "Prestataires",
                  "Crédits de paiement (MDH)",
                  "Engagé (MDH)",
                  "Taux ENG",
                  "Ordonné (MDH)",
                  "Payé (MDH)",
                  "Taux P/CP",
                ].map((h, i) => (
                  <th
                    key={h}
                    className={`whitespace-normal break-words px-1.5 py-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500 ${i > 1 ? "text-right" : "text-left"}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.year} className="border-b border-slate-100 hover:bg-emerald-50/40">
                  <td className="px-3 py-2 font-bold text-slate-800">{d.year}</td>
                  <td className="tnum px-3 py-2 text-slate-600">{d.count}</td>
                  <td className="tnum px-3 py-2 text-slate-600">{d.prestataires}</td>
                  <td className="tnum px-3 py-2 text-right font-medium text-slate-800">{fmtMDH(d["Crédits de paiement"])}</td>
                  <td className="tnum px-3 py-2 text-right text-slate-600">{fmtMDH(d.Engagements)}</td>
                  <td className="tnum px-3 py-2 text-right text-slate-600">
                    {fmtPct(d["Crédits de paiement"] ? (d.Engagements / d["Crédits de paiement"]) * 100 : null, 1)}
                  </td>
                  <td className="tnum px-3 py-2 text-right text-slate-600">{fmtMDH(d.Ordonnancements)}</td>
                  <td className="tnum px-3 py-2 text-right font-medium text-slate-800">{fmtMDH(d.Paiements)}</td>
                  <td className="tnum px-3 py-2 text-right">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                        d["Taux de paiement"] >= 70
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : d["Taux de paiement"] >= 40
                            ? "bg-amber-50 text-amber-700 ring-amber-200"
                            : "bg-rose-50 text-rose-700 ring-rose-200"
                      }`}
                    >
                      {fmtPct(d["Taux de paiement"], 1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                <td className="px-3 py-2 text-slate-800">Total</td>
                <td className="tnum px-3 py-2 text-slate-600">{totalRows}</td>
                <td className="px-3 py-2" />
                <td className="tnum px-3 py-2 text-right text-slate-900">{fmtMDH(totalCp)}</td>
                <td className="tnum px-3 py-2 text-right text-slate-600">{fmtMDH(totalEng)}</td>
                <td className="tnum px-3 py-2 text-right text-slate-600">
                  {fmtPct(totalCp ? (totalEng / totalCp) * 100 : null, 1)}
                </td>
                <td className="tnum px-3 py-2 text-right text-slate-600">{fmtMDH(totalOrd)}</td>
                <td className="tnum px-3 py-2 text-right text-slate-900">{fmtMDH(totalPay)}</td>
                <td className="tnum px-3 py-2 text-right text-slate-600">
                  {fmtPct(totalCp ? (totalPay / totalCp) * 100 : null, 1)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
