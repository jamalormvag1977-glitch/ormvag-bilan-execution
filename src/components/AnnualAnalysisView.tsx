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
import type { EngagementRow } from "@/lib/types";
import { aggregate } from "@/lib/stats";
import { fmtCompactMAD, fmtMDH, fmtInt, fmtMAD, fmtPct, safeDiv } from "@/lib/format";
import DataTable from "./DataTable";
import { canonicalProjectLabel, projectClassificationRank } from "@/lib/project-order";

type AnalysisKey = "programme" | "projet" | "rubrique" | "credits" | "entite" | "prestation" | "anneeDemarrage" | "reports" | "nouveaux";
type MeasureKey = "cp" | "eng" | "ord" | "pay";

interface AnalysisGroup {
  key: string;
  label: string;
  sublabel: string | null;
  count: number;
  cpReports: number;
  cpConsolides: number;
  cpNouveaux: number;
  cpCourant: number;
  cp: number; // Total CP
  ceConsolides: number;
  ceNouveaux: number;
  ceTotal: number;
  engReports: number;
  tauxEngReports: number | null;
  ordReports: number;
  tauxOrdReports: number | null;
  engNouveaux: number;
  tauxEngNouveaux: number | null;
  ordNouveaux: number;
  tauxOrdNouveaux: number | null;
  eng: number; // Engagement total
  tauxEngTotal: number | null;
  ord: number; // Ordonnancement total
  tauxOrdTotal: number | null;
  pay: number;
  tauxPay: number | null;
}

interface CreditLine {
  label: string;
  cp: number | null;
  ce: number | null;
  eng: number | null;
  ord: number | null;
  pay: number | null;
  part: number | null;
  tauxEng: number | null;
  tauxOrd: number | null;
  tauxPay: number | null;
}

const TABS: { id: AnalysisKey; label: string; hint: string }[] = [
  { id: "programme", label: "Par programme", hint: "Répartition des crédits et de l'exécution par programme." },
  { id: "projet", label: "Par projet", hint: "Classement des prestations selon l'ordre PEI, Réhabilitation, PNEEI, Aménagement foncier, Service de l'eau, Soutien, Actions d'appui et Parcours." },
  { id: "rubrique", label: "Par rubrique", hint: "Ventilation par code et intitulé de rubrique budgétaire." },
  { id: "credits", label: "Types de crédits", hint: "Détail des crédits de paiement et des crédits d'engagement." },
  { id: "entite", label: "Par entité", hint: "Répartition de l'exécution par entité gestionnaire." },
  { id: "prestation", label: "Par prestation", hint: "Toutes les prestations sont classées par catégorie de projet selon l'ordre demandé, avec les colonnes financières détaillées." },
  { id: "anneeDemarrage", label: "Par année de démarrage", hint: "Répartition des prestations de l'exercice sélectionné selon leur année réelle de démarrage, avec les crédits, engagements, ordonnancements et taux." },
  { id: "reports", label: "Analyse des reports", hint: "Analyse isolée des crédits reportés : montants, parts, crédits d'engagement consolidés, engagements, ordonnancements, paiements et taux." },
  { id: "nouveaux", label: "Analyse des nouveaux", hint: "Analyse isolée des crédits nouveaux : CP nouveaux, CP de référence pour les taux, CE nouveaux, engagements, ordonnancements, paiements et taux." },
];

const SERIES: { key: MeasureKey; label: string; color: string }[] = [
  { key: "cp", label: "Crédits de paiement", color: "#94a3b8" },
  { key: "eng", label: "Engagé", color: "#059669" },
  { key: "ord", label: "Ordonnancé", color: "#0284c7" },
  { key: "pay", label: "Payé", color: "#d97706" },
];

