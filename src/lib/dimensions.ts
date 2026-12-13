import type { EngagementRow } from "./types";

export interface DimensionDef {
  /** Identifiant de l'onglet : activeTab = `dim:${id}` */
  id: string;
  /** Libellé singulier affiché dans les titres (« Analyse par Programme ») */
  label: string;
  /** Libellé pluriel (« 9 projets analysés ») */
  plural: string;
  /** Libellé de l'onglet latéral (« Par programme ») */
  tabLabel: string;
  /** Clé de regroupement */
  keyFn: (r: EngagementRow) => string;
  /** Libellé d'affichage original lorsqu'une clé normalisée est utilisée */
  labelFn?: (r: EngagementRow) => string;
  /** Libellé secondaire éventuel (intitulé de rubrique) */
  subFn?: (r: EngagementRow) => string;
}

/** Regroupe les variantes typographiques sans fusionner des intitulés différents. */
function normalizeDesignation(value: string): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘`]/g, "'")
    .replace(/\\s+/g, " ")
    .trim();
}

export const DIMENSIONS: DimensionDef[] = [
  {
    id: "programme",
    label: "Programme",
    plural: "programmes",
    tabLabel: "Par programme",
    keyFn: (r) => r.programme,
  },
  {
    id: "projets",
    label: "Projet",
    plural: "projets",
    tabLabel: "Par projet",
    keyFn: (r) => r.projets,
  },
  {
    id: "rubrique",
    label: "Rubrique",
    plural: "rubriques",
    tabLabel: "Par rubrique",
    keyFn: (r) => r.rubrique,
    subFn: (r) => r.intituleRubrique,
  },
  {
    id: "designation",
    label: "Intitulé de prestation",
    plural: "intitulés de prestation",
    tabLabel: "Par intitulé de prestation",
    keyFn: (r) => normalizeDesignation(r.objet),
    labelFn: (r) => r.objet,
  },
  {
    id: "numEngagement",
    label: "N° d'engagement",
    plural: "n° d'engagement",
    tabLabel: "Par N° engagement",
    keyFn: (r) => r.numEngagement,
    subFn: (r) => r.objet,
  },
  {
    id: "prestataire",
    label: "Prestataire",
    plural: "prestataires",
    tabLabel: "Par prestataire",
    keyFn: (r) => r.prestataire,
  },
  {
    id: "entite",
    label: "Entité",
    plural: "entités",
    tabLabel: "Par entité",
    keyFn: (r) => r.entite,
  },
  {
    id: "nature",
    label: "Nature",
    plural: "natures",
    tabLabel: "Par nature",
    keyFn: (r) => r.nature,
  },
];

export function getDimension(id: string): DimensionDef | null {
  return DIMENSIONS.find((d) => d.id === id) ?? null;
}

export function dimensionTabId(id: string): string {
  return `dim:${id}`;
}

export function parseDimensionTab(tab: string): string | null {
  if (!tab.startsWith("dim:")) return null;
  const id = tab.slice(4);
  return DIMENSIONS.some((d) => d.id === id) ? id : null;
}
