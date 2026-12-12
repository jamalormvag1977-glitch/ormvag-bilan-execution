"use client";

import type { Aggregat } from "@/lib/stats";
import { fmtMAD, fmtInt, fmtPct } from "@/lib/format";

function TauxBadge({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="text-[11px] text-slate-400">—</span>;
  const tone =
    value >= 70
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : value >= 40
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-rose-50 text-rose-700 ring-rose-200";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${tone}`}>
      {label} {fmtPct(value, 1)}
    </span>
  );
}

interface KpiCardsProps {
  agg: Aggregat;
}

export default function KpiCards({ agg }: KpiCardsProps) {
  const cards = [
    {
      label: "Crédits de paiement",
      value: fmtMAD(agg.cp),
      sub: `${fmtInt(agg.count)} engagements · ${fmtInt(agg.prestataires)} prestataires`,
      icon: (
        <path d="M3 3v18h18" strokeLinecap="round" strokeLinejoin="round" />
      ),
      color: "bg-sky-100 text-sky-700",
    },
    {
      label: "Engagements",
      value: fmtMAD(agg.eng),
      sub: null,
      icon: <path d="M9 11l3 3 8-8" strokeLinecap="round" strokeLinejoin="round" />,
      color: "bg-emerald-100 text-emerald-700",
    },
    {
      label: "Ordonnancements",
      value: fmtMAD(agg.ord),
      sub: null,
      icon: <path d="M5 12h14" strokeLinecap="round" />,
      color: "bg-violet-100 text-violet-700",
    },
    {
      label: "Paiements",
      value: fmtMAD(agg.pay),
      sub: null,
      icon: (
        <path d="M12 19V5M5 12l7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
      ),
      color: "bg-amber-100 text-amber-700",
    },
    {
      label: "Crédits N+1 et ultérieurs",
      value: fmtMAD(agg.credOuverts),
      sub: "Engagements sur exercices futurs",
      icon: (
        <>
          <path d="M12 8v4l3 3" strokeLinecap="round" />
          <circle cx="12" cy="12" r="9" />
        </>
      ),
      color: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map((c, i) => (
        <div
          key={c.label}
          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              {c.label}
            </p>
            <span className={`flex h-6 w-6 items-center justify-center rounded-md ${c.color}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                {c.icon}
              </svg>
            </span>
          </div>
          <p className="tnum mt-1.5 text-[17px] font-bold leading-tight text-slate-900">
            {c.value}
          </p>
          <div className="mt-1.5 flex h-5 items-center">
            {i === 0 && c.sub && <span className="text-[11px] text-slate-400">{c.sub}</span>}
            {i === 1 && <TauxBadge value={agg.tauxEng} label="taux eng." />}
            {i === 2 && <TauxBadge value={agg.tauxOrd} label="taux ord." />}
            {i === 3 && <TauxBadge value={agg.tauxPay} label="taux P/CP" />}
            {i === 4 && c.sub && <span className="text-[11px] text-slate-400">{c.sub}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
