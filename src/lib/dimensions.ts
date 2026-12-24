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
 * Clé de regroupement métier des prestations sur la période consolidée disponible.
 *
 * On ne cherche pas seulement une égalité littérale : les mêmes prestations
 * peuvent être relancées avec un autre numéro de marché, une rédaction
 * légèrement différente, une abréviation (SP), ou être qualifiées de
 * « marché cadre » / « marché reconductible ».
 *
 * Les familles techniques explicites passent avant la normalisation générale.
 * Le libellé original reste affiché dans le tableau.
 */
function normalizeRubrique(value: string): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("fr")
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Une prestation est identifiée à l'intérieur de sa rubrique.
 * Cela évite de fusionner deux prestations de même intitulé relevant
 * de rubriques budgétaires différentes.
 */
function getPrestationKey(r: EngagementRow): string {
  const rubrique = normalizeRubrique(r.rubrique) || "SANS-RUBRIQUE";
  return `${rubrique}::${normalizeDesignation(r.objet)}`;
}

function normalizeDesignation(value: string): string {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[’‘`']/g, " ")
    .replace(/\b(?:moyen|moyenne)\s+tension\b/g, " moyenne tension ")
    .replace(/\bs\.?\s*p\.?\b/g, " station pompage ")
    .replace(/\bstations?\s+de\s+pompage\b/g, " station pompage ")
    .replace(/\bmarche\s+(?:cadre|reconductible)(?:\s+sur\s+(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+ans?)?\b/g, " ")
    .replace(/\bmc\b/g, " ")
    .replace(/\b(?:du|de la|de l)\s+perimetre(?:\s+du)?(?:\s+gharb)?\b.*$/u, " ")
    .replace(/\bsur\s+(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+ans?\b/g, " ")
    .replace(
      /\b(?:au niveau du perimetre|dans le perimetre|sur le perimetre|au niveau de la zone|dans la zone|au niveau de la province|dans la province|au niveau de la commune|dans la commune)\b.*$/u,
      " "
    )
    .replace(/\b(?:en|sur)\s+(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+lots?\b/g, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ha|hectares?|km|ml|m2)\b/g, " ")
    .replace(/\b(?:lot|lots)\s*(?:n\s*[°o]?\s*)?\d+\b/g, " ")
    .replace(/[.,;:()/_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Normalisation générale : accents, singulier/pluriel, ordre des mots,
  // abréviations et mentions administratives ne créent pas de nouvelles lignes.
  const stopWords = new Set([
    "a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du",
    "en", "et", "la", "le", "les", "lui", "ou", "par", "pour", "que",
    "qui", "sur", "un", "une", "d", "l", "travaux", "travail", "prestation",
    "prestations", "marche", "cadre", "reconductible", "niveau", "usager", "usagers",
  ]);
  const irregulars: Record<string, string> = {
    canaux: "canal",
    materiaux: "materiau",
    travaux: "travail",
    chevaux: "cheval",
  };

  return normalized
    .split(" ")
    .map((token) => irregulars[token] ?? (
      token.length > 4 && token.endsWith("s") && !token.endsWith("us") && !token.endsWith("is")
        ? token.slice(0, -1)
        : token
    ))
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
    id: "sousProjet",
    label: "Sous-projet",
    plural: "sous-projets",
    tabLabel: "Par sous-projet",
    keyFn: (r) => r.sousProjet || "Sous-projet non renseigné",
    subFn: (r) => r.projets,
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
    keyFn: getPrestationKey,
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
