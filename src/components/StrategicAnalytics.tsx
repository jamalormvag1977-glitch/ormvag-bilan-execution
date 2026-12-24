"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { EngagementRow } from "@/lib/types";
import { fmtCompactMAD, fmtInt, fmtMAD, fmtMDH, fmtPct, safeDiv } from "@/lib/format";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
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

type FlatRow = EngagementRow & { exercice: string };
type ModuleId =
  | "trajectoire" | "programmes" | "entites" | "structure" | "nonengages"
  | "ce" | "projets" | "physique" | "territoire" | "programmation"
  | "reamenagements" | "prestataires" | "risques" | "previsions" | "qualite";
type MoneyKey = "cpTotal" | "engTotal" | "ordonTotal" | "payTotal";
type GroupRow = { name: string; count: number; cp: number; eng: number; ord: number; pay: number; ce: number; part: number };

const MODULES: Array<{ id: ModuleId; label: string; short: string; group: string }> = [
  { id: "trajectoire", label: "Trajectoire financière", short: "Trajectoire", group: "Performance financière" },
  { id: "programmes", label: "Comparaison par programme", short: "Programmes", group: "Performance financière" },
  { id: "entites", label: "Comparaison par entité", short: "Entités", group: "Performance financière" },
  { id: "structure", label: "Structure CP et CE", short: "Structure CP/CE", group: "Performance financière" },
  { id: "nonengages", label: "Crédits non engagés", short: "Non engagés", group: "Consommation et engagements" },
  { id: "ce", label: "Suivi des crédits d'engagement", short: "Crédits CE", group: "Consommation et engagements" },
  { id: "projets", label: "Projets et prestations", short: "Projets", group: "Portefeuille des investissements" },
  { id: "physique", label: "Performance physique-financière", short: "Physique / financier", group: "Portefeuille des investissements" },
  { id: "territoire", label: "Répartition territoriale", short: "Territoires", group: "Portefeuille des investissements" },
  { id: "programmation", label: "Programmation pluriannuelle", short: "Programmation", group: "Portefeuille des investissements" },
  { id: "reamenagements", label: "Réaménagements budgétaires", short: "Réaménagements", group: "Gouvernance et risques" },
  { id: "prestataires", label: "Prestataires et marchés", short: "Prestataires", group: "Gouvernance et risques" },
  { id: "risques", label: "Risques et alertes", short: "Risques", group: "Gouvernance et risques" },
  { id: "previsions", label: "Prévisions et scénarios", short: "Prévisions", group: "Anticipation et fiabilité" },
  { id: "qualite", label: "Qualité et fiabilité des données", short: "Qualité données", group: "Anticipation et fiabilité" },
];

const PALETTE = ["#047857", "#0f766e", "#0284c7", "#6366f1", "#d97706", "#e11d48", "#64748b", "#14b8a6", "#8b5cf6", "#84cc16"];
const n = (v: number | null | undefined) => typeof v === "number" && Number.isFinite(v) ? v : 0;
const clean = (v: string | null | undefined) => (v || "").trim();
const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleUpperCase("fr").replace(/\s+/g, " ").trim();
const yearFrom = (value: string) => {
  const match = String(value || "").match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : null;
};
const sum = (rows: EngagementRow[], key: MoneyKey) => rows.reduce((acc, row) => acc + n(row[key]), 0);
const sumField = (rows: EngagementRow[], key: keyof EngagementRow) => rows.reduce((acc, row) => acc + n(row[key] as number | null), 0);

function downloadCsv(filename: string, headers: Array<string>, rows: Array<Array<string | number>>) {
  const line = (values: Array<string | number>) => values.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";");
  const csv = "\uFEFF" + [line(headers), ...rows.map(line)].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-3"><h3 className="text-[13px] font-semibold text-slate-800">{title}</h3>{subtitle && <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-400">{subtitle}</p>}</div>
    {children}
  </section>;
}

function Metric({ label, value, detail, tone = "slate" }: { label: string; value: string; detail?: string; tone?: "slate" | "green" | "amber" | "blue" | "rose" }) {
  const tones = { slate: "border-slate-200 bg-white", green: "border-emerald-100 bg-emerald-50/60", amber: "border-amber-100 bg-amber-50/60", blue: "border-sky-100 bg-sky-50/60", rose: "border-rose-100 bg-rose-50/60" };
  return <div className={`min-w-0 rounded-xl border p-3 shadow-sm ${tones[tone]}`}>
    <p className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className="tnum mt-1.5 break-words text-[18px] font-bold leading-tight text-slate-900">{value}</p>
    {detail && <p className="mt-1 text-[10px] leading-snug text-slate-500">{detail}</p>}
  </div>;
}

