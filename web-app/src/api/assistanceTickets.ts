// Appels API liés aux tickets d'assistance client (module hôtel/restaurant).
import { AssistanceStats, AssistanceTicket, AssistanceTicketStatus, NewAssistanceTicketInput } from '../types';
import { TECHS } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

// Nouveau module — indépendant du ticket de retour développeur (RG16-21) et
// du lien d'évaluation (RG13). Créé sans authentification par un client
// (hôtel/restaurant), soit via le lien public, soit via l'API sécurisée
// d'intégration (clé API globale — voir backend/app/routers/assistance_tickets.py).

const ETABLISSEMENTS = ['Hôtel Teranga', 'Restaurant Le Baobab', 'Hôtel Lagune Bleue', 'Le Ndar Grill', 'Hôtel Sokhamon'];
const DESCRIPTIONS = [
  "La caisse enregistreuse ne synchronise plus les commandes avec le logiciel de réservation.",
  "Impossible d'imprimer les factures depuis ce matin.",
  'Le planning des chambres affiche des doublons pour la semaine prochaine.',
  'Les clients ne reçoivent plus l’email de confirmation de réservation.',
  'Le module de facturation affiche un montant erroné sur les acomptes.'
];
const DEMANDEURS: [string, string, string][] = [
  ['Fatou', 'Cissé', 'Réceptionniste'],
  ['Moussa', 'Diop', 'Gérant'],
  ['Aïda', 'Fall', 'Responsable salle'],
  ['Ousmane', 'Ba', 'Directeur'],
  ['Ndèye', 'Sarr', 'Réceptionniste']
];
const STATUSES: AssistanceTicketStatus[] = ['Nouveau', 'Nouveau', 'Assigné', 'En cours', 'Résolu'];

function buildSeed(): AssistanceTicket[] {
  return STATUSES.map((statut, i) => {
    const [demandeurPrenom, demandeurNom, demandeurFonction] = DEMANDEURS[i];
    const tech = TECHS[i % 6];
    const day = 5 + i;
    return {
      id: `AST-${100 + i}`,
      dateCreation: `2026-07-${String(day).padStart(2, '0')}`,
      etablissement: ETABLISSEMENTS[i],
      demandeurNom,
      demandeurPrenom,
      demandeurFonction,
      description: DESCRIPTIONS[i],
      statut,
      priorite: (['Haute', 'Moyenne', 'Basse'] as const)[i % 3],
      assigneA: statut !== 'Nouveau' ? tech.name : undefined,
      assigneAId: statut !== 'Nouveau' ? tech.id : undefined,
      source: i % 2 === 0 ? 'api_integree' : 'lien_direct',
      dateAttribution: statut !== 'Nouveau' ? `2026-07-${String(day + 1).padStart(2, '0')}` : undefined,
      dateResolution: statut === 'Résolu' ? `2026-07-${String(day + 3).padStart(2, '0')}` : undefined
    };
  });
}

let tickets: AssistanceTicket[] = buildSeed();

