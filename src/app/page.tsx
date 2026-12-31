"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EngagementRow } from "@/lib/types";
import { fmtInt, fmtPct, safeDiv } from "@/lib/format";

interface Props {
  datasets: Record<string, EngagementRow[]>;
  years: string[];
}

interface YearTotals {
  year: string;
  cp: number;
  cpReports: number;
  cpNouveaux: number;
  ce: number;
  eng: number;
  ord: number;
  pay: number;
  lignes: number;
}

interface Prestation {
  key: string;
  programme: string;
  projet: string;
  rubrique: string;
  intituleRubrique: string;
  numEngagement: string;
  designation: string;
  prestataire: string;
  entite: string;
  anneeDemarrage: string;
  annees: string[];
  byYear: Record<string, YearTotals>;
  total: YearTotals;
}

const n = (v: number | null | undefined) => (typeof v === "number" && !Number.isNaN(v) ? v : 0);

function mostFrequent(values: string[]): string {
  const count = new Map<string, number>();
  for (const v of values) {
    const t = (v || "").trim();
    if (t) count.set(t, (count.get(t) ?? 0) + 1);
  }
  let best = "";
  let bestN = 0;
  count.forEach((c, v) => {
    if (c > bestN) {
      best = v;
      bestN = c;
    }
  });
  return best;
}

function emptyTotals(year: string): YearTotals {
  return { year, cp: 0, cpReports: 0, cpNouveaux: 0, ce: 0, eng: 0, ord: 0, pay: 0, lignes: 0 };
}

function addRow(t: YearTotals, r: EngagementRow) {
  t.cp += n(r.cp);
  t.cpReports += n(r.cpReports);
  t.cpNouveaux += n(r.cpNouveaux);
  t.ce += n(r.ceTotal);
  t.eng += n(r.engTotal);
  t.ord += n(r.ordonTotal);
  t.pay += n(r.payTotal);
  t.lignes += 1;
}

/** Une prestation = programme + projet + rubrique + n° d'engagement (toutes années confondues). */
function buildPrestations(datasets: Record<string, EngagementRow[]>, years: string[]): Prestation[] {
  const groups = new Map<string, { rows: { year: string; row: EngagementRow }[] }>();
  for (const year of years) {
    for (const row of datasets[year] ?? []) {
      const key = [
        (row.programme || "").trim(),
        (row.projets || "").trim(),
        (row.rubrique || "").trim(),
        (row.numEngagement || "").trim().toUpperCase(),
      ].join("|");
      let g = groups.get(key);
      if (!g) {
        g = { rows: [] };
        groups.set(key, g);
      }
      g.rows.push({ year, row });
    }
  }

  const out: Prestation[] = [];
  groups.forEach((g, key) => {
    const rows = g.rows.map((x) => x.row);
    const byYear: Record<string, YearTotals> = {};
    const total = emptyTotals("Total");
    for (const { year, row } of g.rows) {
      if (!byYear[year]) byYear[year] = emptyTotals(year);
      addRow(byYear[year], row);
      addRow(total, row);
    }
    const [programme, projet, rubrique, numEngagement] = key.split("|");
    const annees = Object.keys(byYear).sort();
    out.push({
      key,
      programme,
      projet,
      rubrique,
      numEngagement,
      intituleRubrique: mostFrequent(rows.map((r) => r.intituleRubrique)),
      designation: mostFrequent(rows.map((r) => r.objet)),
      prestataire: mostFrequent(rows.map((r) => r.prestataire)),
      entite: mostFrequent(rows.map((r) => r.entite)),
      anneeDemarrage: mostFrequent(rows.map((r) => r.anneeDemarrage)),
      annees,
      byYear,
      total,
    });
  });

  return out.sort(
    (a, b) =>
      a.programme.localeCompare(b.programme, "fr", { numeric: true }) ||
      a.projet.localeCompare(b.projet, "fr") ||
      a.anneeDemarrage.localeCompare(b.anneeDemarrage) ||
      a.numEngagement.localeCompare(b.numEngagement, "fr", { numeric: true })
  );
}

const fmtDH = (v: number) => (v === 0 ? "0" : fmtInt(Math.round(v)));

