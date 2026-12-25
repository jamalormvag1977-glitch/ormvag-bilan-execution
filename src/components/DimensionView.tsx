"use client";

import { useEffect, useMemo, useState } from "react";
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
import { groupByDimension } from "@/lib/stats";
import type { DimGroup, DimYearStat, FlatRow } from "@/lib/stats";
import type { EngagementRow } from "@/lib/types";
import { getDimension } from "@/lib/dimensions";
import { fmtInt, fmtMAD, fmtMDH, fmtPct, safeDiv } from "@/lib/format";

type Metric = "cp" | "eng" | "ord" | "pay" | "ce" | "ceEngaged";
type SortMode = "oldest" | "cp" | "total" | "pay" | "count" | "alpha";
type SubProjectFilters = {
  exercice: string;
  programme: string;
  projet: string;
  sousProjet: string;
  rubrique: string;
  entite: string;
};
const EMPTY_SUBPROJECT_FILTERS: SubProjectFilters = {
  exercice: "", programme: "", projet: "", sousProjet: "", rubrique: "", entite: "",
};

const METRICS: { id: Metric; label: string; short: string }[] = [
  { id: "cp", label: "Crédits de paiement", short: "CP" },
  { id: "eng", label: "Engagements sur CP", short: "ENG CP" },
  { id: "ord", label: "Ordonnancements sur CP", short: "ORD CP" },
  { id: "ce", label: "Crédits d'engagement", short: "CE" },
  { id: "ceEngaged", label: "Engagements sur CE", short: "ENG CE" },
  { id: "pay", label: "Payé", short: "PAY" },
];

const SORTS: { id: SortMode; label: string }[] = [
  { id: "oldest", label: "Année de démarrage (ancienne → récente)" },
  { id: "total", label: "Total CP + CE" },
  { id: "cp", label: "Crédits de paiement" },
  { id: "pay", label: "Paiements" },
  { id: "count", label: "Nombre d'engagements" },
  { id: "alpha", label: "Ordre alphabétique" },
];

const PALETTE = ["#059669", "#0284c7", "#d97706", "#7c3aed", "#db2777", "#0d9488", "#65a30d"];

const NATURE_TONES: Record<string, string> = {
  MARCHE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  BC: "bg-sky-50 text-sky-700 ring-sky-200",
  CVT: "bg-violet-50 text-violet-700 ring-violet-200",
  AUTRES: "bg-amber-50 text-amber-700 ring-amber-200",
  "NON ENGAGE": "bg-slate-100 text-slate-500 ring-slate-200",
};

const PROG_TONES: Record<string, string> = {
  "415": "bg-amber-50 text-amber-700 ring-amber-200",
  "418": "bg-teal-50 text-teal-700 ring-teal-200",
};

/** Vrai si la dimension courante est le N° d'engagement (libellés spécifiques) */
const isEngDim = (id: string) => id === "numEngagement";

