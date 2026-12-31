"use client";

import { useEffect, useMemo, useState } from "react";
import type { EngagementRow } from "@/lib/types";
import { aggregate } from "@/lib/stats";
import { DIMENSIONS, dimensionTabId } from "@/lib/dimensions";

interface SidebarProps {
  years: string[];
  datasets: Record<string, EngagementRow[]>;
  activeTab: string;
  advancedModule: string;
  onSelect: (tab: string) => void;
  onAdvancedSelect: (module: string) => void;
  onFileChosen: (file: File) => void;
  onReset: () => void;
  sourceName: string | null;
  isCustomData: boolean;
  busy?: boolean;
}

type SectionId = "year" | "multi" | "advanced" | "reports";

const ADVANCED_ITEMS = [
  { id: "performance", label: "Performance budgétaire" },
  { id: "risques", label: "Risques & anomalies" },
  { id: "prestataires", label: "Prestataires" },
  { id: "anciennete", label: "Ancienneté des engagements" },
  { id: "allocation", label: "Allocation des ressources" },
  { id: "decision", label: "Aide à la décision" },
];

const REPORT_ITEMS = [
  { id: "annual", label: "Rapport annuel d'exécution" },
  { id: "multi", label: "Rapport pluriannuel" },
  { id: "credits", label: "Structure des crédits" },
  { id: "prestation", label: "Rapport par prestation" },
  { id: "entity", label: "Rapport par entité" },
  { id: "programme", label: "Rapport par programme" },
  { id: "projet", label: "Rapport par projet" },
  { id: "sousProjet", label: "Rapport par sous-projet" },
  { id: "old", label: "Engagements par année de démarrage" },
  { id: "control", label: "Contrôle et points de vigilance" },
  { id: "synthese", label: "Synthèse pluriannuelle" },
  { id: "reports", label: "Analyse des crédits de reports" },
];

function sectionForTab(activeTab: string, years: string[]): SectionId {
  if (years.includes(activeTab)) return "year";
  if (activeTab.startsWith("dim:") || activeTab === "strategic" || activeTab === "prestation-initial") return "multi";
  if (activeTab === "advanced") return "advanced";
  return "reports";
}

function yearTabLabelExtra(rows: EngagementRow[]): { count: number; taux: number | null } {
  const a = aggregate(rows);
  return { count: a.count, taux: a.tauxPay };
}

