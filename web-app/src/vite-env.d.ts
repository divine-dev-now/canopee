/// <reference types="vite/client" />
// Déclarations de types globales fournies par Vite (variables d'environnement VITE_*).

// Seule variable d'environnement du frontend : l'URL de l'API FastAPI.
// Pas de clé Supabase ici — Supabase est un détail d'implémentation du
// backend, jamais exposé au navigateur (voir src/api/config.ts).
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  /** 'mock' (défaut) ou 'live' — voir src/api/config.ts::API_MODE. */
  readonly VITE_API_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
