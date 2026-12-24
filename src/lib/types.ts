export interface EngagementRow {
  exercice?: string;
  programme: string;
  projets: string;
  sousProjet?: string;
  rubrique: string;
  intituleRubrique: string;
  numEngagement: string;
  anneeDemarrage: string;
  prestataire: string;
  nature: string;
  entite: string;
  source: string;
  objet: string;
  cpReports: number | null;
  cpConsolides: number | null;
  cpNouveaux: number | null;
  cp: number | null;
  cpTotal: number | null;
  ceConsolides: number | null;
  ceNouveaux: number | null;
  ceTotal: number | null;
  engReports: number | null;
  tauxEngReports: number | null;
  ordonReports: number | null;
  tauxOrdonReports: number | null;
  engNouveaux: number | null;
  tauxEngNouveaux: number | null;
  ordonNouveaux: number | null;
  tauxOrdonNouveaux: number | null;
  engTotal: number | null;
  tauxEngTotal: number | null;
  ordonTotal: number | null;
  tauxOrdonTotal: number | null;
  payReports: number | null;
  payNouveaux: number | null;
  payTotal: number | null;
  tauxPay: number | null;
  credOuverts: number | null;
  credEngages: number | null;
  tauxCredEngages: number | null;
  beneficiaire: string;
  beneficiaire2: string;
  /** Champs complémentaires facultatifs pour les analyses stratégiques V28. */
  province?: string;
  commune?: string;
  secteurIrrigation?: string;
  station?: string;
  localisation?: string;
  superficieHa?: number | null;
  beneficiairesCount?: number | null;
  unitePhysique?: string;
  ciblePhysique?: number | null;
  realisationPhysique?: number | null;
  tauxPhysique?: number | null;
  dateDebut?: string;
  dateFinPrevisionnelle?: string;
  dateReception?: string;
  coutGlobal?: number | null;
  coutContractuel?: number | null;
  sourceFinancement?: string;
  versionBudget?: string;
  imputationOrigine?: string;
  imputationDestination?: string;
  montantReamenagement?: number | null;
  motifReamenagement?: string;
  dateReamenagement?: string;
}

export type YearData = EngagementRow[];

export interface Datasets {
  years: Record<string, YearData>;
}

export interface SheetParseReport {
  year: string;
  sheetName: string;
  rowCount: number;
  warnings: string[];
}

export interface ParseResult {
  years: Record<string, YearData>;
  reports: SheetParseReport[];
  errors: string[];
}
