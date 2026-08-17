// Appels API liés aux missions (liste, création, changement de statut, lien d'évaluation).
import { Mission, MissionStatus, NewMissionInput } from '../types';
import { buildMissions, TECHS } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

let missions: Mission[] = buildMissions();

export async function listMissions(): Promise<Mission[]> {
  if (API_MODE === 'live') {
    return apiFetch<Mission[]>('/missions');
  }

  await mockDelay();
  return missions;
}

export async function createMission(input: NewMissionInput): Promise<Mission> {
  if (API_MODE === 'live') {
    return apiFetch<Mission>('/missions', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(350);
  const mission: Mission = {
    id: 'm' + Date.now(),
    ordre: String(missions.length + 1).padStart(2, '0'),
    titre: input.titre,
    type: input.type, // RG7
    client: input.client,
    techIds: input.techIds.length ? input.techIds : [TECHS[0].id],
    statut: 'Planifié', // RG8 — une mission créée démarre toujours "Planifié"
    priorite: input.priorite,
    dateDebut: input.dateDebut || new Date().toISOString().slice(0, 10),
    dateFin: input.dateFin || input.dateDebut || '—',
    checked: false
  };
  missions = [mission, ...missions];
  return mission;
}

/** RG8 — le manager fait avancer la mission dans son cycle de vie. */
export async function updateMissionStatus(id: string, statut: MissionStatus): Promise<Mission> {
  if (API_MODE === 'live') {
    return apiFetch<Mission>(`/missions/${id}/statut`, { method: 'PATCH', body: JSON.stringify({ statut }) });
  }

  await mockDelay(200);
  missions = missions.map((m) => (m.id === id ? { ...m, statut } : m));
  const found = missions.find((m) => m.id === id);
  if (!found) throw new Error('Mission introuvable');
  return found;
}

/** RG8 — un technicien assigné démarre sa mission (Planifié → En cours). Motif requis si démarrage anticipé. */
export async function demarrerMission(id: string, justification?: string): Promise<Mission> {
  if (API_MODE === 'live') {
    return apiFetch<Mission>(`/missions/${id}/demarrer`, { method: 'POST', body: JSON.stringify({ justification: justification ?? null }) });
  }
  await mockDelay(200);
  missions = missions.map((m) => (m.id === id ? { ...m, statut: 'En cours' } : m));
  const found = missions.find((m) => m.id === id);
  if (!found) throw new Error('Mission introuvable');
  return found;
}

/** RG8 — un technicien assigné marque sa mission terminée (justification requise si en retard). */
export async function terminerMission(id: string, justification?: string): Promise<Mission> {
  if (API_MODE === 'live') {
    return apiFetch<Mission>(`/missions/${id}/terminer`, { method: 'POST', body: JSON.stringify({ justification: justification ?? null }) });
  }
  await mockDelay(200);
  missions = missions.map((m) => (m.id === id ? { ...m, statut: 'Terminé' } : m));
  const found = missions.find((m) => m.id === id);
  if (!found) throw new Error('Mission introuvable');
  return found;
}

/** Édition d'une mission existante. */
export async function updateMission(id: string, input: NewMissionInput): Promise<Mission> {
  if (API_MODE === 'live') {
    return apiFetch<Mission>(`/missions/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
  }

  await mockDelay(300);
  missions = missions.map((m) =>
    m.id === id
      ? { ...m, titre: input.titre, type: input.type, client: input.client, techIds: input.techIds, priorite: input.priorite, dateDebut: input.dateDebut || m.dateDebut, dateFin: input.dateFin || m.dateFin }
      : m
  );
  const found = missions.find((m) => m.id === id);
  if (!found) throw new Error('Mission introuvable');
  return found;
}

/** Suppression d'une mission (et de ses dépendances côté backend). */
export async function deleteMission(id: string): Promise<void> {
  if (API_MODE === 'live') {
    await apiFetch<void>(`/missions/${id}`, { method: 'DELETE' });
    return;
  }
  await mockDelay(250);
  missions = missions.filter((m) => m.id !== id);
}

/**
 * RG13 — le manager génère manuellement (pas automatiquement) un lien
 * d'évaluation de satisfaction une fois la mission "Terminé". Ça fait passer
 * la mission en "En cours d'évaluation" (RG8) en attendant la réponse du
 * client (voir api/evaluations.ts pour la soumission côté client).
 */
export async function generateEvaluationLink(missionId: string): Promise<{ mission: Mission; url: string }> {
  if (API_MODE === 'live') {
    const { url } = await apiFetch<{ url: string }>(`/missions/${missionId}/evaluation-link`, { method: 'POST' });
    // Le backend ne renvoie que l'URL — on relit la mission mise à jour (statut + evaluationToken) dans la liste fraîche.
    const refreshed = await listMissions();
    const mission = refreshed.find((m) => m.id === missionId);
    if (!mission) throw new Error('Mission introuvable après génération du lien.');
    return { mission, url };
  }

  await mockDelay(300);
  const mission = missions.find((m) => m.id === missionId);
  if (!mission) throw new Error('Mission introuvable.');
  if (mission.statut !== 'Terminé') throw new Error('Le lien ne peut être généré que pour une mission terminée.');

  const token = `tok-${missionId}-${Date.now()}`;
  missions = missions.map((m) => (m.id === missionId ? { ...m, statut: "En cours d'évaluation", evaluationToken: token } : m));
  const updated = missions.find((m) => m.id === missionId)!;

  // TODO : le vrai backend enverrait cette URL par email au client (Supabase
  // Edge Function / SMTP) plutôt que de simplement l'afficher au manager.
  const url = `${window.location.origin}/evaluation/${token}`;
  return { mission: updated, url };
}

/** Utilisé par api/evaluations.ts (page publique) — pas d'appel réseau séparé nécessaire, même store mock. */
export function getMissionByEvaluationToken(token: string): Mission | undefined {
  return missions.find((m) => m.evaluationToken === token);
}

/**
 * Envoi RÉEL du lien d'évaluation par email — Resend côté backend si
 * configuré, simulé sinon (voir backend/app/services/notifications.py).
 * Distinct de la génération du lien : le manager génère d'abord, puis
 * choisit comment le transmettre (email, WhatsApp, ou copier à la main).
 */
export async function sendEvaluationLinkByEmail(missionId: string): Promise<{ sent: boolean; destination?: string }> {
  if (API_MODE === 'live') {
    return apiFetch<{ ok: true; sent: boolean; destination: string }>(`/missions/${missionId}/evaluation-link/envoyer-email`, {
      method: 'POST'
    });
  }

  await mockDelay(700);
  const mission = missions.find((m) => m.id === missionId);
  if (!mission?.evaluationToken) throw new Error("Générez d'abord le lien d'évaluation.");
  // Mock : aucun vrai carnet de contacts ici, juste une confirmation simulée cohérente avec le reste de l'app.
  return { sent: false, destination: 'client@exemple.com' };
}

/**
 * Lien wa.me : envoi RÉEL, mais depuis le WhatsApp du manager qui clique —
 * aucune API/clé ne permet d'envoyer "depuis" un numéro personnel sans un
 * vrai compte WhatsApp Business (Meta), donc pas de backend ici, juste une
 * URL. Ouvrir ce lien affiche WhatsApp (app ou web) avec le message prêt à
 * envoyer au client ; c'est le manager qui clique "Envoyer".
 */
export function buildWhatsappEvaluationUrl(clientTel: string, message: string): string {
  const digits = clientTel.replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** RG14/15 — clôture la mission une fois l'évaluation soumise ; le token reste rattaché mais ne peut plus rouvrir la mission. */
export function closeMissionWithEvaluation(token: string): Mission {
  missions = missions.map((m) => (m.evaluationToken === token ? { ...m, statut: 'Clôturé' } : m));
  return missions.find((m) => m.evaluationToken === token)!;
}
