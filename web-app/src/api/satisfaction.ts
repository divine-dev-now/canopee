// Appel API des données de satisfaction client agrégées.
import { MONTHS, SATISFACTION } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

export interface SatisfactionData {
  months: string[];
  seriesByTech: Record<string, number[]>;
  overallScore: number;
}

export async function getSatisfactionData(): Promise<SatisfactionData> {
  if (API_MODE === 'live') {
    // RG31 — agrégée par le backend depuis la table `evaluations`, alimentée
    // par la soumission réelle du lien d'évaluation (voir api/evaluations.ts).
    return apiFetch<SatisfactionData>('/dashboard/satisfaction');
  }

  await mockDelay();
  const allLatest = Object.values(SATISFACTION).map((series) => series[series.length - 1]);
  const overallScore = allLatest.reduce((sum, v) => sum + v, 0) / allLatest.length;
  return { months: MONTHS, seriesByTech: SATISFACTION, overallScore };
}