function DataTable({ headers, rows, empty = "Aucune donnée pour ce périmètre." }: { headers: string[]; rows: Array<Array<ReactNode>>; empty?: string }) {
  return <div className="w-full overflow-x-auto rounded-lg border border-slate-100">
    <table className="w-full border-collapse text-left text-[10px] leading-tight">
      <thead className="bg-slate-50"><tr>{headers.map((h, i) => <th key={`${h}-${i}`} className={`whitespace-normal px-2 py-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500 ${i > 0 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((row, i) => <tr key={i} className="border-t border-slate-100 hover:bg-slate-50/70">{row.map((cell, j) => <td key={j} className={`px-2 py-2 align-top text-slate-700 ${j > 0 ? "text-right tnum" : "text-left"}`}>{cell}</td>)}</tr>) : <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-[11px] text-slate-400">{empty}</td></tr>}</tbody>
    </table>
  </div>;
}

function Notice({ title, children, tone = "amber" }: { title: string; children: ReactNode; tone?: "amber" | "blue" | "slate" }) {
  const classes = tone === "blue" ? "border-sky-200 bg-sky-50 text-sky-900" : tone === "slate" ? "border-slate-200 bg-slate-50 text-slate-800" : "border-amber-200 bg-amber-50 text-amber-900";
  return <div className={`rounded-xl border p-3.5 ${classes}`}><p className="text-[11.5px] font-semibold">{title}</p><div className="mt-1 text-[10.5px] leading-relaxed opacity-90">{children}</div></div>;
}

function groupRows(rows: EngagementRow[], keyFn: (row: EngagementRow) => string): GroupRow[] {
  const map = new Map<string, GroupRow>();
  for (const row of rows) {
    const name = clean(keyFn(row)) || "Non renseigné";
    const g = map.get(name) ?? { name, count: 0, cp: 0, eng: 0, ord: 0, pay: 0, ce: 0, part: 0 };
    g.count += 1;
    g.cp += n(row.cpTotal);
    g.eng += n(row.engTotal);
    g.ord += n(row.ordonTotal);
    g.pay += n(row.payTotal);
    g.ce += n(row.ceTotal);
    map.set(name, g);
  }
  const total = [...map.values()].reduce((acc, row) => acc + row.cp, 0);
  return [...map.values()].map((row) => ({ ...row, part: total ? row.cp / total * 100 : 0 })).sort((a, b) => b.cp - a.cp || a.name.localeCompare(b.name, "fr", { numeric: true }));
}

function MissingData({ area, fields }: { area: string; fields: string[] }) {
  return <div className="space-y-3">
    <Notice title={`${area} : données non présentes dans le fichier importé`} tone="blue">
      Cette analyse est prévue dans la V28, mais elle ne peut pas être calculée de manière fiable à partir des colonnes disponibles. Aucun résultat fictif n'est affiché.
    </Notice>
    <Panel title="Données à intégrer pour activer cette analyse" subtitle="Ces champs pourront être ajoutés au référentiel de suivi des projets et prestations.">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{fields.map((field) => <div key={field} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-700"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />{field}</div>)}</div>
    </Panel>
  </div>;
}

export default function StrategicAnalytics({ datasets, years }: { datasets: Record<string, EngagementRow[]>; years: string[] }) {
  const [module, setModule] = useState<ModuleId>("trajectoire");
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedProgramme, setSelectedProgramme] = useState("all");
  const [selectedEntity, setSelectedEntity] = useState("all");
  const [selectedProject, setSelectedProject] = useState("all");
  const [selectedSubProject, setSelectedSubProject] = useState("all");
  const [selectedRubrique, setSelectedRubrique] = useState("all");
  const [topLimit, setTopLimit] = useState("10");
  const [scenarioRates, setScenarioRates] = useState({ prudent: -5, central: 0, favorable: 5 });
  const latestYear = years[years.length - 1] ?? "";
  const snapshotYear = selectedYear === "all" ? latestYear : selectedYear;
  const topN = Number(topLimit) || 10;

  const flatRows = useMemo<FlatRow[]>(() => years.flatMap((year) => (datasets[year] ?? []).map((row) => ({ ...row, exercice: year }))), [datasets, years]);
  const programmes = useMemo(() => [...new Set(flatRows.map((r) => clean(r.programme)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [flatRows]);
  const entities = useMemo(() => [...new Set(flatRows.map((r) => clean(r.entite)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [flatRows]);

  const filterRows = useCallback((rows: EngagementRow[]) => rows.filter((row) =>
    (selectedProgramme === "all" || row.programme === selectedProgramme) &&
    (selectedEntity === "all" || row.entite === selectedEntity)
  ), [selectedProgramme, selectedEntity]);
  const scopedRows = useMemo(() => filterRows(selectedYear === "all" ? flatRows : (datasets[selectedYear] ?? [])), [flatRows, datasets, selectedYear, filterRows]);
  const snapshotRows = useMemo(() => filterRows(datasets[snapshotYear] ?? []), [datasets, snapshotYear, filterRows]);

  // Filtres hiérarchiques propres à l'analyse par projet.
  const projectOptions = useMemo(() => [...new Set(scopedRows.map((r) => clean(r.projets)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [scopedRows]);
  const projectRows = useMemo(() => scopedRows.filter((r) => selectedProject === "all" || clean(r.projets) === selectedProject), [scopedRows, selectedProject]);
  const subProjectOptions = useMemo(() => [...new Set(projectRows.map((r) => clean(r.sousProjet) || "Non renseigné"))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [projectRows]);
  const subProjectRows = useMemo(() => projectRows.filter((r) => selectedSubProject === "all" || (clean(r.sousProjet) || "Non renseigné") === selectedSubProject), [projectRows, selectedSubProject]);
  const rubriqueOptions = useMemo(() => [...new Set(subProjectRows.map((r) => clean(r.rubrique) || "Non renseignée"))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [subProjectRows]);
  const projectAnalysisRows = useMemo(() => subProjectRows.filter((r) => selectedRubrique === "all" || (clean(r.rubrique) || "Non renseignée") === selectedRubrique), [subProjectRows, selectedRubrique]);

  const yearlyStats = useMemo(() => years.map((year) => {
    const rows = filterRows(datasets[year] ?? []);
    const cp = sum(rows, "cpTotal");
    const eng = sum(rows, "engTotal");
    const ord = sum(rows, "ordonTotal");
    const pay = sum(rows, "payTotal");
    return { year, count: rows.length, cp, eng, ord, pay, ce: sumField(rows, "ceTotal"), tauxEng: safeDiv(eng, cp), tauxOrd: safeDiv(ord, cp), tauxPay: safeDiv(pay, cp) };
  }), [datasets, years, filterRows]);

  const currentTotals = useMemo(() => ({
    cp: sum(snapshotRows, "cpTotal"), eng: sum(snapshotRows, "engTotal"), ord: sum(snapshotRows, "ordonTotal"), pay: sum(snapshotRows, "payTotal"),
    ce: sumField(snapshotRows, "ceTotal"), cpReports: sumField(snapshotRows, "cpReports"), cpConsolides: sumField(snapshotRows, "cpConsolides"), cpNouveaux: sumField(snapshotRows, "cpNouveaux"),
    credOuverts: sumField(snapshotRows, "credOuverts"), credEngages: sumField(snapshotRows, "credEngages"),
  }), [snapshotRows]);

  const programmeGroups = useMemo(() => groupRows(scopedRows, (r) => r.programme), [scopedRows]);
  const entityGroups = useMemo(() => groupRows(scopedRows, (r) => r.entite), [scopedRows]);
  const projectGroupLabel = selectedRubrique !== "all" ? "Objet / désignation" : selectedSubProject !== "all" ? "Rubrique" : selectedProject !== "all" ? "Sous-projet" : "Projet";
  const projectGroups = useMemo(() => groupRows(projectAnalysisRows, (r) =>
    selectedRubrique !== "all" ? (r.objet || "Objet non renseigné") :
    selectedSubProject !== "all" ? (r.rubrique || "Rubrique non renseignée") :
    selectedProject !== "all" ? (r.sousProjet || "Sous-projet non renseigné") : r.projets
  ), [projectAnalysisRows, selectedRubrique, selectedSubProject, selectedProject]);
  const sourceGroups = useMemo(() => groupRows(scopedRows, (r) => r.sourceFinancement || r.source), [scopedRows]);

  const nonEngagedRows = useMemo(() => snapshotRows.map((row) => ({
    ...row,
    nonEngaged: Math.max(n(row.cpTotal) - n(row.engTotal), 0),
    overCp: Math.max(n(row.engTotal) - n(row.cpTotal), 0),
  })).filter((row) => row.nonEngaged > 0.01 || row.overCp > 0.01).sort((a, b) => b.nonEngaged - a.nonEngaged || b.overCp - a.overCp), [snapshotRows]);
  const nonEngagedTotal = nonEngagedRows.reduce((acc, row) => acc + row.nonEngaged, 0);
  const overCpTotal = nonEngagedRows.reduce((acc, row) => acc + row.overCp, 0);

  const ceByYear = useMemo(() => years.map((year) => {
    const rows = filterRows(datasets[year] ?? []);
    const ceCons = sumField(rows, "ceConsolides");
    const ceNew = sumField(rows, "ceNouveaux");
    const opened = sumField(rows, "credOuverts");
    const engaged = sumField(rows, "credEngages");
    return { year, ceCons, ceNew, ceTotal: ceCons + ceNew, opened, engaged, rate: safeDiv(engaged, opened) };
  }), [datasets, years, filterRows]);

  const agedRows = useMemo(() => snapshotRows.map((row) => {
    const start = yearFrom(row.anneeDemarrage);
    const age = start === null ? null : Math.max(Number(snapshotYear) - start, 0);
    const remaining = Math.max(n(row.engTotal) - n(row.ordonTotal), 0);
    return { ...row, start, age, remaining };
  }).filter((row) => row.age !== null && row.age >= 2 && row.remaining > 0.01).sort((a, b) => b.remaining - a.remaining), [snapshotRows, snapshotYear]);

  const providerGroups = useMemo(() => {
    const map = new Map<string, { name: string; cp: number; eng: number; ord: number; pay: number; count: number; refs: Set<string>; natures: Set<string> }>();
    for (const row of scopedRows) {
      const name = clean(row.prestataire) || clean(row.beneficiaire) || "Non renseigné";
      const key = norm(name);
      const group = map.get(key) ?? { name, cp: 0, eng: 0, ord: 0, pay: 0, count: 0, refs: new Set<string>(), natures: new Set<string>() };
      group.cp += n(row.cpTotal); group.eng += n(row.engTotal); group.ord += n(row.ordonTotal); group.pay += n(row.payTotal); group.count += 1;
      if (clean(row.numEngagement)) group.refs.add(`${(row as FlatRow).exercice ?? selectedYear}|${clean(row.numEngagement)}`);
      if (clean(row.nature)) group.natures.add(clean(row.nature));
      map.set(key, group);
    }
    const groups = [...map.values()].map((g) => ({ name: g.name, cp: g.cp, eng: g.eng, ord: g.ord, pay: g.pay, count: g.count, refs: g.refs.size, natures: [...g.natures].join(", ") })).sort((a, b) => b.eng - a.eng);
    const identified = groups.filter((g) => norm(g.name) !== "NON RENSEIGNE");
    const total = identified.reduce((acc, g) => acc + g.eng, 0);
    return groups.map((g) => ({ ...g, share: total ? g.eng / total * 100 : 0 }));
  }, [scopedRows, selectedYear]);

  const programmingGroups = useMemo(() => {
    const map = new Map<number | string, { year: number | string; count: number; cp: number; eng: number; ord: number; remaining: number }>();
    for (const row of snapshotRows) {
      const start = yearFrom(row.anneeDemarrage);
      const key: number | string = start ?? "Non renseignée";
      const g = map.get(key) ?? { year: key, count: 0, cp: 0, eng: 0, ord: 0, remaining: 0 };
      g.count += 1; g.cp += n(row.cpTotal); g.eng += n(row.engTotal); g.ord += n(row.ordonTotal); g.remaining += Math.max(n(row.engTotal) - n(row.ordonTotal), 0);
      map.set(key, g);
    }
    return [...map.values()].sort((a, b) => String(a.year).localeCompare(String(b.year), "fr", { numeric: true }));
  }, [snapshotRows]);

  const physicalRows = useMemo(() => snapshotRows.filter((row) =>
    typeof row.ciblePhysique === "number" && typeof row.realisationPhysique === "number"
  ).map((row) => ({
    ...row,
    physicalRate: typeof row.tauxPhysique === "number" ? row.tauxPhysique : safeDiv(n(row.realisationPhysique), n(row.ciblePhysique)),
  })), [snapshotRows]);
  const physicalByUnit = useMemo(() => {
    const map = new Map<string, { unit: string; count: number; target: number; actual: number }>();
    for (const row of physicalRows) {
      const unit = clean(row.unitePhysique) || "Unité non renseignée";
      const group = map.get(unit) ?? { unit, count: 0, target: 0, actual: 0 };
      group.count += 1; group.target += n(row.ciblePhysique); group.actual += n(row.realisationPhysique);
      map.set(unit, group);
    }
    return [...map.values()].sort((a, b) => a.unit.localeCompare(b.unit, "fr"));
  }, [physicalRows]);
  const territoryGroups = useMemo(() => {
    const map = new Map<string, { name: string; province: string; commune: string; count: number; cp: number; eng: number; ord: number; area: number; beneficiaries: number }>();
    for (const row of snapshotRows) {
      const province = clean(row.province); const commune = clean(row.commune);
      const sector = clean(row.secteurIrrigation); const station = clean(row.station);
      const location = [province, commune, sector, station].filter(Boolean).join(" · ") || clean(row.localisation);
      if (!location) continue;
      const group = map.get(location) ?? { name: location, province, commune, count: 0, cp: 0, eng: 0, ord: 0, area: 0, beneficiaries: 0 };
      group.count += 1; group.cp += n(row.cpTotal); group.eng += n(row.engTotal); group.ord += n(row.ordonTotal);
      group.area += n(row.superficieHa); group.beneficiaries += n(row.beneficiairesCount);
      map.set(location, group);
    }
    return [...map.values()].sort((a, b) => b.cp - a.cp);
  }, [snapshotRows]);
  const reallocationRows = useMemo(() => snapshotRows.filter((row) =>
    row.montantReamenagement !== null && row.montantReamenagement !== undefined ||
    Boolean(clean(row.versionBudget) || clean(row.imputationOrigine) || clean(row.imputationDestination) || clean(row.motifReamenagement))
  ).sort((a, b) => n(b.montantReamenagement) - n(a.montantReamenagement)), [snapshotRows]);

  const riskRows = useMemo(() => snapshotRows.map((row) => {
    const cp = n(row.cpTotal), eng = n(row.engTotal), ord = n(row.ordonTotal);
    const remaining = Math.max(eng - ord, 0);
    const nonEngaged = Math.max(cp - eng, 0);
    const rate = safeDiv(ord, cp);
    const alerts: string[] = [];
    if (eng > 0 && ord <= 0.01) alerts.push("Engagement sans ordonnancement");
    if (remaining > 0.01) alerts.push("Reliquat engagé à suivre");
    if (cp > 0 && (rate ?? 0) < 30) alerts.push("Ordonnancement inférieur à 30 %");
    if (!clean(row.entite)) alerts.push("Entité non renseignée");
    if (!clean(row.numEngagement)) alerts.push("Référence d'engagement absente");
    return { ...row, remaining, nonEngaged, rate, alerts };
  }).filter((row) => row.alerts.length).sort((a, b) => b.remaining - a.remaining || b.nonEngaged - a.nonEngaged), [snapshotRows]);

  const quality = useMemo(() => {
    const fields: Array<{ label: string; missing: (r: EngagementRow) => boolean }> = [
      { label: "Programme", missing: (r) => !clean(r.programme) },
      { label: "Projet / catégorie", missing: (r) => !clean(r.projets) },
      { label: "Rubrique", missing: (r) => !clean(r.rubrique) },
      { label: "N° engagement", missing: (r) => !clean(r.numEngagement) },
      { label: "Année de démarrage", missing: (r) => !clean(r.anneeDemarrage) },
      { label: "Prestataire", missing: (r) => !clean(r.prestataire) && !clean(r.beneficiaire) },
      { label: "Entité", missing: (r) => !clean(r.entite) },
      { label: "Source", missing: (r) => !clean(r.source) },
    ];
    const missing = fields.map((f) => ({ label: f.label, count: snapshotRows.filter(f.missing).length }));
    const comparable = snapshotRows.filter((r) => r.payTotal !== null && r.payTotal !== undefined && r.ordonTotal !== null && r.ordonTotal !== undefined);
    const samePayOrd = comparable.filter((r) => Math.abs(n(r.payTotal) - n(r.ordonTotal)) < 0.01).length;
    const checks = [
      { label: "CP = consolidés + nouveaux", count: snapshotRows.filter((r) => r.cp !== null && r.cpConsolides !== null && r.cpNouveaux !== null && Math.abs(n(r.cp) - n(r.cpConsolides) - n(r.cpNouveaux)) > 0.01).length },
      { label: "Total CP = reports + CP", count: snapshotRows.filter((r) => r.cpTotal !== null && r.cpReports !== null && r.cp !== null && Math.abs(n(r.cpTotal) - n(r.cpReports) - n(r.cp)) > 0.01).length },
      { label: "Total CE = CE consolidés + CE nouveaux", count: snapshotRows.filter((r) => r.ceTotal !== null && r.ceConsolides !== null && r.ceNouveaux !== null && Math.abs(n(r.ceTotal) - n(r.ceConsolides) - n(r.ceNouveaux)) > 0.01).length },
    ];
    return { missing, checks, comparable: comparable.length, samePayOrd, equalityRate: comparable.length ? samePayOrd / comparable.length * 100 : null };
  }, [snapshotRows]);

  const scenarios = useMemo(() => {
    const baseYear = selectedYear === "all" ? latestYear : selectedYear;
    const last = yearlyStats.find((row) => row.year === baseYear) ?? yearlyStats[yearlyStats.length - 1];
    if (!last) return [];
    return [
      { key: "prudent", label: "Prudent", delta: scenarioRates.prudent, tone: "amber" as const },
      { key: "central", label: "Central", delta: scenarioRates.central, tone: "blue" as const },
      { key: "favorable", label: "Accélération", delta: scenarioRates.favorable, tone: "green" as const },
    ].map((s) => ({ ...s, cp: last.cp * (1 + s.delta / 100), eng: last.cp * (1 + s.delta / 100) * ((last.tauxEng ?? 0) / 100), ord: last.cp * (1 + s.delta / 100) * ((last.tauxOrd ?? 0) / 100) }));
  }, [yearlyStats, scenarioRates, selectedYear, latestYear]);

  const moduleInfo = MODULES.find((item) => item.id === module)!;
  const selectedLabel = selectedYear === "all" ? `toutes les années (${years[0]}–${latestYear})` : `exercice ${selectedYear}`;
  const currentScopeLabel = module === "trajectoire" ? `série complète ${years[0]}–${latestYear}` : selectedYear === "all" ? `situation de référence ${snapshotYear}` : `exercice ${selectedYear}`;

  const exportCurrent = () => {
    if (module === "trajectoire") {
      downloadCsv("V29_trajectoire_financiere.csv", ["Exercice", "CP DH", "Engagements DH", "Ordonnancements DH", "Paiements DH", "CE DH", "Taux ENG %", "Taux ORD %", "Taux PAY %"], yearlyStats.map((r) => [r.year, r.cp, r.eng, r.ord, r.pay, r.ce, r.tauxEng ?? "", r.tauxOrd ?? "", r.tauxPay ?? ""]));
    } else if (module === "programmes" || module === "entites" || module === "projets") {
      const groups = module === "programmes" ? programmeGroups : module === "entites" ? entityGroups : projectGroups;
      downloadCsv(`V29_${module}.csv`, ["Libellé", "CP DH", "Engagements DH", "Ordonnancements DH", "Paiements DH", "CE DH", "Taux ENG/CP %", "Taux ORD/CP %", "Part CP %"], groups.map((r) => [r.name, r.cp, r.eng, r.ord, r.pay, r.ce, safeDiv(r.eng, r.cp) ?? "", safeDiv(r.ord, r.cp) ?? "", r.part]));
    } else if (module === "structure") {
      downloadCsv("V29_structure_CP_CE.csv", ["Type", "Libellé", "Montant DH", "CP DH", "Engagements DH", "Ordonnancements DH", "Part CP %"], [["CP", "Reports", currentTotals.cpReports, currentTotals.cpReports, 0, 0, safeDiv(currentTotals.cpReports,currentTotals.cp) ?? ""], ["CP", "Consolidés", currentTotals.cpConsolides, currentTotals.cpConsolides, 0, 0, safeDiv(currentTotals.cpConsolides,currentTotals.cp) ?? ""], ["CP", "Nouveaux", currentTotals.cpNouveaux, currentTotals.cpNouveaux, 0, 0, safeDiv(currentTotals.cpNouveaux,currentTotals.cp) ?? ""], ["CP", "Total CP", currentTotals.cp, currentTotals.cp, currentTotals.eng, currentTotals.ord, 100], ["CE", "Total CE / crédits ouverts", currentTotals.ce, 0, currentTotals.credEngages, 0, ""], ...sourceGroups.map((r) => ["Source", r.name, r.cp, r.cp, r.eng, r.ord, r.part])]);
    } else if (module === "nonengages") {
      downloadCsv("V29_credits_non_engages.csv", ["Exercice", "Programme", "Projet", "Rubrique", "N° engagement", "Objet", "Entité", "Prestataire", "CP DH", "Engagement DH", "CP non engagé estimé DH", "Engagement au-delà CP DH"], nonEngagedRows.map((r) => [snapshotYear, r.programme, r.projets, r.rubrique, r.numEngagement, r.objet, r.entite, r.prestataire || r.beneficiaire, n(r.cpTotal), n(r.engTotal), r.nonEngaged, r.overCp]));
    } else if (module === "ce") {
      downloadCsv("V29_suivi_CE.csv", ["Exercice", "CE consolidés DH", "CE nouveaux DH", "Total CE DH", "Crédits ouverts DH", "Crédits engagés DH", "Taux crédits engagés %", "Observation"], ceByYear.map((r) => [r.year, r.ceCons, r.ceNew, r.ceTotal, r.opened, r.engaged, r.rate ?? "", "Dans le fichier source 2020–2026, Total CE et Crédits ouverts sont identiques ; ne pas additionner les deux champs."]));
    } else if (module === "programmation") {
      downloadCsv("V29_programmation_pluriannuelle.csv", ["Année démarrage", "CP situation DH", "Engagements DH", "Ordonnancements DH", "Reliquat ENG-ORD DH"], programmingGroups.map((r) => [r.year, r.cp, r.eng, r.ord, r.remaining]));
    } else if (module === "prestataires") {
      downloadCsv("V29_prestataires_marches.csv", ["Prestataire", "Références exercice", "CP DH", "Engagements DH", "Ordonnancements DH", "Part engagements %", "Natures"], providerGroups.map((r) => [r.name, r.refs, r.cp, r.eng, r.ord, r.share, r.natures]));
    } else if (module === "risques") {
      downloadCsv("V29_risques_alertes.csv", ["Exercice", "Programme", "Projet", "Rubrique", "N° engagement", "Objet", "Entité", "CP DH", "Engagement DH", "Ordonnancement DH", "Non engagé estimé DH", "Reliquat ENG-ORD DH", "Taux ORD/CP %", "Alertes"], riskRows.map((r) => [snapshotYear, r.programme, r.projets, r.rubrique, r.numEngagement, r.objet, r.entite, n(r.cpTotal), n(r.engTotal), n(r.ordonTotal), r.nonEngaged, r.remaining, r.rate ?? "", r.alerts.join(" | ")]));
    } else if (module === "physique") {
      downloadCsv("V29_performance_physique.csv", ["Exercice", "Programme", "Projet / catégorie", "Rubrique", "N° engagement", "Objet", "Entité", "Unité", "Cible", "Réalisation", "Taux physique %"], physicalRows.map((r) => [snapshotYear, r.programme, r.projets, r.rubrique, r.numEngagement, r.objet, r.entite, r.unitePhysique ?? "", n(r.ciblePhysique), n(r.realisationPhysique), r.physicalRate ?? ""]));
    } else if (module === "territoire") {
      downloadCsv("V29_repartition_territoriale.csv", ["Localisation", "Province", "Commune", "CP DH", "Engagements DH", "Ordonnancements DH", "Superficie ha", "Bénéficiaires"], territoryGroups.map((r) => [r.name, r.province, r.commune, r.cp, r.eng, r.ord, r.area, r.beneficiaries]));
    } else if (module === "reamenagements") {
      downloadCsv("V29_reamenagements.csv", ["Exercice", "Version budget", "Imputation origine", "Imputation destination", "Montant DH", "Motif", "Date"], reallocationRows.map((r) => [snapshotYear, r.versionBudget ?? "", r.imputationOrigine ?? "", r.imputationDestination ?? "", n(r.montantReamenagement), r.motifReamenagement ?? "", r.dateReamenagement ?? ""]));
    } else if (module === "previsions") {
      downloadCsv("V29_scenarios_indicatifs.csv", ["Scénario", "Variation CP %", "CP simulés DH", "Engagements simulés DH", "Ordonnancements simulés DH"], scenarios.map((r) => [r.label, r.delta, r.cp, r.eng, r.ord]));
    } else if (module === "qualite") {
      downloadCsv("V29_qualite_donnees.csv", ["Contrôle", "Nombre de lignes concernées"], [...quality.missing, ...quality.checks].map((r) => [r.label, r.count]));
    } else {
      const message = module === "physique" ? "Données physiques absentes" : module === "territoire" ? "Localisation territoriale absente" : "Historique des versions et réaménagements absent";
      downloadCsv(`V29_${module}_donnees_a_completer.csv`, ["Analyse", "Donnée à compléter"], [[message, "À renseigner dans le référentiel de suivi des projets"]]);
    }
  };

  return <div className="space-y-4">
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700">Observatoire stratégique · V28</p><h2 className="mt-0.5 text-[15px] font-bold text-slate-900">Analyses pluriannuelles des investissements</h2><p className="mt-0.5 text-[10.5px] text-slate-500">15 axes d'analyse · Données financières 2020–2026 · Indicateurs manquants explicitement signalés</p></div>
        <button onClick={exportCurrent} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-50"><span>↓</span> Exporter l'analyse</button>
      </div>
      {module === "projets" ? <>
        <div className="mb-2 rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Filtres de l'analyse par projet</p>
          <p className="mt-0.5 text-[9.5px] text-slate-500">Les listes se mettent à jour selon le filtre précédent : programme → projet → sous-projet → rubrique.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-[10px] font-medium text-slate-500">Période / exercice<select value={selectedYear} onChange={(e) => { setSelectedYear(e.target.value); setSelectedProject("all"); setSelectedSubProject("all"); setSelectedRubrique("all"); }} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Toutes les années</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Programme<select value={selectedProgramme} onChange={(e) => { setSelectedProgramme(e.target.value); setSelectedProject("all"); setSelectedSubProject("all"); setSelectedRubrique("all"); }} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Tous les programmes</option>{programmes.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Projet<select value={selectedProject} onChange={(e) => { setSelectedProject(e.target.value); setSelectedSubProject("all"); setSelectedRubrique("all"); }} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Tous les projets</option>{projectOptions.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Sous-projet<select value={selectedSubProject} onChange={(e) => { setSelectedSubProject(e.target.value); setSelectedRubrique("all"); }} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Tous les sous-projets</option>{subProjectOptions.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Rubrique<select value={selectedRubrique} onChange={(e) => setSelectedRubrique(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Toutes les rubriques</option>{rubriqueOptions.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Entité<select value={selectedEntity} onChange={(e) => { setSelectedEntity(e.target.value); setSelectedProject("all"); setSelectedSubProject("all"); setSelectedRubrique("all"); }} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Toutes les entités</option>{entities.map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Nombre de groupes<select value={topLimit} onChange={(e) => setTopLimit(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="5">Top 5</option><option value="10">Top 10</option><option value="20">Top 20</option><option value="50">Top 50</option></select></label>
        </div>
        <p className="mt-2 text-[9.5px] text-slate-400">Périmètre filtré : {fmtInt(projectAnalysisRows.length)} lignes · {projectGroupLabel} · {selectedLabel}.</p>
      </> : <>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-[10px] font-medium text-slate-500">Période / exercice<select value={selectedYear} disabled={module === "trajectoire"} onChange={(e) => setSelectedYear(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700 disabled:bg-slate-100 disabled:text-slate-400"><option value="all">Toutes les années</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Programme<select value={selectedProgramme} onChange={(e) => setSelectedProgramme(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Tous les programmes</option>{programmes.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Entité<select value={selectedEntity} onChange={(e) => setSelectedEntity(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="all">Toutes les entités</option>{entities.map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
          <label className="text-[10px] font-medium text-slate-500">Nombre de groupes<select value={topLimit} onChange={(e) => setTopLimit(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-700"><option value="5">Top 5</option><option value="10">Top 10</option><option value="20">Top 20</option><option value="50">Top 50</option></select></label>
        </div>
        <p className="mt-2 text-[9.5px] text-slate-400">Périmètre sélectionné : {selectedLabel} · {fmtInt(scopedRows.length)} lignes. Les analyses de stock (ancienneté et crédits non engagés) utilisent la dernière situation disponible : {snapshotYear}.</p>
      </>}</div>
    </div>

    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-5">
      {MODULES.map((item, index) => <button key={item.id} onClick={() => setModule(item.id)} className={`min-h-[48px] rounded-lg border px-2.5 py-2 text-left transition ${module === item.id ? "border-emerald-700 bg-emerald-800 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50"}`}><span className={`block text-[8.5px] font-semibold uppercase tracking-wide ${module === item.id ? "text-emerald-200" : "text-slate-400"}`}>{String(index + 1).padStart(2, "0")} · {item.group}</span><span className="mt-0.5 block text-[10.5px] font-semibold leading-tight">{item.short}</span></button>)}
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-[16px] font-bold text-slate-900">{moduleInfo.label}</h3><p className="mt-0.5 text-[10.5px] text-slate-500">Lecture calculée à partir du classeur importé · {currentScopeLabel}.</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9.5px] font-medium text-slate-500">{fmtInt(snapshotRows.length)} lignes dans la situation de référence</span></div>

    {module === "trajectoire" && <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="CP cumulés des situations" value={fmtCompactMAD(yearlyStats.reduce((a, r) => a + r.cp, 0))} detail="Somme des exercices, pas un stock unique" tone="blue"/><Metric label="Engagements cumulés" value={fmtCompactMAD(yearlyStats.reduce((a, r) => a + r.eng, 0))} tone="green"/><Metric label="Ordonnancements cumulés" value={fmtCompactMAD(yearlyStats.reduce((a, r) => a + r.ord, 0))} tone="blue"/><Metric label="Taux ORD global pondéré" value={fmtPct(safeDiv(yearlyStats.reduce((a,r)=>a+r.ord,0), yearlyStats.reduce((a,r)=>a+r.cp,0)))} detail="Ordonnancements cumulés / CP cumulés" tone="amber"/></div>
      <Panel title="Évolution annuelle des montants" subtitle="Montants en MDH · Les exercices sont analysés séparément avant toute consolidation."><div className="h-[330px] w-full"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={yearlyStats.map((r)=>({ ...r, cpM:r.cp/1e6, engM:r.eng/1e6, ordM:r.ord/1e6, payM:r.pay/1e6 }))} margin={{top:8,right:12,left:0,bottom:4}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false}/><XAxis dataKey="year" tick={{fontSize:10}}/><YAxis tick={{fontSize:9}} tickFormatter={(v:number)=>`${v} M`}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR",{maximumFractionDigits:2})} MDH`}/><Legend wrapperStyle={{fontSize:10}}/><Bar dataKey="cpM" name="CP" fill="#0f766e" radius={[3,3,0,0]}/><Line dataKey="engM" name="Engagements" stroke="#2563eb" strokeWidth={2} dot={{r:3}}/><Line dataKey="ordM" name="Ordonnancements" stroke="#d97706" strokeWidth={2} dot={{r:3}}/><Line dataKey="payM" name="Paiements" stroke="#8b5cf6" strokeWidth={2} dot={{r:3}}/></ComposedChart></ResponsiveContainer></div></Panel>
      <Panel title="Évolution des taux d'exécution" subtitle="Ratios recalculés à partir des montants annuels totalisés, et non par moyenne des taux individuels."><div className="h-[260px] w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={yearlyStats} margin={{top:8,right:12,left:0,bottom:4}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false}/><XAxis dataKey="year" tick={{fontSize:10}}/><YAxis domain={[0,100]} tickFormatter={(v:number)=>`${v}%`} tick={{fontSize:9}}/><Tooltip formatter={(v:unknown)=>fmtPct(Number(v))}/><Legend wrapperStyle={{fontSize:10}}/><Line dataKey="tauxEng" name="Taux ENG / CP" stroke="#0f766e" strokeWidth={2.5}/><Line dataKey="tauxOrd" name="Taux ORD / CP" stroke="#2563eb" strokeWidth={2.5}/><Line dataKey="tauxPay" name="Taux PAY / CP" stroke="#d97706" strokeWidth={2.5}/></LineChart></ResponsiveContainer></div></Panel>
      <DataTable headers={["Exercice","CP (MDH)","ENG (MDH)","Taux ENG","ORD (MDH)","Taux ORD","PAY (MDH)","Taux PAY"]} rows={yearlyStats.map(r=>[r.year,fmtMDH(r.cp),fmtMDH(r.eng),fmtPct(r.tauxEng),fmtMDH(r.ord),fmtPct(r.tauxOrd),fmtMDH(r.pay),fmtPct(r.tauxPay)])}/>
      <Notice title="Précaution de lecture">Le cumul 2020–2026 additionne les situations annuelles. Il ne représente pas nécessairement un portefeuille d'engagements uniques : une même référence peut être reprise sur plusieurs exercices.</Notice>
    </div>}

    {module === "programmes" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Programmes recensés" value={fmtInt(programmeGroups.length)}/><Metric label="CP du périmètre" value={fmtCompactMAD(programmeGroups.reduce((a,r)=>a+r.cp,0))} tone="blue"/><Metric label="Programme principal" value={programmeGroups[0]?.name ?? "—"} detail={programmeGroups[0] ? `Part CP : ${fmtPct(programmeGroups[0].part)}` : ""}/><Metric label="Taux ORD global" value={fmtPct(safeDiv(sum(scopedRows,"ordonTotal"),sum(scopedRows,"cpTotal")))} tone="green"/></div><Panel title="Comparaison des programmes" subtitle="Classement selon les CP du périmètre sélectionné."><div className="h-[320px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={programmeGroups.slice(0,topN).map(r=>({...r,label:`Programme ${r.name}`,cpM:r.cp/1e6}))} layout="vertical" margin={{top:4,right:14,left:10,bottom:4}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false}/><XAxis type="number" tickFormatter={(v:number)=>`${v} M`} tick={{fontSize:9}}/><YAxis type="category" dataKey="label" width={115} tick={{fontSize:10}}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Bar dataKey="cpM" name="CP (MDH)" fill="#0f766e" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer></div></Panel><DataTable headers={["Programme","CP (MDH)","Part CP","ENG (MDH)","Taux ENG","ORD (MDH)","Taux ORD","PAY (MDH)"]} rows={programmeGroups.map(r=>[r.name,fmtMDH(r.cp),fmtPct(r.part),fmtMDH(r.eng),fmtPct(safeDiv(r.eng,r.cp)),fmtMDH(r.ord),fmtPct(safeDiv(r.ord,r.cp)),fmtMDH(r.pay)])}/><p className="text-[9.5px] text-slate-400">Le classement est recalculé après application des filtres. Le cumul toutes années additionne les situations de chaque exercice.</p></div>}

    {module === "entites" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Entités recensées" value={fmtInt(entityGroups.length)}/><Metric label="CP du périmètre" value={fmtCompactMAD(entityGroups.reduce((a,r)=>a+r.cp,0))} tone="blue"/><Metric label="Entité principale" value={entityGroups[0]?.name ?? "—"} detail={entityGroups[0] ? `Part CP : ${fmtPct(entityGroups[0].part)}` : ""}/><Metric label="Reliquat ENG–ORD" value={fmtCompactMAD(Math.max(sum(scopedRows,"engTotal")-sum(scopedRows,"ordonTotal"),0))} tone="amber"/></div><Panel title="Classement des entités" subtitle="Les comparaisons doivent être interprétées en tenant compte de l'évolution des attributions et des périmètres de responsabilité."><div className="h-[340px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={entityGroups.slice(0,topN).map(r=>({...r,label:r.name.length>24?`${r.name.slice(0,22)}…`:r.name,cpM:r.cp/1e6,ordM:r.ord/1e6}))} layout="vertical" margin={{top:4,right:14,left:12,bottom:4}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false}/><XAxis type="number" tickFormatter={(v:number)=>`${v} M`} tick={{fontSize:9}}/><YAxis type="category" dataKey="label" width={120} tick={{fontSize:9.5}}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Legend wrapperStyle={{fontSize:9}}/><Bar dataKey="cpM" name="CP" fill="#0f766e"/><Bar dataKey="ordM" name="Ordonnancements" fill="#d97706"/></BarChart></ResponsiveContainer></div></Panel><DataTable headers={["Entité","CP (MDH)","Part CP","ENG (MDH)","Taux ENG","ORD (MDH)","Taux ORD","PAY (MDH)"]} rows={entityGroups.map(r=>[r.name,fmtMDH(r.cp),fmtPct(r.part),fmtMDH(r.eng),fmtPct(safeDiv(r.eng,r.cp)),fmtMDH(r.ord),fmtPct(safeDiv(r.ord,r.cp)),fmtMDH(r.pay)])}/></div>}

    {module === "structure" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="CP reports" value={fmtCompactMAD(currentTotals.cpReports)} tone="blue"/><Metric label="CP consolidés" value={fmtCompactMAD(currentTotals.cpConsolides)}/><Metric label="CP nouveaux" value={fmtCompactMAD(currentTotals.cpNouveaux)} tone="green"/><Metric label="Total CP" value={fmtCompactMAD(currentTotals.cp)} tone="blue"/></div><div className="grid gap-3 lg:grid-cols-2"><Panel title="Composition des CP" subtitle={`Situation ${snapshotYear} · reports, consolidés et nouveaux.`}><div className="h-[280px] w-full"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{name:"Reports",value:currentTotals.cpReports},{name:"Consolidés",value:currentTotals.cpConsolides},{name:"Nouveaux",value:currentTotals.cpNouveaux}].filter(x=>x.value>0)} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2}>{[0,1,2].map((i)=><Cell key={i} fill={PALETTE[i]}/>)}</Pie><Tooltip formatter={(v:unknown)=>fmtMAD(Number(v))}/><Legend wrapperStyle={{fontSize:10}}/></PieChart></ResponsiveContainer></div></Panel><Panel title="Structure des CE et crédits ouverts" subtitle="Le champ « Source » est repris tel quel ; les colonnes CE et crédits ouverts sont présentées selon leur libellé source."><div className="space-y-2"><Metric label="Total CE / crédits ouverts" value={fmtCompactMAD(currentTotals.ce)} tone="blue"/><Metric label="Crédits engagés" value={fmtCompactMAD(currentTotals.credEngages)} tone="green"/><Metric label="Taux crédits engagés / ouverts" value={fmtPct(safeDiv(currentTotals.credEngages,currentTotals.credOuverts))}/></div></Panel></div><DataTable headers={["Composante","Montant (MDH)","Part du CP"]} rows={[["Reports",fmtMDH(currentTotals.cpReports),fmtPct(safeDiv(currentTotals.cpReports,currentTotals.cp))],["Consolidés",fmtMDH(currentTotals.cpConsolides),fmtPct(safeDiv(currentTotals.cpConsolides,currentTotals.cp))],["Nouveaux",fmtMDH(currentTotals.cpNouveaux),fmtPct(safeDiv(currentTotals.cpNouveaux,currentTotals.cp))],["TOTAL CP",fmtMDH(currentTotals.cp),"100 %"],["TOTAL CE / crédits ouverts",fmtMDH(currentTotals.ce),"—"],["Crédits engagés",fmtMDH(currentTotals.credEngages),"—"]]}/><Panel title="Ventilation par source" subtitle="Champ « Source » repris du classeur, sans réinterpréter les codes. Les montants correspondent au périmètre sélectionné."><DataTable headers={["Source","CP (MDH)","ENG (MDH)","ORD (MDH)","Part CP"]} rows={sourceGroups.map(r=>[r.name,fmtMDH(r.cp),fmtMDH(r.eng),fmtMDH(r.ord),fmtPct(r.part)])}/></Panel></div>}

    {module === "nonengages" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="CP de la situation" value={fmtCompactMAD(currentTotals.cp)} tone="blue"/><Metric label="Engagements" value={fmtCompactMAD(currentTotals.eng)} tone="green"/><Metric label="CP non engagés estimés" value={fmtCompactMAD(nonEngagedTotal)} tone="amber"/><Metric label="Engagements au-delà CP" value={fmtCompactMAD(overCpTotal)} tone="rose" detail="À rapprocher des règles d'imputation et du périmètre CP/CE"/></div><Notice title="Méthode de calcul">CP non engagés estimés = max(CP total − engagements totaux, 0), calculé ligne par ligne sur la situation {snapshotYear}. Les engagements supérieurs aux CP sont isolés pour contrôle ; ils ne sont pas automatiquement qualifiés d'irréguliers.</Notice><DataTable headers={["Programme / Projet","Réf. engagement","Objet","Entité","Prestataire","CP (MDH)","ENG (MDH)","Non engagé (MDH)","ENG > CP (MDH)"]} rows={nonEngagedRows.slice(0,500).map(r=>[`${r.programme} · ${r.projets}`,r.numEngagement,r.objet,r.entite,r.prestataire||r.beneficiaire,fmtMDH(r.cpTotal),fmtMDH(r.engTotal),fmtMDH(r.nonEngaged),fmtMDH(r.overCp)])}/><p className="text-[9.5px] text-slate-400">Liste limitée à 500 lignes dans l'affichage ; l'export CSV contient toutes les lignes filtrées.</p></div>}

    {module === "ce" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="CE programmés cumulés" value={fmtCompactMAD(ceByYear.reduce((a,r)=>a+r.ceTotal,0))} tone="blue"/><Metric label="Crédits ouverts" value={fmtCompactMAD(ceByYear.reduce((a,r)=>a+r.opened,0))}/><Metric label="Crédits engagés" value={fmtCompactMAD(ceByYear.reduce((a,r)=>a+r.engaged,0))} tone="green"/><Metric label="Taux engagé / ouvert" value={fmtPct(safeDiv(ceByYear.reduce((a,r)=>a+r.engaged,0),ceByYear.reduce((a,r)=>a+r.opened,0)))}/></div><Panel title="Évolution des crédits d'engagement" subtitle="CE consolidés et CE nouveaux sont comparés aux crédits engagés ; le champ « Crédits ouverts » sert de dénominateur du taux."><div className="h-[300px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={ceByYear.map(r=>({...r,ceConsM:r.ceCons/1e6,ceNewM:r.ceNew/1e6,openM:r.opened/1e6,engagedM:r.engaged/1e6}))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false}/><XAxis dataKey="year" tick={{fontSize:10}}/><YAxis tick={{fontSize:9}} tickFormatter={(v:number)=>`${v} M`}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Legend wrapperStyle={{fontSize:9}}/><Bar dataKey="ceConsM" stackId="ce" name="CE consolidés" fill="#0f766e"/><Bar dataKey="ceNewM" stackId="ce" name="CE nouveaux" fill="#34d399"/><Bar dataKey="engagedM" name="Crédits engagés" fill="#d97706"/></BarChart></ResponsiveContainer></div></Panel><DataTable headers={["Exercice","CE consolidés","CE nouveaux","Total CE","Crédits ouverts","Crédits engagés","Taux engagé / ouvert"]} rows={ceByYear.map(r=>[r.year,fmtMDH(r.ceCons),fmtMDH(r.ceNew),fmtMDH(r.ceTotal),fmtMDH(r.opened),fmtMDH(r.engaged),fmtPct(r.rate)])}/><Notice title="Règle de lecture">Les champs « Total CE » et « Crédits ouverts » sont conservés séparément dans l’import. Dans le fichier 2020–2026 actuellement chargé, leurs montants sont identiques sur les lignes importées : ils ne doivent donc pas être additionnés. Le taux affiché est calculé comme crédits engagés / crédits ouverts.</Notice></div>}

    {module === "projets" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label={`Nombre de ${projectGroupLabel.toLowerCase()}s`} value={fmtInt(projectGroups.length)}/><Metric label="CP du périmètre" value={fmtCompactMAD(projectGroups.reduce((a,r)=>a+r.cp,0))} tone="blue"/><Metric label="Engagements" value={fmtCompactMAD(projectGroups.reduce((a,r)=>a+r.eng,0))} tone="green"/><Metric label="Reliquat ENG–ORD" value={fmtCompactMAD(Math.max(sum(projectAnalysisRows,"engTotal")-sum(projectAnalysisRows,"ordonTotal"),0))} tone="amber"/></div><Panel title={`Répartition par ${projectGroupLabel.toLowerCase()}`} subtitle="Les filtres hiérarchiques Programme → Projet → Sous-projet → Rubrique permettent d’affiner le périmètre. Le niveau affiché dépend du dernier filtre sélectionné."><div className="h-[300px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={projectGroups.slice(0,topN).map(r=>({...r,cpM:r.cp/1e6}))} margin={{top:8,right:10,left:0,bottom:20}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false}/><XAxis dataKey="name" tick={{fontSize:9}} interval={0} angle={-15} textAnchor="end" height={55}/><YAxis tick={{fontSize:9}} tickFormatter={(v:number)=>`${v} M`}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Bar dataKey="cpM" name="CP (MDH)" fill="#0f766e" radius={[3,3,0,0]}>{projectGroups.slice(0,topN).map((r,i)=><Cell key={r.name} fill={PALETTE[i%PALETTE.length]}/>)}</Bar></BarChart></ResponsiveContainer></div></Panel><DataTable headers={[projectGroupLabel,"CP (MDH)","Part CP","ENG (MDH)","ORD (MDH)","Taux ORD"]} rows={projectGroups.map(r=>[r.name,fmtMDH(r.cp),fmtPct(r.part),fmtMDH(r.eng),fmtMDH(r.ord),fmtPct(safeDiv(r.ord,r.cp))])}/><Notice title="Complément nécessaire">Pour suivre un véritable portefeuille de projets, chaque projet doit disposer d'un identifiant stable, d'un coût global approuvé, d'un échéancier CP/CE par année, de ses marchés et de ses jalons physiques.</Notice></div>}

    {module === "physique" && (physicalRows.length ? <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-3"><Metric label="Lignes avec cible et réalisation" value={fmtInt(physicalRows.length)} tone="blue"/><Metric label="Unités physiques suivies" value={fmtInt(physicalByUnit.length)}/><Metric label="Taux moyen pondéré disponible" value={physicalByUnit.length ? fmtPct(safeDiv(physicalByUnit.reduce((a,r)=>a+r.actual,0),physicalByUnit.reduce((a,r)=>a+r.target,0))) : "—"} tone="green"/></div><Panel title="Réalisation par unité physique" subtitle="Les quantités ne sont agrégées qu'au sein d'une même unité."><DataTable headers={["Unité","Cible","Réalisation","Taux"]} rows={physicalByUnit.map(r=>[r.unit,fmtInt(r.target),fmtInt(r.actual),fmtPct(safeDiv(r.actual,r.target))])}/></Panel><Panel title="Détail par opération" subtitle="Comparaison des objectifs et réalisations physiques sur la situation sélectionnée."><DataTable headers={["Projet / catégorie","Objet","Entité","Unité","Cible","Réalisation","Taux physique"]} rows={physicalRows.map(r=>[r.projets,r.objet,r.entite,r.unitePhysique ?? "—",fmtInt(r.ciblePhysique),fmtInt(r.realisationPhysique),fmtPct(r.physicalRate)])}/></Panel></div> : <MissingData area="Performance physique-financière" fields={["Identifiant stable du projet / prestation","Unité physique (km, ha, station, équipement…)","Objectif physique initial","Cible annuelle","Réalisation physique cumulée et annuelle","Date de début et date de fin prévisionnelle","Jalons et réceptions","Justificatif / PV de réalisation","Coût contractuel et avenants"]}/>)}

    {module === "territoire" && (territoryGroups.length ? <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-3"><Metric label="Localisations recensées" value={fmtInt(territoryGroups.length)} tone="blue"/><Metric label="CP localisés" value={fmtCompactMAD(territoryGroups.reduce((a,r)=>a+r.cp,0))}/><Metric label="Superficies renseignées" value={fmtInt(territoryGroups.reduce((a,r)=>a+r.area,0))} detail="ha · si renseignées" tone="green"/></div><Panel title="Répartition des investissements par localisation" subtitle="La localisation est agrégée à partir des champs province, commune, secteur et station."><DataTable headers={["Localisation","Province","Commune","CP (MDH)","ENG (MDH)","ORD (MDH)","Superficie (ha)","Bénéficiaires"]} rows={territoryGroups.map(r=>[r.name,r.province||"—",r.commune||"—",fmtMDH(r.cp),fmtMDH(r.eng),fmtMDH(r.ord),fmtInt(r.area),fmtInt(r.beneficiaries)])}/></Panel></div> : <MissingData area="Analyse territoriale" fields={["Province","Commune","Secteur d'irrigation","Station / réseau / site","Coordonnées géographiques ou géométrie SIG","Superficie concernée (ha)","Nombre de bénéficiaires","Projet / prestation rattaché(e) à la localisation"]}/>)}

    {module === "programmation" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Années de démarrage recensées" value={fmtInt(programmingGroups.length)}/><Metric label="Lignes en stock" value={fmtInt(snapshotRows.length)}/><Metric label="Engagements de la situation" value={fmtCompactMAD(currentTotals.eng)} tone="green"/><Metric label="Reliquat ENG–ORD" value={fmtCompactMAD(Math.max(currentTotals.eng-currentTotals.ord,0))} tone="amber"/></div><Panel title={`Répartition par année de démarrage · situation ${snapshotYear}`} subtitle="Cette lecture décrit l'ancienneté des engagements recensés ; elle ne calcule pas le coût total restant des projets."><div className="h-[280px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={programmingGroups.map(r=>({...r,remainingM:r.remaining/1e6}))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false}/><XAxis dataKey="year" tick={{fontSize:9}}/><YAxis tick={{fontSize:9}} tickFormatter={(v:number)=>`${v} M`}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Bar dataKey="remainingM" name="Reliquat ENG–ORD (MDH)" fill="#d97706" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div></Panel><DataTable headers={["Année démarrage","CP situation (MDH)","ENG (MDH)","ORD (MDH)","Reliquat ENG–ORD (MDH)"]} rows={programmingGroups.map(r=>[String(r.year),fmtMDH(r.cp),fmtMDH(r.eng),fmtMDH(r.ord),fmtMDH(r.remaining)])}/><Notice title="Pour une programmation réellement pluriannuelle">Ajouter le coût total du projet, les crédits déjà consommés, le reste à engager, le reste à payer, les CP prévisionnels par exercice et les dates contractuelles. Les années de démarrage seules ne permettent pas de calculer les besoins futurs.</Notice></div>}

    {module === "reamenagements" && (reallocationRows.length ? <div className="space-y-3"><Metric label="Lignes historisées" value={fmtInt(reallocationRows.length)} tone="blue"/><Panel title="Historique des réaménagements et transferts" subtitle="Les montants et versions sont affichés tels qu'importés ; les visas et décisions doivent être rattachés aux pièces justificatives."><DataTable headers={["Version budget","Origine","Destination","Montant (MDH)","Motif","Date"]} rows={reallocationRows.map(r=>[r.versionBudget||"—",r.imputationOrigine||"—",r.imputationDestination||"—",fmtMDH(r.montantReamenagement),r.motifReamenagement||"—",r.dateReamenagement||"—"])}/></Panel></div> : <MissingData area="Réaménagements et transferts budgétaires" fields={["Version initiale approuvée","Versions modificatives successives","Date et référence de la décision","Imputation d'origine","Imputation de destination","Montant transféré","Motif et justification","Visas et autorité de validation","Impact avant / après sur CP et CE"]}/>)}

    {module === "prestataires" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Prestataires identifiés" value={fmtInt(providerGroups.filter(r=>norm(r.name)!=="NON RENSEIGNE").length)}/><Metric label="Prestataire principal" value={providerGroups[0]?.name ?? "—"}/><Metric label="Engagements du Top 10" value={fmtCompactMAD(providerGroups.filter(r=>norm(r.name)!=="NON RENSEIGNE").slice(0,10).reduce((a,r)=>a+r.eng,0))} tone="blue"/><Metric label="Lignes sans prestataire" value={fmtInt(providerGroups.find(r=>norm(r.name)==="NON RENSEIGNE")?.count ?? 0)} tone="amber"/></div><Panel title="Concentration des engagements par prestataire" subtitle="Classement fondé sur les libellés prestataires / bénéficiaires importés ; l'harmonisation des noms reste déterminante."><div className="h-[320px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={providerGroups.filter(r=>norm(r.name)!=="NON RENSEIGNE").slice(0,topN).map(r=>({...r,label:r.name.length>26?`${r.name.slice(0,24)}…`:r.name,engM:r.eng/1e6}))} layout="vertical" margin={{top:4,right:12,left:8,bottom:4}}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false}/><XAxis type="number" tick={{fontSize:9}} tickFormatter={(v:number)=>`${v} M`}/><YAxis type="category" dataKey="label" width={150} tick={{fontSize:9}}/><Tooltip formatter={(v:unknown)=>`${Number(v).toLocaleString("fr-FR")} MDH`}/><Bar dataKey="engM" name="Engagements (MDH)" fill="#0f766e" radius={[0,4,4,0]}/></BarChart></ResponsiveContainer></div></Panel><DataTable headers={["Prestataire","Réf. exercice","CP (MDH)","ENG (MDH)","ORD (MDH)","Part ENG","Natures"]} rows={providerGroups.slice(0,300).map(r=>[r.name,fmtInt(r.refs),fmtMDH(r.cp),fmtMDH(r.eng),fmtMDH(r.ord),fmtPct(r.share),r.natures||"—"])}/><Notice title="Limite d'interprétation">Le classement mesure les montants des lignes de situation importées. Il ne permet pas, à lui seul, de conclure à une concentration anormale, à la qualité d'un prestataire ou à la concurrence réelle des marchés.</Notice></div>}

    {module === "risques" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Lignes signalées" value={fmtInt(riskRows.length)} tone="amber"/><Metric label="Sans ordonnancement" value={fmtInt(riskRows.filter(r=>n(r.engTotal)>0&&n(r.ordonTotal)<=0.01).length)} tone="rose"/><Metric label="CP non engagés estimés" value={fmtCompactMAD(riskRows.reduce((a,r)=>a+r.nonEngaged,0))} tone="blue"/><Metric label="Reliquats ENG–ORD" value={fmtCompactMAD(riskRows.reduce((a,r)=>a+r.remaining,0))} tone="amber"/></div><Notice title="Seuils de gestion, non réglementaires">Le seuil d'ordonnancement inférieur à 30 % sert uniquement au repérage. Les reliquats ENG–ORD sont des éléments de suivi et ne sont pas automatiquement des anomalies.</Notice><DataTable headers={["Référence","Programme / Projet","Entité","CP","ENG","ORD","Non engagé","Reliquat","Taux ORD","Points de vigilance"]} rows={riskRows.slice(0,500).map(r=>[r.numEngagement,`${r.programme} · ${r.projets}`,r.entite,fmtMDH(r.cpTotal),fmtMDH(r.engTotal),fmtMDH(r.ordonTotal),fmtMDH(r.nonEngaged),fmtMDH(r.remaining),fmtPct(r.rate),r.alerts.join(" · ")])}/></div>}

    {module === "previsions" && <div className="space-y-3"><Notice title="Simulation indicative — pas une prévision budgétaire validée">Les données importées sont annuelles et ne contiennent pas d'échéancier mensuel ni de besoins contractuels futurs. Les scénarios ci-dessous appliquent des hypothèses de variation de CP à l’exercice de référence sélectionné, puis reconduisent les taux historiques d'engagement et d'ordonnancement. Ils ne remplacent pas la programmation des services.</Notice><Panel title="Hypothèses des scénarios" subtitle="Vous pouvez ajuster les variations de CP avant d'exporter la simulation."><div className="grid gap-3 md:grid-cols-3">{(["prudent","central","favorable"] as const).map(key=><label key={key} className="rounded-lg border border-slate-200 p-3 text-[10.5px] font-semibold text-slate-700">{key==="prudent"?"Scénario prudent":key==="central"?"Scénario central":"Scénario accélération"}<div className="mt-2 flex items-center gap-2"><input type="number" value={scenarioRates[key]} onChange={e=>setScenarioRates(prev=>({...prev,[key]:Number(e.target.value)}))} className="h-8 w-24 rounded-md border border-slate-200 px-2 text-[11px]"/><span className="text-[10px] text-slate-400">% variation CP</span></div></label>)}</div></Panel><div className="grid gap-3 md:grid-cols-3">{scenarios.map(s=><Metric key={s.key} label={`CP simulés · ${s.label}`} value={fmtCompactMAD(s.cp)} detail={`${s.delta>=0?"+":""}${s.delta}% par rapport à ${snapshotYear}`} tone={s.tone}/>)}</div><Panel title="Montants simulés par scénario" subtitle="Les engagements et ordonnancements sont calculés en reconduisant les taux de l’exercice de référence sélectionné."><DataTable headers={["Scénario","Variation CP","CP simulés (MDH)","ENG simulés (MDH)","ORD simulés (MDH)"]} rows={scenarios.map(s=>[s.label,`${s.delta>=0?"+":""}${s.delta}%`,fmtMDH(s.cp),fmtMDH(s.eng),fmtMDH(s.ord)])}/></Panel><Panel title="Historique de référence" subtitle="Taux appliqués aux scénarios à partir de l’exercice de référence sélectionné."><DataTable headers={["Exercice","CP (MDH)","Taux ENG/CP","Taux ORD/CP"]} rows={yearlyStats.map(r=>[r.year,fmtMDH(r.cp),fmtPct(r.tauxEng),fmtPct(r.tauxOrd)])}/></Panel></div>}

    {module === "qualite" && <div className="space-y-3"><div className="grid grid-cols-2 gap-2 lg:grid-cols-4"><Metric label="Lignes analysées" value={fmtInt(snapshotRows.length)} tone="blue"/><Metric label="Anomalies arithmétiques CP/CE" value={fmtInt(quality.checks.reduce((a,r)=>a+r.count,0))} tone={quality.checks.some(r=>r.count>0)?"amber":"green"}/><Metric label="Champs paiement comparables" value={fmtInt(quality.comparable)}/><Metric label="Paiements = ordonnancements" value={fmtPct(quality.equalityRate)} tone="amber" detail="À vérifier si les deux colonnes sont identiques à la source"/></div><Panel title="Complétude des champs" subtitle={`Situation ${snapshotYear} · nombre de lignes où chaque champ est manquant.`}><DataTable headers={["Champ","Lignes sans valeur","Taux de complétude"]} rows={quality.missing.map(r=>[r.label,fmtInt(r.count),fmtPct(snapshotRows.length?(snapshotRows.length-r.count)/snapshotRows.length*100:null)])}/></Panel><Panel title="Contrôles arithmétiques" subtitle="Contrôles de cohérence simples, tolérance de 0,01 DH ; ils ne remplacent pas le rapprochement aux états officiels."><DataTable headers={["Règle vérifiée","Lignes en écart"]} rows={quality.checks.map(r=>[r.label,fmtInt(r.count)])}/></Panel><Notice title="Point de vigilance sur les paiements">Sur la base du classeur source actuellement fourni, les colonnes Paiements et Ordonnancements apparaissent identiques sur les lignes importées. Il faut vérifier le mapping de la source avant d'utiliser un indicateur de reste à payer ou de délai de paiement.</Notice><Notice title="Données non présentes dans l'import" tone="blue">La localisation territoriale, les réalisations physiques, les versions budgétaires, les transferts/réaménagements et les échéanciers prévisionnels ne figurent pas dans les champs actuellement importés.</Notice></div>}

    <p className="text-[9.5px] leading-relaxed text-slate-400">Source : fichier Excel chargé dans l'application. Les montants pluriannuels additionnent les situations annuelles. Les taux globaux sont recalculés sur les montants agrégés. Les données absentes sont signalées plutôt que reconstituées. Les contrôles automatiques constituent des alertes de gestion à valider par la DPF et les services concernés.</p>
  </div>;
}
