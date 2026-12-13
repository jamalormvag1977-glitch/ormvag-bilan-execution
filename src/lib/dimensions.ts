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
 * Clé de regroupement métier des prestations sur 2020–2025.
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

  // Familles que les données ORMVAG montrent comme récurrentes.
  // Distribution de l’eau d’irrigation : « aux usagers », le périmètre et
  // les mentions de marché cadre/reconductible ne créent pas une prestation distincte.
  if (/\bdistribution\b/.test(normalized) && /\beau\b/.test(normalized) && /\birrigation\b/.test(normalized)) {
    return "famille:distribution-eau-irrigation";
  }
  // Les variantes sont regroupées même si le texte complet diffère.
  if (/\bgarniss\w*\b/.test(normalized)) return "famille:garnissage";
  if (/\bmoyen(?:ne)?\s+tension\b/.test(normalized)) return "famille:moyenne-tension";
  if (/\bbasse\s+tension\b/.test(normalized)) return "famille:basse-tension";
  if (/\bpompage\s+priv\w*\b/.test(normalized)) return "famille:pompage-prive";

  if (
    /\bautomates?\b/.test(normalized) &&
    /\bvariateurs?\b/.test(normalized) &&
    /\b(?:demarreurs?|superviseurs?)\b/.test(normalized)
  ) return "famille:automates-variateurs-stations-pompage";

  if (/\bamiante\s+ciment\b/.test(normalized) && /\bpehd\b/.test(normalized)) {
    return /\bassistance\s+technique\b/.test(normalized)
      ? "famille:assistance-remplacement-conduites-amiante-pehd"
      : "famille:remplacement-conduites-amiante-pehd";
  }

  if (/\bplantation\b/.test(normalized) && /\barbres?\s+fruitiers?\b/.test(normalized)) {
    return /\bassistance\s+technique\b/.test(normalized)
      ? "famille:assistance-plantation-arbres-fruitiers"
      : "famille:plantation-arbres-fruitiers";
  }

  if (/\bcurage\b/.test(normalized) && /\bcanaux?\b/.test(normalized)) {
    return "famille:curage-canaux";
  }
  if (/\bcurage\b/.test(normalized) && /\breseaux?\b/.test(normalized)) {
    return "famille:curage-reseaux";
  }
  if (
    /\bhydromecaniques?\b/.test(normalized) &&
    /\bconduites?\b/.test(normalized) &&
    /\bpompage\b/.test(normalized)
  ) return "famille:equipements-hydromecaniques-conduites-pompage";
  if (/\bentretien\b/.test(normalized) && /\bbatiments?\b/.test(normalized)) {
    return "famille:entretien-batiments";
  }
  if (/\bmaintenance\b/.test(normalized) && /\bdebitmetres?\b/.test(normalized)) {
    return "famille:maintenance-debitmetres";
  }
  if (
    /\b(?:acquisition|achat|fourniture|installation)\b/.test(normalized) &&
    /\bdebitmetres?\b/.test(normalized)
  ) return "famille:fourniture-debitmetres";
  if (
    /\bgroupes?\s+(?:moto|mono)pompes?\b/.test(normalized) &&
    /\b(?:fourniture|installation|essai)\b/.test(normalized)
  ) return "famille:fourniture-groupes-motopompes";
  if (
    /\bmoteurs?\s+electriques?\b/.test(normalized) &&
    /\bpompage\b/.test(normalized)
  ) return "famille:moteurs-electriques-stations-pompage";
  if (
    /\bmaintenance\b/.test(normalized) &&
    /\bmecanique\b/.test(normalized) &&
    /\bpompes?\b/.test(normalized)
  ) return "famille:maintenance-mecanique-pompes";

  // Normalisation générale : accents, singulier/pluriel, ordre des mots,
  // abréviations et mentions administratives ne créent pas de nouvelles lignes.
  const stopWords = new Set([
    "a", "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du",
    "en", "et", "la", "le", "les", "lui", "ou", "par", "pour", "que",
    "qui", "sur", "un", "une", "d", "l", "travaux", "travail", "prestation",
    "prestations", "marche", "cadre", "reconductible", "niveau",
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
