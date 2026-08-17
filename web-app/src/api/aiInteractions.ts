// Appel API de consultation (manager) de l'historique des interactions avec l'assistant IA.
import { apiFetch, API_MODE, mockDelay } from './config';

/** RG27 — historique des interactions avec l'agent IA, consultable par le manager. */
export interface AiInteraction {
  id: string;
  ticketId: string;
  developpeurNom: string;
  queryType: string;
  date: string;
}

// Ces entrées viendraient réellement des appels de l'extension une fois le
// backend branché (vscode-extension/src/api/client.ts::logAiInteraction) —
// seedées ici pour que la page manager ait quelque chose à montrer en mock.
const SEED: AiInteraction[] = [
  { id: 'ai1', ticketId: 'DEV-100', developpeurNom: 'Sékou Traoré', queryType: 'Analyser le ticket', date: '2026-07-15' },
  { id: 'ai2', ticketId: 'DEV-100', developpeurNom: 'Sékou Traoré', queryType: 'Rechercher fichiers concernés', date: '2026-07-15' },
  { id: 'ai3', ticketId: 'DEV-104', developpeurNom: 'Bineta Sow', queryType: 'Proposer une stratégie', date: '2026-07-16' },
  { id: 'ai4', ticketId: 'DEV-108', developpeurNom: 'Omar Ndoye', queryType: 'Résumer', date: '2026-07-18' },
  { id: 'ai5', ticketId: 'DEV-108', developpeurNom: 'Omar Ndoye', queryType: 'Générer des tests', date: '2026-07-18' }
];

export async function listAiInteractions(): Promise<AiInteraction[]> {
  if (API_MODE === 'live') {
    return apiFetch<AiInteraction[]>('/ai-interactions');
  }

  await mockDelay();
  return SEED;
}
