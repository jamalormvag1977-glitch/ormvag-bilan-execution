"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngagementRow } from "@/lib/types";
import { fmtInt, fmtMDH, fmtPct, safeDiv } from "@/lib/format";
import { canonicalProjectLabel, projectClassificationRank } from "@/lib/project-order";

type ReportId = "annual" | "multi" | "credits" | "prestation" | "entity" | "old" | "control" | "synthese" | "reports";

const REPORT_META: Record<ReportId, { title: string; description: string }> = {
  annual: {
    title: "Rapport annuel d'exécution budgétaire",
    description: "Situation des crédits, engagements, ordonnancements, paiements et crédits d'engagement pour l'exercice sélectionné.",
  },
  multi: {
    title: "Rapport pluriannuel 2020–2025",
    description: "Évolution annuelle de l'exécution et comparaison par programme et par entité sur l'ensemble de la période.",
  },
  credits: {
    title: "Rapport sur la structure des crédits",
    description: "Répartition des crédits de paiement entre reports, consolidés et nouveaux, ainsi que des crédits d'engagement.",
  },
  prestation: {
    title: "Rapport d'exécution par prestation",
    description: "Classement des prestations par catégorie de projet et suivi des montants engagés, ordonnancés et payés.",
  },
  entity: {
    title: "Rapport d'exécution par entité",
    description: "Comparaison des entités gestionnaires selon les crédits et les indicateurs d'exécution.",
  },
  old: {
    title: "Rapport des engagements par année de démarrage",
    description: "Analyse de l'ancienneté des engagements et des montants restant à ordonnancer.",
  },
  control: {
    title: "Rapport de contrôle et des points de vigilance",
    description: "Repérage des données manquantes, incohérences arithmétiques apparentes et engagements restant à ordonnancer.",
  },
  synthese: {
    title: "Synthèse pluriannuelle 2020–2025",
    description: "Vue consolidée de l'évolution annuelle de l'exécution budgétaire, avec comparaison des programmes et des entités.",
  },
  reports: {
    title: "Analyse des crédits de reports",
    description: "Analyse dédiée aux crédits reportés, aux engagements sur reports et aux ordonnancements sur reports.",
  },
};

type FormatKind = "text" | "mdh" | "pct" | "number";
interface ReportColumn {
  key: string;
  label: string;
  format?: FormatKind;
}
type ReportRow = Record<string, string | number | null>;
interface ReportSection {
  title: string;
  note?: string;
  columns: ReportColumn[];
  rows: ReportRow[];
}
interface ReportKpi {
  label: string;
  value: string;
  detail: string;
  excelValue: number | string;
  excelFormat?: FormatKind;
}
interface ChartSeries {
  key: string;
  label: string;
  color: string;
}
interface ReportChart {
  title: string;
  data: Array<Record<string, string | number>>;
  series: ChartSeries[];
}
interface ReportDocument {
  title: string;
  description: string;
  period: string;
  kpis: ReportKpi[];
  sections: ReportSection[];
  chart?: ReportChart;
  notes: string[];
}

interface ReportsCenterProps {
  reportId: string;
  datasets: Record<string, EngagementRow[]>;
  years: string[];
  sourceName: string | null;
}



const COLORS = {
  cp: "#94a3b8",
  reports: "#d97706",
  consolidated: "#64748b",
  new: "#0d9488",
  engaged: "#059669",
  ordered: "#0284c7",
  paid: "#7c3aed",
  remaining: "#ea580c",
};

