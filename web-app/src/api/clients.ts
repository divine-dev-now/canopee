// Appels API liés aux fiches client (hôtels/restaurants).
import { Client, NewClientInput } from '../types';
import { buildClients } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

let clients: Client[] = buildClients();

export async function listClients(): Promise<Client[]> {
  if (API_MODE === 'live') {
    return apiFetch<Client[]>('/clients');
  }

  await mockDelay();
  return clients;
}

export async function createClient(input: NewClientInput): Promise<Client> {
  if (API_MODE === 'live') {
    return apiFetch<Client>('/clients', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(300);
  const client: Client = {
    id: 'c' + Date.now(),
    nom: input.nom,
    contact: input.contact,
    email: input.email,
    tel: input.tel,
    missions: 0,
    statut: 'Actif'
  };
  clients = [client, ...clients];
  return client;
}

/** Édition d'une fiche client. */
export async function updateClient(id: string, input: NewClientInput): Promise<Client> {
  if (API_MODE === 'live') {
    return apiFetch<Client>(`/clients/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
  }
  await mockDelay(300);
  clients = clients.map((c) => (c.id === id ? { ...c, ...input } : c));
  const found = clients.find((c) => c.id === id);
  if (!found) throw new Error('Client introuvable');
  return found;
}

/** Suppression d'une fiche client (refusée par le backend si des missions y sont liées). */
export async function deleteClient(id: string): Promise<void> {
  if (API_MODE === 'live') {
    await apiFetch<void>(`/clients/${id}`, { method: 'DELETE' });
    return;
  }
  await mockDelay(250);
  clients = clients.filter((c) => c.id !== id);
}
