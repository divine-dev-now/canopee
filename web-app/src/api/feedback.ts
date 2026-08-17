// Appel API pour l'historisation des interactions avec l'assistant IA.
import { DevFeedback } from '../types';
import { buildFeedback } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

let feedback: DevFeedback[] = buildFeedback();

export async function listFeedback(): Promise<DevFeedback[]> {
  if (API_MODE === 'live') {
    return apiFetch<DevFeedback[]>('/dev-feedback');
  }

  await mockDelay();
  return feedback;
}

export async function postFeedback(text: string, author: { nom: string; initials: string }): Promise<DevFeedback> {
  if (API_MODE === 'live') {
    void author; // le backend résout l'auteur depuis le jeton (author_id = identity.id).
    return apiFetch<DevFeedback>('/dev-feedback', {
      method: 'POST',
      body: JSON.stringify({ text })
    });
  }

  await mockDelay(250);
  const entry: DevFeedback = {
    id: 'fb' + Date.now(),
    author: author.nom,
    initials: author.initials,
    date: new Date().toISOString().slice(0, 10),
    text
  };
  feedback = [entry, ...feedback];
  return entry;
}