function groupRows(
  rows: EngagementRow[],
  keyFn: (r: EngagementRow) => string,
  subFn?: (r: EngagementRow) => string
): AnalysisGroup[] {
  const map = new Map<string, {
    count: number;
    cpReports: number; cpConsolides: number; cpNouveaux: number; cpCourant: number; cpTotal: number;
    ceConsolides: number; ceNouveaux: number; ceTotal: number;
    engReports: number; ordReports: number;
    engNouveaux: number; ordNouveaux: number;
    engTotal: number; ordTotal: number; payTotal: number;
    subCounts: Map<string, number>;
  }>();

  for (const row of rows) {
    const raw = (keyFn(row) || "").trim();
    const key = raw || "Non renseigné";
    let item = map.get(key);
    if (!item) {
      item = {
        count: 0,
        cpReports: 0, cpConsolides: 0, cpNouveaux: 0, cpCourant: 0, cpTotal: 0,
        ceConsolides: 0, ceNouveaux: 0, ceTotal: 0,
        engReports: 0, ordReports: 0,
        engNouveaux: 0, ordNouveaux: 0,
        engTotal: 0, ordTotal: 0, payTotal: 0,
        subCounts: new Map(),
      };
      map.set(key, item);
    }
    item.count += 1;
    item.cpReports += row.cpReports ?? 0;
    item.cpConsolides += row.cpConsolides ?? 0;
    item.cpNouveaux += row.cpNouveaux ?? 0;
    item.cpCourant += row.cp ?? 0;
    item.cpTotal += row.cpTotal ?? 0;
    item.ceConsolides += row.ceConsolides ?? 0;
    item.ceNouveaux += row.ceNouveaux ?? 0;
    item.ceTotal += row.ceTotal ?? 0;
    item.engReports += row.engReports ?? 0;
    item.ordReports += row.ordonReports ?? 0;
    item.engNouveaux += row.engNouveaux ?? 0;
    item.ordNouveaux += row.ordonNouveaux ?? 0;
    item.engTotal += row.engTotal ?? 0;
    item.ordTotal += row.ordonTotal ?? 0;
    item.payTotal += row.payTotal ?? 0;
    if (subFn) {
      const sub = (subFn(row) || "").trim();
      if (sub) item.subCounts.set(sub, (item.subCounts.get(sub) ?? 0) + 1);
    }
  }

  return [...map.entries()].map(([key, item]) => ({
    key,
    label: key,
    sublabel: [...item.subCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    count: item.count,
    cpReports: item.cpReports,
    cpConsolides: item.cpConsolides,
    cpNouveaux: item.cpNouveaux,
    cpCourant: item.cpCourant,
    cp: item.cpTotal,
    ceConsolides: item.ceConsolides,
    ceNouveaux: item.ceNouveaux,
    ceTotal: item.ceTotal,
    engReports: item.engReports,
    tauxEngReports: safeDiv(item.engReports, item.cpReports),
    ordReports: item.ordReports,
    tauxOrdReports: safeDiv(item.ordReports, item.cpReports),
    engNouveaux: item.engNouveaux,
    tauxEngNouveaux: safeDiv(item.engNouveaux, item.cpCourant),
    ordNouveaux: item.ordNouveaux,
    tauxOrdNouveaux: safeDiv(item.ordNouveaux, item.cpCourant),
    eng: item.engTotal,
    tauxEngTotal: safeDiv(item.engTotal, item.cpTotal),
    ord: item.ordTotal,
    tauxOrdTotal: safeDiv(item.ordTotal, item.cpTotal),
    pay: item.payTotal,
    tauxPay: safeDiv(item.payTotal, item.cpTotal),
  })).sort((a, b) => b.cp - a.cp);
}

function axisFmt(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(0)} M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)} k`;
  return String(Math.round(value));
}

function ChartTooltip({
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
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[11px] shadow-lg">
      <p className="mb-1 max-w-[260px] font-semibold text-slate-800">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="tnum flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
          <span>{entry.name}</span>
          <strong className="ml-auto text-slate-900">{fmtMAD(entry.value)}</strong>
        </p>
      ))}
    </div>
  );
}

function GroupAnalysis({ groups, dimension }: { groups: AnalysisGroup[]; dimension: "programme" | "projet" | "rubrique" | "entite" | "anneeDemarrage" }) {
  const chartGroups = dimension === "anneeDemarrage" ? groups : groups.slice(0, dimension === "rubrique" ? 12 : 10);
  const chartHeight = Math.max(210, chartGroups.length * 38 + 52);
  const totals = groups.reduce(
    (acc, group) => ({
      count: acc.count + group.count,
      cpReports: acc.cpReports + group.cpReports,
      cpConsolides: acc.cpConsolides + group.cpConsolides,
      cpNouveaux: acc.cpNouveaux + group.cpNouveaux,
      cpCourant: acc.cpCourant + group.cpCourant,
      cp: acc.cp + group.cp,
      ceConsolides: acc.ceConsolides + group.ceConsolides,
      ceNouveaux: acc.ceNouveaux + group.ceNouveaux,
      ceTotal: acc.ceTotal + group.ceTotal,
      engReports: acc.engReports + group.engReports,
      ordReports: acc.ordReports + group.ordReports,
      engNouveaux: acc.engNouveaux + group.engNouveaux,
      ordNouveaux: acc.ordNouveaux + group.ordNouveaux,
      eng: acc.eng + group.eng,
      ord: acc.ord + group.ord,
      pay: acc.pay + group.pay,
    }),
    {
      count: 0,
      cpReports: 0, cpConsolides: 0, cpNouveaux: 0, cpCourant: 0, cp: 0,
      ceConsolides: 0, ceNouveaux: 0, ceTotal: 0,
      engReports: 0, ordReports: 0, engNouveaux: 0, ordNouveaux: 0,
      eng: 0, ord: 0, pay: 0,
    }
  );

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-slate-800">Comparaison par {dimension === "projet" ? "projet" : dimension === "rubrique" ? "rubrique" : dimension === "entite" ? "entité" : dimension === "anneeDemarrage" ? "année de démarrage" : "programme"}</h3>
          <span className="text-[10.5px] text-slate-400">
            {dimension === "projet"
              ? "Classement demandé · montants en DH"
              : dimension === "anneeDemarrage"
                ? `Toutes les années de démarrage · ${chartGroups.length} groupes · montants en DH`
                : `Top ${chartGroups.length} par crédits de paiement · montants en DH`}
          </span>
        </div>
        <div style={{ height: chartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartGroups} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tickFormatter={axisFmt} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="label"
                width={dimension === "rubrique" ? 190 : 165}
                tick={{ fontSize: 10.5, fill: "#475569" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: string) => value.length > 27 ? `${value.slice(0, 26)}…` : value}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 10.5, paddingTop: 5 }} />
              {SERIES.map((series) => (
                <Bar key={series.key} dataKey={series.key} name={series.label} fill={series.color} radius={[0, 3, 3, 0]} maxBarSize={14} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <h3 className="text-[12.5px] font-semibold text-slate-800">Tableau de synthèse par {dimension === "projet" ? "projet" : dimension === "rubrique" ? "rubrique" : dimension === "entite" ? "entité" : dimension === "anneeDemarrage" ? "année de démarrage" : "programme"}</h3>
          <p className="mt-0.5 text-[10.5px] text-slate-400">Tous les groupes sont présentés, y compris ceux qui ne figurent pas dans le graphique Top · Montants en MDH · Taux en %.</p>
        </div>
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[8.5px] leading-tight">
            <colgroup>
              <col style={{ width: "13%" }} />
              {Array.from({ length: 20 }, (_, index) => <col key={index} style={{ width: "4.35%" }} />)}
            </colgroup>
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200 text-[8px] uppercase tracking-tight text-slate-500">
                <th className="w-[13%] whitespace-normal break-words px-1 py-1 text-left" rowSpan={2}>{dimension === "rubrique" ? "Rubrique / intitulé" : dimension === "programme" ? "Programme" : dimension === "projet" ? "Projet" : dimension === "anneeDemarrage" ? "Année de démarrage" : "Entité"}</th>
                <th className="px-1 py-1 text-center whitespace-normal break-words border-l border-slate-200" colSpan={5}>Crédits de paiement (MDH)</th>
                <th className="px-1 py-1 text-center whitespace-normal break-words border-l border-slate-200" colSpan={3}>Crédits d'engagement (MDH)</th>
                <th className="px-1 py-1 text-center whitespace-normal break-words border-l border-slate-200" colSpan={4}>Exécution – Reports (MDH)</th>
                <th className="px-1 py-1 text-center whitespace-normal break-words border-l border-slate-200" colSpan={4}>Exécution – Nouveaux (MDH)</th>
                <th className="px-1 py-1 text-center whitespace-normal break-words border-l border-slate-200" colSpan={4}>Exécution – Total (MDH)</th>
              </tr>
              <tr className="border-b border-slate-200 text-[8px] uppercase tracking-tight text-slate-500">
                <th className="px-1 py-1 text-right whitespace-normal break-words border-l border-slate-200">Reports</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">Consolidés</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">Nouveaux</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">CP</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">Total CP</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words border-l border-slate-200">CE CONS</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">CE NOUV</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TOTAL CE</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words border-l border-slate-200">ENGAG.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ENG</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">ORDON.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ORD</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words border-l border-slate-200">ENGAG.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ENG</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">ORDON.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ORD</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words border-l border-slate-200">ENGAG.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ENG</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">ORDON.</th>
                <th className="px-1 py-1 text-right whitespace-normal break-words">TAUX ORD</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.key} className="border-b border-slate-100 hover:bg-emerald-50/40">
                  <td className="whitespace-normal break-words px-1 py-1 align-top">
                    <div className="font-semibold text-slate-700" title={group.label}>{group.label}</div>
                    {group.sublabel && <div className="text-[8px] text-slate-400" title={group.sublabel}>{group.sublabel}</div>}
                  </td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words border-l border-slate-100">{fmtMDH(group.cpReports)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.cpConsolides)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.cpNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.cpCourant)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-semibold">{fmtMDH(group.cp)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words border-l border-slate-100">{fmtMDH(group.ceConsolides)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.ceNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-semibold">{fmtMDH(group.ceTotal)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words border-l border-slate-100">{fmtMDH(group.engReports)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxEngReports)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.ordReports)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxOrdReports)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words border-l border-slate-100">{fmtMDH(group.engNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxEngNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.ordNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxOrdNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words border-l border-slate-100">{fmtMDH(group.eng)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxEngTotal)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words">{fmtMDH(group.ord)}</td>
                  <td className="tnum px-1 py-1 text-right whitespace-normal break-words font-medium text-emerald-700">{fmtPct(group.tauxOrdTotal)}</td>
                </tr>
              ))}
              {!groups.length && <tr><td colSpan={21} className="px-3 py-8 text-center text-slate-400">Aucune donnée disponible.</td></tr>}
            </tbody>
            {groups.length > 0 && (
              <tfoot className="bg-emerald-50">
                <tr className="border-t-2 border-emerald-200 text-[8.5px] font-bold text-slate-900">
                  <td className="px-1 py-1">TOTAL GÉNÉRAL</td>
                  <td className="tnum px-1 py-1 text-right border-l border-emerald-100">{fmtMDH(totals.cpReports)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.cpConsolides)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.cpNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.cpCourant)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.cp)}</td>
                  <td className="tnum px-1 py-1 text-right border-l border-emerald-100">{fmtMDH(totals.ceConsolides)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.ceNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.ceTotal)}</td>
                  <td className="tnum px-1 py-1 text-right border-l border-emerald-100">{fmtMDH(totals.engReports)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.engReports, totals.cpReports))}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.ordReports)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.ordReports, totals.cpReports))}</td>
                  <td className="tnum px-1 py-1 text-right border-l border-emerald-100">{fmtMDH(totals.engNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.engNouveaux, totals.cpCourant))}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.ordNouveaux)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.ordNouveaux, totals.cpCourant))}</td>
                  <td className="tnum px-1 py-1 text-right border-l border-emerald-100">{fmtMDH(totals.eng)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.eng, totals.cp))}</td>
                  <td className="tnum px-1 py-1 text-right">{fmtMDH(totals.ord)}</td>
                  <td className="tnum px-1 py-1 text-right text-emerald-800">{fmtPct(safeDiv(totals.ord, totals.cp))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <p className="border-t border-slate-100 px-3.5 py-2 text-[10px] leading-relaxed text-slate-500">
          Les taux ENG et ORD sont calculés séparément pour chaque bloc : Reports / CP Reports, Nouveaux / CP et Total / Total CP. La ligne TOTAL GÉNÉRAL recalcule chaque taux à partir des montants cumulés, sans additionner ni moyenner les pourcentages.
        </p>
      </section>
    </div>
  );
}

function CreditBreakdown({ rows }: { rows: EngagementRow[] }) {
  const totals = useMemo(() => rows.reduce((acc, row) => {
    acc.cpReports += row.cpReports ?? 0;
    acc.cpConsolides += row.cpConsolides ?? 0;
    acc.cpNouveaux += row.cpNouveaux ?? 0;
    acc.cp += row.cp ?? 0;
    acc.cpTotal += row.cpTotal ?? 0;
    acc.ceConsolides += row.ceConsolides ?? 0;
    acc.ceNouveaux += row.ceNouveaux ?? 0;
    acc.ceTotal += row.ceTotal ?? 0;
    acc.engReports += row.engReports ?? 0;
    acc.engNouveaux += row.engNouveaux ?? 0;
    acc.ordReports += row.ordonReports ?? 0;
    acc.ordNouveaux += row.ordonNouveaux ?? 0;
    acc.payReports += row.payReports ?? 0;
    acc.payNouveaux += row.payNouveaux ?? 0;
    acc.engTotal += row.engTotal ?? 0;
    acc.ordTotal += row.ordonTotal ?? 0;
    acc.payTotal += row.payTotal ?? 0;
    acc.credOuverts += row.credOuverts ?? 0;
    acc.credEngages += row.credEngages ?? 0;
    return acc;
  }, {
    cpReports: 0, cpConsolides: 0, cpNouveaux: 0, cp: 0, cpTotal: 0,
    ceConsolides: 0, ceNouveaux: 0, ceTotal: 0,
    engReports: 0, engNouveaux: 0, ordReports: 0, ordNouveaux: 0,
    payReports: 0, payNouveaux: 0, engTotal: 0, ordTotal: 0, payTotal: 0,
    credOuverts: 0, credEngages: 0,
  }), [rows]);

  const cpLines: CreditLine[] = [
    {
      label: "Reports", cp: totals.cpReports, ce: null, eng: totals.engReports,
      ord: totals.ordReports, pay: totals.payReports,
      part: safeDiv(totals.cpReports, totals.cpTotal),
      tauxEng: safeDiv(totals.engReports, totals.cpReports),
      tauxOrd: safeDiv(totals.ordReports, totals.cpReports),
      tauxPay: safeDiv(totals.payReports, totals.cpReports),
    },
    {
      label: "Consolidés", cp: totals.cpConsolides, ce: null, eng: null, ord: null, pay: null,
      part: safeDiv(totals.cpConsolides, totals.cpTotal),
      tauxEng: null, tauxOrd: null, tauxPay: null,
    },
    {
      label: "Nouveaux", cp: totals.cpNouveaux, ce: null, eng: totals.engNouveaux,
      ord: totals.ordNouveaux, pay: totals.payNouveaux,
      part: safeDiv(totals.cpNouveaux, totals.cpTotal),
      tauxEng: safeDiv(totals.engNouveaux, totals.cpNouveaux),
      tauxOrd: safeDiv(totals.ordNouveaux, totals.cpNouveaux),
      tauxPay: safeDiv(totals.payNouveaux, totals.cpNouveaux),
    },
    {
      label: "CP (Consolidés + Nouveaux)", cp: totals.cp, ce: null,
      eng: null, ord: null, pay: null,
      part: safeDiv(totals.cp, totals.cpTotal),
      tauxEng: null, tauxOrd: null, tauxPay: null,
    },
  ];
  const ceLines: CreditLine[] = [
    {
      label: "Consolidés", cp: null, ce: totals.ceConsolides, eng: null, ord: null, pay: null,
      part: safeDiv(totals.ceConsolides, totals.ceTotal),
      tauxEng: null, tauxOrd: null, tauxPay: null,
    },
    {
      label: "Nouveaux", cp: null, ce: totals.ceNouveaux, eng: null, ord: null, pay: null,
      part: safeDiv(totals.ceNouveaux, totals.ceTotal),
      tauxEng: null, tauxOrd: null, tauxPay: null,
    },
    {
      label: "Crédits ouverts sur exercices ultérieurs (N+1)", cp: null, ce: totals.credOuverts,
      eng: totals.credEngages, ord: null, pay: null, part: null,
      tauxEng: safeDiv(totals.credEngages, totals.credOuverts), tauxOrd: null, tauxPay: null,
    },
  ];

  const cpChart = [
    { name: "Reports", montant: totals.cpReports },
    { name: "Consolidés", montant: totals.cpConsolides },
    { name: "Nouveaux", montant: totals.cpNouveaux },
  ];
  const ceChart = [
    { name: "Consolidés", montant: totals.ceConsolides },
    { name: "Nouveaux", montant: totals.ceNouveaux },
  ];

  const renderCreditTable = (title: string, lines: CreditLine[], kind: "cp" | "ce") => (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-3.5 py-2.5">
        <div><h3 className="text-[12.5px] font-semibold text-slate-800">{title}</h3><p className="mt-0.5 text-[10px] text-slate-400">Montants en MDH · Parts et taux en %.</p></div>
      </div>
      <div className="w-full">
        <table className="w-full table-fixed border-collapse text-[9px] leading-tight">
          <thead className="bg-slate-50 text-[8px] uppercase tracking-tight text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left">Type de crédit</th>
              <th className="px-2 py-2 text-right">{kind === "cp" ? "Montant CP" : "Montant CE"}</th>
              <th className="px-2 py-2 text-right">{kind === "cp" ? "Part du CP" : "Part du CE"}</th>
              {kind === "ce" && <>
                <th className="px-2 py-2 text-right">Engagé CE</th>
                <th className="px-2 py-2 text-right">Taux CE</th>
              </>}
              {kind === "cp" && <>
                <th className="px-2 py-2 text-right">Engagé</th>
                <th className="px-2 py-2 text-right">Taux ENG</th>
                <th className="px-2 py-2 text-right">Ordonnancé</th>
                <th className="px-2 py-2 text-right">Taux ORD</th>
                <th className="px-3 py-2 text-right">Payé</th>
                <th className="px-3 py-2 text-right">Taux PAY</th>
              </>}
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.label} className="border-b border-slate-100 hover:bg-emerald-50/40">
                <td className="px-3 py-2 text-slate-700">{line.label}</td>
                <td className="tnum px-2 py-2 text-right font-medium text-slate-800">{fmtMDH(kind === "cp" ? line.cp : line.ce)}</td>
                <td className="tnum px-2 py-2 text-right font-semibold text-emerald-700">{fmtPct(line.part)}</td>
                {kind === "ce" && <>
                  <td className="tnum px-2 py-2 text-right text-slate-600">{fmtMDH(line.eng)}</td>
                  <td className="tnum px-2 py-2 text-right font-semibold text-emerald-700">{fmtPct(line.tauxEng)}</td>
                </>}
                {kind === "cp" && <>
                  <td className="tnum px-2 py-2 text-right text-slate-600">{fmtMDH(line.eng)}</td>
                  <td className="tnum px-2 py-2 text-right text-slate-600">{fmtPct(line.tauxEng)}</td>
                  <td className="tnum px-2 py-2 text-right text-slate-600">{fmtMDH(line.ord)}</td>
                  <td className="tnum px-2 py-2 text-right text-slate-600">{fmtPct(line.tauxOrd)}</td>
                  <td className="tnum px-3 py-2 text-right text-slate-600">{fmtMDH(line.pay)}</td>
                  <td className="tnum px-3 py-2 text-right text-slate-600">{fmtPct(line.tauxPay)}</td>
                </>}
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-emerald-50">
            {kind === "cp" ? (
              <tr className="border-t-2 border-emerald-200 text-[11px] font-bold text-slate-900">
                <td className="px-3 py-2.5">TOTAL CRÉDITS DE PAIEMENT</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cpTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(totals.cpTotal > 0 ? 100 : null)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.engTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtPct(safeDiv(totals.engTotal, totals.cpTotal))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ordTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtPct(safeDiv(totals.ordTotal, totals.cpTotal))}</td>
                <td className="tnum px-3 py-2.5 text-right">{fmtMDH(totals.payTotal)}</td>
                <td className="tnum px-3 py-2.5 text-right">{fmtPct(safeDiv(totals.payTotal, totals.cpTotal))}</td>
              </tr>
            ) : (
              <tr className="border-t-2 border-emerald-200 text-[11px] font-bold text-slate-900">
                <td className="px-3 py-2.5">TOTAL CRÉDITS D'ENGAGEMENT</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ceTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(totals.ceTotal > 0 ? 100 : null)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.credEngages)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.credEngages, totals.ceTotal))}</td>
              </tr>
            )}
          </tfoot>
        </table>
      </div>
    </section>
  );

  const renderCreditChart = (title: string, data: { name: string; montant: number }[]) => (
    <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <h3 className="mb-2 text-[12.5px] font-semibold text-slate-800">{title}</h3>
      <div style={{ height: 170 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={axisFmt} tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={48} />
            <Tooltip formatter={(value) => fmtMAD(Number(value))} />
            <Bar dataKey="montant" name="Montant" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <h3 className="text-[12.5px] font-semibold text-slate-800">Synthèse globale — classement financier demandé</h3>
          <p className="mt-0.5 text-[10.5px] text-slate-400">Montants en MDH · Les taux de la ligne TOTAL sont recalculés sur les montants cumulés.</p>
        </div>
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[8.5px] leading-tight">
            <colgroup>
              {Array.from({ length: 20 }, (_, index) => <col key={index} style={{ width: "5%" }} />)}
            </colgroup>
            <thead className="bg-slate-50 text-[8px] uppercase tracking-tight text-slate-500">
              <tr className="border-b border-slate-200 bg-slate-100">
                <th className="px-2 py-1.5 text-center" colSpan={5}>Crédits de paiement (MDH)</th>
                <th className="border-l border-slate-200 px-2 py-1.5 text-center" colSpan={3}>Crédits d'engagement (MDH)</th>
                <th className="border-l border-slate-200 px-2 py-1.5 text-center" colSpan={4}>Exécution – Reports (MDH)</th>
                <th className="border-l border-slate-200 px-2 py-1.5 text-center" colSpan={4}>Exécution – Nouveaux (MDH)</th>
                <th className="border-l border-slate-200 px-2 py-1.5 text-center" colSpan={4}>Exécution – Total (MDH)</th>
              </tr>
              <tr className="border-b border-slate-200">
                <th className="px-2 py-2 text-right">Reports</th>
                <th className="px-2 py-2 text-right">Consolidés</th>
                <th className="px-2 py-2 text-right">Nouveaux</th>
                <th className="px-2 py-2 text-right">CP</th>
                <th className="px-2 py-2 text-right">Total CP</th>
                <th className="border-l border-slate-200 px-2 py-2 text-right">CE CONS</th>
                <th className="px-2 py-2 text-right">CE NOUV</th>
                <th className="px-2 py-2 text-right">TOTAL CE</th>
                <th className="border-l border-slate-200 px-2 py-2 text-right">ENGAG.</th>
                <th className="px-2 py-2 text-right">TAUX ENG</th>
                <th className="px-2 py-2 text-right">ORDON.</th>
                <th className="px-2 py-2 text-right">TAUX ORD</th>
                <th className="border-l border-slate-200 px-2 py-2 text-right">ENGAG.</th>
                <th className="px-2 py-2 text-right">TAUX ENG</th>
                <th className="px-2 py-2 text-right">ORDON.</th>
                <th className="px-2 py-2 text-right">TAUX ORD</th>
                <th className="border-l border-slate-200 px-2 py-2 text-right">ENGAG.</th>
                <th className="px-2 py-2 text-right">TAUX ENG</th>
                <th className="px-2 py-2 text-right">ORDON.</th>
                <th className="px-2 py-2 text-right">TAUX ORD</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t-2 border-emerald-200 bg-emerald-50 font-bold text-slate-900">
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cpReports)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cpConsolides)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cpNouveaux)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cp)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.cpTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ceConsolides)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ceNouveaux)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ceTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.engReports)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.engReports, totals.cpReports))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ordReports)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.ordReports, totals.cpReports))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.engNouveaux)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.engNouveaux, totals.cp))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ordNouveaux)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.ordNouveaux, totals.cp))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.engTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.engTotal, totals.cpTotal))}</td>
                <td className="tnum px-2 py-2.5 text-right">{fmtMDH(totals.ordTotal)}</td>
                <td className="tnum px-2 py-2.5 text-right text-emerald-800">{fmtPct(safeDiv(totals.ordTotal, totals.cpTotal))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {renderCreditChart("Composition des crédits de paiement", cpChart)}
        {renderCreditChart("Composition des crédits d'engagement", ceChart)}
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {renderCreditTable("Détail des crédits de paiement et de leur exécution", cpLines, "cp")}
        {renderCreditTable("Détail des crédits d'engagement", ceLines, "ce")}
      </div>
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">
        Les parts indiquent le poids de chaque catégorie dans le total des CP ou des CE. Les taux d'ordonnancement Reports et Nouveaux correspondent respectivement à l'ordonnancé Reports / CP Reports et à l'ordonnancé Nouveaux / CP Nouveaux. Le taux CE correspond aux crédits engagés / crédits d'engagement ouverts. Les taux ENG, ORD et PAY des CP sont calculés par rapport aux CP de la catégorie. Aucune exécution n'est reconstituée pour les crédits consolidés lorsque le classeur ne fournit pas cette ventilation.
      </p>
    </div>
  );
}


type OriginKind = "reports" | "nouveaux";
type OriginDimension = "programme" | "projet" | "rubrique" | "entite" | "prestation";

interface OriginGroup {
  key: string;
  label: string;
  count: number;
  cpBase: number;
  cpOrigin: number;
  cpConsolides: number;
  ceOrigin: number;
  eng: number;
  ord: number;
  pay: number;
  part: number | null;
  tauxEng: number | null;
  tauxOrd: number | null;
  tauxPay: number | null;
}

const ORIGIN_DIMENSIONS: { id: OriginDimension; label: string }[] = [
  { id: "programme", label: "Programme" },
  { id: "projet", label: "Projet" },
  { id: "rubrique", label: "Rubrique" },
  { id: "entite", label: "Entité" },
  { id: "prestation", label: "Prestation" },
];

function originDimensionLabel(row: EngagementRow, dimension: OriginDimension): string {
  if (dimension === "programme") return (row.programme || "").trim() || "Non renseigné";
  if (dimension === "projet") return canonicalProjectLabel(row.projets || "") || "Non renseigné";
  if (dimension === "rubrique") {
    const code = (row.rubrique || "").trim();
    const title = (row.intituleRubrique || "").trim();
    return [code, title].filter(Boolean).join(" — ") || "Non renseigné";
  }
  if (dimension === "entite") return (row.entite || "").trim() || "Non renseigné";
  const project = canonicalProjectLabel(row.projets || "");
  const engagement = (row.numEngagement || "").trim();
  const designation = (row.objet || "").trim();
  return [project, engagement, designation].filter(Boolean).join(" · ") || "Prestation non renseignée";
}

function buildOriginGroups(
  rows: EngagementRow[],
  kind: OriginKind,
  dimension: OriginDimension
): OriginGroup[] {
  const grouped = new Map<string, {
    count: number;
    cpBase: number;
    cpOrigin: number;
    cpConsolides: number;
    ceOrigin: number;
    eng: number;
    ord: number;
    pay: number;
  }>();

  for (const row of rows) {
    const label = originDimensionLabel(row, dimension);
    const current = grouped.get(label) ?? {
      count: 0, cpBase: 0, cpOrigin: 0, cpConsolides: 0, ceOrigin: 0, eng: 0, ord: 0, pay: 0,
    };
    current.count += 1;
    if (kind === "reports") {
      current.cpBase += row.cpReports ?? 0;
      current.cpOrigin += row.cpReports ?? 0;
      current.cpConsolides += row.cpConsolides ?? 0;
      current.ceOrigin += row.ceConsolides ?? 0;
      current.eng += row.engReports ?? 0;
      current.ord += row.ordonReports ?? 0;
      current.pay += row.payReports ?? 0;
    } else {
      // Conformément à la règle retenue : taux nouveaux = engagement ou ordonnancement / CP.
      current.cpBase += row.cp ?? 0;
      current.cpOrigin += row.cpNouveaux ?? 0;
      current.ceOrigin += row.ceNouveaux ?? 0;
      current.eng += row.engNouveaux ?? 0;
      current.ord += row.ordonNouveaux ?? 0;
      current.pay += row.payNouveaux ?? 0;
    }
    grouped.set(label, current);
  }

  const totalOrigin = [...grouped.values()].reduce((sum, item) => sum + item.cpOrigin, 0);
  return [...grouped.entries()]
    .map(([label, item]) => ({
      key: label,
      label,
      count: item.count,
      cpBase: item.cpBase,
      cpOrigin: item.cpOrigin,
      cpConsolides: item.cpConsolides,
      ceOrigin: item.ceOrigin,
      eng: item.eng,
      ord: item.ord,
      pay: item.pay,
      part: safeDiv(item.cpOrigin, totalOrigin),
      tauxEng: safeDiv(item.eng, item.cpBase),
      tauxOrd: safeDiv(item.ord, item.cpBase),
      tauxPay: safeDiv(item.pay, item.cpBase),
    }))
    .sort((a, b) => b.cpOrigin - a.cpOrigin || a.label.localeCompare(b.label, "fr", { numeric: true }));
}

function CreditOriginAnalysis({ rows, year, kind }: { rows: EngagementRow[]; year: string; kind: OriginKind }) {
  const [dimension, setDimension] = useState<OriginDimension>("programme");
  const groups = useMemo(() => {
    const result = buildOriginGroups(rows, kind, dimension);
    if (dimension === "projet") {
      return result.sort(
        (a, b) =>
          projectClassificationRank(a.label) - projectClassificationRank(b.label) ||
          a.label.localeCompare(b.label, "fr")
      );
    }
    return result;
  }, [rows, kind, dimension]);
  const totals = useMemo(() => {
    const sum = (key: "cpBase" | "cpOrigin" | "cpConsolides" | "ceOrigin" | "eng" | "ord" | "pay") =>
      groups.reduce((acc, group) => acc + group[key], 0);
    const cpBase = sum("cpBase");
    const cpOrigin = sum("cpOrigin");
    const cpConsolides = sum("cpConsolides");
    const ceOrigin = sum("ceOrigin");
    const eng = sum("eng");
    const ord = sum("ord");
    const pay = sum("pay");
    return {
      count: groups.reduce((acc, group) => acc + group.count, 0),
      cpBase, cpOrigin, cpConsolides, ceOrigin, eng, ord, pay,
      tauxEng: safeDiv(eng, cpBase),
      tauxOrd: safeDiv(ord, cpBase),
      tauxPay: safeDiv(pay, cpBase),
    };
  }, [groups]);

  const chartGroups = [...groups].sort((a, b) => b.cpOrigin - a.cpOrigin).slice(0, 12);
  const creditLabel = kind === "reports" ? "CP reportés" : "CP nouveaux";
  const ceLabel = kind === "reports" ? "CE consolidés" : "CE nouveaux";
  const engagementLabel = kind === "reports" ? "Engagements sur reports" : "Engagements sur nouveaux";
  const ordLabel = kind === "reports" ? "Ordonnancements sur reports" : "Ordonnancements sur nouveaux";
  const payLabel = kind === "reports" ? "Paiements sur reports" : "Paiements sur nouveaux";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">{creditLabel}</p>
          <p className="mt-1 text-[17px] font-bold text-slate-900 tnum">{fmtCompactMAD(totals.cpOrigin)}</p>
          <p className="mt-0.5 text-[9.5px] text-slate-500">Montant cumulé sur l’exercice {year}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{kind === "reports" ? "CP consolidés" : "CP de référence pour les taux"}</p>
          <p className="mt-1 text-[17px] font-bold text-slate-900 tnum">{fmtCompactMAD(kind === "reports" ? totals.cpConsolides : totals.cpBase)}</p>
          <p className="mt-0.5 text-[9.5px] text-slate-400">{kind === "nouveaux" ? "Dénominateur des taux ENG / ORD / PAY" : "Crédits de paiement consolidés"}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{ceLabel}</p>
          <p className="mt-1 text-[17px] font-bold text-slate-900 tnum">{fmtCompactMAD(totals.ceOrigin)}</p>
          <p className="mt-0.5 text-[9.5px] text-slate-400">Crédits d'engagement associés</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Nombre de prestations</p>
          <p className="mt-1 text-[17px] font-bold text-slate-900 tnum">{fmtInt(totals.count)}</p>
          <p className="mt-0.5 text-[9.5px] text-slate-400">Exercice {year}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
          <p className="text-[9.5px] uppercase tracking-wide text-slate-400">{engagementLabel}</p>
          <p className="mt-0.5 text-[13px] font-bold text-slate-800 tnum">{fmtMAD(totals.eng)}</p>
          <p className="text-[10px] font-semibold text-emerald-700">Taux : {fmtPct(totals.tauxEng)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
          <p className="text-[9.5px] uppercase tracking-wide text-slate-400">{ordLabel}</p>
          <p className="mt-0.5 text-[13px] font-bold text-slate-800 tnum">{fmtMAD(totals.ord)}</p>
          <p className="text-[10px] font-semibold text-sky-700">Taux : {fmtPct(totals.tauxOrd)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
          <p className="text-[9.5px] uppercase tracking-wide text-slate-400">{payLabel}</p>
          <p className="mt-0.5 text-[13px] font-bold text-slate-800 tnum">{fmtMAD(totals.pay)}</p>
          <p className="text-[10px] font-semibold text-amber-700">Taux : {fmtPct(totals.tauxPay)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2">
        <span className="mr-1 text-[10px] font-semibold text-slate-500">Ventilation :</span>
        {ORIGIN_DIMENSIONS.map((item) => (
          <button
            key={item.id}
            onClick={() => setDimension(item.id)}
            className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold transition ${
              dimension === item.id
                ? "bg-emerald-700 text-white"
                : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[12.5px] font-semibold text-slate-800">
            Exécution {kind === "reports" ? "des reports" : "des nouveaux"} par {ORIGIN_DIMENSIONS.find((item) => item.id === dimension)?.label.toLowerCase()}
          </h3>
          <span className="text-[10px] text-slate-400">Top 12 par montant de crédit · exercice {year}</span>
        </div>
        <div style={{ height: Math.max(230, chartGroups.length * 34 + 48) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartGroups} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tickFormatter={axisFmt} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="label"
                width={dimension === "prestation" ? 240 : dimension === "rubrique" ? 190 : 155}
                tick={{ fontSize: 9.5, fill: "#475569" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: string) => value.length > 34 ? `${value.slice(0, 33)}…` : value}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend wrapperStyle={{ fontSize: 10, paddingTop: 5 }} />
              <Bar dataKey="cpOrigin" name={creditLabel} fill={kind === "reports" ? "#d97706" : "#0d9488"} radius={[0, 3, 3, 0]} maxBarSize={14} />
              <Bar dataKey="eng" name="Engagé" fill="#059669" radius={[0, 3, 3, 0]} maxBarSize={14} />
              <Bar dataKey="ord" name="Ordonnancé" fill="#0284c7" radius={[0, 3, 3, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-3.5 py-2.5">
          <h3 className="text-[12.5px] font-semibold text-slate-800">
            Tableau détaillé – {kind === "reports" ? "Reports" : "Nouveaux"} par {ORIGIN_DIMENSIONS.find((item) => item.id === dimension)?.label.toLowerCase()}
          </h3>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Montants en MDH · Tous les groupes sont affichés. Reports : taux = exécution / CP reports. Nouveaux : taux = exécution nouveaux / CP (conformément à la règle retenue).
          </p>
        </div>
        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[9px] leading-tight">
            <colgroup>
              {(kind === "reports"
                ? ["20%", "9%", "9%", "7%", "9%", "7%", "9%", "7%", "9%", "7%", "7%"]
                : ["20%", "9%", "9%", "7%", "9%", "7%", "9%", "7%", "9%", "7%", "7%"]
              ).map((width, index) => <col key={index} style={{ width }} />)}
            </colgroup>
            <thead className="bg-slate-50 text-[8px] uppercase tracking-tight text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-2 py-2 text-left" rowSpan={2}>{ORIGIN_DIMENSIONS.find((item) => item.id === dimension)?.label}</th>
                <th className="border-l border-slate-200 px-1 py-2 text-right" rowSpan={2}>{kind === "reports" ? "CP reports" : "CP base taux"}</th>
                {kind === "reports" && <th className="px-1 py-2 text-right" rowSpan={2}>CP consolidés</th>}
                {kind === "nouveaux" && <th className="px-1 py-2 text-right" rowSpan={2}>CP nouveaux</th>}
                <th className="px-1 py-2 text-right" rowSpan={2}>{ceLabel}</th>
                <th className="border-l border-slate-200 px-1 py-2 text-right" colSpan={2}>Engagement</th>
                <th className="border-l border-slate-200 px-1 py-2 text-right" colSpan={2}>Ordonnancement</th>
                <th className="border-l border-slate-200 px-1 py-2 text-right" colSpan={2}>Paiement</th>
                <th className="px-1 py-2 text-right" rowSpan={2}>Part crédit</th>
              </tr>
              <tr className="border-b border-slate-200">
                <th className="px-1 py-2 text-right">Montant</th>
                <th className="px-1 py-2 text-right">Taux</th>
                <th className="px-1 py-2 text-right">Montant</th>
                <th className="px-1 py-2 text-right">Taux</th>
                <th className="px-1 py-2 text-right">Montant</th>
                <th className="px-1 py-2 text-right">Taux</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group, index) => (
                <tr key={group.key} className={`border-b border-slate-100 ${index % 2 ? "bg-slate-50/50" : "bg-white"} hover:bg-emerald-50/50`}>
                  <td className="whitespace-normal break-words px-2 py-2 text-left font-medium text-slate-700">{group.label}</td>
                  <td className="border-l border-slate-100 px-1 py-2 text-right tnum">{fmtMDH(group.cpBase)}</td>
                  {kind === "reports" && <td className="px-1 py-2 text-right tnum">{fmtMDH(group.cpConsolides)}</td>}
                  {kind === "nouveaux" && <td className="px-1 py-2 text-right tnum">{fmtMDH(group.cpOrigin)}</td>}
                  <td className="px-1 py-2 text-right tnum">{fmtMDH(group.ceOrigin)}</td>
                  <td className="border-l border-slate-100 px-1 py-2 text-right tnum">{fmtMDH(group.eng)}</td>
                  <td className="px-1 py-2 text-right font-semibold text-emerald-700 tnum">{fmtPct(group.tauxEng)}</td>
                  <td className="border-l border-slate-100 px-1 py-2 text-right tnum">{fmtMDH(group.ord)}</td>
                  <td className="px-1 py-2 text-right font-semibold text-sky-700 tnum">{fmtPct(group.tauxOrd)}</td>
                  <td className="border-l border-slate-100 px-1 py-2 text-right tnum">{fmtMDH(group.pay)}</td>
                  <td className="px-1 py-2 text-right font-semibold text-amber-700 tnum">{fmtPct(group.tauxPay)}</td>
                  <td className="px-1 py-2 text-right font-semibold text-slate-700 tnum">{fmtPct(group.part)}</td>
                </tr>
              ))}
              {groups.length === 0 && (
                <tr><td colSpan={11} className="px-3 py-8 text-center text-slate-400">Aucune donnée disponible pour cette analyse.</td></tr>
              )}
            </tbody>
            <tfoot className="bg-emerald-50">
              <tr className="border-t-2 border-emerald-200 text-[9px] font-bold text-slate-900">
                <td className="px-2 py-2">TOTAL GÉNÉRAL</td>
                <td className="border-l border-emerald-100 px-1 py-2 text-right tnum">{fmtMDH(totals.cpBase)}</td>
                {kind === "reports" && <td className="px-1 py-2 text-right tnum">{fmtMDH(totals.cpConsolides)}</td>}
                {kind === "nouveaux" && <td className="px-1 py-2 text-right tnum">{fmtMDH(totals.cpOrigin)}</td>}
                <td className="px-1 py-2 text-right tnum">{fmtMDH(totals.ceOrigin)}</td>
                <td className="border-l border-emerald-100 px-1 py-2 text-right tnum">{fmtMDH(totals.eng)}</td>
                <td className="px-1 py-2 text-right text-emerald-800 tnum">{fmtPct(totals.tauxEng)}</td>
                <td className="border-l border-emerald-100 px-1 py-2 text-right tnum">{fmtMDH(totals.ord)}</td>
                <td className="px-1 py-2 text-right text-sky-800 tnum">{fmtPct(totals.tauxOrd)}</td>
                <td className="border-l border-emerald-100 px-1 py-2 text-right tnum">{fmtMDH(totals.pay)}</td>
                <td className="px-1 py-2 text-right text-amber-800 tnum">{fmtPct(totals.tauxPay)}</td>
                <td className="px-1 py-2 text-right tnum">{fmtPct(totals.cpOrigin > 0 ? 100 : null)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function AnnualAnalysisView({ rows, year }: { rows: EngagementRow[]; year: string }) {
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisKey>("programme");
  const summary = useMemo(() => aggregate(rows), [rows]);
  const programmes = useMemo(() => groupRows(rows, (r) => r.programme), [rows]);
  const projets = useMemo(
    () =>
      groupRows(rows, (r) => canonicalProjectLabel(r.projets)).sort(
        (a, b) =>
          projectClassificationRank(a.label) - projectClassificationRank(b.label) ||
          a.label.localeCompare(b.label, "fr")
      ),
    [rows]
  );
  const rubriques = useMemo(() => groupRows(rows, (r) => r.rubrique, (r) => r.intituleRubrique), [rows]);
  const entites = useMemo(() => groupRows(rows, (r) => r.entite), [rows]);
  const anneesDemarrage = useMemo(
    () =>
      groupRows(rows, (r) => r.anneeDemarrage).sort((a, b) => {
        const yearA = /^\\d{4}$/.test(a.label) ? Number(a.label) : Number.POSITIVE_INFINITY;
        const yearB = /^\\d{4}$/.test(b.label) ? Number(b.label) : Number.POSITIVE_INFINITY;
        return yearA - yearB || a.label.localeCompare(b.label, "fr");
      }),
    [rows]
  );

  const activeTab = TABS.find((tab) => tab.id === activeAnalysis) ?? TABS[0];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-800">Analyse harmonisée de l'exercice {year}</h2>
          <p className="text-[10.5px] text-slate-400">Même présentation pour tous les exercices · {fmtInt(summary.count)} prestations analysées</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Exercice {year}</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 p-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveAnalysis(tab.id)}
              className={`rounded-lg px-3 py-2 text-[11px] font-semibold transition ${activeAnalysis === tab.id ? "bg-emerald-700 text-white shadow-sm" : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="px-3.5 pt-3">
          <p className="mb-3 text-[10.5px] text-slate-500">{activeTab.hint}</p>
          {activeAnalysis === "programme" && <GroupAnalysis groups={programmes} dimension="programme" />}
          {activeAnalysis === "projet" && <GroupAnalysis groups={projets} dimension="projet" />}
          {activeAnalysis === "rubrique" && <GroupAnalysis groups={rubriques} dimension="rubrique" />}
          {activeAnalysis === "entite" && <GroupAnalysis groups={entites} dimension="entite" />}
          {activeAnalysis === "prestation" && (
            <DataTable
              rows={rows}
              year={year}
              caption={`Toutes les prestations de l'exercice ${year}`}
              showAllColumns
            />
          )}
          {activeAnalysis === "anneeDemarrage" && (
            <GroupAnalysis groups={anneesDemarrage} dimension="anneeDemarrage" />
          )}
          {activeAnalysis === "credits" && <CreditBreakdown rows={rows} />}
          {activeAnalysis === "reports" && <CreditOriginAnalysis rows={rows} year={year} kind="reports" />}
          {activeAnalysis === "nouveaux" && <CreditOriginAnalysis rows={rows} year={year} kind="nouveaux" />}
        </div>
        <div className="border-t border-slate-100 px-3.5 py-2 text-[10px] text-slate-400">
          Les analyses sont calculées uniquement à partir des lignes de l'exercice sélectionné et des colonnes disponibles dans le classeur source.
        </div>
      </div>
    </section>
  );
}