const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const uniqueSortedValues = (values: Array<string | undefined>) => [...new Set(values.map((v) => String(v ?? "").trim()).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base", numeric: true }));

/** Formate les graduations du graphique en unités lisibles (M = million, k = millier). */
function axisFmtM(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (a >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(Math.round(v));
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
    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${tone}`}>
      {fmtPct(value, 1)}
    </span>
  );
}

function YearMetricLabels() {
  return (
    <div className="min-w-[62px] space-y-1 text-[8.5px] leading-tight">
      <div className="border-b border-slate-100 pb-1 font-semibold text-slate-500" title="Crédits de paiement">CP</div>
      <div className="font-medium text-slate-500" title="Engagements sur crédits de paiement">ENG</div>
      <div className="font-medium text-slate-500" title="Ordonnancements sur crédits de paiement">ORD</div>
      <div className="font-medium text-slate-500" title="Paiements sur crédits de paiement">PAY</div>
      <div className="border-t border-slate-100 pt-1 font-medium text-slate-500" title="Crédits d'engagement / engagements sur CE N+1 et suivants">CE / E-CE</div>
    </div>
  );
}

function YearMetricsCell({ stat }: { stat?: DimYearStat }) {
  if (!stat) {
    return <span className="text-[9px] text-slate-300">—</span>;
  }
  return (
    <div className="min-w-[132px] space-y-1 text-[8.5px] leading-tight">
      <div className="flex min-h-[13px] items-center justify-end border-b border-slate-100 pb-1">
        <strong className="tnum whitespace-nowrap text-[9px] text-slate-800">{fmtMDH(stat.cp)}</strong>
      </div>
      <div className="flex min-h-[13px] items-center justify-end whitespace-nowrap text-right text-slate-700">
        <span className="tnum">{fmtMDH(stat.eng)}</span>
        <strong className="ml-1 text-emerald-700">{fmtPct(safeDiv(stat.eng, stat.cp))}</strong>
      </div>
      <div className="flex min-h-[13px] items-center justify-end whitespace-nowrap text-right text-slate-700">
        <span className="tnum">{fmtMDH(stat.ord)}</span>
        <strong className="ml-1 text-sky-700">{fmtPct(safeDiv(stat.ord, stat.cp))}</strong>
      </div>
      <div className="flex min-h-[13px] items-center justify-end whitespace-nowrap text-right text-slate-700">
        <span className="tnum">{fmtMDH(stat.pay)}</span>
        <strong className="ml-1 text-violet-700">{fmtPct(safeDiv(stat.pay, stat.cp))}</strong>
      </div>
      <div className="flex min-h-[13px] items-center justify-end border-t border-slate-100 pt-1 whitespace-nowrap text-right text-slate-700">
        <span className="tnum">{fmtMDH(stat.ce)} / {fmtMDH(stat.ceEngaged)}</span>
        <strong className="ml-1 text-emerald-700">{fmtPct(safeDiv(stat.ceEngaged, stat.ceOpen))}</strong>
      </div>
    </div>
  );
}

function PrestationYearMetricLabels() {
  return (
    <div className="min-w-[78px] space-y-1 text-[8.5px] leading-tight">
      {["CP", "CE", "CE ouverts", "CP + CE", "ENG CP", "ENG CE", "ENG CP + CE", "ORD CP"].map((label, index) => (
        <div key={label} className={index === 3 || index === 6 ? "border-y border-slate-100 py-1 font-semibold text-slate-600" : "font-medium text-slate-500"}>
          {label}
        </div>
      ))}
    </div>
  );
}

function PrestationYearMetricsCell({ stat }: { stat?: DimYearStat }) {
  if (!stat) return <span className="text-[9px] text-slate-300">—</span>;
  const totalCredits = stat.cp + stat.ce;
  const totalEngaged = stat.eng + stat.ceEngaged;
  return (
    <div className="min-w-[150px] space-y-1 text-[8.5px] leading-tight">
      <div className="flex justify-end whitespace-nowrap text-slate-700"><strong className="tnum text-[9px]">{fmtMDH(stat.cp)}</strong></div>
      <div className="flex justify-end whitespace-nowrap text-slate-700"><strong className="tnum text-[9px]">{fmtMDH(stat.ce)}</strong></div>
      <div className="flex justify-end whitespace-nowrap text-slate-700"><strong className="tnum text-[9px]">{fmtMDH(stat.ceOpen)}</strong></div>
      <div className="flex justify-end border-y border-slate-100 py-1 whitespace-nowrap text-slate-900"><strong className="tnum text-[9px]">{fmtMDH(totalCredits)}</strong></div>
      <div className="flex justify-end whitespace-nowrap text-slate-700">
        <span className="tnum">{fmtMDH(stat.eng)}</span>
        <strong className="ml-1 text-emerald-700">{fmtPct(safeDiv(stat.eng, stat.cp))}</strong>
      </div>
      <div className="flex justify-end whitespace-nowrap text-slate-700">
        <span className="tnum">{fmtMDH(stat.ceEngaged)}</span>
        <strong className="ml-1 text-emerald-700">{fmtPct(safeDiv(stat.ceEngaged, stat.ceOpen))}</strong>
      </div>
      <div className="flex justify-end border-y border-slate-100 py-1 whitespace-nowrap text-slate-900">
        <span className="tnum">{fmtMDH(totalEngaged)}</span>
        <strong className="ml-1 text-emerald-700">{fmtPct(safeDiv(totalEngaged, totalCredits))}</strong>
      </div>
      <div className="flex justify-end whitespace-nowrap text-slate-700">
        <span className="tnum">{fmtMDH(stat.ord)}</span>
        <strong className="ml-1 text-sky-700">{fmtPct(safeDiv(stat.ord, stat.cp))}</strong>
      </div>
    </div>
  );
}

interface PrestationMarketYearDetail {
  year: string;
  cp: number;
  ce: number;
  engagement: number;
  ord: number;
}

interface PrestationMarketDetail {
  key: string;
  engagement: string;
  programme: string;
  projet: string;
  rubriqueCode: string;
  rubrique: string;
  prestataire: string;
  nature: string;
  anneeDemarrage: string;
  exercices: string[];
  perYear: PrestationMarketYearDetail[];
  cp: number;
  ce: number;
  ceOpen: number;
  engCP: number;
  engCE: number;
  ordCP: number;
}

const PRESTATION_INDICATORS = [
  { id: "cp", label: "CP" },
  { id: "ce", label: "CE" },
  { id: "engagement", label: "ENGAGEMENT" },
  { id: "ord", label: "ORD" },
] as const;

type PrestationDetailFilters = {
  search: string;
  exercice: string;
  rubrique: string;
  prestataire: string;
  nature: string;
  programme: string;
  projet: string;
};

const EMPTY_PRESTATION_FILTERS: PrestationDetailFilters = {
  search: "",
  exercice: "",
  rubrique: "",
  prestataire: "",
  nature: "",
  programme: "",
  projet: "",
};

function getRubriqueFilterKey(market: Pick<PrestationMarketDetail, "rubriqueCode" | "rubrique">): string {
  return `${market.rubriqueCode}::${market.rubrique}`;
}

function getRubriqueLabel(market: Pick<PrestationMarketDetail, "rubriqueCode" | "rubrique">): string {
  if (market.rubriqueCode && market.rubrique) return `${market.rubriqueCode} — ${market.rubrique}`;
  return market.rubriqueCode || market.rubrique || "Non renseignée";
}

type PrestationSummaryFilters = {
  intitule: string;
  numeroPrestation: string;
  exercice: string;
  rubrique: string;
  prestation: string;
  prestataire: string;
  nature: string;
  programme: string;
  projet: string;
};

const EMPTY_PRESTATION_SUMMARY_FILTERS: PrestationSummaryFilters = {
  intitule: "",
  numeroPrestation: "",
  exercice: "",
  rubrique: "",
  prestation: "",
  prestataire: "",
  nature: "",
  programme: "",
  projet: "",
};

function getRowRubriqueKey(row: Pick<FlatRow, "rubrique" | "intituleRubrique">): string {
  return `${String(row.rubrique ?? "").trim()}::${String(row.intituleRubrique ?? "").trim()}`;
}

function getRowRubriqueLabel(row: Pick<FlatRow, "rubrique" | "intituleRubrique">): string {
  const code = String(row.rubrique ?? "").trim();
  const title = String(row.intituleRubrique ?? "").trim();
  if (code && title) return `${code} — ${title}`;
  return code || title || "Rubrique non renseignée";
}

function normalizePrestationFilterValue(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Clé métier de regroupement de l'analyse « par intitulé de prestation ».
 * La rubrique budgétaire est obligatoire dans la clé : un même intitulé
 * dans deux rubriques différentes reste deux prestations distinctes.
 */
function getPrestationGroupKey(row: EngagementRow): string {
  const title = String(row.objet ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘`']/g, " ")
    .replace(/\b(?:marche\s+(?:cadre|reconductible)|mc)\b/g, " ")
    .replace(/\b(?:du|de la|de l)\s+perimetre(?:\s+du)?(?:\s+gharb)?\b.*$/u, " ")
    .replace(/\b(?:au niveau du perimetre|dans le perimetre|sur le perimetre|au niveau de la zone|dans la zone|au niveau de la province|dans la province|au niveau de la commune|dans la commune)\b.*$/u, " ")
    .replace(/\b(?:en|sur)\s+(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+lots?\b/g, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ha|hectares?|km|ml|m2)\b/g, " ")
    .replace(/\b(?:lot|lots)\s*(?:n\s*[°o]?\s*)?\d+\b/g, " ")
    .replace(/\bs\.?\s*p\.?\b/g, " station pompage ")
    .replace(/\bstations?\s+de\s+pompage\b/g, " station pompage ")
    .replace(/\bmoyen(?:ne)?\s+tension\b/g, " moyenne tension ")
    .replace(/[.,;:()/_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const ignored = new Set([
    "a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du",
    "en", "et", "la", "le", "les", "lui", "ou", "par", "pour", "que",
    "qui", "sur", "un", "une", "d", "l", "travaux", "travail",
    "prestation", "prestations", "marche", "cadre", "reconductible",
    "niveau", "usager", "usagers",
  ]);
  const tokens = title.split(" ")
    .map((token) => token.length > 4 && token.endsWith("s") &&
      !token.endsWith("us") && !token.endsWith("is") ? token.slice(0, -1) : token)
    .filter((token) => token && !ignored.has(token))
    .sort((a, b) => a.localeCompare(b, "fr"));

  const rubric = String(row.rubrique ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  return `${rubric || "SANS-RUBRIQUE"}::${tokens.join(" ")}`;
}

function getGroupRubriqueSummary(rows: FlatRow[]): string[] {
  const items = new Map<string, string>();
  for (const row of rows) {
    const label = getRowRubriqueLabel(row);
    if (label !== "Rubrique non renseignée") items.set(getRowRubriqueKey(row), label);
  }
  return [...items.values()].sort((a, b) =>
    a.localeCompare(b, "fr", { sensitivity: "base", numeric: true })
  );
}

function countDistinctMarkets(rows: FlatRow[]): number {
  const numbers = new Set<string>();
  for (const row of rows) {
    if (!String(row.nature ?? "").toLocaleUpperCase("fr").includes("MARCHE")) continue;
    const number = String(row.numEngagement ?? "").trim()
      .toLocaleUpperCase("fr")
      .replace(/\s+/g, " ")
      .replace(/(^|[\/-])0+(\d)/g, "$1$2");
    if (number) numbers.add(number);
  }
  return numbers.size;
}

function getMarketChronology(
  market: Pick<PrestationMarketDetail, "engagement" | "anneeDemarrage">
): { year: number; sequence: number } {
  const number = String(market.engagement ?? "").trim();
  const embeddedYear = number.match(/(?:19|20|21)\d{2}/);
  const fallbackYear = String(market.anneeDemarrage ?? "").match(/(?:19|20|21)\d{2}/);
  const year = embeddedYear
    ? Number(embeddedYear[0])
    : fallbackYear
      ? Number(fallbackYear[0])
      : Number.POSITIVE_INFINITY;

  let sequence = Number.POSITIVE_INFINITY;
  if (embeddedYear && embeddedYear.index !== undefined) {
    const beforeYear = number.slice(0, embeddedYear.index);
    const afterYear = number.slice(embeddedYear.index + embeddedYear[0].length);
    const beforeNumbers = beforeYear.match(/\d+/g);
    const afterNumbers = afterYear.match(/\d+/g);
    const sequenceText = beforeNumbers?.[beforeNumbers.length - 1] ?? afterNumbers?.[0];
    if (sequenceText) sequence = Number(sequenceText);
  } else {
    const firstNumber = number.match(/\d+/);
    if (firstNumber) sequence = Number(firstNumber[0]);
  }

  return { year, sequence };
}

function compareMarketsOldestFirst(
  a: PrestationMarketDetail,
  b: PrestationMarketDetail
): number {
  const left = getMarketChronology(a);
  const right = getMarketChronology(b);
  if (left.year !== right.year) return left.year < right.year ? -1 : 1;
  if (left.sequence !== right.sequence) {
    return left.sequence < right.sequence ? -1 : 1;
  }
  return a.engagement.localeCompare(b.engagement, "fr", {
    numeric: true,
    sensitivity: "base",
  });
}

function aggregatePrestationMarkets(rows: FlatRow[]): PrestationMarketDetail[] {
  const map = new Map<string, PrestationMarketDetail & {
    yearSet: Set<string>;
    yearMap: Map<string, PrestationMarketYearDetail>;
  }>();
  for (const row of rows) {
    const engagement = String(row.numEngagement ?? "").trim();
    const normalizedNumber = engagement
      .toLocaleUpperCase("fr")
      .replace(/\s+/g, " ")
      .replace(/(^|[\/-])0+(\d)/g, "$1$2");
    const normalizedTitle = String(row.objet ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleUpperCase("fr")
      .replace(/\s+/g, " ")
      .trim();
    const isNonEngagedLine = !normalizedNumber || normalizedNumber === normalizedTitle;
    const fallback = [
      row.exercice, row.programme, row.projets, row.prestataire, row.nature,
      row.anneeDemarrage, row.objet, engagement,
    ].map((value) => String(value ?? "").trim().toLocaleLowerCase("fr")).join("|");
    const key = isNonEngagedLine ? "sans-numero:" + fallback : "eng:" + normalizedNumber;
    let market = map.get(key);
    if (!market) {
      market = {
        key,
        engagement: isNonEngagedLine
          ? (engagement || "Non engagé") + " — " + row.exercice
          : engagement,
        programme: "",
        projet: "",
        rubriqueCode: "",
        rubrique: "",
        prestataire: "",
        nature: "",
        anneeDemarrage: "",
        exercices: [],
        perYear: [],
        yearSet: new Set<string>(),
        yearMap: new Map<string, PrestationMarketYearDetail>(),
        cp: 0,
        ce: 0,
        ceOpen: 0,
        engCP: 0,
        engCE: 0,
        ordCP: 0,
      };
      map.set(key, market);
    }
    if (row.exercice) {
      market.yearSet.add(row.exercice);
      let annual = market.yearMap.get(row.exercice);
      if (!annual) {
        annual = { year: row.exercice, cp: 0, ce: 0, engagement: 0, ord: 0 };
        market.yearMap.set(row.exercice, annual);
      }
      annual.cp += row.cpTotal ?? 0;
      annual.ce += row.ceTotal ?? 0;
      annual.engagement += (row.engTotal ?? 0) + (row.credEngages ?? 0);
      annual.ord += row.ordonTotal ?? 0;
    }
    market.programme ||= row.programme || "";
    market.projet ||= row.projets || "";
    market.rubriqueCode ||= row.rubrique || "";
    market.rubrique ||= row.intituleRubrique || "";
    market.prestataire ||= row.prestataire || "";
    market.nature ||= row.nature || "";
    market.anneeDemarrage ||= row.anneeDemarrage || "";
    market.cp += row.cpTotal ?? 0;
    market.ce += row.ceTotal ?? 0;
    market.ceOpen += row.credOuverts ?? 0;
    market.engCP += row.engTotal ?? 0;
    market.engCE += row.credEngages ?? 0;
    market.ordCP += row.ordonTotal ?? 0;
  }
  return [...map.values()]
    .map(({ yearSet, yearMap, ...market }) => ({
      ...market,
      exercices: [...yearSet].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })),
      perYear: [...yearMap.values()].sort((a, b) => a.year.localeCompare(b.year, "fr", { numeric: true })),
    }))
    // Dans chaque prestation, afficher les marchés du plus ancien au plus récent.
    // L'année intégrée au N° de marché prime sur l'ordre des lignes Excel.
    .sort(compareMarketsOldestFirst);
}

function sumYearStats(groups: DimGroup[], year: string): DimYearStat {
  return groups.reduce<DimYearStat>(
    (total, group) => {
      const stat = group.perYear.find((item) => item.year === year);
      if (!stat) return total;
      return {
        year,
        count: total.count + stat.count,
        cp: total.cp + stat.cp,
        eng: total.eng + stat.eng,
        ord: total.ord + stat.ord,
        pay: total.pay + stat.pay,
        ce: total.ce + stat.ce,
        ceOpen: total.ceOpen + stat.ceOpen,
        ceEngaged: total.ceEngaged + stat.ceEngaged,
      };
    },
    { year, count: 0, cp: 0, eng: 0, ord: 0, pay: 0, ce: 0, ceOpen: 0, ceEngaged: 0 }
  );
}

function DimTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="max-h-[320px] overflow-y-auto rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-[12px] shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">Exercice {label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tnum flex items-center gap-1.5 text-slate-600">
          <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
          <span className="truncate">{p.name} :</span>
          <span className="ml-auto font-medium text-slate-900">{fmtMAD(p.value)}</span>
        </p>
      ))}
      <p className="mt-1 border-t border-slate-100 pt-1 font-semibold text-slate-800">
        Total : <span className="tnum">{fmtMAD(total)}</span>
      </p>
    </div>
  );
}

