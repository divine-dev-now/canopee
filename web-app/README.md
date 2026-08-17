# Canopée

Application web unique pour les trois rôles de la plateforme Canopée —
**Manager**, **Technicien**, **Développeur** — avec connexion et accès
différenciés par rôle. React + TypeScript + Tailwind CSS.

Implémentation des designs `project/Manager Dashboard.dc.html`,
`project/Technicien Dashboard.dc.html` et `project/Developpeur
Dashboard.dc.html` du dossier de handoff Claude Design (voir
`../chats/chat1.md` pour le contexte produit).

## Portée de cette passe

**Frontend sur données mock, backend de référence disponible séparément.**
Chaque fonction dans `src/api/*.ts` lit/écrit un jeu de données mock en
mémoire (seedé depuis `src/data/seed.ts`) pour que l'app soit utilisable
telle quelle, sans dépendre d'un serveur. Chaque fonction porte un bloc
commenté montrant l'appel réel à faire — un backend **FastAPI** conforme à
ce contrat existe déjà dans `../backend/` (voir `../backend/README.md`),
prêt à être branché en remplaçant le corps mock de chaque fonction par le
bloc commenté juste au-dessus.

**Règle d'architecture : le frontend ne parle qu'à l'API FastAPI.** Aucun
appel Supabase côté navigateur, aucune clé `VITE_SUPABASE_*`, aucun paquet
`@supabase/supabase-js` ici. Si le backend utilise Supabase (auth, base de
données, stockage), c'est un détail d'implémentation serveur — le frontend
ne voit qu'un Bearer token opaque émis par `POST /auth/login` (voir
`src/api/config.ts` et `src/api/auth.ts`).

Les règles de gestion qui pilotent le comportement de l'application (rôles,
cycle de vie des missions, tickets de retour développeur, tickets
d'assistance, indicateurs manager...) sont documentées dans
`../docs/REGLES_GESTION.md`.

### Authentification et rôles

- **Un seul site**, trois espaces distincts (`/manager`, `/technicien`,
  `/developpeur`). C'est le `role` porté par le compte authentifié
  (`AuthUser.role`, voir `src/types.ts`) qui détermine le menu affiché et
  les routes accessibles — pas une URL ou un choix côté client.
- `src/context/AuthContext.tsx` garde la session (jeton en `localStorage`,
  comme le ferait un jeton Supabase) et expose l'utilisateur courant.
- `src/routes/guards.tsx` : `RequireAuth` bloque tout l'espace connecté
  tant qu'il n'y a pas de session ; `RequireRole` redirige automatiquement
  vers l'espace du bon rôle si quelqu'un tente d'accéder à une zone qui
  n'est pas la sienne (essayez de charger `/manager` connecté en
  technicien : vous êtes renvoyé vers `/technicien`).
- Aucun mot de passe réel n'est vérifié dans cette passe (voir
  `src/api/auth.ts`) — la page de connexion propose des comptes de
  démonstration pour chacun des trois rôles.

Le manager ne peut agir sur un ticket développeur que par lecture + ajout
de commentaire (pas de changement de statut) ; le développeur peut changer
le statut ; le technicien peut créer un ticket et commenter le sien —
conformément au besoin exprimé dans `chats/chat1.md`.

## Développement

```bash
npm install
npm run dev        # http://localhost:5173
```

- `npm run build` — build de production (tsc + vite)
- `npm run typecheck` — `tsc -b --noEmit`
- `npm run preview` — sert le build de production localement

## Structure

```
src/
  api/              couche d'accès aux données — mock actif + appels API commentés
  data/             seed de démo (techniciens, développeurs, missions, tickets, clients, utilisateurs)
  context/          AuthContext (session/rôle) et AppDataContext (données partagées, actions CRUD, toast)
  routes/           garde-fous d'accès (RequireAuth/RequireRole) et config de navigation par rôle
  components/       Sidebar, Header, AppShell, Modal, StatCard, graphiques, etc. (génériques, paramétrés par rôle)
  pages/
    manager/        tableau de bord, missions, tickets, clients, utilisateurs, paramètres
    technicien/      tableau de bord, mes missions, planning, rapports, tickets d'assistance, paramètres
    developpeur/     tableau de bord, tickets d'assistance, indicateurs, retours développeurs, paramètres
  modals/           un sous-dossier par rôle + les modales de ticket partagées
```

## Comptes de démonstration

Visibles directement sur l'écran de connexion. N'importe quel mot de passe
est accepté.

| Rôle | Email |
|---|---|
| Manager | `mariama.kane@canopee.sn` |
| Technicien | ex. `amadou.diallo@canopee.sn`, `fatou.ndiaye@canopee.sn` |
| Développeur | ex. `sekou.traore@canopee.sn`, `bineta.sow@canopee.sn` |

## Paramètres d'environnement

Voir `.env.example` — `VITE_API_BASE_URL` (backend FastAPI) et
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (auth), non utilisés tant
que la couche `api/` reste en mode mock.
