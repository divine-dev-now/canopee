// Appels API d'authentification (connexion, changement de rôle actif, session courante).
import { AuthUser, Role } from '../types';
import { DEVS, MANAGER, TECHS, emailFor, initials } from '../data/seed';
import { apiFetch, API_MODE, mockDelay } from './config';

/**
 * Comptes de démonstration, utilisés en mode mock (API_MODE === 'mock',
 * défaut). N'importe quel mot de passe non vide connecte au compte
 * correspondant — il n'y a pas de vérification de mot de passe puisque tout
 * est mock ici.
 *
 * Architecture voulue (RG5) : le frontend ne parle QU'À l'API FastAPI
 * (POST /auth/login ci-dessous, en mode 'live'). Si le backend utilise
 * Supabase pour l'authentification, c'est SON affaire : c'est lui qui
 * appelle `supabase.auth.sign_in_with_password(...)` côté serveur et renvoie
 * un jeton au frontend — jamais le navigateur directement (voir
 * backend/app/routers/web_auth.py). Les rôles viennent du compte résolu par
 * le backend, jamais de ce que le client affirme.
 */
// RG1 (double rôle) : un id présent à la fois dans TECHS et DEVS (ex. "td1")
// ne doit produire qu'UN SEUL compte de démo, avec les deux rôles dans
// `roles` — sinon on aurait deux logins différents pour la même personne.
const devIds = new Set(DEVS.map((d) => d.id));
const techIds = new Set(TECHS.map((t) => t.id));

const DEMO_ACCOUNTS: AuthUser[] = [
  { id: MANAGER.id, nom: MANAGER.name, email: emailFor(MANAGER.name), initials: initials(MANAGER.name), role: 'manager', roles: ['manager'] },
  ...TECHS.map((t): AuthUser => {
    const roles: Role[] = devIds.has(t.id) ? ['technicien', 'developpeur'] : ['technicien'];
    return { id: t.id, nom: t.name, email: emailFor(t.name), initials: initials(t.name), role: roles[0], roles };
  }),
  ...DEVS.filter((d) => !techIds.has(d.id)).map(
    (d): AuthUser => ({ id: d.id, nom: d.name, email: emailFor(d.name), initials: initials(d.name), role: 'developpeur', roles: ['developpeur'] })
  )
];

export function listDemoAccounts(): AuthUser[] {
  return DEMO_ACCOUNTS;
}

function tokenFor(user: AuthUser): string {
  return `demo-token.${user.id}`;
}

export async function login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
  if (API_MODE === 'live') {
    // Appel réel : uniquement l'API FastAPI — c'est le backend qui vérifie
    // le mot de passe (via Supabase Auth côté serveur, voir
    // backend/app/routers/web_auth.py::login) et émet le jeton.
    const { access_token, user } = await apiFetch<{ access_token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    return { token: access_token, user };
  }

  await mockDelay(400);
  if (!password.trim()) {
    throw new Error('Mot de passe requis.');
  }
  const user = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
  if (!user) {
    throw new Error('Aucun compte de démonstration ne correspond à cet email.');
  }
  return { token: tokenFor(user), user };
}

export async function getCurrentUser(token: string): Promise<AuthUser> {
  if (API_MODE === 'live') {
    // Le jeton part en Bearer via apiFetch (voir config.ts) — c'est le
    // backend qui le valide, le frontend ne fait que le transporter.
    void token;
    return apiFetch<AuthUser>('/me');
  }

  await mockDelay(150);
  const user = DEMO_ACCOUNTS.find((a) => tokenFor(a) === token);
  if (!user) {
    throw new Error('Session invalide.');
  }
  return user;
}

/**
 * RG22 — jeton d'accès personnel pour l'extension VS Code (à coller dans
 * "Canopée Tickets: Se connecter", voir vscode-extension/src/auth.ts). Longue
 * durée (1 an, voir backend/app/routers/web_auth.py) contrairement au jeton
 * de session web qui expire toutes les 8h — ce n'est PAS le même jeton que
 * celui utilisé par ce navigateur, uniquement pour le développeur connecté.
 */
export async function generateExtensionToken(): Promise<{ token: string; expiresInDays: number }> {
  if (API_MODE === 'live') {
    const { access_token, expiresInDays } = await apiFetch<{ access_token: string; expiresInDays: number }>('/auth/extension-token', {
      method: 'POST'
    });
    return { token: access_token, expiresInDays };
  }

  await mockDelay(400);
  // Mock : jeton factice mais de forme plausible, à usage de démonstration uniquement.
  const random = Math.random().toString(36).slice(2, 10);
  return { token: `demo-ext-token.${random}`, expiresInDays: 365 };
}

/** Change le mot de passe du compte connecté (et lève le drapeau « à changer à la 1re connexion »). */
export async function changePassword(newPassword: string): Promise<void> {
  if (API_MODE === 'live') {
    await apiFetch<{ ok: true }>('/auth/change-password', { method: 'POST', body: JSON.stringify({ newPassword }) });
    return;
  }
  await mockDelay(300);
}

export async function logout(): Promise<void> {
  // Côté frontend il suffit d'oublier le jeton (fait par AuthContext).
  // TODO backend réel : si une invalidation serveur du jeton est souhaitée
  // (liste de révocation, ou signOut Supabase côté serveur), exposer un
  // POST /auth/logout dans backend/app/routers/web_auth.py et l'appeler ici :
  // await apiFetch<void>('/auth/logout', { method: 'POST' });
}
