// Appel API des indicateurs qualité sur les tickets de retour développeur.
import { Ticket } from '../types';
import { apiFetch, API_MODE, mockDelay } from './config';

/** RG29/30/32 — indicateurs manager sur le ticket de retour développeur (RG16-21). */
export interface DevTicketStats {
  tempsMoyenTraitement: number; // RG29, en jours — création -> validé
  tauxValidationPremierCoup: number; // RG30, en % — validé sans jamais avoir été renvoyé en correction
  chargeParDeveloppeur: Record<string, number>; // RG32 — tickets non terminaux par développeur
}

/**
 * En mode réel (API_MODE === 'live'), le calcul est fait par le backend sur
 * sa propre liste de tickets (voir
 * backend/app/routers/satisfaction.py::dev_ticket_stats) — `tickets` n'est
 * alors pas utilisé, il ne sert qu'au calcul local du mode mock ci-dessous.
 */
export async function getDevTicketStats(tickets: Ticket[]): Promise<DevTicketStats> {
  if (API_MODE === 'live') {
    void tickets;
    return apiFetch<DevTicketStats>('/dashboard/dev-ticket-stats');
  }

  await mockDelay();
  const validated = tickets.filter((t) => t.statut === 'Validé');

  const durations = validated
    .map((t) => {
      const validatedEntry = [...(t.historique ?? [])].reverse().find((h) => h.action.includes('validé'));
      if (!validatedEntry) return null;
      const start = new Date(t.dateCreation).getTime();
      const end = new Date(validatedEntry.date).getTime();
      return Math.max(0, (end - start) / 86_400_000);
    })
    .filter((d): d is number => d !== null);
  const tempsMoyenTraitement = durations.length ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10 : 0;

  const firstTimeRight = validated.filter((t) => !t.historique.some((h) => h.action.includes('renvoyé'))).length;
  const tauxValidationPremierCoup = validated.length ? Math.round((firstTimeRight / validated.length) * 1000) / 10 : 0;

  const chargeParDeveloppeur: Record<string, number> = {};
  tickets
    .filter((t) => t.statut !== 'Validé')
    .forEach((t) => {
      chargeParDeveloppeur[t.assigneA] = (chargeParDeveloppeur[t.assigneA] ?? 0) + 1;
    });

  return { tempsMoyenTraitement, tauxValidationPremierCoup, chargeParDeveloppeur };
}