const n = (value: number | null | undefined) => value ?? 0;
const fmtChartMDH = (value: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(value);
const sum = (rows: EngagementRow[], fn: (row: EngagementRow) => number | null | undefined) =>
  rows.reduce((total, row) => total + n(fn(row)), 0);

function getTotals(rows: EngagementRow[]) {
  const cpReports = sum(rows, (r) => r.cpReports);
  const cpConsolides = sum(rows, (r) => r.cpConsolides);
  const cpNouveaux = sum(rows, (r) => r.cpNouveaux);
  const cpCurrent = sum(rows, (r) => r.cp);
  const cp = sum(rows, (r) => r.cpTotal);
  const ceConsolides = sum(rows, (r) => r.ceConsolides);
  const ceNouveaux = sum(rows, (r) => r.ceNouveaux);
  const ce = sum(rows, (r) => r.ceTotal);
  const ceOpen = sum(rows, (r) => r.credOuverts);
  const ceEngaged = sum(rows, (r) => r.credEngages);
  const engReports = sum(rows, (r) => r.engReports);
  const ordReports = sum(rows, (r) => r.ordonReports);
  const payReports = sum(rows, (r) => r.payReports);
  const engNouveaux = sum(rows, (r) => r.engNouveaux);
  const ordNouveaux = sum(rows, (r) => r.ordonNouveaux);
  const payNouveaux = sum(rows, (r) => r.payNouveaux);
  const eng = sum(rows, (r) => r.engTotal);
  const ord = sum(rows, (r) => r.ordonTotal);
  const pay = sum(rows, (r) => r.payTotal);
  return {
    count: rows.length,
    cpReports, cpConsolides, cpNouveaux, cpCurrent, cp,
    ceConsolides, ceNouveaux, ce, ceOpen, ceEngaged,
    engReports, ordReports, payReports, engNouveaux, ordNouveaux, payNouveaux,
    eng, ord, pay,
    tauxEng: safeDiv(eng, cp),
    tauxOrd: safeDiv(ord, cp),
    tauxPay: safeDiv(pay, cp),
    tauxCe: safeDiv(ceEngaged, ceOpen),
  };
}

interface GroupTotal {
  label: string;
  count: number;
  cp: number;
  eng: number;
  ord: number;
  pay: number;
  ce: number;
  ceOpen: number;
  ceEngaged: number;
  prestataires: number;
  tauxEng: number | null;
  tauxOrd: number | null;
  tauxPay: number | null;
  tauxCe: number | null;
}

function groupFinancialRows(rows: EngagementRow[], keyFn: (row: EngagementRow) => string): GroupTotal[] {
  const map = new Map<string, {
    count: number; cp: number; eng: number; ord: number; pay: number;
    ce: number; ceOpen: number; ceEngaged: number; prestataires: Set<string>;
  }>();
  for (const row of rows) {
    const label = (keyFn(row) || "").trim() || "Non renseigné";
    const item = map.get(label) ?? {
      count: 0, cp: 0, eng: 0, ord: 0, pay: 0,
      ce: 0, ceOpen: 0, ceEngaged: 0, prestataires: new Set<string>(),
    };
    item.count += 1;
    item.cp += n(row.cpTotal);
    item.eng += n(row.engTotal);
    item.ord += n(row.ordonTotal);
    item.pay += n(row.payTotal);
    item.ce += n(row.ceTotal);
    item.ceOpen += n(row.credOuverts);
    item.ceEngaged += n(row.credEngages);
    const provider = (row.prestataire || "").trim().toUpperCase();
    if (provider) item.prestataires.add(provider);
    map.set(label, item);
  }
  return [...map.entries()].map(([label, g]) => ({
    label, count: g.count, cp: g.cp, eng: g.eng, ord: g.ord, pay: g.pay,
    ce: g.ce, ceOpen: g.ceOpen, ceEngaged: g.ceEngaged, prestataires: g.prestataires.size,
    tauxEng: safeDiv(g.eng, g.cp), tauxOrd: safeDiv(g.ord, g.cp),
    tauxPay: safeDiv(g.pay, g.cp), tauxCe: safeDiv(g.ceEngaged, g.ceOpen),
  })).sort((a, b) => b.cp - a.cp || a.label.localeCompare(b.label, "fr", { numeric: true }));
}

function sumGroups(groups: GroupTotal[]): GroupTotal {
  const total = groups.reduce((a, g) => ({
    count: a.count + g.count,
    cp: a.cp + g.cp,
    eng: a.eng + g.eng,
    ord: a.ord + g.ord,
    pay: a.pay + g.pay,
    ce: a.ce + g.ce,
    ceOpen: a.ceOpen + g.ceOpen,
    ceEngaged: a.ceEngaged + g.ceEngaged,
    prestataires: a.prestataires + g.prestataires,
  }), { count: 0, cp: 0, eng: 0, ord: 0, pay: 0, ce: 0, ceOpen: 0, ceEngaged: 0, prestataires: 0 });
  return {
    label: "TOTAL GÉNÉRAL", ...total,
    tauxEng: safeDiv(total.eng, total.cp),
    tauxOrd: safeDiv(total.ord, total.cp),
    tauxPay: safeDiv(total.pay, total.cp),
    tauxCe: safeDiv(total.ceEngaged, total.ceOpen),
  };
}

const groupColumns: ReportColumn[] = [
  { key: "label", label: "Désignation" },
  { key: "cp", label: "CP (MDH)", format: "mdh" },
  { key: "eng", label: "Engagement (MDH)", format: "mdh" },
  { key: "tauxEng", label: "Taux ENG", format: "pct" },
  { key: "ord", label: "Ordonnancement (MDH)", format: "mdh" },
  { key: "tauxOrd", label: "Taux ORD", format: "pct" },
  { key: "pay", label: "Paiement (MDH)", format: "mdh" },
  { key: "tauxPay", label: "Taux PAY", format: "pct" },
];

function groupSection(title: string, groups: GroupTotal[], note?: string): ReportSection {
  return {
    title, note,
    columns: groupColumns,
    rows: [...groups, ...(groups.length ? [sumGroups(groups)] : [])].map((g) => ({
      label: g.label, count: g.count, cp: g.cp, eng: g.eng, tauxEng: g.tauxEng,
      ord: g.ord, tauxOrd: g.tauxOrd, pay: g.pay, tauxPay: g.tauxPay,
    })),
  };
}

function kpi(label: string, raw: number, format: FormatKind, detail: string): ReportKpi {
  const value = format === "mdh" ? fmtMDH(raw) + " MDH" : format === "pct" ? fmtPct(raw) : fmtInt(raw);
  return { label, value, detail, excelValue: format === "mdh" ? raw / 1_000_000 : raw, excelFormat: format };
}

function financialKpis(rows: EngagementRow[]): ReportKpi[] {
  const t = getTotals(rows);
  return [
    kpi("Crédits de paiement", t.cp, "mdh", "Total CP"),
    kpi("Engagements", t.eng, "mdh", "Montant engagé sur CP"),
    kpi("Taux d'engagement", t.tauxEng ?? 0, "pct", "Engagements / CP"),
    kpi("Ordonnancements", t.ord, "mdh", "Montant ordonnancé"),
    kpi("Taux d'ordonnancement", t.tauxOrd ?? 0, "pct", "Ordonnancements / CP"),
    kpi("Paiements", t.pay, "mdh", "Montant payé"),
    kpi("Taux de paiement", t.tauxPay ?? 0, "pct", "Paiements / CP"),
    kpi("Engagements sur CE", t.ceEngaged, "mdh", "Engagements sur crédits d'engagement ouverts"),
    kpi("Taux d'engagement CE", t.tauxCe ?? 0, "pct", "Engagements CE / crédits CE ouverts"),
    kpi("Lignes d'engagement", t.count, "number", "Nombre de lignes prises en compte"),
  ];
}

function chartFor(title: string, data: Array<Record<string, string | number>>, series: ChartSeries[]): ReportChart {
  return { title, data, series };
}

function buildReportDocument(
  reportId: ReportId,
  rows: EngagementRow[],
  allRows: Array<EngagementRow & { exercice: string }>,
  years: string[],
  selectedYear: string
): ReportDocument {
  const meta = REPORT_META[reportId];
  const allYearReports: ReportId[] = ["multi", "credits", "synthese", "reports"];
  const period = allYearReports.includes(reportId)
    ? `${years[0] ?? "—"}–${years[years.length - 1] ?? "—"}`
    : selectedYear;
  const totals = getTotals(rows);
  const sections: ReportSection[] = [];
  let chart: ReportChart | undefined;
  const notes: string[] = [
    "Montants exprimés en MDH. Les taux sont arrondis à l'entier le plus proche.",
    "Les taux sont recalculés à partir des montants totalisés ; ils ne correspondent pas à une moyenne des taux individuels.",
  ];

  if (reportId === "annual") {
    const cpStructure = [
      { label: "CP reports", amount: totals.cpReports, part: safeDiv(totals.cpReports, totals.cp) },
      { label: "CP consolidés", amount: totals.cpConsolides, part: safeDiv(totals.cpConsolides, totals.cp) },
      { label: "CP nouveaux", amount: totals.cpNouveaux, part: safeDiv(totals.cpNouveaux, totals.cp) },
      { label: "CP courant", amount: totals.cpCurrent, part: safeDiv(totals.cpCurrent, totals.cp) },
      { label: "TOTAL CP", amount: totals.cp, part: safeDiv(totals.cp, totals.cp) },
    ];
    sections.push({
      title: "Structure des crédits de paiement",
      columns: [
        { key: "label", label: "Composante" },
        { key: "amount", label: "Montant (MDH)", format: "mdh" },
        { key: "part", label: "Part du total CP", format: "pct" },
      ],
      rows: cpStructure,
    });
    sections.push({
      title: "Structure des crédits d'engagement",
      columns: [
        { key: "label", label: "Composante" },
        { key: "amount", label: "Montant (MDH)", format: "mdh" },
        { key: "taux", label: "Taux d'engagement", format: "pct" },
      ],
      rows: [
        { label: "CE consolidés", amount: totals.ceConsolides, taux: null },
        { label: "CE nouveaux", amount: totals.ceNouveaux, taux: null },
        { label: "TOTAL CE", amount: totals.ce, taux: null },
        { label: "Crédits CE ouverts", amount: totals.ceOpen, taux: null },
        { label: "Engagements sur CE", amount: totals.ceEngaged, taux: safeDiv(totals.ceEngaged, totals.ceOpen) },
      ],
    });
    sections.push({
      title: "Exécution par origine des crédits",
      note: "Pour les crédits nouveaux, le taux d'engagement et le taux d'ordonnancement sont calculés sur le CP de référence (champ CP), conformément à la règle retenue.",
      columns: [
        { key: "origin", label: "Origine" },
        { key: "cpBase", label: "CP de référence (MDH)", format: "mdh" },
        { key: "eng", label: "Engagements (MDH)", format: "mdh" },
        { key: "tauxEng", label: "Taux ENG", format: "pct" },
        { key: "ord", label: "Ordonnancements (MDH)", format: "mdh" },
        { key: "tauxOrd", label: "Taux ORD", format: "pct" },
        { key: "pay", label: "Paiements (MDH)", format: "mdh" },
        { key: "tauxPay", label: "Taux PAY", format: "pct" },
      ],
      rows: [
        { origin: "Reports", cpBase: totals.cpReports, eng: totals.engReports, tauxEng: safeDiv(totals.engReports, totals.cpReports), ord: totals.ordReports, tauxOrd: safeDiv(totals.ordReports, totals.cpReports), pay: totals.payReports, tauxPay: safeDiv(totals.payReports, totals.cpReports) },
        { origin: "Nouveaux", cpBase: totals.cpCurrent, eng: totals.engNouveaux, tauxEng: safeDiv(totals.engNouveaux, totals.cpCurrent), ord: totals.ordNouveaux, tauxOrd: safeDiv(totals.ordNouveaux, totals.cpCurrent), pay: totals.payNouveaux, tauxPay: safeDiv(totals.payNouveaux, totals.cpCurrent) },
        { origin: "TOTAL", cpBase: totals.cp, eng: totals.eng, tauxEng: safeDiv(totals.eng, totals.cp), ord: totals.ord, tauxOrd: safeDiv(totals.ord, totals.cp), pay: totals.pay, tauxPay: safeDiv(totals.pay, totals.cp) },
      ],
    });
    sections.push(groupSection("Exécution par programme", groupFinancialRows(rows, (r) => r.programme)));
    sections.push(groupSection("Exécution par entité", groupFinancialRows(rows, (r) => r.entite)));
    const projects = groupFinancialRows(rows, (r) => canonicalProjectLabel(r.projets || ""));
    projects.sort((a, b) => projectClassificationRank(a.label) - projectClassificationRank(b.label) || a.label.localeCompare(b.label, "fr"));
    sections.push(groupSection("Exécution par catégorie de projet", projects));
    const chartGroups = groupFinancialRows(rows, (r) => r.programme).slice(0, 10);
    chart = chartFor("Exécution par programme — montants en MDH", chartGroups.map((g) => ({
      label: g.label, cp: g.cp / 1_000_000, eng: g.eng / 1_000_000, ord: g.ord / 1_000_000,
    })), [
      { key: "cp", label: "CP", color: COLORS.cp },
      { key: "eng", label: "Engagements", color: COLORS.engaged },
      { key: "ord", label: "Ordonnancements", color: COLORS.ordered },
    ]);
  }

  if (reportId === "multi" || reportId === "synthese") {
    const annualRows = years.map((year) => {
      const yRows = allRows.filter((r) => r.exercice === year);
      const t = getTotals(yRows);
      return {
        year, count: t.count, cp: t.cp, eng: t.eng, tauxEng: t.tauxEng,
        ord: t.ord, tauxOrd: t.tauxOrd, pay: t.pay, tauxPay: t.tauxPay,
        ce: t.ce, ceOpen: t.ceOpen, ceEngaged: t.ceEngaged, tauxCe: t.tauxCe,
      };
    });
    const totalAll = getTotals(allRows);
    sections.push({
      title: "Évolution annuelle de l'exécution",
      columns: [
        { key: "year", label: "Exercice" },
              { key: "cp", label: "CP (MDH)", format: "mdh" },
        { key: "eng", label: "ENG (MDH)", format: "mdh" },
        { key: "tauxEng", label: "Taux ENG", format: "pct" },
        { key: "ord", label: "ORD (MDH)", format: "mdh" },
        { key: "tauxOrd", label: "Taux ORD", format: "pct" },
        { key: "pay", label: "PAY (MDH)", format: "mdh" },
        { key: "tauxPay", label: "Taux PAY", format: "pct" },
        { key: "ce", label: "CE (MDH)", format: "mdh" },
        { key: "ceEngaged", label: "ENG CE (MDH)", format: "mdh" },
        { key: "tauxCe", label: "Taux CE", format: "pct" },
      ],
      rows: [
        ...annualRows,
        {
          year: "TOTAL PÉRIODE", count: totalAll.count, cp: totalAll.cp, eng: totalAll.eng,
          tauxEng: totalAll.tauxEng, ord: totalAll.ord, tauxOrd: totalAll.tauxOrd,
          pay: totalAll.pay, tauxPay: totalAll.tauxPay, ce: totalAll.ce,
          ceEngaged: totalAll.ceEngaged, tauxCe: totalAll.tauxCe,
        },
      ],
    });
    sections.push(groupSection("Comparaison pluriannuelle par programme", groupFinancialRows(allRows, (r) => r.programme)));
    sections.push(groupSection("Comparaison pluriannuelle par entité", groupFinancialRows(allRows, (r) => r.entite)));
    chart = chartFor("Évolution des montants par exercice — MDH", annualRows.map((r) => ({
      label: r.year, cp: r.cp / 1_000_000, eng: r.eng / 1_000_000, ord: r.ord / 1_000_000,
    })), [
      { key: "cp", label: "CP", color: COLORS.cp },
      { key: "eng", label: "Engagements", color: COLORS.engaged },
      { key: "ord", label: "Ordonnancements", color: COLORS.ordered },
    ]);
  }

  if (reportId === "credits") {
    const annualCredits = years.map((year) => {
      const t = getTotals(allRows.filter((r) => r.exercice === year));
      return {
        year, cpReports: t.cpReports, cpConsolides: t.cpConsolides, cpNouveaux: t.cpNouveaux,
        cpCurrent: t.cpCurrent, cp: t.cp, partReports: safeDiv(t.cpReports, t.cp),
        partConsolides: safeDiv(t.cpConsolides, t.cp), partNouveaux: safeDiv(t.cpNouveaux, t.cp),
        partCurrent: safeDiv(t.cpCurrent, t.cp),
        ceConsolides: t.ceConsolides, ceNouveaux: t.ceNouveaux, ce: t.ce,
        ceOpen: t.ceOpen, ceEngaged: t.ceEngaged, tauxCe: t.tauxCe,
      };
    });
    const t = getTotals(allRows);
    sections.push({
      title: "Structure annuelle des crédits",
      columns: [
        { key: "year", label: "Exercice" },
        { key: "cpReports", label: "Reports (MDH)", format: "mdh" },
        { key: "partReports", label: "Part reports", format: "pct" },
        { key: "cpConsolides", label: "Consolidés (MDH)", format: "mdh" },
        { key: "partConsolides", label: "Part consolidés", format: "pct" },
        { key: "cpNouveaux", label: "Nouveaux (MDH)", format: "mdh" },
        { key: "partNouveaux", label: "Part nouveaux", format: "pct" },
        { key: "cpCurrent", label: "CP courant (MDH)", format: "mdh" },
        { key: "partCurrent", label: "Part CP courant", format: "pct" },
        { key: "cp", label: "Total CP (MDH)", format: "mdh" },
        { key: "ceConsolides", label: "CE consolidés (MDH)", format: "mdh" },
        { key: "ceNouveaux", label: "CE nouveaux (MDH)", format: "mdh" },
        { key: "ce", label: "Total CE (MDH)", format: "mdh" },
        { key: "ceEngaged", label: "Engagements CE (MDH)", format: "mdh" },
        { key: "tauxCe", label: "Taux CE", format: "pct" },
      ],
      rows: [
        ...annualCredits,
        {
          year: "TOTAL PÉRIODE",
          cpReports: t.cpReports, partReports: safeDiv(t.cpReports, t.cp),
          cpConsolides: t.cpConsolides, partConsolides: safeDiv(t.cpConsolides, t.cp),
          cpNouveaux: t.cpNouveaux, partNouveaux: safeDiv(t.cpNouveaux, t.cp),
          cpCurrent: t.cpCurrent, partCurrent: safeDiv(t.cpCurrent, t.cp),
          cp: t.cp, ceConsolides: t.ceConsolides, ceNouveaux: t.ceNouveaux,
          ce: t.ce, ceEngaged: t.ceEngaged, tauxCe: t.tauxCe,
        },
      ],
    });
    chart = chartFor("Composition des CP par exercice — MDH", annualCredits.map((r) => ({
      label: r.year, reports: r.cpReports / 1_000_000, consolides: r.cpConsolides / 1_000_000,
      nouveaux: r.cpNouveaux / 1_000_000, cpCurrent: r.cpCurrent / 1_000_000,
    })), [
      { key: "reports", label: "Reports", color: COLORS.reports },
      { key: "consolides", label: "Consolidés", color: COLORS.consolidated },
      { key: "nouveaux", label: "Nouveaux", color: COLORS.new },
      { key: "cpCurrent", label: "CP courant", color: COLORS.cp },
    ]);
  }

  if (reportId === "prestation") {
    const prestations = groupFinancialRows(rows, (r) => {
      const project = canonicalProjectLabel(r.projets || "");
      const engagement = (r.numEngagement || "").trim();
      const designation = (r.objet || "").trim();
      return [project, engagement, designation].filter(Boolean).join(" · ") || "Prestation non renseignée";
    });
    const prestationRows = prestations.map((g) => {
      const first = rows.find((r) => {
        const project = canonicalProjectLabel(r.projets || "");
        const label = [project, (r.numEngagement || "").trim(), (r.objet || "").trim()].filter(Boolean).join(" · ") || "Prestation non renseignée";
        return label === g.label;
      });
      return { ...g, category: first ? canonicalProjectLabel(first.projets || "") : "Non renseigné" };
    }).sort((a, b) => projectClassificationRank(a.category) - projectClassificationRank(b.category) || a.label.localeCompare(b.label, "fr", { numeric: true }));
    const categories = groupFinancialRows(rows, (r) => canonicalProjectLabel(r.projets || ""));
    categories.sort((a, b) => projectClassificationRank(a.label) - projectClassificationRank(b.label));
    sections.push({
      title: "Synthèse par catégorie de prestation",
      columns: [
        { key: "label", label: "Catégorie" },
              { key: "cp", label: "CP (MDH)", format: "mdh" },
        { key: "eng", label: "ENG (MDH)", format: "mdh" },
        { key: "tauxEng", label: "Taux ENG", format: "pct" },
        { key: "ord", label: "ORD (MDH)", format: "mdh" },
        { key: "tauxOrd", label: "Taux ORD", format: "pct" },
        { key: "pay", label: "PAY (MDH)", format: "mdh" },
      ],
      rows: [
        ...categories.map((g) => ({ ...g })),
        ...(categories.length ? [{ ...sumGroups(categories), label: "TOTAL GÉNÉRAL" }] : []),
      ],
    });
    sections.push({
      title: "Détail des prestations",
      note: "La désignation reprend la catégorie de projet, le numéro d'engagement et l'objet tels qu'ils figurent dans les données importées.",
      columns: [
        { key: "category", label: "Catégorie" },
        { key: "label", label: "Prestation / engagement" },
              { key: "cp", label: "CP (MDH)", format: "mdh" },
        { key: "eng", label: "ENG (MDH)", format: "mdh" },
        { key: "tauxEng", label: "Taux ENG", format: "pct" },
        { key: "ord", label: "ORD (MDH)", format: "mdh" },
        { key: "tauxOrd", label: "Taux ORD", format: "pct" },
        { key: "pay", label: "PAY (MDH)", format: "mdh" },
      ],
      rows: [
        ...prestationRows.map((g) => ({ ...g })),
        ...(prestationRows.length ? [{ ...sumGroups(prestationRows), category: "", label: "TOTAL GÉNÉRAL" }] : []),
      ],
    });
    chart = chartFor("Répartition des CP par catégorie — MDH", categories.map((g) => ({
      label: g.label, cp: g.cp / 1_000_000, eng: g.eng / 1_000_000, ord: g.ord / 1_000_000,
    })), [
      { key: "cp", label: "CP", color: COLORS.cp },
      { key: "eng", label: "Engagements", color: COLORS.engaged },
      { key: "ord", label: "Ordonnancements", color: COLORS.ordered },
    ]);
  }

  if (reportId === "entity") {
    const groups = groupFinancialRows(rows, (r) => r.entite);
    sections.push(groupSection("Tableau comparatif par entité", groups, "Les taux sont calculés sur les CP de chaque entité."));
    const top = groups.slice(0, 12);
    chart = chartFor("Comparaison des entités — MDH", top.map((g) => ({
      label: g.label, cp: g.cp / 1_000_000, eng: g.eng / 1_000_000, ord: g.ord / 1_000_000,
    })), [
      { key: "cp", label: "CP", color: COLORS.cp },
      { key: "eng", label: "Engagements", color: COLORS.engaged },
      { key: "ord", label: "Ordonnancements", color: COLORS.ordered },
    ]);
  }

  if (reportId === "old") {
    const startGroups = groupFinancialRows(rows, (r) => (r.anneeDemarrage || "").trim() || "Non renseignée");
    startGroups.sort((a, b) => {
      const ay = Number(a.label.match(/\d{4}/)?.[0] ?? 9999);
      const by = Number(b.label.match(/\d{4}/)?.[0] ?? 9999);
      return ay - by;
    });
    const startRows = startGroups.map((g) => {
      const startYear = Number(g.label.match(/\d{4}/)?.[0]);
      return {
        year: g.label,
        age: Number.isFinite(startYear) && startYear > 0 ? Math.max(0, Number(selectedYear) - startYear) : null,
        count: g.count,
        cp: g.cp,
        eng: g.eng,
        ord: g.ord,
        remaining: g.eng - g.ord,
        tauxOrdEng: safeDiv(g.ord, g.eng),
      };
    });
    sections.push({
      title: "Synthèse par année de démarrage",
      columns: [
        { key: "year", label: "Année de démarrage" },
        { key: "age", label: "Ancienneté (ans)", format: "number" },
        { key: "count", label: "Engagements", format: "number" },
        { key: "cp", label: "CP (MDH)", format: "mdh" },
        { key: "eng", label: "Engagé (MDH)", format: "mdh" },
        { key: "ord", label: "Ordonnancé (MDH)", format: "mdh" },
        { key: "remaining", label: "Reliquat ENG-ORD (MDH)", format: "mdh" },
        { key: "tauxOrdEng", label: "ORD / ENG", format: "pct" },
      ],
      rows: [
        ...startRows,
        ...(startRows.length ? [{
          year: "TOTAL GÉNÉRAL",
          age: null,
          count: startRows.reduce((a, r) => a + r.count, 0),
          cp: startRows.reduce((a, r) => a + r.cp, 0),
          eng: startRows.reduce((a, r) => a + r.eng, 0),
          ord: startRows.reduce((a, r) => a + r.ord, 0),
          remaining: startRows.reduce((a, r) => a + r.remaining, 0),
          tauxOrdEng: safeDiv(startRows.reduce((a, r) => a + r.ord, 0), startRows.reduce((a, r) => a + r.eng, 0)),
        }] : []),
      ],
    });
    const detailRows = [...rows].sort((a, b) =>
      (a.anneeDemarrage || "9999").localeCompare(b.anneeDemarrage || "9999") ||
      (n(b.engTotal) - n(b.ordonTotal)) - (n(a.engTotal) - n(a.ordonTotal))
    ).map((r) => ({
      year: r.anneeDemarrage || "Non renseignée",
      engagement: r.numEngagement || "—",
      project: canonicalProjectLabel(r.projets || ""),
      entity: r.entite || "Non renseignée",
      provider: r.prestataire || "Non renseigné",
      object: r.objet || "—",
      eng: n(r.engTotal),
      ord: n(r.ordonTotal),
      remaining: n(r.engTotal) - n(r.ordonTotal),
    }));
    sections.push({
      title: "Détail des engagements par ancienneté",
      columns: [
        { key: "year", label: "Démarrage" },
        { key: "engagement", label: "N° engagement" },
        { key: "project", label: "Projet" },
        { key: "entity", label: "Entité" },
        { key: "provider", label: "Prestataire" },
        { key: "object", label: "Objet" },
        { key: "eng", label: "Engagé (MDH)", format: "mdh" },
        { key: "ord", label: "Ordonnancé (MDH)", format: "mdh" },
        { key: "remaining", label: "Reliquat (MDH)", format: "mdh" },
      ],
      rows: [
        ...detailRows,
        ...(detailRows.length ? [{
          year: "TOTAL GÉNÉRAL", engagement: "", project: "", entity: "", provider: "", object: "",
          eng: sum(rows, (r) => r.engTotal),
          ord: sum(rows, (r) => r.ordonTotal),
          remaining: sum(rows, (r) => r.engTotal) - sum(rows, (r) => r.ordonTotal),
        }] : []),
      ],
    });
    chart = chartFor("Reliquat engagé non ordonnancé par année de démarrage — MDH", startRows.map((r) => ({
      label: r.year, engaged: Number(r.eng) / 1_000_000, remaining: Number(r.remaining) / 1_000_000,
    })), [
      { key: "engaged", label: "Engagé", color: COLORS.engaged },
      { key: "remaining", label: "Reliquat ENG-ORD", color: COLORS.remaining },
    ]);
    notes.push("Le reliquat est calculé comme engagements totaux moins ordonnancements totaux. Il constitue un indicateur de suivi et ne signifie pas, à lui seul, une anomalie.");
  }

  if (reportId === "control") {
    const issues: ReportRow[] = [];
    const missingFields: Array<[keyof EngagementRow, string]> = [
      ["numEngagement", "N° d'engagement"],
      ["programme", "Programme"],
      ["projets", "Projet / prestation"],
      ["entite", "Entité"],
      ["anneeDemarrage", "Année de démarrage"],
    ];
    const amountFields: Array<[keyof EngagementRow, string]> = [
      ["cpReports", "CP reports"], ["cpConsolides", "CP consolidés"], ["cpNouveaux", "CP nouveaux"],
      ["cpTotal", "Total CP"], ["engTotal", "Engagements"], ["ordonTotal", "Ordonnancements"], ["payTotal", "Paiements"],
    ];
    for (const r of rows) {
      const base = {
        year: selectedYear,
        engagement: r.numEngagement || "—",
        project: r.projets || "Non renseigné",
        entity: r.entite || "Non renseignée",
      };
      for (const [field, label] of missingFields) {
        if (!String(r[field] ?? "").trim()) {
          issues.push({ ...base, type: "Donnée d'identification manquante", detail: label });
        }
      }
      for (const [field, label] of amountFields) {
        const value = r[field] as number | null;
        if (value !== null && value !== undefined && value < 0) {
          issues.push({ ...base, type: "Montant négatif à vérifier", detail: `${label} : ${fmtMDH(value)} MDH` });
        }
      }
      if (n(r.ordonTotal) > n(r.engTotal) && n(r.ordonTotal) > 0) {
        issues.push({ ...base, type: "Ordonnancement supérieur à l'engagement", detail: `ORD ${fmtMDH(n(r.ordonTotal))} MDH > ENG ${fmtMDH(n(r.engTotal))} MDH` });
      }
      if (n(r.payTotal) > n(r.ordonTotal) && n(r.payTotal) > 0) {
        issues.push({ ...base, type: "Paiement supérieur à l'ordonnancement", detail: `PAY ${fmtMDH(n(r.payTotal))} MDH > ORD ${fmtMDH(n(r.ordonTotal))} MDH` });
      }
    }
    const issueCounts = new Map<string, number>();
    for (const issue of issues) {
      const type = String(issue.type);
      issueCounts.set(type, (issueCounts.get(type) ?? 0) + 1);
    }
    sections.push({
      title: "Points de contrôle à vérifier",
      note: "Ces alertes sont des contrôles automatiques de cohérence. Elles ne constituent pas une conclusion définitive d'irrégularité : chaque cas doit être vérifié avec la pièce justificative.",
      columns: [
        { key: "type", label: "Type de contrôle" },
        { key: "year", label: "Exercice" },
        { key: "engagement", label: "N° engagement" },
        { key: "project", label: "Projet" },
        { key: "entity", label: "Entité" },
        { key: "detail", label: "Constat" },
      ],
      rows: issues,
    });
    const outstanding = rows.filter((r) => n(r.engTotal) - n(r.ordonTotal) > 0);
    sections.push({
      title: "Engagements restant à ordonnancer — suivi, non anomalie",
      note: "Le reliquat correspond à ENG total moins ORD total. Il est présenté comme une situation de suivi et non comme une anomalie automatique.",
      columns: [
        { key: "engagement", label: "N° engagement" },
        { key: "project", label: "Projet" },
        { key: "entity", label: "Entité" },
        { key: "provider", label: "Prestataire" },
        { key: "eng", label: "Engagé (MDH)", format: "mdh" },
        { key: "ord", label: "Ordonnancé (MDH)", format: "mdh" },
        { key: "remaining", label: "Reliquat (MDH)", format: "mdh" },
      ],
      rows: [
        ...outstanding.map((r) => ({
          engagement: r.numEngagement || "—", project: r.projets || "Non renseigné",
          entity: r.entite || "Non renseignée", provider: r.prestataire || "Non renseigné",
          eng: n(r.engTotal), ord: n(r.ordonTotal), remaining: n(r.engTotal) - n(r.ordonTotal),
        })).sort((a, b) => Number(b.remaining) - Number(a.remaining)),
        ...(outstanding.length ? [{
          engagement: "TOTAL GÉNÉRAL", project: "", entity: "", provider: "",
          eng: sum(outstanding, (r) => r.engTotal),
          ord: sum(outstanding, (r) => r.ordonTotal),
          remaining: sum(outstanding, (r) => r.engTotal) - sum(outstanding, (r) => r.ordonTotal),
        }] : []),
      ],
    });
    const issueSummary = [...issueCounts.entries()].map(([label, count]) => ({ label, count }));
    chart = chartFor("Nombre de points de contrôle par catégorie", issueSummary.map((r) => ({
      label: r.label, issues: r.count,
    })), [{ key: "issues", label: "Points de contrôle", color: COLORS.remaining }]);
    notes.push(`${issues.length} point(s) de contrôle détecté(s) sur ${rows.length} ligne(s) examinée(s).`);
    notes.push(`${outstanding.length} engagement(s) présentent un reliquat positif entre l'engagement et l'ordonnancement.`);
  }

  let reportsOnlyKpis: ReportKpi[] | null = null;
  if (reportId === "reports") {
    const cpReports = sum(allRows, (r) => r.cpReports);
    const engReports = sum(allRows, (r) => r.engReports);
    const ordReports = sum(allRows, (r) => r.ordonReports);
    reportsOnlyKpis = [
      kpi("Crédits de reports", cpReports, "mdh", "CP reportés sur la période"),
      kpi("Engagements sur reports", engReports, "mdh", "Montant engagé sur CP reportés"),
      kpi("Taux d'engagement", safeDiv(engReports, cpReports) ?? 0, "pct", "ENG reports / CP reports"),
      kpi("Ordonnancements sur reports", ordReports, "mdh", "Montant ordonnancé sur CP reportés"),
      kpi("Taux d'ordonnancement", safeDiv(ordReports, cpReports) ?? 0, "pct", "ORD reports / CP reports"),
      kpi("Lignes suivies", allRows.length, "number", "Nombre de lignes sur la période"),
    ];
    const byYear = years.map((year) => {
      const yearRows = allRows.filter((r) => r.exercice === year);
      const cp = sum(yearRows, (r) => r.cpReports);
      const eng = sum(yearRows, (r) => r.engReports);
      const ord = sum(yearRows, (r) => r.ordonReports);
      return { year, count: yearRows.length, cp, eng, tauxEng: safeDiv(eng, cp), ord, tauxOrd: safeDiv(ord, cp) };
    });
    const reportDimensions: Array<{ label: string; key: (r: EngagementRow) => string }> = [
      { label: "Programme", key: (r) => r.programme },
      { label: "Projet", key: (r) => canonicalProjectLabel(r.projets || "") },
      { label: "Rubrique", key: (r) => [r.rubrique, r.intituleRubrique].filter(Boolean).join(" — ") },
      { label: "Entité", key: (r) => r.entite },
      { label: "Prestataire", key: (r) => r.prestataire },
    ];
    const originGroups = (keyFn: (r: EngagementRow) => string) => {
      const map = new Map<string, { count: number; cp: number; eng: number; ord: number }>();
      for (const row of allRows) {
        const label = (keyFn(row) || "").trim() || "Non renseigné";
        const item = map.get(label) ?? { count: 0, cp: 0, eng: 0, ord: 0 };
        item.count += 1;
        item.cp += n(row.cpReports);
        item.eng += n(row.engReports);
        item.ord += n(row.ordonReports);
        map.set(label, item);
      }
      const groups = [...map.entries()].map(([label, g]) => ({
        label, count: g.count, cp: g.cp, eng: g.eng, tauxEng: safeDiv(g.eng, g.cp),
        ord: g.ord, tauxOrd: safeDiv(g.ord, g.cp),
      })).sort((a, b) => b.cp - a.cp || a.label.localeCompare(b.label, "fr", { numeric: true }));
      const total = groups.reduce((a, g) => ({
        count: a.count + g.count, cp: a.cp + g.cp, eng: a.eng + g.eng, ord: a.ord + g.ord,
      }), { count: 0, cp: 0, eng: 0, ord: 0 });
      return [
        ...groups,
        ...(groups.length ? [{
          label: "TOTAL GÉNÉRAL", ...total,
          tauxEng: safeDiv(total.eng, total.cp), tauxOrd: safeDiv(total.ord, total.cp),
        }] : []),
      ];
    };
    sections.push({
      title: "Évolution annuelle des crédits de reports",
      columns: [
        { key: "year", label: "Exercice" },
              { key: "cp", label: "CP reports (MDH)", format: "mdh" },
        { key: "eng", label: "ENG reports (MDH)", format: "mdh" },
        { key: "tauxEng", label: "Taux ENG", format: "pct" },
        { key: "ord", label: "ORD reports (MDH)", format: "mdh" },
        { key: "tauxOrd", label: "Taux ORD", format: "pct" },
      ],
      rows: [
        ...byYear,
        ...(byYear.length ? [{
          year: "TOTAL PÉRIODE",
          count: byYear.reduce((a, r) => a + r.count, 0),
          cp: cpReports,
          eng: engReports,
          tauxEng: safeDiv(engReports, cpReports),
          ord: ordReports,
          tauxOrd: safeDiv(ordReports, cpReports),
        }] : []),
      ],
    });
    for (const dimension of reportDimensions) {
      sections.push({
        title: `Crédits de reports par ${dimension.label.toLowerCase()}`,
        note: "Taux ENG = engagements sur reports / CP reports. Taux ORD = ordonnancements sur reports / CP reports.",
        columns: [
          { key: "label", label: dimension.label },
                  { key: "cp", label: "CP reports (MDH)", format: "mdh" },
          { key: "eng", label: "ENG reports (MDH)", format: "mdh" },
          { key: "tauxEng", label: "Taux ENG", format: "pct" },
          { key: "ord", label: "ORD reports (MDH)", format: "mdh" },
          { key: "tauxOrd", label: "Taux ORD", format: "pct" },
        ],
        rows: originGroups(dimension.key),
      });
    }
    chart = chartFor("Exécution des crédits de reports — MDH", byYear.map((r) => ({
      label: r.year, cp: r.cp / 1_000_000, eng: r.eng / 1_000_000, ord: r.ord / 1_000_000,
    })), [
      { key: "cp", label: "CP reports", color: COLORS.reports },
      { key: "eng", label: "Engagements reports", color: COLORS.engaged },
      { key: "ord", label: "Ordonnancements reports", color: COLORS.ordered },
    ]);
    notes.push("Cette analyse est volontairement limitée aux crédits de reports, engagements sur reports et ordonnancements sur reports. Les crédits nouveaux, consolidés et les paiements sont exclus.");
  }

  return {
    title: meta.title,
    description: meta.description,
    period,
    kpis: reportId === "reports"
      ? reportsOnlyKpis ?? []
      : ["multi", "credits", "synthese"].includes(reportId)
        ? financialKpis(allRows)
        : financialKpis(rows),
    sections,
    chart,
    notes,
  };
}

function displayCell(value: string | number | null, format?: FormatKind): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") {
    if (format === "mdh") return fmtMDH(value);
    if (format === "pct") return fmtPct(value);
    if (format === "number") return fmtInt(value);
    return fmtInt(value);
  }
  return String(value);
}

