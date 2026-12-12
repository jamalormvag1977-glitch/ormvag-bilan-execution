"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { GroupStat } from "@/lib/stats";
import { fmtCompactMAD, fmtMAD, fmtPct } from "@/lib/format";

const PALETTE = ["#059669", "#0284c7", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#ea580c", "#4f46e5", "#0d9488"];

function axisFmt(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (a >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(Math.round(v));
}

function CompactTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string; payload?: { fullName?: string } }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[12px] shadow-lg backdrop-blur">
      <p className="mb-1 max-w-[240px] font-semibold text-slate-800">
        {payload[0]?.payload?.fullName || label}
      </p>
      {payload.map((p) => (
        <p key={p.name} className="tnum flex items-center gap-1.5 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name} : <span className="font-medium text-slate-900">{fmtMAD(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

interface ChartsSectionProps {
  byEntite: GroupStat[];
  byNature: GroupStat[];
  byProjet: GroupStat[];
}

export default function ChartsSection({ byEntite, byNature, byProjet }: ChartsSectionProps) {
  const entiteData = byEntite.slice(0, 10).map((g) => ({
    name: g.name,
    "Crédits de paiement": Math.round(g.cp),
    Engagements: Math.round(g.eng),
    Paiements: Math.round(g.pay),
  }));

  const natureData = byNature.map((g) => ({
    name: g.name,
    value: g.cp,
    count: g.count,
  }));

  const projetData = byProjet.slice(0, 8).map((g) => ({
    name: g.name.length > 33 ? g.name.slice(0, 33).trimEnd() + "…" : g.name,
    fullName: g.name,
    "Crédits de paiement": Math.round(g.cp),
    Engagements: Math.round(g.eng),
    Paiements: Math.round(g.pay),
  }));

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
      {/* Par entité */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-slate-800">Exécution par entité</h2>
          <span className="text-[11px] text-slate-400">montants en DH par entité gestionnaire</span>
        </div>
        <div style={{ height: 252 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={entiteData} margin={{ top: 14, right: 8, left: 0, bottom: 0 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} />
              <YAxis
                tickFormatter={axisFmt}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip content={<CompactTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
              <Bar dataKey="Crédits de paiement" fill="#94a3b8" radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="Engagements" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="Paiements" fill="#0284c7" radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Par nature */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-slate-800">Par nature</h2>
          <span className="text-[11px] text-slate-400">part des crédits</span>
        </div>
        <div style={{ height: 252 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={natureData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="44%"
                innerRadius={48}
                outerRadius={86}
                paddingAngle={2}
                minAngle={1.5}
                strokeWidth={0}
                isAnimationActive={false}
              >
                {natureData.map((_, i) => (
                  <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={((value: unknown, name: unknown, entry: unknown) => {
                  const count = (entry as { payload?: { count?: number } })?.payload?.count;
                  return [
                    fmtMAD(Number(value)) + (count ? ` (${count} engag.)` : ""),
                    String(name),
                  ] as [string, string];
                }) as never}
              />
              <Legend
                wrapperStyle={{ fontSize: 10.5 }}
                formatter={(value: string) => <span className="text-[10.5px] text-slate-600">{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Par projet */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-slate-800">Exécution par projet</h2>
          <span className="text-[11px] text-slate-400">classés par crédits de paiement</span>
        </div>
        <div style={{ height: Math.max(180, projetData.length * 44) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projetData} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={axisFmt}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={218}
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <Tooltip content={<CompactTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 2 }} />
              <Bar dataKey="Crédits de paiement" fill="#94a3b8" radius={[0, 3, 3, 0]} maxBarSize={13} isAnimationActive={false} />
              <Bar dataKey="Engagements" fill="#059669" radius={[0, 3, 3, 0]} maxBarSize={13} isAnimationActive={false} />
              <Bar dataKey="Paiements" fill="#0284c7" radius={[0, 3, 3, 0]} maxBarSize={13} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