interface DimensionViewProps {
  dimensionId: string;
  groups: DimGroup[];
  years: string[];
}

export default function DimensionView({ dimensionId, groups, years }: DimensionViewProps) {
  const dim = getDimension(dimensionId);
  const [metric, setMetric] = useState<Metric>("cp");
  const [sortMode, setSortMode] = useState<SortMode>(dimensionId === "designation" ? "oldest" : "cp");
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailFilters, setDetailFilters] = useState<PrestationDetailFilters>(EMPTY_PRESTATION_FILTERS);
  const [prestationFilters, setPrestationFilters] = useState<PrestationSummaryFilters>(EMPTY_PRESTATION_SUMMARY_FILTERS);
  const [subProjectFilters, setSubProjectFilters] = useState<SubProjectFilters>(EMPTY_SUBPROJECT_FILTERS);

  const metricLabel = METRICS.find((m) => m.id === metric)?.label ?? "";
  const range = years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : (years[0] ?? "");
  const prestationMode = dimensionId === "designation";
  const subProjectMode = dimensionId === "sousProjet";

  const allPrestationRows = useMemo(
    () => groups.flatMap((group) => group.rows),
    [groups]
  );

  // Source détaillée de l'analyse par sous-projet : les filtres s'appliquent aux lignes
  // avant le regroupement, afin de recalculer les KPI, le graphique et le tableau.
  const allSubProjectRows = useMemo(() => groups.flatMap((group) => group.rows), [groups]);
  const subProjectBaseRows = useMemo(() => allSubProjectRows.filter((row) =>
    (!subProjectFilters.exercice || row.exercice === subProjectFilters.exercice) &&
    (!subProjectFilters.entite || row.entite === subProjectFilters.entite)
  ), [allSubProjectRows, subProjectFilters.exercice, subProjectFilters.entite]);
  const subProjectProgrammeRows = useMemo(() => subProjectBaseRows.filter((row) =>
    !subProjectFilters.programme || row.programme === subProjectFilters.programme
  ), [subProjectBaseRows, subProjectFilters.programme]);
  const subProjectProjectRows = useMemo(() => subProjectProgrammeRows.filter((row) =>
    !subProjectFilters.projet || row.projets === subProjectFilters.projet
  ), [subProjectProgrammeRows, subProjectFilters.projet]);
  const subProjectDetailRows = useMemo(() => subProjectProjectRows.filter((row) =>
    !subProjectFilters.sousProjet || (row.sousProjet || "Sous-projet non renseigné") === subProjectFilters.sousProjet
  ), [subProjectProjectRows, subProjectFilters.sousProjet]);
  const subProjectRubriqueRows = useMemo(() => subProjectDetailRows.filter((row) =>
    !subProjectFilters.rubrique || (row.rubrique || "Rubrique non renseignée") === subProjectFilters.rubrique
  ), [subProjectDetailRows, subProjectFilters.rubrique]);
  const subProjectFilterOptions = useMemo(() => ({
    exercices: uniqueSortedValues(allSubProjectRows.map((row) => row.exercice)),
    programmes: uniqueSortedValues(subProjectBaseRows.map((row) => row.programme)),
    projets: uniqueSortedValues(subProjectProgrammeRows.map((row) => row.projets)),
    sousProjets: uniqueSortedValues(subProjectProjectRows.map((row) => row.sousProjet || "Sous-projet non renseigné")),
    rubriques: uniqueSortedValues(subProjectDetailRows.map((row) => row.rubrique || "Rubrique non renseignée")),
    entites: uniqueSortedValues(allSubProjectRows.map((row) => row.entite)),
  }), [allSubProjectRows, subProjectBaseRows, subProjectProgrammeRows, subProjectProjectRows, subProjectDetailRows]);

  // Les critères secondaires limitent la base, puis les filtres hiérarchiques
  // sont construits en cascade : Programme -> Projet -> Rubrique -> Prestation.
  const prestationBaseRows = useMemo(() => {
    const titleQuery = normalizePrestationFilterValue(prestationFilters.intitule);
    const numberQuery = normalizePrestationFilterValue(prestationFilters.numeroPrestation);
    return allPrestationRows.filter((row) => {
      if (titleQuery && !normalizePrestationFilterValue(row.objet).includes(titleQuery)) return false;
      if (numberQuery && !normalizePrestationFilterValue(row.numEngagement).includes(numberQuery)) return false;
      if (prestationFilters.exercice && row.exercice !== prestationFilters.exercice) return false;
      if (prestationFilters.prestataire && row.prestataire !== prestationFilters.prestataire) return false;
      if (prestationFilters.nature && row.nature !== prestationFilters.nature) return false;
      return true;
    });
  }, [
    allPrestationRows,
    prestationFilters.intitule,
    prestationFilters.numeroPrestation,
    prestationFilters.exercice,
    prestationFilters.prestataire,
    prestationFilters.nature,
  ]);

  const programmeRows = useMemo(
    () => prestationBaseRows.filter(
      (row) => !prestationFilters.programme || row.programme === prestationFilters.programme
    ),
    [prestationBaseRows, prestationFilters.programme]
  );

  const projectRows = useMemo(
    () => programmeRows.filter(
      (row) => !prestationFilters.projet || row.projets === prestationFilters.projet
    ),
    [programmeRows, prestationFilters.projet]
  );

  const rubriqueRows = useMemo(
    () => projectRows.filter(
      (row) => !prestationFilters.rubrique || getRowRubriqueKey(row) === prestationFilters.rubrique
    ),
    [projectRows, prestationFilters.rubrique]
  );

  const prestationFilterOptions = useMemo(() => {
    const unique = (values: string[]) =>
      [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base", numeric: true }));
    const rubriques = new Map<string, string>();
    for (const row of projectRows) {
      rubriques.set(getRowRubriqueKey(row), getRowRubriqueLabel(row));
    }
    const prestations = dim
      ? groupByDimension(rubriqueRows, getPrestationGroupKey, dim.subFn, dim.labelFn)
          .sort((a, b) => a.label.localeCompare(b.label, "fr", { sensitivity: "base", numeric: true }))
          .map((group) => ({ key: group.key, label: group.label }))
      : [];
    return {
      exercices: unique(allPrestationRows.map((row) => row.exercice)),
      rubriques: [...rubriques.entries()].sort((a, b) => a[1].localeCompare(b[1], "fr", { sensitivity: "base", numeric: true })),
      prestataires: unique(allPrestationRows.map((row) => row.prestataire || "")),
      natures: unique(allPrestationRows.map((row) => row.nature || "")),
      programmes: unique(prestationBaseRows.map((row) => row.programme || "")),
      projets: unique(programmeRows.map((row) => row.projets || "")),
      prestations,
    };
  }, [allPrestationRows, prestationBaseRows, programmeRows, projectRows, rubriqueRows, dim]);

  const analysisGroups = useMemo(() => {
    if (subProjectMode && dim) {
      const query = search.trim().toLocaleLowerCase("fr");
      const filteredRows = subProjectRubriqueRows.filter((row) => {
        if (!query) return true;
        return [row.sousProjet, row.projets, row.programme, row.rubrique, row.intituleRubrique, row.objet, row.numEngagement, row.entite]
          .join(" ").toLocaleLowerCase("fr").includes(query);
      });
      return filteredRows.length ? groupByDimension(filteredRows, dim.keyFn, dim.subFn, dim.labelFn) : [];
    }
    if (!prestationMode || !dim) return groups;
    const query = search.trim().toLocaleLowerCase("fr");

    // IMPORTANT : reconstruire les groupes avec la clé métier même lorsqu'aucun
    // filtre n'est actif. Sinon l'écran initial réutilise les anciens groupes
    // (un groupe par intitulé brut) et les corrections ne sont visibles qu'après filtrage.
    const filteredRows = groups.flatMap((group) => group.rows).filter((row) => {
      if (query) {
        const haystack = [
          row.objet, row.numEngagement, row.rubrique, row.intituleRubrique,
          row.prestataire, row.nature, row.programme, row.projets,
        ].join(" ").toLocaleLowerCase("fr");
        if (!haystack.includes(query)) return false;
      }
      if (
        prestationFilters.intitule &&
        !normalizePrestationFilterValue(row.objet).includes(normalizePrestationFilterValue(prestationFilters.intitule))
      ) return false;
      if (
        prestationFilters.numeroPrestation &&
        !normalizePrestationFilterValue(row.numEngagement).includes(normalizePrestationFilterValue(prestationFilters.numeroPrestation))
      ) return false;
      if (prestationFilters.exercice && row.exercice !== prestationFilters.exercice) return false;
      if (prestationFilters.rubrique && getRowRubriqueKey(row) !== prestationFilters.rubrique) return false;
      if (prestationFilters.prestation && getPrestationGroupKey(row) !== prestationFilters.prestation) return false;
      if (prestationFilters.prestataire && row.prestataire !== prestationFilters.prestataire) return false;
      if (prestationFilters.nature && row.nature !== prestationFilters.nature) return false;
      if (prestationFilters.programme && row.programme !== prestationFilters.programme) return false;
      if (prestationFilters.projet && row.projets !== prestationFilters.projet) return false;
      return true;
    });

    return filteredRows.length
      ? groupByDimension(filteredRows, getPrestationGroupKey, dim.subFn, dim.labelFn)
      : [];
  }, [groups, prestationMode, subProjectMode, subProjectRubriqueRows, dim, search, prestationFilters]);

  /* Totaux cumulés — suivent les filtres du tableau des prestations */
  const totals = useMemo(
    () => ({
      groups: analysisGroups.length,
      count: analysisGroups.reduce((s, g) => s + g.count, 0),
      cp: analysisGroups.reduce((s, g) => s + g.cp, 0),
      eng: analysisGroups.reduce((s, g) => s + g.eng, 0),
      ord: analysisGroups.reduce((s, g) => s + g.ord, 0),
      pay: analysisGroups.reduce((s, g) => s + g.pay, 0),
      ce: analysisGroups.reduce((s, g) => s + g.ce, 0),
      ceOpen: analysisGroups.reduce((s, g) => s + g.ceOpen, 0),
      ceEngaged: analysisGroups.reduce((s, g) => s + g.ceEngaged, 0),
    }),
    [analysisGroups]
  );

  /* Groupes triés selon le mode choisi */
  const sortedGroups = useMemo(() => {
    const arr = [...analysisGroups];
    switch (sortMode) {
      case "oldest": {
        // Classe les intitulés selon la première année de démarrage connue.
        // Si elle manque pour une ligne, l'exercice de première apparition sert de repli.
        const oldestYear = (group: DimGroup) => Math.min(
          ...group.rows.map((row) => {
            const startYear = Number.parseInt(String(row.anneeDemarrage ?? "").trim(), 10);
            if (Number.isFinite(startYear) && startYear >= 1900 && startYear <= 2100) return startYear;
            const exerciseYear = Number.parseInt(String(row.exercice ?? "").trim(), 10);
            return Number.isFinite(exerciseYear) ? exerciseYear : 9999;
          }),
          9999
        );
        return arr.sort((a, b) =>
          oldestYear(a) - oldestYear(b) ||
          a.label.localeCompare(b.label, "fr", { sensitivity: "base", numeric: true })
        );
      }
      case "total":
        return arr.sort((a, b) => (b.cp + b.ce) - (a.cp + a.ce));
      case "pay":
        return arr.sort((a, b) => b.pay - a.pay);
      case "count":
        return arr.sort((a, b) => b.count - a.count);
      case "alpha":
        return arr.sort((a, b) => a.label.localeCompare(b.label, "fr"));
      default:
        return arr.sort((a, b) => b.cp - a.cp);
    }
  }, [analysisGroups, sortMode]);

  /* Les filtres du tableau des prestations sont appliqués aux lignes sources. */
  const shownGroups = useMemo(() => {
    if (prestationMode) return sortedGroups;
    const q = search.trim().toLowerCase();
    if (!q) return sortedGroups;
    return sortedGroups.filter(
      (g) =>
        g.label.toLowerCase().includes(q) || (g.sublabel ?? "").toLowerCase().includes(q)
    );
  }, [sortedGroups, search, prestationMode]);

  /* Données du graphique empilé : 7 premiers groupes + « Autres » */
  const chart = useMemo(() => {
    const byMetric = [...analysisGroups].sort((a, b) => b[metric] - a[metric]);
    const top = byMetric.slice(0, 7);
    const rest = byMetric.slice(7);
    const rows = years.map((year) => {
      const obj: Record<string, string | number> = { year };
      for (const g of top) {
        const py = g.perYear.find((p) => p.year === year);
        obj[g.label] = Math.round(py?.[metric] ?? 0);
      }
      if (rest.length) {
        obj["Autres"] = rest.reduce(
          (s, g) => s + (g.perYear.find((p) => p.year === year)?.[metric] ?? 0),
          0
        );
      }
      return obj;
    });
    return { rows, top, hasRest: rest.length > 0, restCount: rest.length };
  }, [analysisGroups, years, metric]);

  /* Groupe sélectionné (par défaut le premier du tri courant) */
  const selected = useMemo(() => {
    if (selectedKey !== null) {
      const found = analysisGroups.find((g) => g.key === selectedKey);
      if (found) return found;
    }
    return sortedGroups[0] ?? null;
  }, [selectedKey, analysisGroups, sortedGroups]);
  const selectedMarkets = useMemo(
    () => (prestationMode && selected ? aggregatePrestationMarkets(selected.rows) : []),
    [prestationMode, selected]
  );

  useEffect(() => {
    setDetailFilters(EMPTY_PRESTATION_FILTERS);
  }, [selected?.key]);

  const detailFilterOptions = useMemo(() => {
    const unique = (values: string[]) =>
      [...new Set(values.map((value) => value.trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base", numeric: true }));
    const rubriques = new Map<string, string>();
    for (const market of selectedMarkets) {
      rubriques.set(getRubriqueFilterKey(market), getRubriqueLabel(market));
    }
    return {
      exercices: unique(selectedMarkets.flatMap((market) => market.exercices)),
      rubriques: [...rubriques.entries()].sort((a, b) => a[1].localeCompare(b[1], "fr", { sensitivity: "base" })),
      prestataires: unique(selectedMarkets.map((market) => market.prestataire)),
      natures: unique(selectedMarkets.map((market) => market.nature)),
      programmes: unique(selectedMarkets.map((market) => market.programme)),
      projets: unique(selectedMarkets.map((market) => market.projet)),
    };
  }, [selectedMarkets]);

  const filteredMarkets = useMemo(() => {
    const query = detailFilters.search.trim().toLocaleLowerCase("fr");
    return selectedMarkets.filter((market) => {
      if (query) {
        const haystack = [
          market.engagement, market.rubriqueCode, market.rubrique,
          market.prestataire, market.nature, market.programme, market.projet,
        ].join(" ").toLocaleLowerCase("fr");
        if (!haystack.includes(query)) return false;
      }
      if (detailFilters.exercice && !market.exercices.includes(detailFilters.exercice)) return false;
      if (detailFilters.rubrique && getRubriqueFilterKey(market) !== detailFilters.rubrique) return false;
      if (detailFilters.prestataire && market.prestataire !== detailFilters.prestataire) return false;
      if (detailFilters.nature && market.nature !== detailFilters.nature) return false;
      if (detailFilters.programme && market.programme !== detailFilters.programme) return false;
      if (detailFilters.projet && market.projet !== detailFilters.projet) return false;
      return true;
    });
  }, [selectedMarkets, detailFilters]);

  const filteredMarketTotals = useMemo(
    () => filteredMarkets.reduce(
      (total, market) => ({
        cp: total.cp + market.cp,
        ce: total.ce + market.ce,
        ceOpen: total.ceOpen + market.ceOpen,
        engCP: total.engCP + market.engCP,
        engCE: total.engCE + market.engCE,
        ordCP: total.ordCP + market.ordCP,
      }),
      { cp: 0, ce: 0, ceOpen: 0, engCP: 0, engCE: 0, ordCP: 0 }
    ),
    [filteredMarkets]
  );

  const hasDetailFilters = Object.values(detailFilters).some(Boolean);
  const filteredMarketYears = [...new Set(filteredMarkets.flatMap((market) => market.exercices))]
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));

  if (!dim) return null;

  const renderGroupLabel = (g: DimGroup, compact = false) => {
    if (dimensionId === "programme") {
      return (
        <span
          className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ring-1 ${
            PROG_TONES[g.label] ?? "bg-slate-100 text-slate-600 ring-slate-200"
          }`}
        >
          Programme {g.label}
        </span>
      );
    }
    if (dimensionId === "nature") {
      const up = g.label.toUpperCase();
      return (
        <span
          className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] font-semibold ring-1 ${
            NATURE_TONES[up] ?? "bg-slate-100 text-slate-600 ring-slate-200"
          }`}
        >
          {g.label}
        </span>
      );
    }
    if (dimensionId === "numEngagement") {
      return (
        <span className="block truncate" title={`${g.label}${g.sublabel ? " — " + g.sublabel : ""}`}>
          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-600 ring-1 ring-slate-200">
            {g.label}
          </span>
          {!compact && g.sublabel && (
            <span className="mt-0.5 block max-w-[280px] truncate text-[10.5px] text-slate-400">
              {g.sublabel}
            </span>
          )}
        </span>
      );
    }
    if (dimensionId === "rubrique" && g.sublabel) {
      return (
        <span className="block truncate" title={`${g.label} — ${g.sublabel}`}>
          <span className="font-bold text-slate-700">{g.label}</span>
          {!compact && (
            <span className="block max-w-[280px] truncate text-[10.5px] text-slate-400">
              {g.sublabel}
            </span>
          )}
        </span>
      );
    }
    if (dimensionId === "designation") {
      return (
        <span className="block whitespace-normal break-words leading-snug text-[10px]" title={g.label}>
          {g.label}
        </span>
      );
    }
    return <span className="block truncate" title={g.label}>{g.label}</span>;
  };

  return (
    <div className="space-y-3">
      {subProjectMode && (
        <section className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[12px] font-semibold text-slate-800">Filtres de l'analyse par sous-projet</h2>
              <p className="mt-0.5 text-[10px] text-slate-500">Filtres en cascade : programme → projet → sous-projet → rubrique. Les indicateurs, le graphique et le tableau sont recalculés.</p>
            </div>
            <button type="button" onClick={() => { setSubProjectFilters(EMPTY_SUBPROJECT_FILTERS); setSearch(""); setSelectedKey(null); }} disabled={!Object.values(subProjectFilters).some(Boolean) && !search} className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Réinitialiser</button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Exercice</span><select value={subProjectFilters.exercice} onChange={(e) => { setSubProjectFilters({ ...EMPTY_SUBPROJECT_FILTERS, exercice: e.target.value }); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Toutes les années</option>{subProjectFilterOptions.exercices.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Programme</span><select value={subProjectFilters.programme} onChange={(e) => { setSubProjectFilters((p) => ({ ...p, programme: e.target.value, projet: "", sousProjet: "", rubrique: "" })); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Tous les programmes</option>{subProjectFilterOptions.programmes.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Projet</span><select value={subProjectFilters.projet} onChange={(e) => { setSubProjectFilters((p) => ({ ...p, projet: e.target.value, sousProjet: "", rubrique: "" })); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Tous les projets</option>{subProjectFilterOptions.projets.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Sous-projet</span><select value={subProjectFilters.sousProjet} onChange={(e) => { setSubProjectFilters((p) => ({ ...p, sousProjet: e.target.value, rubrique: "" })); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Tous les sous-projets</option>{subProjectFilterOptions.sousProjets.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Rubrique</span><select value={subProjectFilters.rubrique} onChange={(e) => { setSubProjectFilters((p) => ({ ...p, rubrique: e.target.value })); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Toutes les rubriques</option>{subProjectFilterOptions.rubriques.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="block min-w-0"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Entité</span><select value={subProjectFilters.entite} onChange={(e) => { setSubProjectFilters((p) => ({ ...p, entite: e.target.value })); setSelectedKey(null); }} className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700"><option value="">Toutes les entités</option>{subProjectFilterOptions.entites.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          </div>
          <p className="mt-2 text-[9.5px] text-slate-500">Périmètre filtré : {fmtInt(subProjectRubriqueRows.length)} lignes · {fmtInt(analysisGroups.length)} sous-projets affichés.</p>
        </section>
      )}
      {/* KPI cumulés */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 shadow-sm">
          <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
            {dim.plural.charAt(0).toUpperCase() + dim.plural.slice(1)} analysés
          </p>
          <p className="tnum mt-1 text-[17px] font-bold text-emerald-900">
            {fmtInt(totals.groups)}
          </p>
          <p className="mt-1.5 text-[11px] text-emerald-600/80">sur la période {range}</p>
        </div>
        {[
          {
            label: isEngDim(dimensionId)
              ? "Lignes d'exécution (engagements × exercices)"
              : "Engagements suivis",
            value: fmtInt(totals.count),
            badge: null as number | null,
            badgeLabel: "",
          },
          { label: "Crédits de paiement cumulés", value: fmtMDH(totals.cp) + " MDH", badge: null, badgeLabel: "" },
          {
            label: "Engagé cumulé",
            value: fmtMDH(totals.eng) + " MDH",
            badge: safeDiv(totals.eng, totals.cp),
            badgeLabel: "taux eng.",
          },
          {
            label: "Ordonnancé cumulé",
            value: fmtMDH(totals.ord) + " MDH",
            badge: safeDiv(totals.ord, totals.cp),
            badgeLabel: "taux ord.",
          },
          {
            label: "Payé cumulé",
            value: fmtMDH(totals.pay) + " MDH",
            badge: safeDiv(totals.pay, totals.cp),
            badgeLabel: "taux P/CP",
          },
          {
            label: "Crédits d'engagement cumulés",
            value: fmtMDH(totals.ce) + " MDH",
            badge: safeDiv(totals.ceEngaged, totals.ceOpen),
            badgeLabel: "taux CE engagé",
          },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="tnum mt-1 text-[17px] font-bold text-slate-900">{c.value}</p>
            <div className="mt-1.5 flex h-5 items-center">
              {c.badge !== null ? (
                <span className="text-[10.5px] text-slate-400">
                  <TauxBadge value={c.badge} /> <span className="ml-1">{c.badgeLabel}</span>
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">cumul {range}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Graphique empilé par exercice */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-slate-800">
            Évolution pluriannuelle par {dim.label.toLowerCase()}
          </h2>
          <div className="flex flex-wrap gap-1">
            {METRICS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMetric(m.id)}
                className={`h-7 rounded-lg px-2.5 text-[11.5px] font-medium ring-1 transition ${
                  metric === m.id
                    ? "bg-emerald-600 text-white ring-emerald-600 hover:bg-emerald-700"
                    : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"
                }`}
                title={m.label}
              >
                {m.short}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-1 text-[11px] text-slate-400">
          {metricLabel.toLowerCase()} par exercice — répartition par {dim.label.toLowerCase()}
          {chart.hasRest && ` (les ${chart.restCount} ${dim.plural} suivants sont regroupés dans « Autres »)`}
        </p>
        <div style={{ height: 310 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.rows} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fontSize: 12, fill: "#475569" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={axisFmtM}
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip content={<DimTooltip />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Legend
                wrapperStyle={{ fontSize: 11, paddingTop: 6 }}
                formatter={(v: string) => (v.length > 22 ? v.slice(0, 21) + "…" : v)}
              />
              {chart.top.map((g, i) => (
                <Bar
                  key={g.key}
                  dataKey={g.label}
                  stackId="a"
                  fill={PALETTE[i % PALETTE.length]}
                  maxBarSize={48}
                />
              ))}
              {chart.hasRest && (
                <Bar dataKey="Autres" stackId="a" fill="#94a3b8" maxBarSize={48} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tableau pluriannuel consolidé : tous les groupes et tous les indicateurs par exercice */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-3.5 py-2.5">
          <div>
            <h2 className="text-[13px] font-semibold text-slate-800">
              Tableau pluriannuel consolidé — {dim.plural}
            </h2>
            <p className="mt-0.5 text-[10px] text-slate-500">
              Une ligne par {dim.label.toLowerCase()} · indicateurs affichés une seule fois à gauche · montants en MDH et taux en %.
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="relative">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2.4"
                className="absolute left-2 top-1/2 -translate-y-1/2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
              </svg>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={prestationMode ? "Prestation, N° marché, rubrique…" : `Rechercher un ${dim.label.toLowerCase()}…`}
                className="h-7 w-56 rounded-lg border border-slate-300 bg-white pl-6 pr-2 text-[11.5px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-emerald-500"
              />
            </div>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="h-7 rounded-lg border border-slate-300 bg-white px-1.5 text-[11.5px] text-slate-700 outline-none focus:border-emerald-500"
              title="Ordre de tri des lignes"
            >
              {SORTS.map((item) => (
                <option key={item.id} value={item.id}>
                  Tri : {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {prestationMode && (
          <div className="grid grid-cols-1 gap-2 border-b border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Programme</span>
              <select
                value={prestationFilters.programme}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, programme: e.target.value, projet: "", rubrique: "", prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Tous les programmes</option>
                {prestationFilterOptions.programmes.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Projet</span>
              <select
                value={prestationFilters.projet}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, projet: e.target.value, rubrique: "", prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Tous les projets</option>
                {prestationFilterOptions.projets.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Rubrique</span>
              <select
                value={prestationFilters.rubrique}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, rubrique: e.target.value, prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Toutes les rubriques</option>
                {prestationFilterOptions.rubriques.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Prestation consolidée</span>
              <select
                value={prestationFilters.prestation}
                onChange={(e) => setPrestationFilters((prev) => ({ ...prev, prestation: e.target.value }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Toutes les prestations</option>
                {prestationFilterOptions.prestations.map((item) => (
                  <option key={item.key} value={item.key}>{item.label}</option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Recherche par intitulé</span>
              <input
                value={prestationFilters.intitule}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, intitule: e.target.value, programme: "", projet: "", rubrique: "", prestation: "",
                }))}
                placeholder="Rechercher un intitulé…"
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">N° prestation / marché</span>
              <input
                value={prestationFilters.numeroPrestation}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, numeroPrestation: e.target.value, programme: "", projet: "", rubrique: "", prestation: "",
                }))}
                placeholder="Rechercher un numéro…"
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Exercice</span>
              <select
                value={prestationFilters.exercice}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, exercice: e.target.value, programme: "", projet: "", rubrique: "", prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Tous les exercices</option>
                {prestationFilterOptions.exercices.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Prestataire</span>
              <select
                value={prestationFilters.prestataire}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, prestataire: e.target.value, programme: "", projet: "", rubrique: "", prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Tous les prestataires</option>
                {prestationFilterOptions.prestataires.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Nature du marché</span>
              <select
                value={prestationFilters.nature}
                onChange={(e) => setPrestationFilters((prev) => ({
                  ...prev, nature: e.target.value, programme: "", projet: "", rubrique: "", prestation: "",
                }))}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="">Toutes les natures</option>
                {prestationFilterOptions.natures.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <div className="flex items-end 2xl:col-span-4">
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPrestationFilters(EMPTY_PRESTATION_SUMMARY_FILTERS);
                  setSelectedKey(null);
                }}
                disabled={!search && !Object.values(prestationFilters).some(Boolean)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Réinitialiser les filtres
              </button>
              <span className="ml-auto self-center text-[10px] text-slate-500">
                {fmtInt(shownGroups.length)} prestations · {fmtInt(countDistinctMarkets(analysisGroups.flatMap((group) => group.rows)))} marchés
              </span>
            </div>
          </div>
        )}
        {prestationMode ? (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[1320px] border-collapse text-[10px] leading-tight">
              <colgroup>
                <col style={{ width: "370px" }} />
                <col style={{ width: "125px" }} />
                <col style={{ width: "190px" }} />
                {years.map((year) => <col key={year} style={{ width: "135px" }} />)}
              </colgroup>
              <thead className="bg-slate-50/95">
                <tr className="border-b border-slate-200">
                  <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2.5 text-left text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                    Intitulé de prestation
                  </th>
                  <th className="px-2 py-2.5 text-left text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                    Indicateurs
                  </th>
                  <th className="px-2 py-2.5 text-left text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                    N° marché
                  </th>
                  {years.map((year, index) => (
                    <th
                      key={year}
                      className={`px-2 py-2.5 text-center text-[11px] font-bold text-slate-700 ${index % 2 ? "bg-slate-100" : "bg-emerald-50/70"}`}
                    >
                      {year}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownGroups.flatMap((group, groupIndex) => {
                  const markets = aggregatePrestationMarkets(group.rows);
                  const rubriques = getGroupRubriqueSummary(group.rows);
                  const groupRowSpan = markets.length * PRESTATION_INDICATORS.length;

                  return markets.flatMap((market, marketIndex) => {
                    const annualStats = new Map<string, PrestationMarketYearDetail>();
                    market.perYear.forEach((stat) => annualStats.set(stat.year, stat));
                    return PRESTATION_INDICATORS.map((indicator, indicatorIndex) => {
                      const firstGroupRow = marketIndex === 0 && indicatorIndex === 0;
                      const firstMarketRow = indicatorIndex === 0;
                      const valueForYear = (year: string): number | null => {
                        const stat = annualStats.get(year);
                        return stat ? stat[indicator.id] : null;
                      };

                      return (
                        <tr
                          key={`${group.key}-${market.key}-${indicator.id}`}
                          onClick={() => setSelectedKey(group.key)}
                          className={`cursor-pointer border-b border-slate-100 ${marketIndex > 0 && firstMarketRow ? "border-t-2 border-t-slate-200" : ""} ${groupIndex % 2 ? "bg-slate-50/30" : "bg-white"} hover:bg-emerald-50/40`}
                        >
                          {firstGroupRow && (
                            <td
                              rowSpan={groupRowSpan}
                              className={`sticky left-0 z-10 border-r border-slate-200 px-3 py-2 align-middle ${selected?.key === group.key ? "bg-emerald-50" : groupIndex % 2 ? "bg-slate-50" : "bg-white"}`}
                            >
                              <div className="whitespace-normal break-words text-[10px] font-semibold leading-snug text-slate-800" title={group.label}>
                                {group.label}
                              </div>
                              {rubriques.length > 0 && (
                                <div className="mt-1 whitespace-normal break-words text-[8.5px] leading-snug text-slate-500" title={rubriques.join(" | ")}>
                                  <span className="font-semibold text-slate-600">Rubrique : </span>
                                  {rubriques[0]}
                                  {rubriques.length > 1 && <span className="text-slate-400"> · +{rubriques.length - 1} autre(s)</span>}
                                </div>
                              )}
                            </td>
                          )}
                          <td className="border-r border-slate-100 px-2 py-2 align-middle">
                            <span className={indicator.id === "engagement" ? "font-bold text-emerald-800" : indicator.id === "ord" ? "font-semibold text-sky-800" : "font-medium text-slate-600"}>
                              {indicator.label}
                            </span>
                          </td>
                          {firstMarketRow && (
                            <td
                              rowSpan={PRESTATION_INDICATORS.length}
                              className="border-r border-slate-100 px-2.5 py-2 align-middle font-semibold text-slate-700"
                              title={market.engagement}
                            >
                              <span className="block whitespace-normal break-words">{market.engagement || "N° non renseigné"}</span>
                            </td>
                          )}
                          {years.map((year, yearIndex) => {
                            const value = valueForYear(year);
                            return (
                              <td
                                key={year}
                                className={`tnum border-l border-slate-100 px-2.5 py-2 text-right align-middle ${yearIndex % 2 ? "bg-slate-50/60" : "bg-white"} ${indicator.id === "engagement" ? "font-semibold text-emerald-800" : indicator.id === "ord" ? "font-semibold text-sky-800" : "text-slate-700"}`}
                              >
                                {value === null ? <span className="text-slate-300">—</span> : fmtMDH(value)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    });
                  });
                })}
                {shownGroups.length === 0 && (
                  <tr>
                    <td colSpan={years.length + 3} className="px-3 py-10 text-center text-[12px] text-slate-400">
                      Aucune prestation ne correspond aux filtres sélectionnés.
                    </td>
                  </tr>
                )}
              </tbody>
              {shownGroups.length > 0 && (
                <tfoot className="bg-emerald-50/90">
                  {PRESTATION_INDICATORS.map((indicator, indicatorIndex) => (
                    <tr key={indicator.id} className="border-t border-emerald-100 font-bold text-slate-900">
                      {indicatorIndex === 0 && (
                        <td rowSpan={PRESTATION_INDICATORS.length} className="sticky left-0 z-10 border-r border-emerald-200 bg-emerald-50 px-3 py-2.5 align-middle">
                          {search.trim() || Object.values(prestationFilters).some(Boolean) ? "TOTAL FILTRÉ" : "TOTAL GÉNÉRAL"}
                        </td>
                      )}
                      <td className="border-r border-emerald-100 px-2 py-2.5">{indicator.label}</td>
                      {indicatorIndex === 0 && (
                        <td rowSpan={PRESTATION_INDICATORS.length} className="border-r border-emerald-100 px-2 py-2.5 align-middle text-center text-[9px] text-slate-600">
                          {fmtInt(countDistinctMarkets(shownGroups.flatMap((group) => group.rows)))} marchés
                        </td>
                      )}
                      {years.map((year) => {
                        const total = shownGroups.reduce((sum, group) => {
                          const stat = group.perYear.find((item) => item.year === year);
                          if (!stat) return sum;
                          if (indicator.id === "cp") return sum + stat.cp;
                          if (indicator.id === "ce") return sum + stat.ce;
                          if (indicator.id === "engagement") return sum + stat.eng + stat.ceEngaged;
                          return sum + stat.ord;
                        }, 0);
                        return (
                          <td key={year} className="tnum border-l border-emerald-100 px-2.5 py-2.5 text-right">
                            {fmtMDH(total)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table
              className="w-full table-fixed border-collapse text-[10px] leading-tight"
              style={{ minWidth: "1180px" }}
            >
              <colgroup>
                <col style={{ width: "185px" }} />
                <col style={{ width: "66px" }} />
                {years.map((year) => <col key={year} style={{ width: "145px" }} />)}
                <col style={{ width: "68px" }} />
              </colgroup>
              <thead className="bg-slate-50/95">
                <tr className="border-b border-slate-200">
                  <th className="sticky left-0 z-20 bg-slate-100 px-2.5 py-2 text-left text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                    {dim.label}
                  </th>
                  <th className="px-1.5 py-2 text-left text-[8px] font-semibold uppercase tracking-wide text-slate-600">Indicateurs</th>
                  {years.map((year, index) => (
                    <th
                      key={year}
                      className={`px-1.5 py-2 text-center text-[11px] font-bold text-slate-700 ${index % 2 ? "bg-slate-100" : "bg-emerald-50/70"}`}
                    >
                      {year}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right text-[9px] font-semibold uppercase tracking-wide text-slate-600">
                    Part CP
                  </th>
                </tr>
              </thead>
              <tbody>
                {shownGroups.map((group, rowIndex) => (
                  <tr
                    key={group.key}
                    onClick={() => setSelectedKey(group.key)}
                    className={`cursor-pointer border-b border-slate-100 transition ${selected?.key === group.key ? "bg-emerald-50/70" : rowIndex % 2 ? "bg-slate-50/40 hover:bg-emerald-50/40" : "bg-white hover:bg-emerald-50/40"}`}
                  >
                    <td className="sticky left-0 z-10 border-r border-slate-100 bg-inherit px-2.5 py-2 align-top">
                      <div className="font-semibold text-slate-700">{renderGroupLabel(group)}</div>
                      {group.sublabel && dimensionId === "rubrique" && (
                        <div className="mt-0.5 truncate text-[9px] text-slate-400" title={group.sublabel}>{group.sublabel}</div>
                      )}
                    </td>
                    <td className="border-r border-slate-100 px-1.5 py-2 align-top">
                      <YearMetricLabels />
                    </td>
                    {years.map((year, index) => (
                      <td
                        key={year}
                        className={`border-l border-slate-100 px-2.5 py-2 align-top ${index % 2 ? "bg-slate-50/50" : "bg-white"}`}
                      >
                        <YearMetricsCell stat={group.perYear.find((item) => item.year === year)} />
                      </td>
                    ))}
                    <td className="px-2 py-2 text-right align-top">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="h-1.5 w-8 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(2, group.part))}%` }} />
                        </span>
                        <span className="tnum text-[10px] font-semibold text-slate-600">{nf1.format(group.part)} %</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {shownGroups.length === 0 && (
                  <tr>
                    <td colSpan={years.length + 3} className="px-3 py-10 text-center text-[12px] text-slate-400">
                      Aucun {dim.label.toLowerCase()} ne correspond à la recherche.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-emerald-50/90">
                <tr className="border-t-2 border-emerald-200 font-bold text-slate-900">
                  <td className="sticky left-0 z-10 bg-emerald-50 px-2.5 py-2.5">TOTAL GÉNÉRAL</td>
                  <td className="border-r border-emerald-100 px-1.5 py-2.5 align-top">
                    <YearMetricLabels />
                  </td>
                  {years.map((year) => (
                    <td key={year} className="border-l border-emerald-100 px-2.5 py-2.5 align-top">
                      <YearMetricsCell stat={sumYearStats(shownGroups, year)} />
                    </td>
                  ))}
                  <td className="tnum px-2 py-2.5 text-right">{nf1.format(shownGroups.reduce((total, group) => total + group.part, 0))} %</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}        <div className="border-t border-slate-100 px-3.5 py-2 text-[10px] leading-relaxed text-slate-500">
          {prestationMode
            ? "Chaque prestation regroupe ses marchés. Pour chaque marché, le tableau détaille par exercice les CP, les CE, l'engagement total (engagement CP + engagement CE) et l'ordonnancement CP. La rubrique est affichée sous l'intitulé de prestation ; les filtres recalculent les montants et les totaux."
            : "ENG CP, ORD CP et PAY CP affichent chacun leur taux calculé sur les CP du même exercice. Les CE correspondent aux crédits d'engagement destinés aux exercices ultérieurs (N+1 et suivants) : ils sont suivis uniquement en crédits ouverts, crédits engagés et taux d'engagement. Aucun ordonnancement CE n'est applicable. Les taux de la ligne TOTAL sont recalculés sur les montants cumulés de chaque exercice."}
        </div>
      </section>

      {/* Détail du groupe sélectionné */}
      {selected && (
        <>
          <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-emerald-50/40 px-3.5 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 11l3 3 8-8" />
                  <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Analyse détaillée {dim.label.toLowerCase()}
                </p>
                <h3 className="truncate text-[14px] font-bold text-slate-900" title={selected.label}>
                  {selected.label}
                  {selected.sublabel && (
                    <span className="ml-2 font-normal text-slate-400">— {selected.sublabel}</span>
                  )}
                </h3>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => {
                    const i = sortedGroups.findIndex((g) => g.key === selected.key);
                    setSelectedKey(sortedGroups[(i - 1 + sortedGroups.length) % sortedGroups.length].key);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 ring-1 ring-slate-300 transition hover:bg-slate-50"
                  title={`${dim.label} précédent`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button
                  onClick={() => {
                    const i = sortedGroups.findIndex((g) => g.key === selected.key);
                    setSelectedKey(sortedGroups[(i + 1) % sortedGroups.length].key);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 ring-1 ring-slate-300 transition hover:bg-slate-50"
                  title={`${dim.label} suivant`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Indicateurs cumulés du groupe */}
            {prestationMode ? (
              <div className="grid grid-cols-2 gap-2 px-3.5 py-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {[
                  { l: "Marchés distincts", v: fmtInt(selectedMarkets.length) },
                  { l: "CP cumulés (MDH)", v: fmtMDH(selected.cp) },
                  { l: "CE cumulés (MDH)", v: fmtMDH(selected.ce) },
                  { l: "CE ouverts N+1+ (MDH)", v: fmtMDH(selected.ceOpen) },
                  { l: "Total CP + CE (MDH)", v: fmtMDH(selected.cp + selected.ce) },
                  { l: "ENG CP (MDH)", v: fmtMDH(selected.eng) },
                  { l: "ENG CE (MDH)", v: fmtMDH(selected.ceEngaged) },
                  { l: "ENG total CP + CE (MDH)", v: fmtMDH(selected.eng + selected.ceEngaged) },
                  { l: "ORD CP (MDH)", v: fmtMDH(selected.ord) },
                ].map((item) => (
                  <div key={item.l} className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <p className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">{item.l}</p>
                    <p className="tnum mt-0.5 text-[12.5px] font-bold text-slate-800">{item.v}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 px-3.5 py-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-8">
                {[
                  {
                    l: isEngDim(dimensionId) ? "Exercices suivis" : "Engagements",
                    v: fmtInt(selected.count),
                  },
                  ...(dimensionId !== "prestataire"
                    ? [{ l: "Prestataires", v: fmtInt(selected.prestataires) }]
                    : [{ l: "Exercices actifs", v: fmtInt(selected.perYear.length) }]),
                  { l: "Crédits de paiement (MDH)", v: fmtMDH(selected.cp) },
                  { l: "Engagé (MDH)", v: fmtMDH(selected.eng) },
                  { l: "Ordonnancé (MDH)", v: fmtMDH(selected.ord) },
                  { l: "Payé (MDH)", v: fmtMDH(selected.pay) },
                  { l: "Crédits d'engagement (MDH)", v: fmtMDH(selected.ce) },
                  { l: "CE engagés (MDH)", v: fmtMDH(selected.ceEngaged) },
                ].map((item) => (
                  <div key={item.l} className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <p className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">{item.l}</p>
                    <p className="tnum mt-0.5 text-[12.5px] font-bold text-slate-800">{item.v}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-3.5 py-2 text-[11.5px] text-slate-500">
              {prestationMode ? (
                <>
                  <span className="flex items-center gap-1.5">Taux ENG CP <TauxBadge value={safeDiv(selected.eng, selected.cp)} /></span>
                  <span className="flex items-center gap-1.5">Taux ENG CE <TauxBadge value={selected.tauxCeEngaged} /></span>
                  <span className="flex items-center gap-1.5">Taux ENG CP + CE <TauxBadge value={safeDiv(selected.eng + selected.ceEngaged, selected.cp + selected.ce)} /></span>
                  <span className="flex items-center gap-1.5">Taux ORD CP <TauxBadge value={safeDiv(selected.ord, selected.cp)} /></span>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1.5">Taux d&apos;engagement <TauxBadge value={selected.tauxEng} /></span>
                  <span className="flex items-center gap-1.5">Taux d&apos;ordonnancement <TauxBadge value={selected.tauxOrd} /></span>
                  <span className="flex items-center gap-1.5">Taux de paiement / CP <TauxBadge value={selected.tauxPay} /></span>
                  <span className="flex items-center gap-1.5">Taux d'engagement CE <TauxBadge value={selected.tauxCeEngaged} /></span>
                </>
              )}
              <span className="flex items-center gap-1.5">
                Part des crédits totaux
                <span className="tnum font-semibold text-slate-700">{nf1.format(selected.part)} %</span>
              </span>
            </div>
          </section>

          {prestationMode && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-slate-800">
                    Tous les marchés et engagements — {selected.label}
                  </h3>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Une ligne par N° de marché / engagement · cumul des exercices 2020–2026 · montants en MDH.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    {fmtInt(filteredMarkets.length)} / {fmtInt(selectedMarkets.length)} marchés affichés
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailFilters(EMPTY_PRESTATION_FILTERS)}
                    disabled={!hasDetailFilters}
                    className="h-7 rounded-lg border border-slate-300 px-2.5 text-[10.5px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Réinitialiser
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/60 p-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Recherche marché</span>
                  <input
                    value={detailFilters.search}
                    onChange={(e) => setDetailFilters((prev) => ({ ...prev, search: e.target.value }))}
                    placeholder="N° marché, prestataire…"
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Exercice</span>
                  <select value={detailFilters.exercice} onChange={(e) => setDetailFilters((prev) => ({ ...prev, exercice: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Tous les exercices</option>
                    {detailFilterOptions.exercices.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Rubrique</span>
                  <select value={detailFilters.rubrique} onChange={(e) => setDetailFilters((prev) => ({ ...prev, rubrique: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Toutes les rubriques</option>
                    {detailFilterOptions.rubriques.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Prestataire</span>
                  <select value={detailFilters.prestataire} onChange={(e) => setDetailFilters((prev) => ({ ...prev, prestataire: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Tous les prestataires</option>
                    {detailFilterOptions.prestataires.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Nature</span>
                  <select value={detailFilters.nature} onChange={(e) => setDetailFilters((prev) => ({ ...prev, nature: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Toutes les natures</option>
                    {detailFilterOptions.natures.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Programme</span>
                  <select value={detailFilters.programme} onChange={(e) => setDetailFilters((prev) => ({ ...prev, programme: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Tous les programmes</option>
                    {detailFilterOptions.programmes.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-slate-500">Projet</span>
                  <select value={detailFilters.projet} onChange={(e) => setDetailFilters((prev) => ({ ...prev, projet: e.target.value }))} className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-emerald-500">
                    <option value="">Tous les projets</option>
                    {detailFilterOptions.projets.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1680px] border-collapse text-[9.5px] leading-tight">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr className="border-b border-slate-200 text-[8.5px] uppercase tracking-wide">
                      <th className="sticky left-0 z-10 bg-slate-100 px-2.5 py-2 text-left">N° marché / engagement</th>
                      <th className="px-2 py-2 text-left">Année démarrage</th>
                      <th className="px-2 py-2 text-left">Exercices</th>
                      <th className="px-2 py-2 text-left">Programme / projet</th>
                      <th className="px-2 py-2 text-left">Rubrique</th>
                      <th className="px-2 py-2 text-left">Prestataire</th>
                      <th className="px-2 py-2 text-left">Nature</th>
                      <th className="px-2 py-2 text-right">CP</th>
                      <th className="px-2 py-2 text-right">CE</th>
                      <th className="px-2 py-2 text-right">CE ouverts</th>
                      <th className="px-2 py-2 text-right">CP + CE</th>
                      <th className="px-2 py-2 text-right">ENG CP</th>
                      <th className="px-2 py-2 text-right">ENG CE</th>
                      <th className="px-2 py-2 text-right">ENG CP + CE</th>
                      <th className="px-2 py-2 text-right">ORD CP</th>
                      <th className="px-2 py-2 text-right">Taux ENG CP</th>
                      <th className="px-2 py-2 text-right">Taux ENG CE</th>
                      <th className="px-2 py-2 text-right">Taux ORD CP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMarkets.map((market, index) => (
                      <tr key={market.key} className={index % 2 ? "bg-slate-50/50" : "bg-white"}>
                        <td className="sticky left-0 z-10 border-r border-slate-100 bg-inherit px-2.5 py-2 font-semibold text-slate-700">
                          {market.engagement}
                        </td>
                        <td className="px-2 py-2 text-slate-600">{market.anneeDemarrage || "—"}</td>
                        <td className="px-2 py-2 text-slate-600">{market.exercices.join(", ") || "—"}</td>
                        <td className="px-2 py-2 text-slate-600">
                          <span className="block max-w-[180px] truncate" title={`Programme ${market.programme} · ${market.projet}`}>
                            {market.programme} · {market.projet}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-slate-600">
                          <span className="block max-w-[190px] truncate font-semibold text-slate-700" title={market.rubriqueCode}>
                            {market.rubriqueCode || "—"}
                          </span>
                          <span className="block max-w-[190px] text-[8px] text-slate-400" title={market.rubrique}>
                            {market.rubrique || "Intitulé non renseigné"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-slate-600"><span className="block max-w-[180px] truncate" title={market.prestataire}>{market.prestataire || "—"}</span></td>
                        <td className="px-2 py-2 text-slate-600">{market.nature || "—"}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.cp)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.ce)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.ceOpen)}</td>
                        <td className="tnum px-2 py-2 text-right font-semibold text-slate-800">{fmtMDH(market.cp + market.ce)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.engCP)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.engCE)}</td>
                        <td className="tnum px-2 py-2 text-right font-semibold text-emerald-800">{fmtMDH(market.engCP + market.engCE)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtMDH(market.ordCP)}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtPct(safeDiv(market.engCP, market.cp))}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtPct(safeDiv(market.engCE, market.ceOpen))}</td>
                        <td className="tnum px-2 py-2 text-right">{fmtPct(safeDiv(market.ordCP, market.cp))}</td>
                      </tr>
                    ))}
                    {filteredMarkets.length === 0 && (
                      <tr><td colSpan={18} className="px-3 py-8 text-center text-slate-400">Aucun marché ne correspond aux filtres sélectionnés.</td></tr>
                    )}
                  </tbody>
                  <tfoot className="bg-emerald-50/90 font-bold text-slate-900">
                    <tr className="border-t-2 border-emerald-200">
                      <td className="sticky left-0 z-10 bg-emerald-50 px-2.5 py-2.5">{hasDetailFilters ? "TOTAL FILTRÉ" : `TOTAL — ${selected.label}`}</td>
                      <td className="px-2 py-2.5">—</td>
                      <td className="px-2 py-2.5">{filteredMarketYears.join(", ") || "—"}</td>
                      <td className="px-2 py-2.5" colSpan={4}>Total des marchés affichés ({fmtInt(filteredMarkets.length)})</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.cp)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.ce)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.ceOpen)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.cp + filteredMarketTotals.ce)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.engCP)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.engCE)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.engCP + filteredMarketTotals.engCE)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtMDH(filteredMarketTotals.ordCP)}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtPct(safeDiv(filteredMarketTotals.engCP, filteredMarketTotals.cp))}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtPct(safeDiv(filteredMarketTotals.engCE, filteredMarketTotals.ceOpen))}</td>
                      <td className="tnum px-2 py-2.5 text-right">{fmtPct(safeDiv(filteredMarketTotals.ordCP, filteredMarketTotals.cp))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="border-t border-slate-100 px-3.5 py-2 text-[10px] leading-relaxed text-slate-500">
                Les montants CP, CE, crédits ouverts CE, engagements et ordonnancements sont cumulés sur les feuilles annuelles 2020–2026. Le tableau affiche le N° de marché / engagement, le code et l'intitulé de la rubrique. Les filtres recalculent les totaux et les taux sur les seuls marchés affichés. Le taux ENG CE est calculé sur les crédits ouverts CE N+1 et suivants ; aucun ordonnancement CE n'est calculé.
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
