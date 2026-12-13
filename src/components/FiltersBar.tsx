"use client";

export interface FiltersState {
  search: string;
  programme: string;
  entite: string;
  nature: string;
  projet: string;
  rubrique: string;
  prestation: string;
}

interface FiltersBarProps {
  filters: FiltersState;
  onChange: (f: FiltersState) => void;
  programmes: string[];
  entites: string[];
  natures: string[];
  projets: string[];
  rubriques: string[];
  prestations: string[];
  resultCount: number;
  totalCount: number;
}

const selectCls =
  "h-8 rounded-lg border border-slate-300 bg-white px-2 pr-7 text-[12px] text-slate-700 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

export default function FiltersBar({
  filters,
  onChange,
  programmes,
  entites,
  natures,
  projets,
  rubriques,
  prestations,
  resultCount,
  totalCount,
}: FiltersBarProps) {
  const set = (patch: Partial<FiltersState>) => onChange({ ...filters, ...patch });
  const hasFilter =
    filters.search !== "" ||
    filters.programme !== "" ||
    filters.entite !== "" ||
    filters.nature !== "" ||
    filters.projet !== "" ||
    filters.rubrique !== "" ||
    filters.prestation !== "";

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
      {/* Recherche */}
      <div className="relative min-w-[210px] flex-1 md:max-w-xs">
        <svg
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
        </svg>
        <input
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          placeholder="Rechercher : n° engagement, prestataire, objet…"
          className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-[12px] text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      <select
        value={filters.programme}
        onChange={(e) => set({ programme: e.target.value, projet: "", rubrique: "", prestation: "" })}
        className={selectCls}
        title="Programme"
      >
        <option value="">Programme : tous</option>
        {programmes.map((p) => (
          <option key={p} value={p}>
            Programme {p}
          </option>
        ))}
      </select>

      <select
        value={filters.projet}
        onChange={(e) => set({ projet: e.target.value, rubrique: "", prestation: "" })}
        className={`${selectCls} max-w-[190px]`}
        title="Projet"
      >
        <option value="">Projet : tous</option>
        {projets.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>

      <select
        value={filters.rubrique}
        onChange={(e) => set({ rubrique: e.target.value, prestation: "" })}
        className={selectCls}
        title="Rubrique"
      >
        <option value="">Rubrique : toutes</option>
        {rubriques.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>

      <select
        value={filters.entite}
        onChange={(e) => set({ entite: e.target.value, programme: "", projet: "", rubrique: "", prestation: "" })}
        className={selectCls}
        title="Entité"
      >
        <option value="">Entité : toutes</option>
        {entites.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>

      <select
        value={filters.nature}
        onChange={(e) => set({ nature: e.target.value, programme: "", projet: "", rubrique: "", prestation: "" })}
        className={selectCls}
        title="Nature"
      >
        <option value="">Nature : toutes</option>
        {natures.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>

      <select
        value={filters.prestation}
        onChange={(e) => set({ prestation: e.target.value })}
        className={`${selectCls} max-w-[280px]`}
        title="Prestation"
      >
        <option value="">Prestation : toutes</option>
        {prestations.map((p) => (
          <option key={p} value={p}>{p}</option>
        ))}
      </select>

      {hasFilter && (
        <button
          onClick={() => onChange({ search: "", programme: "", entite: "", nature: "", projet: "", rubrique: "", prestation: "" })}
          className="h-8 rounded-lg px-2.5 text-[12px] font-medium text-emerald-700 transition hover:bg-emerald-50"
        >
          Réinitialiser
        </button>
      )}

      <span className="tnum ml-auto text-[11.5px] text-slate-500">
        <b className="text-slate-800">{resultCount}</b> ligne{resultCount > 1 ? "s" : ""} affichée
        {resultCount > 1 ? "s" : ""} / {totalCount}
      </span>
    </div>
  );
}
