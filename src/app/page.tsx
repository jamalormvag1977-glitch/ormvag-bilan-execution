"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Datasets, EngagementRow } from "@/lib/types";
import { parseWorkbook } from "@/lib/parser";
import {
  aggregate,
  uniqueSorted,
  flattenDatasets,
  groupByDimension,
} from "@/lib/stats";
import { fmtMAD, fmtInt, safeDiv } from "@/lib/format";
import { getDimension, parseDimensionTab } from "@/lib/dimensions";
import Sidebar from "@/components/Sidebar";
import KpiCards from "@/components/KpiCards";
import AnnualAnalysisView from "@/components/AnnualAnalysisView";
import FiltersBar, { type FiltersState } from "@/components/FiltersBar";
import SyntheseView from "@/components/SyntheseView";
import DimensionView from "@/components/DimensionView";
import ReportsView from "@/components/ReportsView";
import ReportsCenter from "@/components/ReportsCenter";
import PrestationFiche from "@/components/PrestationFiche";
import EntiteReport from "@/components/EntiteReport";
import AdvancedAnalytics from "@/components/AdvancedAnalytics";
import StrategicAnalytics from "@/components/StrategicAnalytics";
import PrestationInitialAnalysis from "@/components/PrestationInitialAnalysis";
import { buildPrestationInitialAnalysis } from "@/lib/prestation-initial";
import { reportsByYear, flattenDatasets as flattenForExport } from "@/lib/stats";

/* Rapports « par dimension » (un seul composant, critère principal différent) */
const REPORT_DIMENSION_TABS: Record<string, "entite" | "programme" | "projet" | "sousProjet"> = {
  "report:entity": "entite",
  "report:programme": "programme",
  "report:projet": "projet",
  "report:sousProjet": "sousProjet",
};

type Feedback =
  | { kind: "success"; text: string }
  | { kind: "error"; text: string }
  | null;

/* Persistance du fichier Excel attaché (IndexedDB) : le fichier reste après actualisation */
const PERSIST_DB = "bilan-excel-persist";
const PERSIST_STORE = "fichiers";
const PERSIST_KEY = "excel-actuel";

interface SavedExcelFile {
  buf: ArrayBuffer;
  name: string;
  date: number;
}

function openPersistDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PERSIST_DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(PERSIST_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveExcelFile(buf: ArrayBuffer, name: string): Promise<void> {
  const db = await openPersistDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PERSIST_STORE, "readwrite");
    tx.objectStore(PERSIST_STORE).put({ buf, name, date: Date.now() } as SavedExcelFile, PERSIST_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadSavedExcelFile(): Promise<SavedExcelFile | null> {
  const db = await openPersistDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(PERSIST_STORE).objectStore(PERSIST_STORE).get(PERSIST_KEY);
    req.onsuccess = () => resolve((req.result as SavedExcelFile | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function clearSavedExcelFile(): Promise<void> {
  const db = await openPersistDb();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PERSIST_STORE, "readwrite");
      tx.objectStore(PERSIST_STORE).delete(PERSIST_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export default function Page() {
  const [datasets, setDatasets] = useState<Record<string, EngagementRow[]>>({});
  const [initialDatasets, setInitialDatasets] = useState<Record<string, EngagementRow[]>>({});
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("synthese");
  const [advancedModule, setAdvancedModule] = useState<string>("performance");
  const [filters, setFilters] = useState<FiltersState>({ search: "", programme: "", entite: "", nature: "", projet: "", rubrique: "", prestation: "" });
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Chargement des données initiales (extraction du classeur source) */
  useEffect(() => {
    fetch("/data/initial-data.json")
      .then((r) => r.json())
      .then(async (d: Datasets & { generatedFrom?: string }) => {
        setDatasets(d.years);
        setInitialDatasets(d.years);
        setSourceName(d.generatedFrom ?? "Situation_execution_consolidee_2020_2026_FINALE.xlsx");
        const years = Object.keys(d.years).sort();
        if (years.length) setActiveTab(years[years.length - 1]);
        /* Restaurer le fichier Excel sauvegardé (IndexedDB), s'il existe */
        try {
          const saved = await loadSavedExcelFile();
          if (saved) {
            const res = parseWorkbook(saved.buf, saved.name);
            if (!res.errors.length && Object.keys(res.years).length) {
              setDatasets((prev) => {
                const next = { ...prev };
                for (const [year, rows] of Object.entries(res.years)) next[year] = rows;
                return next;
              });
              setSourceName(saved.name);
              const sortedYears = Object.keys(res.years).sort();
              if (sortedYears.length) setActiveTab(sortedYears[sortedYears.length - 1]);
            }
          }
        } catch {
          /* ignore : on conserve les données initiales */
        }
      })
      .catch(() =>
        setFeedback({ kind: "error", text: "Impossible de charger les données initiales." })
      )
      .finally(() => setLoading(false));
  }, []);

  const years = useMemo(() => Object.keys(datasets).sort(), [datasets]);

  /* Dimension d'analyse pluriannuelle sélectionnée (onglet « dim:… ») */
  const dimId = useMemo(() => parseDimensionTab(activeTab), [activeTab]);
  const dimDef = useMemo(() => (dimId ? getDimension(dimId) : null), [dimId]);
  const flatRows = useMemo(
    () => (dimDef ? flattenDatasets(datasets, years) : []),
    [datasets, years, dimDef]
  );
  const dimGroups = useMemo(
    () => (dimDef ? groupByDimension(flatRows, dimDef.keyFn, dimDef.subFn, dimDef.labelFn) : []),
    [flatRows, dimDef]
  );

  /* Attachement d'un fichier Excel */
  const handleFile = useCallback(async (file: File) => {
    if (busy) return;
    if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) {
      setFeedback({ kind: "error", text: "Format non supporté : veuillez attacher un fichier Excel (.xlsx)." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const buf = await file.arrayBuffer();
      const res = parseWorkbook(buf, file.name);
      if (res.errors.length || Object.keys(res.years).length === 0) {
        setFeedback({ kind: "error", text: res.errors.join(" ") || "Aucune donnée annuelle trouvée dans le fichier." });
        return;
      }
      setDatasets((prev) => {
        const next = { ...prev };
        for (const [year, rows] of Object.entries(res.years)) next[year] = rows;
        return next;
      });
      setSourceName(file.name);
      /* Sauvegarder le fichier pour le retrouver après actualisation */
      void saveExcelFile(buf, file.name).catch(() => {});
      const summary = res.reports
        .map((r) => `${r.year} : ${r.rowCount} lignes`)
        .join(" · ");
      const warn = res.reports.some((r) => r.warnings.length)
        ? " (avertissements mineurs : mise en page partiellement reconnue)"
        : "";
      setFeedback({ kind: "success", text: `Fichier chargé — ${summary}${warn}` });
      const sortedYears = Object.keys(res.years).sort();
      if (sortedYears.length) setActiveTab(sortedYears[sortedYears.length - 1]);
    } catch (e) {
      setFeedback({ kind: "error", text: "Erreur de lecture : " + (e instanceof Error ? e.message : String(e)) });
    } finally {
      setBusy(false);
    }
  }, [busy]);

  useEffect(() => () => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
  }, []);

  useEffect(() => {
    if (feedback) {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setFeedback(null), 9000);
    }
  }, [feedback]);

  const resetData = useCallback(() => {
    setDatasets(initialDatasets);
    setSourceName("Situation_execution_consolidee_2020_2026_FINALE.xlsx");
    setFeedback({ kind: "success", text: "Données d'origine restaurées." });
    /* Supprimer le fichier sauvegardé pour revenir définitivement aux données d'origine */
    void clearSavedExcelFile().catch(() => {});
  }, [initialDatasets]);

  /* Glisser-déposer global */
  useEffect(() => {
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      dragDepth.current++;
      setDragging(true);
    };
    const onLeave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) void handleFile(f);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [handleFile]);

  /* Vue annuelle (les onglets « synthese », « reports » et analyses dim. sont exclus) */
  const yearRows =
    activeTab !== "synthese" && activeTab !== "reports" && activeTab !== "advanced" && activeTab !== "strategic" && activeTab !== "prestation-initial" && !dimDef
      ? datasets[activeTab] ?? []
      : [];

  const filteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return yearRows.filter((r) => {
      if (filters.programme && r.programme !== filters.programme) return false;
      if (filters.entite && r.entite !== filters.entite) return false;
      if (filters.nature && r.nature !== filters.nature) return false;
      if (filters.projet && r.projets !== filters.projet) return false;
      if (filters.rubrique && r.rubrique !== filters.rubrique) return false;
      if (filters.prestation && r.objet !== filters.prestation) return false;
      if (q) {
        const hay = [
          r.numEngagement, r.prestataire, r.objet, r.intituleRubrique,
          r.projets, r.rubrique, r.beneficiaire, r.entite, r.programme,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [yearRows, filters]);

  const agg = useMemo(() => aggregate(filteredRows), [filteredRows]);

  // Filtres hiérarchiques : chaque liste dépend uniquement de ses parents.
  // Entité et nature restent des filtres transversaux qui peuvent restreindre l'arborescence.
  const hierarchyBaseRows = useMemo(
    () => yearRows.filter((r) =>
      (!filters.entite || r.entite === filters.entite) &&
      (!filters.nature || r.nature === filters.nature)
    ),
    [yearRows, filters.entite, filters.nature]
  );
  const programmes = useMemo(
    () => uniqueSorted(hierarchyBaseRows, (r) => r.programme),
    [hierarchyBaseRows]
  );
  const projectRows = useMemo(
    () => hierarchyBaseRows.filter((r) => !filters.programme || r.programme === filters.programme),
    [hierarchyBaseRows, filters.programme]
  );
  const projets = useMemo(
    () => uniqueSorted(projectRows, (r) => r.projets),
    [projectRows]
  );
  const rubriqueRows = useMemo(
    () => projectRows.filter((r) => !filters.projet || r.projets === filters.projet),
    [projectRows, filters.projet]
  );
  const rubriques = useMemo(
    () => uniqueSorted(rubriqueRows, (r) => r.rubrique),
    [rubriqueRows]
  );
  const prestationRows = useMemo(
    () => rubriqueRows.filter((r) => !filters.rubrique || r.rubrique === filters.rubrique),
    [rubriqueRows, filters.rubrique]
  );
  const prestations = useMemo(
    () => uniqueSorted(prestationRows, (r) => r.objet),
    [prestationRows]
  );
  const entites = useMemo(() => uniqueSorted(yearRows, (r) => r.entite), [yearRows]);
  const natures = useMemo(() => uniqueSorted(yearRows, (r) => r.nature), [yearRows]);

  /* Export CSV */
  const exportCsv = useCallback(() => {
    if (activeTab === "prestation-initial") {
      const analysis = buildPrestationInitialAnalysis(datasets, years);
      if (!analysis.rows.length) return;
      const headers = [
        "Programme", "Projet", "Rubrique", "N° engagement", "Désignation", "Prestataire", "Entité", "Année de démarrage",
        "ENG CP initial (MDH)", "ENG CE initial (MDH)", "Total initial CP + CE (MDH)",
        "ENG CP futurs sans reports (MDH)", "Taux ENG futurs / initial (%)",
        "ENG CE futurs - information séparée (MDH)",
        ...years.flatMap((year) => [
          `ENG CP reports ${year} (MDH)`,
          `ENG CP nouveaux ${year} (MDH)`,
          `TOTAL ENG CP ${year} (MDH)`,
          `ENG CE ${year} (MDH)`,
        ]),
        ...years.map((year) => `ORD ${year} (MDH)`),
        "ORD cumulés depuis le démarrage (MDH)",
        "Taux ORD cumulés / initial (%)", "Écart ENG CP futurs - initial (MDH)",
        "Écart ORD cumulés - initial (MDH)", "ENG CP reports année de démarrage - contrôle (MDH)",
      ];
      const line = (values: (string | number)[]) =>
        values.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";");
      const toMDH = (value: number) => value / 1_000_000;
      const body: (string | number)[][] = analysis.rows.map((row) => {
        const values: (string | number)[] = [
          row.programme, row.projet, row.rubrique, row.numEngagement, row.designation, row.prestataire, row.entite, row.anneeDemarrage,
          toMDH(row.engagementCPInitial), toMDH(row.engagementCEInitial), toMDH(row.engagementInitialTotal),
          toMDH(row.engagementCPFuturSansReports), row.tauxEngagementFutur ?? "",
          toMDH(row.engagementCEFuturInfo),
        ];
        for (const year of years) {
          const annual = row.detailsAnnuels.find((item) => item.year === year);
          if (annual) {
            values.push(
              toMDH(annual.engReports),
              toMDH(annual.engNouveaux),
              toMDH(annual.engReports + annual.engNouveaux),
              toMDH(annual.engCE)
            );
          } else {
            values.push("", "", "", "");
          }
        }
        for (const year of years) {
          values.push(toMDH(row.detailsAnnuels.find((item) => item.year === year)?.ordTotal ?? 0));
        }
        values.push(
          toMDH(row.ordonnancementsCumules),
          row.tauxOrdonnancement ?? "",
          toMDH(row.ecartEngagementFutur),
          toMDH(row.ecartOrdonnancement),
          toMDH(row.reportsCPAnneeDemarrage)
        );
        return values;
      });
      const total = analysis.rows.reduce((acc, row) => ({
        cpInitial: acc.cpInitial + row.engagementCPInitial,
        ceInitial: acc.ceInitial + row.engagementCEInitial,
        initial: acc.initial + row.engagementInitialTotal,
        futureCP: acc.futureCP + row.engagementCPFuturSansReports,
        futureCE: acc.futureCE + row.engagementCEFuturInfo,
        ord: acc.ord + row.ordonnancementsCumules,
        reportsInitial: acc.reportsInitial + row.reportsCPAnneeDemarrage,
      }), { cpInitial: 0, ceInitial: 0, initial: 0, futureCP: 0, futureCE: 0, ord: 0, reportsInitial: 0 });
      body.push([
        "TOTAL GÉNÉRAL", "", "", "", "", "", "", "",
        toMDH(total.cpInitial), toMDH(total.ceInitial), toMDH(total.initial),
        toMDH(total.futureCP), safeDiv(total.futureCP, total.initial) ?? "",
        toMDH(total.futureCE),
        ...years.flatMap((year) => {
          const annualTotals = analysis.rows.reduce((acc, row) => {
            const annual = row.detailsAnnuels.find((item) => item.year === year);
            return {
              reports: acc.reports + (annual?.engReports ?? 0),
              nouveaux: acc.nouveaux + (annual?.engNouveaux ?? 0),
              ce: acc.ce + (annual?.engCE ?? 0),
            };
          }, { reports: 0, nouveaux: 0, ce: 0 });
          return [
            toMDH(annualTotals.reports),
            toMDH(annualTotals.nouveaux),
            toMDH(annualTotals.reports + annualTotals.nouveaux),
            toMDH(annualTotals.ce),
          ];
        }),
        ...years.map((year) => toMDH(analysis.rows.reduce((annualTotal, row) => {
          return annualTotal + (row.detailsAnnuels.find((item) => item.year === year)?.ordTotal ?? 0);
        }, 0))),
        toMDH(total.ord), safeDiv(total.ord, total.initial) ?? "",
        toMDH(total.futureCP - total.initial), toMDH(total.ord - total.initial), toMDH(total.reportsInitial),
      ]);
      const csv = "\uFEFF" + [line(headers), ...body.map(line)].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `analyse_engagement_initial_futur_par_prestation_${years[0]}_${years[years.length - 1]}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }
    /* Vue « Reports & crédits nouveaux » : situation par exercice + ventilation par programme */
    if (activeTab === "reports") {
      const flat = flattenForExport(datasets, years);
      if (!flat.length) return;
      const perYear = reportsByYear(flat);
      const headers = [
        "Exercice",
        "CP Reports",
        "CP Consolidés",
        "CP Nouveaux",
        "CP Total",
        "Part reports (%)",
        "Engagé sur reports",
        "Engagé sur nouveaux",
        "Ordonnancé sur reports",
        "Ordonnancé sur nouveaux",
        "Engagé total",
        "Taux ENG (%)",
        "Ordonnancé total",
        "Taux ORD (%)",
        "Payé sur reports",
        "Payé sur nouveaux",
      ];
      const line = (a: (string | number)[]) =>
        a.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";");
      const body: (string | number)[][] = perYear.map((y) => [
        y.year,
        Math.round(y.cpReports),
        Math.round(y.cpConsolides),
        Math.round(y.cpNouveaux),
        Math.round(y.cpTotal),
        safeDiv(y.cpReports, y.cpReports + y.cpNouveaux)?.toFixed(0) ?? "",
        Math.round(y.engReports),
        Math.round(y.engNouveaux),
        Math.round(y.ordReports),
        Math.round(y.ordNouveaux),
        Math.round(y.engTotal),
        safeDiv(y.engTotal, y.cpTotal)?.toFixed(0) ?? "",
        Math.round(y.ordonTotal),
        safeDiv(y.ordonTotal, y.cpTotal)?.toFixed(0) ?? "",
        Math.round(y.payReports),
        Math.round(y.payNouveaux),
      ]);
      const t = perYear.reduce(
        (a, y) => ({
          cpReports: a.cpReports + y.cpReports,
          cpConsolides: a.cpConsolides + y.cpConsolides,
          cpNouveaux: a.cpNouveaux + y.cpNouveaux,
          cpTotal: a.cpTotal + y.cpTotal,
          engReports: a.engReports + y.engReports,
          engNouveaux: a.engNouveaux + y.engNouveaux,
          ordReports: a.ordReports + y.ordReports,
          ordNouveaux: a.ordNouveaux + y.ordNouveaux,
          engTotal: a.engTotal + y.engTotal,
          ordonTotal: a.ordonTotal + y.ordonTotal,
          payReports: a.payReports + y.payReports,
          payNouveaux: a.payNouveaux + y.payNouveaux,
        }),
        {
          cpReports: 0,
          cpConsolides: 0,
          cpNouveaux: 0,
          cpTotal: 0,
          engReports: 0,
          engNouveaux: 0,
          ordReports: 0,
          ordNouveaux: 0,
          engTotal: 0,
          ordonTotal: 0,
          payReports: 0,
          payNouveaux: 0,
        }
      );
      body.push([
        "CUMUL",
        Math.round(t.cpReports),
        Math.round(t.cpConsolides),
        Math.round(t.cpNouveaux),
        Math.round(t.cpTotal),
        safeDiv(t.cpReports, t.cpReports + t.cpNouveaux)?.toFixed(0) ?? "",
        Math.round(t.engReports),
        Math.round(t.engNouveaux),
        Math.round(t.ordReports),
        Math.round(t.ordNouveaux),
        Math.round(t.engTotal),
        safeDiv(t.engTotal, t.cpTotal)?.toFixed(0) ?? "",
        Math.round(t.ordonTotal),
        safeDiv(t.ordonTotal, t.cpTotal)?.toFixed(0) ?? "",
        Math.round(t.payReports),
        Math.round(t.payNouveaux),
      ]);
      const csv = "\uFEFF" + [line(headers), ...body.map(line)].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `bilan_reports_nouveaux_${years[0]}_${years[years.length - 1]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (dimDef) {
      /* Export du tableau pluriannuel consolidé : une ligne par groupe, une série d'indicateurs par exercice. */
      if (!dimGroups.length) return;
      const isPrestationDimension = dimDef.id === "designation";
      const yearHeaders = years.flatMap((year) => {
        const base = [
          `${year} - CP (MDH)`,
          `${year} - ENG CP (MDH)`,
          `${year} - Taux ENG CP (%)`,
          `${year} - ORD CP (MDH)`,
          `${year} - Taux ORD CP (%)`,
          `${year} - PAY CP (MDH)`,
          `${year} - Taux PAY CP (%)`,
          `${year} - CE (MDH)`,
          `${year} - ENG CE N+1+ (MDH)`,
          `${year} - Taux ENG CE N+1+ (%)`,
        ];
        return isPrestationDimension
          ? [...base, `${year} - Total CP + CE (MDH)`, `${year} - Total ENG CP + CE (MDH)`, `${year} - Taux ENG CP + CE (%)`]
          : base;
      });
      const headers = [dimDef.label, ...yearHeaders, "Part CP (%)"];
      const line = (a: (string | number)[]) =>
        a.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";");
      const toMDH = (value: number) => value / 1_000_000;
      const body: (string | number)[][] = dimGroups.map((group) => {
        const row: (string | number)[] = [group.label];
        for (const year of years) {
          const stat = group.perYear.find((item) => item.year === year);
          const cp = stat?.cp ?? 0;
          const eng = stat?.eng ?? 0;
          const ord = stat?.ord ?? 0;
          const pay = stat?.pay ?? 0;
          const ce = stat?.ce ?? 0;
          const ceOpen = stat?.ceOpen ?? 0;
          const ceEngaged = stat?.ceEngaged ?? 0;
          row.push(
            toMDH(cp),
            toMDH(eng),
            safeDiv(eng, cp) ?? "",
            toMDH(ord),
            safeDiv(ord, cp) ?? "",
            toMDH(pay),
            safeDiv(pay, cp) ?? "",
            toMDH(ce),
            toMDH(ceEngaged),
            safeDiv(ceEngaged, ceOpen) ?? ""
          );
          if (isPrestationDimension) {
            row.push(
              toMDH(cp + ce),
              toMDH(eng + ceEngaged),
              safeDiv(eng + ceEngaged, cp + ce) ?? ""
            );
          }
        }
        row.push(group.part);
        return row;
      });
      const totalRow: (string | number)[] = ["TOTAL GÉNÉRAL"];
      for (const year of years) {
        const total = dimGroups.reduce(
          (acc, group) => {
            const stat = group.perYear.find((item) => item.year === year);
            acc.cp += stat?.cp ?? 0;
            acc.eng += stat?.eng ?? 0;
            acc.ord += stat?.ord ?? 0;
            acc.pay += stat?.pay ?? 0;
            acc.ce += stat?.ce ?? 0;
            acc.ceOpen += stat?.ceOpen ?? 0;
            acc.ceEngaged += stat?.ceEngaged ?? 0;
            return acc;
          },
          { cp: 0, eng: 0, ord: 0, pay: 0, ce: 0, ceOpen: 0, ceEngaged: 0 }
        );
        totalRow.push(
          toMDH(total.cp),
          toMDH(total.eng),
          safeDiv(total.eng, total.cp) ?? "",
          toMDH(total.ord),
          safeDiv(total.ord, total.cp) ?? "",
          toMDH(total.pay),
          safeDiv(total.pay, total.cp) ?? "",
          toMDH(total.ce),
          toMDH(total.ceEngaged),
          safeDiv(total.ceEngaged, total.ceOpen) ?? ""
        );
        if (isPrestationDimension) {
          totalRow.push(
            toMDH(total.cp + total.ce),
            toMDH(total.eng + total.ceEngaged),
            safeDiv(total.eng + total.ceEngaged, total.cp + total.ce) ?? ""
          );
        }
      }
      totalRow.push(dimGroups.reduce((sum, group) => sum + group.part, 0));
      const csv = "\uFEFF" + [line(headers), ...body.map(line), line(totalRow)].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `bilan_pluriannuel_par_${dimDef.id}_${years[0]}_${years[years.length - 1]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const rows =
      activeTab === "synthese"
        ? years.flatMap((y) => (datasets[y] ?? []).map((r) => ({ ...r, exercice: y })))
        : filteredRows;
    if (!rows.length) return;
    const headers = [
      "Exercice", "Programme", "Projets", "Rubrique", "Intitulé rubrique", "N° Engagement",
      "Année de démarrage", "Prestataire", "Nature", "Entité", "Source", "Objet",
      "CP Reports", "CP Consolidés", "CP Nouveaux", "Total CP",
      "CE Consolidés", "CE Nouveaux", "Total CE",
      "Engagé Reports", "Taux ENG Reports", "Ordonnancé Reports", "Taux ORD Reports",
      "Engagé Nouveaux", "Taux ENG Nouveaux", "Ordonnancé Nouveaux", "Taux ORD Nouveaux",
      "Engagé total", "Taux ENG total", "Ordonnancé total", "Taux ORD total",
      "Payé Reports", "Payé Nouveaux", "Payé total", "Taux P/CP",
      "Crédits ouverts N+1 et ultérieurs", "Crédits engagés", "Taux crédits engagés",
      "Bénéficiaire", "Autre bénéficiaire",
    ];
    const line = (a: (string | number)[]) => a.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";");
    const body = rows.map((r) =>
      line([
        (r as { exercice?: string }).exercice ?? activeTab,
        r.programme, r.projets, r.rubrique, r.intituleRubrique, r.numEngagement,
        r.anneeDemarrage, r.prestataire, r.nature, r.entite, r.source, r.objet,
        r.cpReports ?? 0, r.cpConsolides ?? 0, r.cpNouveaux ?? 0, r.cpTotal ?? 0,
        r.ceConsolides ?? 0, r.ceNouveaux ?? 0, r.ceTotal ?? 0,
        r.engReports ?? 0, r.tauxEngReports ?? 0, r.ordonReports ?? 0, r.tauxOrdonReports ?? 0,
        r.engNouveaux ?? 0, r.tauxEngNouveaux ?? 0, r.ordonNouveaux ?? 0, r.tauxOrdonNouveaux ?? 0,
        r.engTotal ?? 0, r.tauxEngTotal ?? 0, r.ordonTotal ?? 0, r.tauxOrdonTotal ?? 0,
        r.payReports ?? 0, r.payNouveaux ?? 0, r.payTotal ?? 0, r.tauxPay ?? 0,
        r.credOuverts ?? 0, r.credEngages ?? 0, r.tauxCredEngages ?? 0,
        r.beneficiaire ?? "", r.beneficiaire2 ?? "",
      ])
    );
    const csv = "\uFEFF" + [line(headers), ...body].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `bilan_execution_${
      activeTab === "synthese" || activeTab === "reports" ? "2020_2026" : activeTab
    }.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeTab, filteredRows, datasets, years, dimDef, dimGroups]);

  const isCustomData = useMemo(
    () => JSON.stringify(datasets) !== JSON.stringify(initialDatasets),
    [datasets, initialDatasets]
  );

  return (
    <div className="flex min-h-screen">
      <Sidebar
        years={years}
        datasets={datasets}
        activeTab={activeTab}
        advancedModule={advancedModule}
        onSelect={(t) => {
          setActiveTab(t);
          setFilters({ search: "", programme: "", entite: "", nature: "", projet: "", rubrique: "", prestation: "" });
        }}
        onAdvancedSelect={(module) => {
          setAdvancedModule(module);
          setActiveTab("advanced");
          setFilters({ search: "", programme: "", entite: "", nature: "", projet: "", rubrique: "", prestation: "" });
        }}
        onFileChosen={(f) => void handleFile(f)}
        onReset={resetData}
        sourceName={sourceName}
        isCustomData={isCustomData}
        busy={busy}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        {/* En-tête */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white/90 px-5 py-3 backdrop-blur">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold leading-tight text-slate-900">
              {dimDef ? (
                <>
                  Analyse par {dimDef.label.toLowerCase()}
                  <span className="ml-2 font-normal text-slate-400">
                    toutes années confondues, {years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : years[0]}
                  </span>
                </>
              ) : activeTab === "prestation-initial" ? (
                "Engagement initial et exécution future par prestation"
              ) : activeTab.startsWith("report:") ? (
                "Centre de rapports budgétaires"
              ) : activeTab === "synthese" ? (
                "Synthèse pluriannuelle 2020–2026"
              ) : activeTab === "strategic" ? (
                "Observatoire stratégique des investissements"
              ) : activeTab === "advanced" ? (
                "Analyses avancées & pilotage stratégique"
              ) : activeTab === "reports" ? (
                <>
                  Analyse des crédits de reports
                  <span className="ml-2 font-normal text-slate-400">
                    toutes années confondues, {years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : years[0]}
                  </span>
                </>
              ) : (
                <>
                  Exercice {activeTab}
                  <span className="ml-2 font-normal text-slate-400">
                    situation arrêtée au 31/12/{activeTab}
                  </span>
                </>
              )}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-slate-500">
              {dimDef ? (
                <span className="tnum">
                  {fmtInt(dimGroups.length)} {dimDef.plural} · {fmtInt(flatRows.length)}{" "}
                  {dimDef.id === "numEngagement"
                    ? "lignes d'exécution cumulées sur l'ensemble de la période"
                    : dimDef.id === "designation"
                      ? "intitulés de prestation regroupant tous les marchés et engagements de la période"
                      : "engagements cumulés sur l'ensemble de la période"}
                </span>
              ) : activeTab === "prestation-initial" ? (
                <span className="tnum">Rapprochement par programme, projet, rubrique, numéro d’engagement et année de démarrage · montants en MDH · taux sans décimales.</span>
              ) : REPORT_DIMENSION_TABS[activeTab] ? (
                <span className="tnum">Rapport par {REPORT_DIMENSION_TABS[activeTab].replace("sousProjet", "sous-projet").replace("entite", "entité")} : choisir le critère (filtres facultatifs), puis télécharger en Excel ou PDF.</span>
              ) : activeTab === "report:prestation" ? (
                <span className="tnum">Fiche détaillée par prestation : choisir programme, projet puis prestation pour générer la fiche.</span>
              ) : activeTab.startsWith("report:") ? (
                <span className="tnum">Rapports institutionnels avec prévisualisation, export PDF et classeurs Excel détaillés.</span>
              ) : activeTab === "strategic" ? (
                <span className="tnum">15 axes de pilotage pluriannuel, avec distinction entre analyses calculables et données complémentaires à intégrer.</span>
              ) : activeTab === "advanced" ? (
                <span className="tnum">Six modules complémentaires pour analyser la performance, les risques, les prestataires, l'ancienneté et l'allocation des ressources.</span>
              ) : activeTab === "reports" ? (
                <span className="tnum">
                  Crédits reportés, engagements sur reports et ordonnancements sur reports — montants et taux par exercice
                </span>
              ) : (
                <>
                  Situation d&apos;exécution du budget d&apos;investissement par prestation
                  {activeTab !== "synthese" && agg.cp > 0 && (
                    <span className="tnum ml-1 font-medium text-slate-600">
                      — {fmtMAD(agg.cp)} de crédits de paiement
                    </span>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {feedback && (
              <p
                className={`max-w-[380px] truncate rounded-lg px-2.5 py-1 text-[11.5px] font-medium ring-1 ${
                  feedback.kind === "success"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-rose-50 text-rose-700 ring-rose-200"
                }`}
                title={feedback.text}
              >
                {feedback.text}
              </p>
            )}
            {activeTab !== "advanced" && activeTab !== "strategic" && !activeTab.startsWith("report:") && <button
              onClick={exportCsv}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[12px] font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 3v12M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 21h16" strokeLinecap="round" />
              </svg>
              Exporter CSV
            </button>}
          </div>
        </header>

        <div className="flex-1 space-y-3 p-5">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-emerald-200 border-t-emerald-600" />
                <p className="text-[12.5px] text-slate-500">Chargement des données 2020–2026…</p>
              </div>
            </div>
          ) : activeTab === "prestation-initial" ? (
            <PrestationInitialAnalysis datasets={datasets} years={years} />
          ) : activeTab === "strategic" ? (
            <StrategicAnalytics datasets={datasets} years={years} />
          ) : activeTab === "advanced" ? (
            <AdvancedAnalytics datasets={datasets} years={years} selectedModule={advancedModule} onModuleChange={setAdvancedModule} />
          ) : dimDef ? (
            <DimensionView
              key={dimDef.id}
              dimensionId={dimDef.id}
              groups={dimGroups}
              years={years}
            />
          ) : activeTab === "report:prestation" ? (
            <PrestationFiche datasets={datasets} years={years} />
          ) : REPORT_DIMENSION_TABS[activeTab] ? (
            <EntiteReport datasets={datasets} years={years} dimension={REPORT_DIMENSION_TABS[activeTab]} />
          ) : activeTab.startsWith("report:") ? (
            <ReportsCenter
              reportId={activeTab.slice("report:".length)}
              datasets={datasets}
              years={years}
              sourceName={sourceName}
            />
          ) : activeTab === "reports" ? (
            <ReportsView datasets={datasets} years={years} />
          ) : activeTab === "synthese" ? (
            <SyntheseView datasets={datasets} years={years} />
          ) : (
            <>
              <KpiCards agg={agg} />
              <FiltersBar
                filters={filters}
                onChange={setFilters}
                programmes={programmes}
                entites={entites}
                natures={natures}
                projets={projets}
                rubriques={rubriques}
                prestations={prestations}
                resultCount={filteredRows.length}
                totalCount={yearRows.length}
              />
              <AnnualAnalysisView rows={filteredRows} year={activeTab} />
            </>
          )}
        </div>
      </main>

      {/* Superposition de glisser-déposer */}
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/60 backdrop-blur-sm">
          <div className="rounded-2xl border-[3px] border-dashed border-emerald-300 bg-emerald-900/40 px-14 py-10 text-center">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" strokeWidth="1.8" className="mx-auto">
              <path d="M12 16V4" strokeLinecap="round" />
              <path d="M6 10l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 20h16" strokeLinecap="round" />
            </svg>
            <p className="mt-3 text-[15px] font-semibold text-white">Déposez le fichier Excel ici</p>
            <p className="mt-1 text-[12px] text-emerald-200">
              Les données consolidées 2020 → 2026 seront chargées automatiquement
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
