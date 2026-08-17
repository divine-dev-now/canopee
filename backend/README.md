# Canopée Backend

Un seul service FastAPI qui sert **les deux plateformes** :

- l'extension VS Code (`vscode-extension/`), contrat exact de `vscode-extension/API.md`, monté sous **`/api/v1`** ;
- l'application web (`web-app/`), contrat de `web-app/src/api/*.ts`, monté sous **`/api`**.

**État actuel : données en mémoire.** Tout tourne sur un store Python en RAM
(`app/store.py`, reconstruit à chaque redémarrage) qui reproduit exactement
les mêmes données que les mocks déjà utilisés côté frontend
(`web-app/src/data/seed.ts` et `vscode-extension/src/api/mockData.ts`). Aucun
appel Supabase n'est câblé — c'est volontaire, à faire côté utilisateur (voir
« Brancher Supabase » plus bas).

## Le ticket de retour développeur (RG16-21) — ressource fusionnée

`vscode-extension/API.md` et `web-app/src/api/tickets.ts` définissaient au
départ deux modèles de « ticket » différents. Une fois les règles de gestion
formalisées (voir `docs/REGLES_GESTION.md`), il est apparu que les deux
décrivent en réalité la **même ressource métier** : le ticket de retour
développeur (RG16-21), avec un vocabulaire de statut unique (RG17 : signalé /
en analyse / en correction / à tester / validé). Elle est donc servie par un
seul routeur (`app/routers/ext_tickets.py::tickets_router`), monté à la fois
sous `/api/v1/tickets` (extension) et `/api/tickets` (web-app) — même store,
mêmes champs, aucune divergence possible entre les deux plateformes.

| | Extension | Web app |
|---|---|---|
| Base | `<platformUrl>/api/v1` | `VITE_API_BASE_URL` (défaut `http://localhost:8000/api`) |
| Ressource ticket | `GET/POST /tickets...` → `tickets_router` | `GET/POST /tickets...` → même `tickets_router` |

Répartition des rôles sur cette ressource unique :
- **Technicien** (web-app) : crée le ticket (RG16), et valide/renvoie une fois
  "à tester" (RG20, `PATCH /tickets/{id}/validation`).
- **Développeur** (extension) : fait avancer le ticket étape par étape —
  "analyser" puis "corriger" (RG19, `POST /tickets/{id}/actions`), puis
  soumet sa correction (`POST /tickets/{id}/corrections`, fait passer à "à
  tester"). Ne peut jamais valider lui-même (RG20).
- **Manager** (web-app) : consulte et commente uniquement (RG4).

Le endpoint `/me`, lui, reste bien deux réponses différentes selon la
plateforme (même identité, formes différentes) :

**Seule l'authentification est unifiée** : une même personne (ex. Sékou
Traoré, développeur) a une seule identité, un seul jeton JWT, et deux
endpoints `/me` qui renvoient chacun la forme attendue par leur client
(`User` côté extension avec `initiales`, `AuthUser` côté web avec `initials`
+ `email`). RG1 : un compte peut aussi cumuler plusieurs rôles (`roles`),
voir `app/store.py::Identity`.

## Lancer le serveur

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # ajuster si besoin
uvicorn app.main:app --reload --port 8000
```

Docs interactives : `http://localhost:8000/docs`.

## Comptes de démonstration

Mêmes comptes que `web-app/src/api/auth.ts` (`DEMO_ACCOUNTS`) — n'importe
quel mot de passe non vide fonctionne :

| Email | Rôle |
|---|---|
| `mariama.kane@canopee.sn` | manager |
| `amadou.diallo@canopee.sn`, `fatou.ndiaye@canopee.sn`, ... (`t1`-`t6`) | technicien |
| `sekou.traore@canopee.sn`, `bineta.sow@canopee.sn`, ... (`d1`-`d4`) | developpeur |

```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"sekou.traore@canopee.sn","password":"x"}'
# → { "access_token": "...", "user": { ... } }

curl http://localhost:8000/api/v1/tickets -H "Authorization: Bearer <access_token>"
```

L'extension utilise un jeton dédié, pas celui de la session web (qui expire
toutes les `JWT_EXPIRE_MINUTES`) : le développeur le génère depuis
`POST /api/auth/extension-token` (bouton "Générer un jeton" dans
web-app, espace Développeur → Paramètres), valable 1 an, puis le colle dans
VS Code (`Canopée Tickets: Se connecter`). Voir `app/routers/web_auth.py`
et `vscode-extension/API.md`.

```bash
curl -X POST http://localhost:8000/api/auth/extension-token -H "Authorization: Bearer <access_token_web>"
# → { "access_token": "...", "expiresInDays": 365 }
```

## Structure

