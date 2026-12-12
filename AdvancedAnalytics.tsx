"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import type { EngagementRow } from "@/lib/types";
import { fmtCompactMAD, fmtInt, fmtMAD, fmtMDH, fmtPct } from "@/lib/format";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ModuleKey = "performance" | "risques" | "prestataires" | "anciennete" | "allocation" | "decision";
type FlatRow = EngagementRow & { exercice: string };
type AmountKey = "cpTotal" | "engTotal" | "ordonTotal" | "payTotal";
type AllocationKey = "programme" | "projets" | "entite" | "nature" | "rubrique";

const MODULES: Array<{ id: ModuleKey; label: string; short: string }> = [
  { id: "performance", label: "Performance budgétaire", short: "Performance" },
  { id: "risques", label: "Risques & anomalies", short: "Risques" },
  { id: "prestataires", label: "Prestataires", short: "Prestataires" },
  { id: "anciennete", label: "Ancienneté des engagements", short: "Ancienneté" },
  { id: "allocation", label: "Allocation des ressources", short: "Allocation" },
  { id: "decision", label: "Aide à la décision", short: "Décision" },
];

const PALETTE = ["#059669", "#0f766e", "#0284c7", "#6366f1", "#d97706", "#e11d48", "#64748b", "#14b8a6", "#8b5cf6", "#84cc16"];
const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const clean = (v: string | null | undefined) => (v || "").trim();
const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleUpperCase("fr").replace(/\s+/g, " ").trim();
const pct = (a: number, b: number) => (b ? (a / b) * 100 : null);
const sum = (rows: EngagementRow[], key: AmountKey) => rows.reduce((acc, row) => acc + n(row[key]), 0);
const yearFrom = (value: string) => {
  const match = String(value || "").match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : null;
};

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const line = (values: Array<string | number>) => values.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";");
  const csv = "\uFEFF" + [line(headers), ...rows.map(line)].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Panel({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Metric({ label, value, detail, tone = "slate" }: { label: string; value: string; detail?: string; tone?: "slate" | "green" | "amber" | "blue" | "rose" }) {
  const tones = {
    slate: "border-slate-200 bg-white",
    green: "border-emerald-100 bg-emerald-50/60",
    amber: "border-amber-100 bg-amber-50/60",
    blue: "border-sky-100 bg-sky-50/60",
    rose: "border-rose-100 bg-rose-50/60",
  };
  return (
    <div className={`min-w-0 rounded-xl border p-3.5 shadow-sm ${tones[tone]}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="tnum mt-1.5 break-words text-[18px] font-bold leading-tight text-slate-900">{value}</p>
      {detail && <p className="mt-1 text-[10.5px] leading-snug text-slate-500">{detail}</p>}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-[12px] text-slate-400">{text}</div>;
}

function TableShell({ children }: { children: ReactNode }) {
  return <div className="w-full rounded-lg border border-slate-100"><table className="w-full table-fixed border-collapse text-left text-[10px] leading-tight">{children}</table></div>;
}

function Th({ children, right = false }: { children: ReactNode; right?: boolean }) {
  return <th className={`whitespace-normal break-words bg-slate-50 px-1.5 py-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500 ${right ? "text-right" : "text-left"}`}>{children}</th>;
}

function Td({ children, right = false, className = "" }: { children: ReactNode; right?: boolean; className?: string }) {
  return <td className={`border-t border-slate-100 px-3 py-2.5 align-top text-slate-700 ${right ? "text-right tnum" : ""} ${className}`}>{children}</td>;
}

function ExportButton({ onClick, label = "Exporter cette analyse" }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12m-6-6 6 6 6-6M4 21h16" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {label}
    </button>
  );
}

export default function AdvancedAnalytics({
  datasets,
  years,
  selectedModule,
  onModuleChange,
}: {
  datasets: Record<string, EngagementRow[]>;
  years: string[];
  selectedModule: string;
  onModuleChange: (module: string) => void;
}) {
  const latestYear = years[years.length - 1] ?? "";
  const [module, setModule] = useState<ModuleKey>(
    MODULES.some((item) => item.id === selectedModule) ? selectedModule as ModuleKey : "performance"
  );
  useEffect(() => {
    if (MODULES.some((item) => item.id === selectedModule)) {
      setModule(selectedModule as ModuleKey);
    }
  }, [selectedModule]);
  const [selectedYear, setSelectedYear] = useState(latestYear);
  const [allocationKey, setAllocationKey] = useState<AllocationKey>("programme");
  const [topLimit, setTopLimit] = useState("10");

  const flatRows = useMemo<FlatRow[]>(() => years.flatMap((year) => (datasets[year] ?? []).map((row) => ({ ...row, exercice: year }))), [datasets, years]);
  const analysisRows = useMemo<FlatRow[]>(() => selectedYear === "all" ? flatRows : flatRows.filter((row) => row.exercice === selectedYear), [flatRows, selectedYear]);
  const snapshotYear = selectedYear === "all" ? latestYear : selectedYear;
  const snapshotRows = datasets[snapshotYear] ?? [];
  const topN = Number(topLimit) || 10;

  const yearlyStats = useMemo(() => years.map((year) => {
    const rows = datasets[year] ?? [];
    const cp = sum(rows, "cpTotal");
    const eng = sum(rows, "engTotal");
    const ord = sum(rows, "ordonTotal");
    const pay = sum(rows, "payTotal");
    return { year, cp, eng, ord, pay, tauxEng: pct(eng, cp) ?? 0, tauxOrd: pct(ord, cp) ?? 0 };
  }), [datasets, years]);

  const totals = useMemo(() => {
    const cp = sum(analysisRows, "cpTotal");
    const eng = sum(analysisRows, "engTotal");
    const ord = sum(analysisRows, "ordonTotal");
    const pay = sum(analysisRows, "payTotal");
    const remaining = analysisRows.reduce((acc, row) => acc + Math.max(n(row.engTotal) - n(row.ordonTotal), 0), 0);
    const cpNotEngaged = analysisRows.reduce((acc, row) => acc + Math.max(n(row.cpTotal) - n(row.engTotal), 0), 0);
    return { cp, eng, ord, pay, remaining, cpNotEngaged, tauxEng: pct(eng, cp), tauxOrd: pct(ord, cp) };
  }, [analysisRows]);

  const riskRows = useMemo(() => analysisRows.map((row) => {
    const eng = n(row.engTotal);
    const ord = n(row.ordonTotal);
    const cp = n(row.cpTotal);
    const reste = Math.max(eng - ord, 0);
    const rate = pct(ord, cp);
    const reasons: string[] = [];
    if (eng > 0 && ord <= 0.01) reasons.push("Aucun ordonnancement");
    else if (reste > 0.01) reasons.push("Ordonnancement partiel");
    if (cp > 0 && (rate ?? 0) < 30) reasons.push("Exécution inférieure à 30 %");
    return { ...row, reste, rate, reasons };
  }).filter((row) => row.reasons.length > 0).sort((a, b) => b.reste - a.reste || (a.rate ?? 0) - (b.rate ?? 0)), [analysisRows]);

  const riskSummary = useMemo(() => {
    const noOrder = analysisRows.filter((row) => n(row.engTotal) > 0 && n(row.ordonTotal) <= 0.01);
    const lowExec = analysisRows.filter((row) => n(row.cpTotal) > 0 && (pct(n(row.ordonTotal), n(row.cpTotal)) ?? 0) < 30);
    const engagedWithoutOrder = noOrder.reduce((acc, row) => acc + n(row.engTotal), 0);
    const gap = analysisRows.reduce((acc, row) => acc + Math.max(n(row.engTotal) - n(row.ordonTotal), 0), 0);
    const missingProvider = analysisRows.filter((row) => !clean(row.prestataire) && !clean(row.beneficiaire)).length;
    const comparable = analysisRows.filter((row) => row.payTotal !== null && row.payTotal !== undefined && row.ordonTotal !== null && row.ordonTotal !== undefined);
    const equalCount = comparable.filter((row) => Math.abs(n(row.payTotal) - n(row.ordonTotal)) < 0.01).length;
    const paymentOrdEquality = comparable.length ? (equalCount / comparable.length) * 100 : null;
    return { noOrderCount: noOrder.length, lowExecCount: lowExec.length, engagedWithoutOrder, gap, missingProvider, comparableCount: comparable.length, paymentOrdEquality };
  }, [analysisRows]);

  const providerGroups = useMemo(() => {
    const map = new Map<string, { name: string; cp: number; eng: number; ord: number; pay: number; count: number; references: Set<string> }>();
    for (const row of analysisRows) {
      const label = clean(row.prestataire) || clean(row.beneficiaire) || "Non renseigné";
      const key = norm(label);
      let group = map.get(key);
      if (!group) {
        group = { name: label, cp: 0, eng: 0, ord: 0, pay: 0, count: 0, references: new Set<string>() };
        map.set(key, group);
      }
      group.cp += n(row.cpTotal);
      group.eng += n(row.engTotal);
      group.ord += n(row.ordonTotal);
      group.pay += n(row.payTotal);
      group.count += 1;
      if (clean(row.numEngagement)) group.references.add(`${row.exercice}|${clean(row.numEngagement)}`);
    }
    return [...map.values()].map(({ references, ...group }) => ({ ...group, referenceCount: references.size }))
      .sort((a, b) => b.eng - a.eng);
  }, [analysisRows]);
  const identifiedProviders = providerGroups.filter((group) => norm(group.name) !== "NON RENSEIGNE");
  const providerTop = identifiedProviders.slice(0, topN);
  const providerTotalEng = identifiedProviders.reduce((acc, group) => acc + group.eng, 0);
  const providerTopShare = pct(providerTop.reduce((acc, group) => acc + group.eng, 0), providerTotalEng);

  const ageRows = useMemo(() => snapshotRows.map((row) => {
    const startYear = yearFrom(row.anneeDemarrage);
    const age = startYear === null ? null : Math.max(Number(snapshotYear) - startYear, 0);
    const reste = Math.max(n(row.engTotal) - n(row.ordonTotal), 0);
    return { ...row, startYear, age, reste };
  }), [snapshotRows, snapshotYear]);
  const ageGroups = useMemo(() => {
    const buckets = [
      { name: "0–1 an", min: 0, max: 1, count: 0, reste: 0 },
      { name: "2–3 ans", min: 2, max: 3, count: 0, reste: 0 },
      { name: "4–5 ans", min: 4, max: 5, count: 0, reste: 0 },
      { name: "6 ans et +", min: 6, max: 100, count: 0, reste: 0 },
    ];
    for (const row of ageRows) {
      if (row.age === null) continue;
      const bucket = buckets.find((item) => row.age! >= item.min && row.age! <= item.max);
      if (bucket) { bucket.count += 1; bucket.reste += row.reste; }
    }
    return buckets;
  }, [ageRows]);
  const agedRows = useMemo(() => ageRows.filter((row) => row.age !== null && row.age >= 3 && row.reste > 0.01).sort((a, b) => b.reste - a.reste), [ageRows]);
  const ageSummary = useMemo(() => ({
    oldCount: ageRows.filter((row) => row.age !== null && row.age >= 3).length,
    oldPending: agedRows.reduce((acc, row) => acc + row.reste, 0),
    missing: ageRows.filter((row) => row.age === null).length,
    average: (() => { const values = ageRows.map((row) => row.age).filter((v): v is number => v !== null); return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null; })(),
  }), [ageRows, agedRows]);

  const allocationGroups = useMemo(() => {
    const map = new Map<string, { name: string; cp: number; eng: number; ord: number; count: number }>();
    for (const row of analysisRows) {
      const raw = row[allocationKey];
      const name = clean(typeof raw === "string" ? raw : "") || "Non renseigné";
      const group = map.get(name) ?? { name, cp: 0, eng: 0, ord: 0, count: 0 };
      group.cp += n(row.cpTotal);
      group.eng += n(row.engTotal);
      group.ord += n(row.ordonTotal);
      group.count += 1;
      map.set(name, group);
    }
    return [...map.values()].sort((a, b) => b.cp - a.cp);
  }, [analysisRows, allocationKey]);
  const allocationTop = allocationGroups.slice(0, topN);
  const allocationTotalCp = allocationGroups.reduce((acc, group) => acc + group.cp, 0);

  const decisionAlerts = useMemo(() => {
    const alerts: Array<{ level: "high" | "medium" | "info"; title: string; detail: string; action: string }> = [];
    if (riskSummary.noOrderCount > 0) alerts.push({ level: "high", title: `${fmtInt(riskSummary.noOrderCount)} engagements sans ordonnancement`, detail: `${fmtMAD(riskSummary.engagedWithoutOrder)} d'engagements sont enregistrés sans ordonnancement dans le périmètre sélectionné.`, action: "Examiner les pièces justificatives, l'état d'avancement et les éventuels blocages avant toute relance." });
    if (riskSummary.lowExecCount > 0) alerts.push({ level: "medium", title: `${fmtInt(riskSummary.lowExecCount)} lignes avec exécution inférieure à 30 %`, detail: "Le taux est calculé sur les ordonnancements rapportés aux crédits de paiement de chaque ligne.", action: "Demander aux entités concernées une explication des écarts et un calendrier prévisionnel d'exécution." });
    if (agedRows.length > 0) alerts.push({ level: "high", title: `${fmtInt(agedRows.length)} engagements anciens encore à ordonnancer`, detail: `${fmtMAD(ageSummary.oldPending)} restent à ordonnancer sur des engagements démarrés depuis au moins trois ans (situation ${snapshotYear}).`, action: "Faire valider par les services techniques le statut des opérations et identifier les engagements à apurer ou à régulariser." });
    if ((providerTopShare ?? 0) >= 60 && identifiedProviders.length > 0) alerts.push({ level: "medium", title: `Concentration des engagements : ${fmtPct(providerTopShare, 1)} sur le Top ${topN}`, detail: "La part est calculée sur les engagements cumulés des prestataires du périmètre.", action: "Suivre la concentration des engagements et analyser la répartition par programme, nature et entité." });
    if (riskSummary.paymentOrdEquality !== null && riskSummary.paymentOrdEquality >= 99.9) alerts.push({ level: "high", title: "Paiements identiques aux ordonnancements dans les données", detail: `${fmtPct(riskSummary.paymentOrdEquality, 1)} des lignes comparables présentent exactement le même montant. L'écart entre les deux étapes n'est donc pas mesurable à partir de cet import.`, action: "Vérifier le mapping des colonnes Paiements dans le classeur source avant d'utiliser un indicateur de délai ou de reste à payer." });
    if (riskSummary.missingProvider > 0) alerts.push({ level: "info", title: `${fmtInt(riskSummary.missingProvider)} lignes sans prestataire ni bénéficiaire`, detail: "Ces lignes sont regroupées sous « Non renseigné » dans l'analyse des prestataires.", action: "Compléter les références à partir des pièces d'engagement et d'ordonnancement." });
    if (!alerts.length) alerts.push({ level: "info", title: "Aucune alerte selon les seuils retenus", detail: "Aucun des critères automatiques ci-dessus n'est déclenché sur le périmètre sélectionné.", action: "Poursuivre le suivi périodique et actualiser les données à chaque situation budgétaire." });
    return alerts;
  }, [riskSummary, agedRows, ageSummary, snapshotYear, providerTopShare, identifiedProviders.length, topN]);

  const exportCurrent = () => {
    if (module === "performance") {
      downloadCsv("analyse_performance_budgetaire.csv", ["Exercice", "CP", "Engagements", "Ordonnancements", "Paiements", "Taux engagement/CP", "Taux ordonnancement/CP"], yearlyStats.map((row) => [row.year, row.cp, row.eng, row.ord, row.pay, row.tauxEng, row.tauxOrd]));
    } else if (module === "risques") {
      downloadCsv("analyse_risques_engagements.csv", ["Exercice", "N° engagement", "Programme", "Projet", "Prestataire", "Entité", "CP", "Engagement", "Ordonnancement", "Reste à ordonnancer", "Taux ordonnancement/CP", "Alerte"], riskRows.map((row) => [row.exercice, row.numEngagement, row.programme, row.projets, row.prestataire || row.beneficiaire, row.entite, n(row.cpTotal), n(row.engTotal), n(row.ordonTotal), row.reste, row.rate ?? "", row.reasons.join(" | ")]));
    } else if (module === "prestataires") {
      downloadCsv("analyse_prestataires.csv", ["Prestataire", "Références par exercice", "CP", "Engagements", "Ordonnancements", "Part engagements (%)"], providerGroups.map((row) => [row.name, row.referenceCount, row.cp, row.eng, row.ord, (norm(row.name) === "NON RENSEIGNE" ? "" : pct(row.eng, providerTotalEng) ?? "") ]));
    } else if (module === "anciennete") {
      downloadCsv("analyse_anciennete_engagements.csv", ["Exercice de situation", "Année démarrage", "Ancienneté (années)", "N° engagement", "Prestataire", "Entité", "Engagement", "Ordonnancement", "Reste à ordonnancer"], agedRows.map((row) => [snapshotYear, row.startYear ?? "", row.age ?? "", row.numEngagement, row.prestataire || row.beneficiaire, row.entite, n(row.engTotal), n(row.ordonTotal), row.reste]));
    } else if (module === "allocation") {
      downloadCsv("analyse_allocation_ressources.csv", ["Dimension", "Libellé", "CP", "Engagements", "Ordonnancements", "Part CP (%)"], allocationGroups.map((row) => [allocationKey, row.name, row.cp, row.eng, row.ord, pct(row.cp, allocationTotalCp) ?? ""]));
    } else {
      downloadCsv("tableau_aide_decision.csv", ["Niveau", "Alerte", "Constat", "Action proposée"], decisionAlerts.map((row) => [row.level, row.title, row.detail, row.action]));
    }
  };

  const title = MODULES.find((item) => item.id === module)?.label ?? "Analyses avancées";
  const selectedLabel = selectedYear === "all" ? `tous les exercices (${years[0]}–${latestYear})` : `exercice ${selectedYear}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Périmètre</span>
          <select value={selectedYear} onChange={(event: ChangeEvent<HTMLSelectElement>) => setSelectedYear(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 outline-none focus:border-emerald-500">
            <option value="all">Toutes les années</option>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <span className="text-[11px] text-slate-400">{fmtInt(analysisRows.length)} lignes analysées</span>
        </div>
        <ExportButton onClick={exportCurrent} />
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {MODULES.map((item) => (
          <button key={item.id} onClick={() => { setModule(item.id); onModuleChange(item.id); }} className={`shrink-0 rounded-lg px-3 py-2 text-[11.5px] font-semibold transition ${module === item.id ? "bg-emerald-700 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>
            {item.short}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[11.5px] text-slate-500">Analyse calculée à partir des données importées — {selectedLabel}.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-500">Mise à jour selon le fichier chargé</span>
      </div>

      {module === "performance" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Metric label="Crédits de paiement" value={fmtCompactMAD(totals.cp)} tone="blue" />
            <Metric label="Engagements" value={fmtCompactMAD(totals.eng)} tone="green" detail={`Taux / CP : ${fmtPct(totals.tauxEng)}`} />
            <Metric label="Ordonnancements" value={fmtCompactMAD(totals.ord)} tone="blue" detail={`Taux / CP : ${fmtPct(totals.tauxOrd)}`} />
            <Metric label="Reste à ordonnancer" value={fmtCompactMAD(totals.remaining)} tone="amber" detail="Engagements moins ordonnancements, ligne par ligne" />
            <Metric label="CP non engagés (écart)" value={fmtCompactMAD(totals.cpNotEngaged)} tone="slate" detail="Somme des écarts positifs CP – engagements" />
          </div>
          <Panel title="Évolution annuelle de l'exécution" subtitle="Comparaison des crédits de paiement, engagements et ordonnancements par exercice.">
            <div className="h-[310px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyStats} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(value: number) => fmtCompactMAD(value).replace(" DH", "")} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={66} />
                  <Tooltip formatter={(value: unknown) => fmtMAD(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="cp" name="Crédits de paiement" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="eng" name="Engagements" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ord" name="Ordonnancements" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Évolution des taux d'exécution" subtitle="Taux calculés sur les totaux annuels : engagements / CP et ordonnancements / CP.">
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={yearlyStats} margin={{ top: 10, right: 18, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, "auto"]} unit="%" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value: unknown) => `${Number(value).toFixed(0)} %`} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="tauxEng" name="Taux d'engagement" stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="tauxOrd" name="Taux d'ordonnancement" stroke="#0284c7" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Synthèse par exercice" subtitle="Montants en MDH · Les ratios sont recalculés à partir des montants agrégés de chaque exercice.">
            <TableShell>
              <thead><tr><Th>Exercice</Th><Th right>CP</Th><Th right>Engagements</Th><Th right>Taux ENG</Th><Th right>Ordonnancements</Th><Th right>Taux ORD</Th><Th right>Reste à ordonnancer</Th></tr></thead>
              <tbody>{yearlyStats.map((row) => <tr key={row.year} className="hover:bg-slate-50"><Td className="font-semibold">{row.year}</Td><Td right>{fmtMDH(row.cp)}</Td><Td right>{fmtMDH(row.eng)}</Td><Td right>{fmtPct(row.tauxEng)}</Td><Td right>{fmtMDH(row.ord)}</Td><Td right>{fmtPct(row.tauxOrd)}</Td><Td right>{fmtMDH(Math.max(row.eng - row.ord, 0))}</Td></tr>)}</tbody>
            </TableShell>
          </Panel>
        </div>
      )}

      {module === "risques" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Engagements sans ordonnancement" value={fmtInt(riskSummary.noOrderCount)} detail={fmtMAD(riskSummary.engagedWithoutOrder)} tone="rose" />
            <Metric label="Reste à ordonnancer" value={fmtCompactMAD(riskSummary.gap)} tone="amber" />
            <Metric label="Lignes sous 30 %" value={fmtInt(riskSummary.lowExecCount)} detail="Ordonnancements / CP" tone="amber" />
            <Metric label="CP non engagés (écart)" value={fmtCompactMAD(totals.cpNotEngaged)} detail="Somme des écarts positifs CP – engagements" tone="blue" />
          </div>
          <Panel title="Liste des opérations à examiner" subtitle="Montants en MDH · Critères : absence ou insuffisance d'ordonnancement par rapport à l'engagement, ou taux d'ordonnancement / CP inférieur à 30 %." >
            {riskRows.length === 0 ? <Empty text="Aucune ligne ne répond aux critères de risque retenus." /> : (
              <TableShell>
                <thead><tr><Th>Exercice</Th><Th>Référence</Th><Th>Prestataire</Th><Th>Entité</Th><Th right>Engagement</Th><Th right>Ordonnancé</Th><Th right>Reste à ordonnancer</Th><Th>Alerte</Th></tr></thead>
                <tbody>{riskRows.slice(0, 250).map((row, index) => <tr key={`${row.exercice}-${row.numEngagement}-${index}`} className="hover:bg-slate-50"><Td className="font-semibold">{row.exercice}</Td><Td><span className="font-medium text-slate-800">{row.numEngagement || "—"}</span><span className="mt-0.5 block max-w-[210px] truncate text-[10px] text-slate-400" title={row.objet}>{row.objet || row.intituleRubrique}</span></Td><Td>{row.prestataire || row.beneficiaire || "Non renseigné"}</Td><Td>{row.entite || "—"}</Td><Td right>{fmtMDH(n(row.engTotal))}</Td><Td right>{fmtMDH(n(row.ordonTotal))}</Td><Td right className="font-semibold text-amber-700">{fmtMDH(row.reste)}</Td><Td><div className="flex max-w-[180px] flex-wrap gap-1">{row.reasons.map((reason) => <span key={reason} className="rounded bg-rose-50 px-1.5 py-1 text-[9.5px] font-medium text-rose-700">{reason}</span>)}</div></Td></tr>)}</tbody>
              </TableShell>
            )}
            {riskRows.length > 250 && <p className="mt-2 text-[10px] text-slate-400">Affichage limité aux 250 lignes les plus prioritaires. L'export contient toutes les lignes.</p>}
          </Panel>
          {riskSummary.paymentOrdEquality !== null && riskSummary.paymentOrdEquality >= 99.9 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-[10.5px] leading-relaxed text-rose-800">
              <strong>Contrôle de qualité des données :</strong> les champs « Paiements » et « Ordonnancements » sont identiques sur {fmtPct(riskSummary.paymentOrdEquality, 1)} des lignes comparables. Le reste à payer ne peut pas être calculé de manière fiable à partir de cet import ; le fichier source doit être vérifié.
            </div>
          )}
          {selectedYear === "all" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">En mode pluriannuel, une même référence peut apparaître dans plusieurs situations annuelles. Les nombres et montants ci-dessus correspondent à des observations par exercice et ne représentent pas nécessairement des engagements uniques.</p>}
          <Panel title="Lecture des indicateurs" subtitle="Les seuils sont des critères de repérage et non des constats réglementaires automatiques.">
            <div className="grid gap-2 md:grid-cols-3">
              <div className="rounded-lg bg-rose-50 p-3"><p className="text-[11px] font-semibold text-rose-800">Sans ordonnancement</p><p className="mt-1 text-[10.5px] leading-relaxed text-rose-700">Engagement positif et ordonnancement nul ou quasi nul.</p></div>
              <div className="rounded-lg bg-amber-50 p-3"><p className="text-[11px] font-semibold text-amber-800">Reste à ordonnancer</p><p className="mt-1 text-[10.5px] leading-relaxed text-amber-700">Différence positive entre le montant engagé et le montant ordonnancé.</p></div>
              <div className="rounded-lg bg-sky-50 p-3"><p className="text-[11px] font-semibold text-sky-800">Faible exécution</p><p className="mt-1 text-[10.5px] leading-relaxed text-sky-700">Taux d'ordonnancement rapporté aux CP strictement inférieur à 30 %.</p></div>
            </div>
          </Panel>
        </div>
      )}

      {module === "prestataires" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Prestataires identifiés" value={fmtInt(identifiedProviders.length)} tone="blue" />
            <Metric label={`Part du Top ${topN}`} value={fmtPct(providerTopShare)} detail="Sur le total des engagements du périmètre" tone="amber" />
            <Metric label="Engagements cumulés" value={fmtCompactMAD(providerTotalEng)} tone="green" />
            <Metric label="Lignes de situation" value={fmtInt(analysisRows.length)} detail="Une référence peut apparaître sur plusieurs exercices" />
          </div>
          <Panel title={`Top ${topN} des prestataires`} subtitle="Classement selon le montant cumulé des engagements. Les libellés sont rapprochés sans distinction de casse et d'espaces.">
            <div className="mb-3 flex flex-wrap items-center gap-2"><label htmlFor="provider-limit" className="text-[10.5px] font-medium text-slate-500">Nombre de prestataires</label><select id="provider-limit" value={topLimit} onChange={(event: ChangeEvent<HTMLSelectElement>) => setTopLimit(event.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px]"><option value="5">Top 5</option><option value="10">Top 10</option><option value="20">Top 20</option><option value="50">Top 50</option></select></div>
            <div className="h-[310px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={providerTop.map((row) => ({ ...row, label: row.name.length > 30 ? `${row.name.slice(0, 28)}…` : row.name }))} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" tickFormatter={(value: number) => fmtCompactMAD(value).replace(" DH", "")} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="label" width={190} tick={{ fontSize: 10.5, fill: "#475569" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value: unknown) => fmtMAD(Number(value))} labelFormatter={(label: unknown) => String(label)} />
                  <Bar dataKey="eng" name="Engagements" fill="#059669" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Détail des prestataires" subtitle="Montants en MDH · Montants cumulés sur le périmètre sélectionné ; le nombre de références est compté par exercice.">
            <TableShell>
              <thead><tr><Th>Prestataire</Th><Th right>Références / exercice</Th><Th right>CP</Th><Th right>Engagements</Th><Th right>Ordonnancements</Th><Th right>Part engagements</Th></tr></thead>
              <tbody>{providerGroups.slice(0, 300).map((row) => <tr key={row.name} className="hover:bg-slate-50"><Td className="font-medium">{row.name}</Td><Td right>{fmtInt(row.referenceCount)}</Td><Td right>{fmtMDH(row.cp)}</Td><Td right className="font-semibold">{fmtMDH(row.eng)}</Td><Td right>{fmtMDH(row.ord)}</Td><Td right>{norm(row.name) === "NON RENSEIGNE" ? "—" : fmtPct(pct(row.eng, providerTotalEng))}</Td></tr>)}</tbody>
            </TableShell>
            {providerGroups.length > 300 && <p className="mt-2 text-[10px] text-slate-400">Les 300 premières lignes sont affichées ; l'export reprend l'ensemble.</p>}
          </Panel>
          {selectedYear === "all" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">Attention : les montants « toutes années » additionnent les situations annuelles. Un même engagement peut être repris dans plusieurs exercices ; ce cumul mesure l'activité enregistrée dans les situations, pas la valeur unique des marchés.</p>}
        </div>
      )}

      {module === "anciennete" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Exercice de référence" value={snapshotYear} detail="Dernier exercice si « toutes les années »" tone="blue" />
            <Metric label="Engagements ≥ 3 ans" value={fmtInt(ageSummary.oldCount)} tone="amber" />
            <Metric label="Reste à ordonnancer ancien" value={fmtCompactMAD(ageSummary.oldPending)} tone="rose" />
            <Metric label="Année de démarrage absente" value={fmtInt(ageSummary.missing)} detail="Non intégrée au calcul d'ancienneté" />
          </div>
          <Panel title="Répartition par ancienneté" subtitle={`Calcul : exercice de situation ${snapshotYear} moins année de démarrage de l'engagement.`}>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageGroups} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value: unknown, name: unknown) => [fmtInt(Number(value)), String(name)] as [string, string]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="count" name="Nombre d'engagements" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Engagements anciens avec reliquat à ordonnancer" subtitle="Liste des engagements démarrés depuis au moins trois ans et présentant un écart positif entre engagement et ordonnancement.">
            {agedRows.length === 0 ? <Empty text="Aucun engagement ancien avec reste à ordonnancer selon ce critère." /> : (
              <TableShell>
                <thead><tr><Th>Année démarrage</Th><Th>Référence</Th><Th>Prestataire</Th><Th>Entité</Th><Th right>Ancienneté</Th><Th right>Engagement</Th><Th right>Ordonnancement</Th><Th right>Reste</Th></tr></thead>
                <tbody>{agedRows.slice(0, 250).map((row, index) => <tr key={`${row.numEngagement}-${index}`} className="hover:bg-slate-50"><Td>{row.startYear}</Td><Td className="font-medium">{row.numEngagement || "—"}</Td><Td>{row.prestataire || row.beneficiaire || "Non renseigné"}</Td><Td>{row.entite || "—"}</Td><Td right>{fmtInt(row.age)} ans</Td><Td right>{fmtMDH(n(row.engTotal))}</Td><Td right>{fmtMDH(n(row.ordonTotal))}</Td><Td right className="font-semibold text-rose-700">{fmtMDH(row.reste)}</Td></tr>)}</tbody>
              </TableShell>
            )}
          </Panel>
        </div>
      )}

      {module === "allocation" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Crédits de paiement" value={fmtCompactMAD(totals.cp)} tone="blue" />
            <Metric label="Nombre de groupes" value={fmtInt(allocationGroups.length)} />
            <Metric label="Groupe principal" value={allocationGroups[0]?.name ?? "—"} detail={allocationGroups[0] ? `${fmtPct(pct(allocationGroups[0].cp, allocationTotalCp))} des CP` : ""} tone="green" />
            <Metric label="Part des groupes affichés" value={fmtPct(pct(allocationTop.reduce((acc, row) => acc + row.cp, 0), allocationTotalCp))} detail={`Top ${topN}`} tone="amber" />
          </div>
          <Panel title="Répartition des ressources" subtitle="Choisissez la dimension à analyser ; les groupes sont classés par crédits de paiement.">
            <div className="mb-3 flex flex-wrap items-center gap-2"><label htmlFor="allocation-dimension" className="text-[10.5px] font-medium text-slate-500">Ventilation par</label><select id="allocation-dimension" value={allocationKey} onChange={(event: ChangeEvent<HTMLSelectElement>) => setAllocationKey(event.target.value as AllocationKey)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px]"><option value="programme">Programme</option><option value="projets">Projet</option><option value="entite">Entité</option><option value="nature">Nature</option><option value="rubrique">Rubrique</option></select><label htmlFor="allocation-limit" className="ml-2 text-[10.5px] font-medium text-slate-500">Afficher</label><select id="allocation-limit" value={topLimit} onChange={(event: ChangeEvent<HTMLSelectElement>) => setTopLimit(event.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px]"><option value="5">Top 5</option><option value="10">Top 10</option><option value="20">Top 20</option><option value="50">Top 50</option></select></div>
            <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
              <div className="h-[330px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={allocationTop.map((row) => ({ ...row, label: row.name.length > 28 ? `${row.name.slice(0, 26)}…` : row.name }))} layout="vertical" margin={{ top: 4, right: 14, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tickFormatter={(value: number) => fmtCompactMAD(value).replace(" DH", "")} tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="label" width={170} tick={{ fontSize: 10.5, fill: "#475569" }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(value: unknown) => fmtMAD(Number(value))} />
                    <Bar dataKey="cp" name="Crédits de paiement" fill="#0f766e" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-[330px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={allocationTop} dataKey="cp" nameKey="name" cx="50%" cy="48%" innerRadius={62} outerRadius={112} paddingAngle={2}>
                      {allocationTop.map((row, index) => <Cell key={row.name} fill={PALETTE[index % PALETTE.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value: unknown) => fmtMAD(Number(value))} />
                    <Legend wrapperStyle={{ fontSize: 9.5 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Panel>
          <Panel title="Détail de l'allocation" subtitle="Montants en MDH · Comparaison des CP, engagements et ordonnancements par groupe.">
            <TableShell>
              <thead><tr><Th>{allocationKey === "projets" ? "Projet" : allocationKey === "entite" ? "Entité" : allocationKey === "nature" ? "Nature" : allocationKey === "rubrique" ? "Rubrique" : "Programme"}</Th><Th right>CP</Th><Th right>Engagements</Th><Th right>Ordonnancements</Th><Th right>Taux ENG / CP</Th><Th right>Taux ORD / CP</Th><Th right>Part CP</Th></tr></thead>
              <tbody>{allocationGroups.slice(0, 300).map((row) => <tr key={row.name} className="hover:bg-slate-50"><Td className="font-medium">{row.name}</Td><Td right>{fmtMDH(row.cp)}</Td><Td right>{fmtMDH(row.eng)}</Td><Td right>{fmtMDH(row.ord)}</Td><Td right>{fmtPct(pct(row.eng, row.cp))}</Td><Td right>{fmtPct(pct(row.ord, row.cp))}</Td><Td right>{fmtPct(pct(row.cp, allocationTotalCp))}</Td></tr>)}</tbody>
            </TableShell>
          </Panel>
          {selectedYear === "all" && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] leading-relaxed text-amber-800">Les montants pluriannuels additionnent les situations de chaque exercice. Une même opération peut donc être présente plusieurs fois dans le cumul.</p>}
        </div>
      )}

      {module === "decision" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Alertes prioritaires" value={fmtInt(decisionAlerts.filter((row) => row.level === "high").length)} tone="rose" />
            <Metric label="Alertes à suivre" value={fmtInt(decisionAlerts.filter((row) => row.level === "medium").length)} tone="amber" />
            <Metric label="Reste à ordonnancer" value={fmtCompactMAD(riskSummary.gap)} tone="blue" />
            <Metric label="Engagements anciens" value={fmtInt(agedRows.length)} detail={`Situation ${snapshotYear}`} />
          </div>
          <Panel title="Tableau de bord des alertes" subtitle="Les alertes sont générées automatiquement à partir des seuils et des données disponibles.">
            <div className="space-y-2.5">
              {decisionAlerts.map((alert, index) => (
                <div key={`${alert.title}-${index}`} className={`rounded-xl border p-3.5 ${alert.level === "high" ? "border-rose-200 bg-rose-50/60" : alert.level === "medium" ? "border-amber-200 bg-amber-50/60" : "border-slate-200 bg-slate-50"}`}>
                  <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${alert.level === "high" ? "bg-rose-100 text-rose-700" : alert.level === "medium" ? "bg-amber-100 text-amber-700" : "bg-slate-200 text-slate-600"}`}>{alert.level === "high" ? "Prioritaire" : alert.level === "medium" ? "À suivre" : "Information"}</span><h4 className="text-[12px] font-semibold text-slate-800">{alert.title}</h4></div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{alert.detail}</p>
                  <p className="mt-2 text-[11px] leading-relaxed"><span className="font-semibold text-slate-700">Action proposée : </span><span className="text-slate-600">{alert.action}</span></p>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Indicateurs de cadrage" subtitle="Montants en MDH · Récapitulatif des principaux constats calculés sur le périmètre sélectionné.">
            <TableShell>
              <thead><tr><Th>Indicateur</Th><Th right>Valeur</Th><Th>Interprétation</Th></tr></thead>
              <tbody>
                <tr><Td className="font-medium">Taux d'engagement / CP</Td><Td right>{fmtPct(totals.tauxEng)}</Td><Td>Montant engagé rapporté aux crédits de paiement.</Td></tr>
                <tr><Td className="font-medium">Taux d'ordonnancement / CP</Td><Td right>{fmtPct(totals.tauxOrd)}</Td><Td>Montant ordonnancé rapporté aux crédits de paiement.</Td></tr>
                <tr><Td className="font-medium">Reste à ordonnancer</Td><Td right>{fmtMDH(riskSummary.gap)}</Td><Td>Somme des écarts positifs entre engagements et ordonnancements.</Td></tr>
                <tr><Td className="font-medium">Part du Top {topN} prestataires</Td><Td right>{fmtPct(providerTopShare)}</Td><Td>Concentration des engagements sur les premiers prestataires.</Td></tr>
                <tr><Td className="font-medium">Égalité paiements / ordonnancements</Td><Td right>{fmtPct(riskSummary.paymentOrdEquality)}</Td><Td>Contrôle de cohérence des champs importés ; à vérifier dans le fichier source.</Td></tr>
              </tbody>
            </TableShell>
          </Panel>
        </div>
      )}

      <p className="text-[10px] leading-relaxed text-slate-400">Méthodologie : les ratios sont recalculés à partir des montants agrégés. Les seuils d'alerte sont des critères de gestion paramétrés pour le repérage et doivent être validés par les services compétents. Les montants pluriannuels peuvent inclure la reprise d'un même engagement dans plusieurs situations annuelles.</p>
    </div>
  );
}