function findTicket(id: string): AssistanceTicket {
  const ticket = tickets.find((t) => t.id === id);
  if (!ticket) throw new Error("Ticket d'assistance introuvable.");
  return ticket;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Formulaire public /assistance — aucune authentification (voir pages/public/AssistanceRequestPage.tsx). */
export async function createAssistanceTicket(input: NewAssistanceTicketInput): Promise<{ id: string }> {
  if (API_MODE === 'live') {
    // Note : l'API sécurisée d'intégration (logiciel hôtel/restaurant tiers)
    // appelle ce même endpoint avec un en-tête `X-Api-Key`, géré côté backend
    // uniquement (voir backend/app/routers/assistance_tickets.py) — pas de
    // distinction ici côté frontend mock.
    return apiFetch<{ id: string }>('/assistance-tickets', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(400);
  const id = `AST-${100 + tickets.length}`;
  const ticket: AssistanceTicket = {
    id,
    dateCreation: today(),
    ...input,
    statut: 'Nouveau',
    priorite: 'Moyenne',
    source: 'lien_direct'
  };
  tickets = [ticket, ...tickets];
  return { id };
}

export async function listAssistanceTickets(): Promise<AssistanceTicket[]> {
  if (API_MODE === 'live') {
    return apiFetch<AssistanceTicket[]>('/assistance-tickets');
  }

  await mockDelay();
  return tickets;
}

/** Un technicien "prend en charge" (verrouille) un ticket. */
export async function assignAssistanceTicket(ticketId: string, technicien: { id: string; nom: string }): Promise<AssistanceTicket> {
  if (API_MODE === 'live') {
    void technicien; // le backend résout le technicien depuis le jeton (identity).
    return apiFetch<AssistanceTicket>(`/assistance-tickets/${ticketId}/assign`, { method: 'POST' });
  }

  await mockDelay(250);
  const ticket = findTicket(ticketId);
  if (ticket.assigneAId && ticket.assigneAId !== technicien.id) {
    throw new Error(`Déjà pris en charge par ${ticket.assigneA}.`);
  }
  tickets = tickets.map((t) =>
    t.id === ticketId ? { ...t, assigneA: technicien.nom, assigneAId: technicien.id, statut: 'Assigné', dateAttribution: today() } : t
  );
  return findTicket(ticketId);
}

/** Réaffectation à un autre technicien (par le titulaire qui manque de compétences, ou par le manager). */
export async function reassignAssistanceTicket(ticketId: string, technicienId: string): Promise<AssistanceTicket> {
  if (API_MODE === 'live') {
    return apiFetch<AssistanceTicket>(`/assistance-tickets/${ticketId}/reassign`, {
      method: 'PATCH',
      body: JSON.stringify({ technicienId })
    });
  }

  await mockDelay(250);
  const tech = TECHS.find((t) => t.id === technicienId);
  if (!tech) throw new Error('Technicien introuvable.');
  tickets = tickets.map((t) => (t.id === ticketId ? { ...t, assigneA: tech.name, assigneAId: tech.id, statut: 'Assigné' } : t));
  return findTicket(ticketId);
}

export async function updateAssistanceTicketStatus(ticketId: string, statut: AssistanceTicketStatus): Promise<AssistanceTicket> {
  if (API_MODE === 'live') {
    return apiFetch<AssistanceTicket>(`/assistance-tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ statut })
    });
  }

  await mockDelay(200);
  tickets = tickets.map((t) =>
    t.id === ticketId ? { ...t, statut, dateResolution: statut === 'Résolu' ? today() : t.dateResolution } : t
  );
  return findTicket(ticketId);
}

/** RG — alimente les indicateurs du dashboard manager. */
export async function getAssistanceStats(): Promise<AssistanceStats> {
  if (API_MODE === 'live') {
    return apiFetch<AssistanceStats>('/dashboard/assistance-stats');
  }

  await mockDelay();
  const total = tickets.length;
  const nonAttribues = tickets.filter((t) => t.statut === 'Nouveau').length;
  const enCours = tickets.filter((t) => t.statut === 'Assigné' || t.statut === 'En cours').length;
  const resolus = tickets.filter((t) => t.statut === 'Résolu').length;
  const parTechnicien: Record<string, number> = {};
  tickets.forEach((t) => {
    if (t.assigneA) parTechnicien[t.assigneA] = (parTechnicien[t.assigneA] ?? 0) + 1;
  });
  const hoursBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;
  const priseEnChargeDelays = tickets.filter((t) => t.dateAttribution).map((t) => hoursBetween(t.dateCreation, t.dateAttribution!));
  const resolutionDelays = tickets.filter((t) => t.dateResolution).map((t) => hoursBetween(t.dateCreation, t.dateResolution!));
  const avg = (arr: number[]) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0);
  return {
    total,
    nonAttribues,
    enCours,
    resolus,
    parTechnicien,
    tempsMoyenPriseEnCharge: avg(priseEnChargeDelays),
    tempsMoyenResolution: avg(resolutionDelays)
  };
}
