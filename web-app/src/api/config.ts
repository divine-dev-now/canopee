// Configuration commune des appels API : URL de base du backend et gestion du jeton d'authentification.
// ---------------------------------------------------------------------------
// Branchement backend (pas encore actif)
//
// Cette build tourne en "frontend seul" : chaque fonction de src/api/*.ts
// lit/écrit une "base" mock en mémoire (seedée depuis src/data/seed.ts) pour
// que l'app soit utilisable sans serveur. Chaque fonction porte aussi un bloc
// commenté montrant l'appel réel à faire une fois le backend FastAPI branché
// (../backend/) — remplacer le corps mock par ce bloc, les signatures
// utilisées par AppDataContext sont déjà celles qu'une vraie API attend.
//
// IMPORTANT — architecture voulue : le frontend ne parle QU'À l'API FastAPI,
// jamais à Supabase directement. Supabase (auth, base de données, stockage)
// est un détail d'implémentation du backend : c'est lui qui détient les clés
// et fait les appels (voir backend/app/config.py et backend/README.md).
// Aucune clé Supabase ne doit donc exister côté frontend (pas de
// VITE_SUPABASE_*), et aucun paquet @supabase/supabase-js ne doit être
// installé ici.
// ---------------------------------------------------------------------------

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api';

/**
 * Bascule mock/réel, pilotée par VITE_API_MODE (voir web-app/.env.example).
 * 'mock' (défaut) : tout tourne en mémoire, aucun backend requis — c'est le
 * mode de démonstration utilisé jusqu'ici. 'live' : les modules qui
 * supportent la bascule (aujourd'hui : api/auth.ts) appellent le vrai
 * backend FastAPI. Chaque autre module (missions, tickets...) garde son
 * bloc réel commenté, prêt à être activé de la même façon quand on veut.
 */
export const API_MODE: 'mock' | 'live' = import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'mock';

/** Même clé que AuthContext — le jeton émis par POST /auth/login, envoyé ensuite en Bearer sur chaque requête. */
export const TOKEN_STORAGE_KEY = 'canopee.token';

/**
 * Erreur d'API porteuse du code HTTP + d'un message DÉJÀ lisible (jamais de
 * code brut ni de JSON exposé à l'utilisateur). `status = 0` = échec réseau
 * (serveur injoignable).
 */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Message lisible par défaut selon le code HTTP, quand le backend n'en fournit pas. */
function friendlyStatus(status: number): string {
  if (status === 0) return 'Impossible de joindre le serveur. Vérifiez votre connexion (le serveur est-il démarré ?).';
  if (status === 400) return 'Requête invalide.';
  if (status === 401) return 'Session expirée, veuillez vous reconnecter.';
  if (status === 403) return "Vous n'avez pas les droits pour cette action.";
  if (status === 404) return 'Élément introuvable.';
  if (status === 409) return "Action impossible dans l'état actuel.";
  if (status === 422) return 'Certaines informations sont manquantes ou invalides.';
  if (status >= 500) return 'Le serveur a rencontré une erreur. Réessayez dans un instant.';
  return 'Une erreur est survenue.';
}

// Hash rapide (cyrb53) — sert à fabriquer une clé d'idempotence stable à partir
// du contenu de la requête, sans dépendance ni appel asynchrone à crypto.subtle.
function cyrb53(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/**
 * Clé d'idempotence par défaut pour une écriture : dérivée du chemin + du corps.
 * Deux envois IDENTIQUES rapprochés (double-clic, rejeu réseau) produisent la
 * même clé → le backend rejoue la 1re réponse au lieu de recréer (voir
 * backend/app/idempotency.py). Le backend borne l'effet à une courte fenêtre
 * (IDEMPOTENCY_TTL_SECONDS), donc un envoi identique volontaire reste possible
 * plus tard. Un appelant peut fournir sa propre clé via l'en-tête Idempotency-Key.
 */
function defaultIdempotencyKey(path: string, body: unknown): string | null {
  if (typeof body !== 'string') return null; // multipart/upload : pas de clé auto
  return cyrb53(`${path}\n${body}`);
}

/** Enveloppe fetch pour le backend FastAPI — utilisée par les modules basculés en API_MODE === 'live'. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);

  // Idempotence : sur une écriture, on attache une clé (sauf si l'appelant en a
  // déjà mis une). Voir defaultIdempotencyKey ci-dessus.
  const method = (init.method ?? 'GET').toUpperCase();
  const initHeaders = (init.headers ?? {}) as Record<string, string>;
  const idempotencyHeader: Record<string, string> = {};
  if (['POST', 'PUT', 'PATCH'].includes(method) && !('Idempotency-Key' in initHeaders)) {
    const auto = defaultIdempotencyKey(path, init.body);
    if (auto) idempotencyHeader['Idempotency-Key'] = auto;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...idempotencyHeader,
        ...init.headers
      }
    });
  } catch {
    // fetch ne rejette QUE sur erreur réseau (serveur éteint, pas de connexion).
    throw new ApiError(friendlyStatus(0), 0);
  }

  if (!response.ok) {
    // On extrait le message humain du backend (`{"detail": "..."}`) — jamais le code brut ni le JSON.
    let detail = '';
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') detail = data.detail;
      else if (typeof data?.detail?.error === 'string') detail = data.detail.error;
    } catch {
      /* corps non-JSON : on retombera sur le message générique */
    }
    throw new ApiError(detail || friendlyStatus(response.status), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Simulates realistic network latency for the mock endpoints below. */
export function mockDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
