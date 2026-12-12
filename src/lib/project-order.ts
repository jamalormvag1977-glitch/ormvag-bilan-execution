/**
 * Classement des projets demandé pour la présentation des prestations.
 * Les libellés sont rapprochés sans tenir compte des accents ni de la casse.
 */
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .trim();

export const PROJECT_CLASSIFICATION_ORDER = [
  "PEI",
  "Réhabilitation",
  "PNEEI",
  "Aménagement foncier",
  "Service de l'eau",
  "Soutien au développement agricole",
  "Actions d'appui",
  "Amélioration des parcours",
  // Présent dans le classeur source, mais non cité dans le classement demandé :
  // conservé à la fin pour ne perdre aucune prestation.
  "Agriculture solidaire",
] as const;

const PROJECT_ALIASES: Record<string, string> = {
  "pei": "PEI",
  "rehabilitation": "Réhabilitation",
  "pneei": "PNEEI",
  "amenagement foncier": "Aménagement foncier",
  "service de l'eau": "Service de l'eau",
  "soutien au developpement agricole": "Soutien au développement agricole",
  "soutie": "Soutien au développement agricole",
  "actions d'appui": "Actions d'appui",
  // Le libellé source comporte une coquille : « Améliorarion des parcours ».
  "ameliorarion des parcours": "Amélioration des parcours",
  "amelioration des parcours": "Amélioration des parcours",
  "parcours": "Amélioration des parcours",
  "agriculture solidaire": "Agriculture solidaire",
};

const ORDER_INDEX = new Map(
  PROJECT_CLASSIFICATION_ORDER.map((label, index) => [normalize(label), index])
);

export function canonicalProjectLabel(value: string): string {
  const key = normalize(value);
  return PROJECT_ALIASES[key] ?? (value.trim() || "Non renseigné");
}

export function projectClassificationRank(value: string): number {
  const canonical = canonicalProjectLabel(value);
  return ORDER_INDEX.get(normalize(canonical)) ?? PROJECT_CLASSIFICATION_ORDER.length;
}