```
backend/
  app/
    main.py            # FastAPI app, monte les routers sous /api/v1 et /api
    config.py           # variables d'env (JWT, CORS, futur Supabase)
    security.py         # création/lecture du JWT
    deps.py              # dépendances FastAPI : jeton → identité, garde de rôle
    store.py             # "base" en mémoire, un dict/liste par ressource
    data/seed.py          # générateurs de données, repris de seed.ts et mockData.ts
    schemas/
      ext.py               # contrat extension (vscode-extension/src/api/types.ts)
      web.py               # contrat web app (web-app/src/types.ts)
    routers/
      ext_tickets.py        # me_router: /api/v1/me — tickets_router: /tickets... monté sous /api/v1 ET /api
      web_auth.py            # /api/auth/login, /api/me (web)
      missions.py             # /api/missions, /api/missions/export, /api/missions/{id}/evaluation-link (RG13)
      evaluations.py            # /api/evaluations/{token} — public, sans auth (RG14/15)
      clients.py                # /api/clients
      users.py                   # /api/users
      rapports.py                 # /api/rapports, .../valider, .../envoyer-email, .../piece-jointe (RG12bis)
      feedback.py                  # /api/dev-feedback
      satisfaction.py               # /api/dashboard/satisfaction
      charts.py                      # /api/dashboard/charts/* — diagrammes matplotlib (SVG/PNG)
      settings.py                    # /api/organization/settings
```

## Diagrammes générés en Python (matplotlib)

Les graphiques du dashboard sont dessinés **côté serveur** avec matplotlib
(`app/routers/charts.py`) pour un rendu professionnel et homogène — le
frontend ne dessine rien, il affiche l'image renvoyée (SVG vectoriel par
défaut, `?format=png` disponible) :

| Endpoint | Rôle | Contenu |
|---|---|---|
| `GET /api/dashboard/charts/satisfaction` | manager (tous) / technicien (sa courbe) | Courbes de satisfaction mensuelle (RG31) |
| `GET /api/dashboard/charts/tickets-mensuels` | developpeur | Ses tickets validés par mois (barres) |
| `GET /api/dashboard/charts/tickets-par-technicien` | manager | Tickets de retour dev créés par technicien (barres horizontales) |
| `GET /api/dashboard/charts/charge-travail` | manager | Missions démarrées (techniciens) / tickets créés (développeurs) par semaine (barres groupées) |

Côté web-app, `src/api/charts.ts::useBackendChart` télécharge l'image avec
le Bearer token (une balise `<img>` ne peut pas envoyer d'en-tête
Authorization, d'où le fetch + `URL.createObjectURL`). En mode mock le hook
renvoie `null` et chaque composant garde son rendu local de repli.

## Brancher Supabase

**Règle d'architecture : Supabase vit exclusivement dans ce backend.** Les
frontends (web-app et extension VS Code) ne parlent qu'à cette API FastAPI
et ne détiennent aucune clé Supabase — pas de `VITE_SUPABASE_*`, pas de
`@supabase/supabase-js` côté client. Les clés (`SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`) restent des variables d'environnement serveur
(`.env`, voir `app/config.py`).

Rien n'est câblé côté Supabase — à faire dans ce dépôt :

1. **Auth** : remplacer le corps de `app/routers/web_auth.py::login` par un
   appel serveur à `supabase.auth.sign_in_with_password(...)` (bloc commenté
   déjà en place dans ce fichier), et faire vérifier le jeton dans
   `app/deps.py::get_current_identity` (soit le jeton Supabase avec sa clé
   JWT, soit continuer à ré-émettre notre JWT maison — le frontend ne voit
   qu'un Bearer token opaque dans les deux cas).
2. **Données** : chaque router lit/écrit directement `app/store.py`. Pour
   passer à Supabase, remplacer ces lectures par des requêtes
   `supabase.table("...").select(...)` / `.insert(...)` / `.update(...)`
   directement dans le router concerné — la forme des réponses (les modèles
   Pydantic dans `app/schemas/`) ne change pas, donc aucun des deux frontends
   n'a besoin d'être modifié.
3. Une fois Supabase branché, `app/store.py` et `app/data/seed.py`
   deviennent inutiles et peuvent être supprimés.

## Rôles et accès

`app/deps.py::require_role(...)` gate les mutations qui correspondent aux
pages réservées côté frontend (`RequireRole` dans
`web-app/src/routes/roleConfig.ts`) : création de mission/client/utilisateur,
paramètres d'organisation et export → manager ; création de ticket de
support et de rapport → technicien ; changement de statut d'un ticket de
support et publication d'un retour développeur → developpeur. Les lectures
(`GET`) restent ouvertes à tout utilisateur authentifié, comme le fait déjà
`AppDataContext` côté web (il charge toutes les ressources au démarrage,
quel que soit le rôle, et laisse le routing/l'UI cacher ce qui n'est pas
pertinent).