const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #fiche-print, #fiche-print * { visibility: visible !important; }
  #fiche-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0 !important; }
  .no-print { display: none !important; }
}`;

function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-[12.5px] text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100 disabled:text-slate-400"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function PrestationFiche({ datasets, years }: Props) {
  const prestations = useMemo(() => buildPrestations(datasets, years), [datasets, years]);

  const [programme, setProgramme] = useState("");
  const [projet, setProjet] = useState("");
  const [selectedKey, setSelectedKey] = useState("");

  const programmes = useMemo(
    () => Array.from(new Set(prestations.map((p) => p.programme))).sort((a, b) => a.localeCompare(b, "fr", { numeric: true })),
    [prestations]
  );

  const projets = useMemo(
    () =>
      Array.from(
        new Set(prestations.filter((p) => !programme || p.programme === programme).map((p) => p.projet))
      ).sort((a, b) => a.localeCompare(b, "fr")),
    [prestations, programme]
  );

  const candidates = useMemo(
    () =>
      prestations.filter(
        (p) => (!programme || p.programme === programme) && (!projet || p.projet === projet)
      ),
    [prestations, programme, projet]
  );

  const selected = useMemo(
    () => (selectedKey ? prestations.find((p) => p.key === selectedKey) ?? null : null),
    [prestations, selectedKey]
  );

  const chartData = useMemo(
    () =>
      selected
        ? years.map((y) => {
            const t = selected.byYear[y];
            return {
              annee: y,
              "CP": Math.round(t?.cp ?? 0),
              "Engagé": Math.round(t?.eng ?? 0),
              "Ordonnancé": Math.round(t?.ord ?? 0),
              "Payé": Math.round(t?.pay ?? 0),
            };
          })
        : [],
    [selected, years]
  );

  const showFiche = Boolean(selected && programme && projet);

  return (
    <div className="space-y-4">
      <style>{PRINT_CSS}</style>

      {/* Filtres */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-bold text-slate-900">Choisir la prestation</h3>
          <p className="text-[11px] text-slate-500">
            {fmtInt(prestations.length)} prestations · {years[0]}–{years[years.length - 1]}
          </p>
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <Select
            label="1. Programme"
            value={programme}
            placeholder="— Choisir un programme —"
            options={programmes.map((p) => ({ value: p, label: p }))}
            onChange={(v) => {
              setProgramme(v);
              setProjet("");
              setSelectedKey("");
            }}
          />
          <Select
            label="2. Projet"
            value={projet}
            disabled={!programme}
            placeholder="— Choisir un projet —"
            options={projets.map((p) => ({ value: p, label: p }))}
            onChange={(v) => {
              setProjet(v);
              setSelectedKey("");
            }}
          />
          <Select
            label="3. Prestation"
            value={selectedKey}
            disabled={!programme || !projet}
            placeholder="— Choisir une prestation —"
            options={candidates.map((p) => ({
              value: p.key,
              label: `${p.numEngagement || "Sans n°"} · ${p.designation || "Sans désignation"}`.slice(0, 160),
            }))}
            onChange={setSelectedKey}
          />
        </div>
        {programme && projet && (
          <p className="mt-2 text-[11px] text-slate-500">
            {fmtInt(candidates.length)} prestation(s) dans ce projet.
          </p>
        )}
      </section>

      {!showFiche && (
        <div className="no-print flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center">
          <p className="text-[13px] font-semibold text-slate-700">Aucune fiche affichée</p>
          <p className="mt-1 max-w-md text-[12px] text-slate-500">
            Sélectionnez un programme, un projet puis une prestation : la fiche détaillée de la prestation,
            année par année, se génère automatiquement.
          </p>
        </div>
      )}

      {showFiche && selected && (
        <>
          <div className="no-print flex justify-end">
            <button
              onClick={() => window.print()}
              className="flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="6" y="14" width="12" height="8" strokeLinejoin="round" />
              </svg>
              Imprimer / Enregistrer en PDF
            </button>
          </div>

          <article id="fiche-print" className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <header className="border-b border-emerald-600 pb-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Fiche de prestation · Bilan d&apos;exécution {years[0]}–{years[years.length - 1]}
              </p>
              <h3 className="mt-1 text-[17px] font-bold leading-snug text-slate-900">
                {selected.designation || "Prestation sans désignation"}
              </h3>
            </header>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[12px] md:grid-cols-2">
              {[
                ["N° d'engagement", selected.numEngagement || "—"],
                ["Programme", selected.programme || "—"],
                ["Projet", selected.projet || "—"],
                ["Rubrique", selected.rubrique || "—"],
                ["Intitulé de la rubrique", selected.intituleRubrique || "—"],
                ["Prestataire", selected.prestataire || "—"],
                ["Entité", selected.entite || "—"],
                ["Année de démarrage", selected.anneeDemarrage || "—"],
                ["Exercices présents", selected.annees.join(", ") || "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2 border-b border-slate-100 pb-1">
                  <dt className="w-44 shrink-0 font-semibold text-slate-600">{k}</dt>
                  <dd className="min-w-0 text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>

            {/* Indicateurs cumulés */}
            <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
              {[
                ["CP cumulés", fmtDH(selected.total.cp), "DH"],
                ["Engagé", fmtDH(selected.total.eng), "DH"],
                ["Ordonnancé", fmtDH(selected.total.ord), "DH"],
                ["Payé", fmtDH(selected.total.pay), "DH"],
                ["Taux engagement", fmtPct(safeDiv(selected.total.eng, selected.total.cp)), ""],
              ].map(([k, v, u]) => (
                <div key={k} className="rounded-lg bg-emerald-50 px-3 py-2 ring-1 ring-emerald-100">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-700">{k}</p>
                  <p className="tnum text-[15px] font-bold text-slate-900">
                    {v} <span className="text-[10px] font-medium text-slate-500">{u}</span>
                  </p>
                </div>
              ))}
            </div>

            {/* Tableau année par année */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-emerald-700 text-white">
                    {["Exercice", "CP (DH)", "dont reports", "dont nouveaux", "CE (DH)", "Engagé (DH)", "Ordonnancé (DH)", "Payé (DH)", "Taux ENG", "Taux ORD", "Taux PAY"].map((h, i) => (
                      <th key={h} className={`px-2 py-1.5 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {years.map((y, idx) => {
                    const t = selected.byYear[y];
                    return (
                      <tr key={y} className={idx % 2 ? "bg-slate-50" : "bg-white"}>
                        <td className="border-b border-slate-100 px-2 py-1.5 font-semibold text-slate-700">{y}</td>
                        {t ? (
                          <>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.cp)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.cpReports)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.cpNouveaux)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.ce)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.eng)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.ord)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtDH(t.pay)}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(safeDiv(t.eng, t.cp))}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(safeDiv(t.ord, t.cp))}</td>
                            <td className="tnum border-b border-slate-100 px-2 py-1.5 text-right">{fmtPct(safeDiv(t.pay, t.cp))}</td>
                          </>
                        ) : (
                          <td colSpan={10} className="border-b border-slate-100 px-2 py-1.5 text-center text-slate-400">
                            Aucune ligne pour cet exercice
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr className="bg-emerald-50 font-bold">
                    <td className="px-2 py-1.5 text-slate-900">Total</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.cp)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.cpReports)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.cpNouveaux)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.ce)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.eng)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.ord)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtDH(selected.total.pay)}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(safeDiv(selected.total.eng, selected.total.cp))}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(safeDiv(selected.total.ord, selected.total.cp))}</td>
                    <td className="tnum px-2 py-1.5 text-right">{fmtPct(safeDiv(selected.total.pay, selected.total.cp))}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Graphique */}
            <div className="no-print h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="annee" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => fmtInt(Math.round(Number(v) / 1_000_000)) + " M"} />
                  <Tooltip formatter={(v) => fmtDH(Number(v)) + " DH"} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="CP" fill="#94a3b8" />
                  <Bar dataKey="Engagé" fill="#10b981" />
                  <Bar dataKey="Ordonnancé" fill="#0ea5e9" />
                  <Bar dataKey="Payé" fill="#6366f1" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <p className="text-[10.5px] text-slate-500">
              CP = crédits de paiement · CE = crédits d&apos;engagement · Taux = montant / CP de l&apos;exercice.
              Les lignes d&apos;une même prestation et d&apos;un même exercice sont additionnées.
            </p>
          </article>
        </>
      )}
    </div>
  );
}