function excelValue(value: string | number | null, format?: FormatKind): string | number | null {
  if (typeof value !== "number") return value;
  if (format === "mdh") return value / 1_000_000;
  if (format === "pct") return Math.round(value);
  return value;
}

function safeSheetName(name: string, index: number): string {
  const cleaned = name.replaceAll("\\", " ").replaceAll("/", " ").replaceAll("?", " ").replaceAll("*", " ").replaceAll(":", " ").replaceAll("[", " ").replaceAll("]", " ").trim().slice(0, 26) || "Détails";
  return `${index + 1}-${cleaned}`.slice(0, 31);
}

function ReportChartView({ chart }: { chart: ReportChart }) {
  if (!chart.data.length) return null;
  return (
    <section className="report-section report-chart rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-2 text-[13px] font-semibold text-slate-800">{chart.title}</h3>
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart.data} margin={{ top: 8, right: 16, left: 0, bottom: 18 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#475569" }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} interval={0} angle={-15} textAnchor="end" height={48} />
            <YAxis tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => fmtChartMDH(v)} />
            <Tooltip formatter={(value: unknown) => [`${fmtChartMDH(Number(value))} MDH`, ""]} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {chart.series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[3, 3, 0, 0]} maxBarSize={34} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function ReportTable({ section }: { section: ReportSection }) {
  return (
    <section className="report-section overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-3.5 py-2.5">
        <h3 className="text-[12.5px] font-semibold text-slate-800">{section.title}</h3>
        {section.note && <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{section.note}</p>}
      </div>
      <div className="w-full overflow-x-auto">
        <table className="report-table w-full border-collapse text-[9.5px] leading-tight">
          <thead className="bg-slate-50">
            <tr>
              {section.columns.map((column) => (
                <th key={column.key} className={`whitespace-normal border-b border-slate-200 px-2 py-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500 ${column.format === "text" || !column.format ? "text-left" : "text-right"}`}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {section.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className={`border-b border-slate-100 ${section.columns.some((column) => String(row[column.key] ?? "").toUpperCase().startsWith("TOTAL")) ? "bg-emerald-50 font-bold" : "hover:bg-slate-50"}`}>
                {section.columns.map((column) => (
                  <td key={column.key} className={`px-2 py-1.5 align-top ${column.format === "mdh" || column.format === "pct" || column.format === "number" ? "tnum text-right" : "text-left"} ${column.format === "pct" ? "font-semibold text-emerald-700" : "text-slate-700"}`}>
                    {displayCell(row[column.key] ?? null, column.format)}
                  </td>
                ))}
              </tr>
            ))}
            {section.rows.length === 0 && (
              <tr><td colSpan={section.columns.length} className="px-3 py-8 text-center text-slate-400">Aucune donnée à présenter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ReportsCenter({ reportId, datasets, years, sourceName }: ReportsCenterProps) {
  const [selectedYear, setSelectedYear] = useState(years[years.length - 1] ?? "");
  useEffect(() => {
    if (!years.includes(selectedYear) && years.length) setSelectedYear(years[years.length - 1]);
  }, [years, selectedYear]);

  const id = (Object.prototype.hasOwnProperty.call(REPORT_META, reportId) ? reportId : "annual") as ReportId;
  const allRows = useMemo(() => years.flatMap((year) => (datasets[year] ?? []).map((r) => ({ ...r, exercice: year }))), [datasets, years]);
  const selectedRows = useMemo(() => datasets[selectedYear] ?? [], [datasets, selectedYear]);
  const reportRows = ["multi", "credits", "synthese", "reports"].includes(id) ? allRows : selectedRows;
  const reportDocument = useMemo(
    () => buildReportDocument(id, reportRows, allRows, years, selectedYear),
    [id, reportRows, allRows, years, selectedYear]
  );

  const handleExcel = () => {
    const workbook = XLSX.utils.book_new();
    const summaryRows: Array<Array<string | number | null>> = [
      ["ORMVAG — DIRECTION DE LA PLANIFICATION ET DES FINANCES"],
      [reportDocument.title],
      [reportDocument.description],
      ["Période", reportDocument.period],
      ["Source", sourceName ?? "Données de l'application"],
      ["Date d'édition", new Date().toLocaleString("fr-FR")],
      [],
      ["Indicateur", "Valeur", "Commentaire"],
      ...reportDocument.kpis.map((item) => [item.label, item.excelValue, item.detail]),
      [],
      ...reportDocument.notes.map((note) => [note]),
    ];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
    summarySheet["!cols"] = [{ wch: 34 }, { wch: 20 }, { wch: 58 }];
    reportDocument.kpis.forEach((item, index) => {
      const cell = summarySheet[XLSX.utils.encode_cell({ r: 8 + index, c: 1 })];
      if (cell && typeof cell.v === "number") {
        cell.z = item.excelFormat === "mdh" ? '#,##0.00 "MDH"' : item.excelFormat === "pct" ? '0"%"' : "#,##0";
      }
    });
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Synthèse");

    reportDocument.sections.forEach((section, index) => {
      const aoa: Array<Array<string | number | null>> = [
        [reportDocument.title],
        [section.title],
        [`Période : ${reportDocument.period}`],
        [],
        section.columns.map((c) => c.label),
        ...section.rows.map((row) => section.columns.map((column) => excelValue(row[column.key] ?? null, column.format))),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(aoa);
      sheet["!cols"] = section.columns.map((column) => ({ wch: Math.min(36, Math.max(14, column.label.length + 3)) }));
      section.columns.forEach((column, columnIndex) => {
        const numberFormat = column.format === "mdh" ? "#,##0.00" : column.format === "pct" ? '0"%"' : column.format === "number" ? "#,##0" : null;
        if (!numberFormat) return;
        for (let rowIndex = 5; rowIndex < 5 + section.rows.length; rowIndex++) {
          const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
          const cell = sheet[address];
          if (cell && typeof cell.v === "number") cell.z = numberFormat;
        }
      });
      XLSX.utils.book_append_sheet(workbook, sheet, safeSheetName(section.title, index));
    });
    const filePeriod = reportDocument.period.replace(/[^\d-]/g, "");
    XLSX.writeFile(workbook, `ORMVAG_${id}_${filePeriod || "rapport"}.xlsx`);
  };

  const handlePdf = () => {
    const previousTitle = window.document.title;
    const safeTitle = `ORMVAG_${id}_${reportDocument.period}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    const cleanup = () => {
      window.document.body.classList.remove("printing-report");
      window.document.title = previousTitle;
    };
    window.document.title = safeTitle;
    window.document.body.classList.add("printing-report");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.setTimeout(() => window.print(), 150);
  };

  const isAllYears = ["multi", "credits", "synthese", "reports"].includes(id);

  return (
    <div className="report-center space-y-4">
      <div className="report-no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Édition des rapports</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Prévisualisation, impression PDF et export Excel.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isAllYears && (
            <label className="flex items-center gap-2 text-[11px] font-medium text-slate-600">
              Exercice
              <select value={selectedYear} onChange={(e: { target: { value: string } }) => setSelectedYear(e.target.value)} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-[12px] text-slate-700 outline-none focus:border-emerald-500">
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
          )}
          <button onClick={handlePdf} className="flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-[12px] font-semibold text-slate-700 hover:bg-slate-50">
            <span aria-hidden="true">▤</span> Exporter PDF
          </button>
          <button onClick={handleExcel} className="flex h-9 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-[12px] font-semibold text-white shadow-sm hover:bg-emerald-800">
            <span aria-hidden="true">↓</span> Exporter Excel
          </button>
        </div>
      </div>

      <div className="report-print-area space-y-4 bg-slate-50/70">
        <header className="rounded-xl border border-emerald-900/10 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-800">ORMVAG · DIRECTION DE LA PLANIFICATION ET DES FINANCES</p>
              <h1 className="mt-1 text-xl font-bold text-slate-900">{reportDocument.title}</h1>
              <p className="mt-1 max-w-4xl text-[11px] leading-relaxed text-slate-500">{reportDocument.description}</p>
            </div>
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-emerald-800">Période</p>
              <p className="text-lg font-bold text-emerald-950">{reportDocument.period}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-2 text-[9.5px] text-slate-400">
            <span>Direction de la Planification et des Finances</span>
            <span>Source : {sourceName ?? "Données chargées dans l'application"}</span>
            <span>Édité le {new Date().toLocaleDateString("fr-FR")}</span>
          </div>
        </header>

        <section className="report-section grid grid-cols-2 gap-2 md:grid-cols-4">
          {reportDocument.kpis.map((item) => (
            <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className="tnum mt-1 text-[17px] font-bold text-slate-900">{item.value}</p>
              <p className="mt-0.5 text-[9px] text-slate-400">{item.detail}</p>
            </div>
          ))}
        </section>

        {reportDocument.chart && <ReportChartView chart={reportDocument.chart} />}

        {reportDocument.sections.map((section, index) => <ReportTable key={`${id}-${index}`} section={section} />)}

        <footer className="report-section rounded-lg border border-slate-200 bg-white px-4 py-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Notes méthodologiques</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[9px] leading-relaxed text-slate-500">
            {reportDocument.notes.map((note, index) => <li key={index}>{note}</li>)}
          </ul>
        </footer>
      </div>
    </div>
  );
}
