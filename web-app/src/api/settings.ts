// Appels API liés aux paramètres de l'organisation.
import { apiFetch, API_MODE, mockDelay } from './config';

export interface OrgSettings {
  orgName: string;
  timezone: string;
  notifEmail: boolean;
  notifTickets: boolean;
  /**
   * Numéro WhatsApp de l'organisation, affiché en rappel dans la modale
   * d'envoi du lien d'évaluation (voir api/missions.ts::buildWhatsappEvaluationUrl).
   * Purement informatif : l'envoi part toujours du WhatsApp du manager qui
   * clique, pas de ce numéro (aucune vraie API WhatsApp Business branchée).
   */
  whatsappNumber: string;
}

let settings: OrgSettings = {
  orgName: 'Canopée Services',
  timezone: 'Africa/Dakar (GMT)',
  notifEmail: true,
  notifTickets: true,
  whatsappNumber: ''
};

export async function getOrgSettings(): Promise<OrgSettings> {
  if (API_MODE === 'live') {
    return apiFetch<OrgSettings>('/organization/settings');
  }

  await mockDelay();
  return settings;
}

export async function updateOrgSettings(patch: Partial<OrgSettings>): Promise<OrgSettings> {
  if (API_MODE === 'live') {
    return apiFetch<OrgSettings>('/organization/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
  }

  await mockDelay(200);
  settings = { ...settings, ...patch };
  return settings;
}
