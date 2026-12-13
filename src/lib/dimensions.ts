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

/**
 * Clé de regroupement des prestations :
 * - neutralise accents, ponctuation et mots grammaticaux ;
 * - ignore l'ordre des mots (ex. « contrôle et recensement ») ;
 * - ignore les précisions géographiques ajoutées en fin d'intitulé
 *   (ex. « au niveau du périmètre du Gharb »).
 * Le libellé original reste affiché dans le tableau.
 */
function normalizeDesignation(value: string): string {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘`']/g, " ")
    .replace(/[.,;:()/_-]/g, " ")
    .replace(
      /\b(?:au niveau du perimetre|dans le perimetre|sur le perimetre|au niveau de la zone|dans la zone|au niveau de la province|dans la province|au niveau de la commune|dans la commune)\b.*$/u,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const stopWords = new Set([
    "a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du",
    "en", "et", "la", "le", "les", "lui", "ou", "par", "pour", "que",
    "qui", "sur", "un", "une", "d", "l",
  ]);

  return normalized
    .split(" ")
    .filter((token) => token && !stopWords.has(token))
    .sort((a, b) => a.localeCompare(b, "fr"))
    .join(" ");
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
