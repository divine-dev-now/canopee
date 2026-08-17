// Appels API publics du formulaire d'évaluation client (lien envoyé après mission).
import { EvaluationSubmission } from '../types';
import { getMissionByEvaluationToken, closeMissionWithEvaluation } from './missions';
import { apiFetch, API_MODE, mockDelay } from './config';

/** Ce que voit le client avant de noter — assez pour donner du contexte, pas plus. */
export interface EvaluationInfo {
  client: string;
  titre: string;
  date: string;
  /** RG15 — déjà soumise ? (mission déjà "Clôturé" = évaluation déjà reçue). */
  alreadySubmitted: boolean;
}

/**
 * Page publique /evaluation/:token (RG14 — sans authentification). On
 * réutilise le store mock de missions.ts plutôt que d'en créer un second :
 * c'est la même "base" que celle que le manager modifie en générant le lien.
 */
export async function getEvaluationInfo(token: string): Promise<EvaluationInfo> {
  if (API_MODE === 'live') {
    return apiFetch<EvaluationInfo>(`/evaluations/${token}`);
  }

  await mockDelay(300);
  const mission = getMissionByEvaluationToken(token);
  if (!mission) throw new Error('Ce lien est invalide.');
  return { client: mission.client, titre: mission.titre, date: mission.dateFin, alreadySubmitted: mission.statut === 'Clôturé' };
}

export async function submitEvaluation(token: string, submission: EvaluationSubmission): Promise<void> {
  if (API_MODE === 'live') {
    await apiFetch<void>(`/evaluations/${token}`, {
      method: 'POST',
      body: JSON.stringify(submission)
    });
    return;
  }

  await mockDelay(400);
  const mission = getMissionByEvaluationToken(token);
  if (!mission) throw new Error('Ce lien est invalide.');
  if (mission.statut === 'Clôturé') throw new Error('Cette évaluation a déjà été soumise.'); // RG15
  void submission;
  closeMissionWithEvaluation(token);
}
