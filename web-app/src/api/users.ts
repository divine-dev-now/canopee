// Appels API liés aux utilisateurs (liste, création) — le frontend appelle uniquement le backend FastAPI.
import { AppUser, NewUserInput, UserUpdateInput } from '../types';
import { buildUsers } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

let users: AppUser[] = buildUsers();

export async function listUsers(): Promise<AppUser[]> {
  if (API_MODE === 'live') {
    return apiFetch<AppUser[]>('/users');
  }

  await mockDelay();
  return users;
}

export async function createUser(input: NewUserInput): Promise<AppUser> {
  if (API_MODE === 'live') {
    // Le backend crée le vrai compte Supabase Auth (Admin API) puis la
    // ligne `people`/`person_roles` correspondante, voir app/routers/users.py.
    return apiFetch<AppUser>('/users', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(300);
  const user: AppUser = {
    id: 'u' + Date.now(),
    nom: input.nom,
    email: input.email,
    roles: input.roles, // RG1 — au moins un rôle, potentiellement les deux (Technicien + Développeur)
    statut: 'Actif'
  };
  users = [user, ...users];
  return user;
}

export async function updateUser(id: string, input: UserUpdateInput): Promise<AppUser> {
  if (API_MODE === 'live') {
    return apiFetch<AppUser>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
  }

  await mockDelay(300);
  users = users.map((u) => (u.id === id ? { ...u, nom: input.nom, prenom: input.prenom, numero: input.numero, roles: input.roles, permissions: input.permissions } : u));
  const updated = users.find((u) => u.id === id);
  if (!updated) throw new Error('Utilisateur introuvable');
  return updated;
}

export async function toggleUserStatus(id: string): Promise<AppUser> {
  if (API_MODE === 'live') {
    return apiFetch<AppUser>(`/users/${id}/toggle-status`, { method: 'PATCH' });
  }

  await mockDelay(200);
  users = users.map((u) => (u.id === id ? { ...u, statut: u.statut === 'Actif' ? 'Inactif' : 'Actif' } : u));
  const updated = users.find((u) => u.id === id);
  if (!updated) throw new Error('Utilisateur introuvable');
  return updated;
}