/** Icône associée à chaque dimension d'analyse pluriannuelle */
function DimIcon({ id }: { id: string }) {
  const p = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (id) {
    case "programme":
      return (
        <svg {...p}>
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 12l10 5 10-5" />
          <path d="M2 17l10 5 10-5" />
        </svg>
      );
    case "projets":
      return (
        <svg {...p}>
          <rect x="2" y="7" width="20" height="13" rx="2" />
          <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      );
    case "rubrique":
      return (
        <svg {...p}>
          <path d="M20.6 13.4L12 22 2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z" />
          <circle cx="7.5" cy="7.5" r="1.2" />
        </svg>
      );
    case "designation":
      return (
        <svg {...p}>
          <path d="M4 4h7l9 9-7 7-9-9V4z" />
          <circle cx="8" cy="8" r="1.2" />
        </svg>
      );
    case "numEngagement":
      return (
        <svg {...p}>
          <path d="M4 9h16M4 15h16" />
          <path d="M10 3L8 21M16 3l-2 18" />
        </svg>
      );
    case "prestataire":
      return (
        <svg {...p}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "entite":
      return (
        <svg {...p}>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M9 22v-4h6v4" />
          <path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
          <path d="M22 12A10 10 0 0 0 12 2v10z" />
        </svg>
      );
  }
}

function SectionToggle({
  number,
  title,
  count,
  expanded,
  active,
  onClick,
}: {
  number: string;
  title: string;
  count: number;
  expanded: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition ${
        active || expanded
          ? "bg-white/10 text-white"
          : "text-emerald-100/90 hover:bg-white/10"
      }`}
    >
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
        active || expanded
          ? "bg-emerald-300 text-emerald-950"
          : "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/20"
      }`}>
        {number}
      </span>
      <span className="min-w-0 flex-1 text-[12px] font-semibold leading-tight">{title}</span>
      <span className="tnum rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
        {count}
      </span>
      <svg
        className={`h-3.5 w-3.5 shrink-0 text-emerald-200 transition-transform ${expanded ? "rotate-180" : ""}`}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="m5 7 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export default function Sidebar({
  years,
  datasets,
  activeTab,
  advancedModule,
  onSelect,
  onAdvancedSelect,
  onFileChosen,
  onReset,
  sourceName,
  isCustomData,
  busy,
}: SidebarProps) {
  const [openSection, setOpenSection] = useState<SectionId | null>("reports");

  useEffect(() => {
    setOpenSection(sectionForTab(activeTab, years));
  }, [activeTab, years]);

  /* Nombre de valeurs distinctes par dimension d'analyse pluriannuelle */
  const dimCounts = useMemo(
    () =>
      DIMENSIONS.map((d) => {
        const s = new Set<string>();
        for (const rows of Object.values(datasets)) {
          for (const r of rows) {
            const v = (d.keyFn(r) || "").trim();
            if (v) s.add(v);
          }
        }
        return { id: d.id, label: d.tabLabel, count: s.size };
      }),
    [datasets]
  );

  const selectTab = (tab: string) => {
    onSelect(tab);
  };

  const childClass = (active: boolean) =>
    `group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition ${
      active
        ? "bg-white text-emerald-900 shadow"
        : "text-emerald-100 hover:bg-white/10"
    }`;

  return (
    <aside className="sticky top-0 flex h-screen w-72 shrink-0 flex-col bg-gradient-to-b from-emerald-950 via-emerald-900 to-teal-950 text-emerald-50">
      {/* Titre */}
      <div className="flex items-start gap-3 px-5 pt-5 pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 ring-1 ring-emerald-400/30">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="M7 15l4-6 4 3 4-7" />
          </svg>
        </div>
        <div>
          <h1 className="text-[15px] font-semibold leading-tight tracking-tight text-white">Bilan d&apos;exécution</h1>
          <p className="mt-0.5 text-[11px] leading-snug text-emerald-300/80">
            Budget d&apos;investissement
            <br />
            Marchés · engagements · pilotage
          </p>
        </div>
      </div>

      {/* Navigation latérale organisée en quatre rubriques dépliables */}
      <nav className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        <section>
          <SectionToggle
            number="1"
            title="Analyse par année"
            count={years.length}
            expanded={openSection === "year"}
            active={years.includes(activeTab)}
            onClick={() => setOpenSection((current) => current === "year" ? null : "year")}
          />
          {openSection === "year" && (
            <ul className="ml-3 mt-1.5 space-y-1 border-l border-emerald-400/20 pl-2">
              {years.map((year) => {
                const rows = datasets[year] ?? [];
                const { count, taux } = yearTabLabelExtra(rows);
                const active = activeTab === year;
                return (
                  <li key={year}>
                    <button onClick={() => selectTab(year)} className={childClass(active)}>
                      <span className={`flex h-6 w-11 shrink-0 items-center justify-center rounded-md text-[12px] font-bold tracking-wide ${
                        active ? "bg-emerald-700 text-white" : "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/20"
                      }`}>{year}</span>
                      <span className={`min-w-0 flex-1 text-[11.5px] font-medium ${active ? "text-emerald-800" : "text-emerald-100/80"}`}>
                        {count} engag.
                      </span>
                      {taux !== null && (
                        <span className={`tnum rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? taux >= 70 ? "bg-emerald-100 text-emerald-700" : taux >= 40 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                            : taux >= 70 ? "bg-emerald-400/15 text-emerald-300" : taux >= 40 ? "bg-amber-400/15 text-amber-300" : "bg-rose-400/15 text-rose-300"
                        }`}>{taux.toFixed(0)}%</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <SectionToggle
            number="2"
            title="Analyses pluriannuelles"
            count={dimCounts.length + 2}
            expanded={openSection === "multi"}
            active={activeTab.startsWith("dim:") || activeTab === "strategic" || activeTab === "prestation-initial"}
            onClick={() => setOpenSection((current) => current === "multi" ? null : "multi")}
          />
          {openSection === "multi" && (
            <>
              <p className="px-3 pb-1 pt-2 text-[9.5px] leading-snug text-emerald-300/60">
                Toutes années confondues · {years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : years[0] ?? ""}
              </p>
              <ul className="ml-3 space-y-1 border-l border-emerald-400/20 pl-2">
                {dimCounts.map((d) => {
                  const active = activeTab === dimensionTabId(d.id);
                  return (
                    <li key={d.id}>
                      <button onClick={() => selectTab(dimensionTabId(d.id))} className={childClass(active)}>
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                          active ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20"
                        }`}>
                          <DimIcon id={d.id} />
                        </span>
                        <span className={`min-w-0 flex-1 truncate text-[11.5px] font-medium ${active ? "text-emerald-900" : "text-emerald-100/90"}`}>
                          {d.label}
                        </span>
                        <span className={`tnum shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          active ? "bg-emerald-700 text-white" : "bg-emerald-500/15 text-emerald-200"
                        }`}>{d.count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="ml-3 mt-2 border-l border-emerald-400/20 pl-2">
                <button onClick={() => selectTab("strategic")} className={childClass(activeTab === "strategic")}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${activeTab === "strategic" ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20"}`}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 5-7"/></svg>
                  </span>
                  <span className={`min-w-0 flex-1 text-[11.5px] font-semibold ${activeTab === "strategic" ? "text-emerald-900" : "text-emerald-100/90"}`}>Observatoire stratégique</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${activeTab === "strategic" ? "bg-emerald-700 text-white" : "bg-emerald-500/15 text-emerald-200"}`}>15</span>
                </button>
                <button onClick={() => selectTab("prestation-initial")} className={`${childClass(activeTab === "prestation-initial")} mt-1`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${activeTab === "prestation-initial" ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20"}`}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 19V5M4 19h16" /><path d="m7 15 4-4 3 2 5-7" />
                    </svg>
                  </span>
                  <span className={`min-w-0 flex-1 text-[11px] font-semibold ${activeTab === "prestation-initial" ? "text-emerald-900" : "text-emerald-100/90"}`}>Engagement initial & futur par prestation</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${activeTab === "prestation-initial" ? "bg-emerald-700 text-white" : "bg-emerald-500/15 text-emerald-200"}`}>NEW</span>
                </button>
              </div>
            </>
          )}
        </section>

        <section>
          <SectionToggle
            number="3"
            title="Analyses avancées"
            count={ADVANCED_ITEMS.length}
            expanded={openSection === "advanced"}
            active={activeTab === "advanced"}
            onClick={() => setOpenSection((current) => current === "advanced" ? null : "advanced")}
          />
          {openSection === "advanced" && (
            <ul className="ml-3 mt-1.5 space-y-1 border-l border-emerald-400/20 pl-2">
              {ADVANCED_ITEMS.map((item) => {
                const active = activeTab === "advanced" && advancedModule === item.id;
                return (
                  <li key={item.id}>
                    <button onClick={() => onAdvancedSelect(item.id)} className={childClass(active)}>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                        active ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20"
                      }`}>
                        {item.id === "performance" ? "P" : item.id === "risques" ? "R" : item.id === "prestataires" ? "Pr" : item.id === "anciennete" ? "A" : item.id === "allocation" ? "Al" : "D"}
                      </span>
                      <span className={`min-w-0 flex-1 text-[11.5px] font-medium ${active ? "text-emerald-900" : "text-emerald-100/90"}`}>
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <SectionToggle
            number="4"
            title="Rapports"
            count={REPORT_ITEMS.length}
            expanded={openSection === "reports"}
            active={activeTab.startsWith("report:") || activeTab === "synthese" || activeTab === "reports"}
            onClick={() => setOpenSection((current) => current === "reports" ? null : "reports")}
          />
          {openSection === "reports" && (
            <ul className="ml-3 mt-1.5 space-y-1 border-l border-emerald-400/20 pl-2">
              {REPORT_ITEMS.map((item, index) => {
                const active = activeTab === `report:${item.id}`;
                return (
                  <li key={item.id}>
                    <button onClick={() => selectTab(`report:${item.id}`)} className={childClass(active)}>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[9px] font-bold ${
                        active ? "bg-emerald-100 text-emerald-700" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/20"
                      }`}>{String(index + 1).padStart(2, "0")}</span>
                      <span className={`min-w-0 flex-1 text-[11px] font-medium ${active ? "text-emerald-900" : "text-emerald-100/90"}`}>
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </nav>

      {/* Zone d'attachement du fichier Excel */}
      <div className="border-t border-emerald-400/15 bg-emerald-950/60 p-4">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-400/80">Fichier de données</p>
        <label
          className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border border-dashed border-emerald-400/40 bg-emerald-500/10 px-3 py-3.5 text-center transition hover:border-emerald-300 hover:bg-emerald-500/20"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) onFileChosen(f);
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4" />
            <path d="M6 10l6-6 6 6" />
            <path d="M4 20h16" />
          </svg>
          <span className="text-[12px] font-medium text-emerald-100">{busy ? "Lecture en cours…" : "Attacher le fichier Excel"}</span>
          <span className="text-[10.5px] leading-tight text-emerald-300/70">
            Glissez-déposez ou cliquez
            <br />
            (.xlsx, feuilles annuelles ou tableau consolidé 2020 → 2026)
          </span>
          <input
            type="file"
            accept=".xlsx,.xlsm,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileChosen(f);
              e.currentTarget.value = "";
            }}
          />
        </label>
        {sourceName && (
          <div className="mt-2.5 flex items-start gap-1.5">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2" className="mt-0.5 shrink-0">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
            </svg>
            <div className="min-w-0">
              <p className="truncate text-[10.5px] text-emerald-200/90" title={sourceName}>{sourceName}</p>
              {isCustomData && (
                <button onClick={onReset} className="mt-0.5 text-[10.5px] font-medium text-amber-300 underline decoration-dotted hover:text-amber-200">
                  Réinitialiser les données d&apos;origine
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
