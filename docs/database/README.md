# Modèle de données Canopée

- `schema.sql` — schéma PostgreSQL complet, écrit pour Supabase. Testé
  directement sur un Postgres 16 local (14 tables créées sans erreur, RLS
  activée sur toutes). À exécuter dans **Supabase Dashboard → SQL Editor**
  sur un projet neuf, en une seule fois.
- `erd.drawio` — diagramme entité-association correspondant (ouvrir sur
  [app.diagrams.net](https://app.diagrams.net) ou l'extension VS Code Draw.io).
- `backend/scripts/seed_supabase.py` — script Python qui peuple ce schéma
  avec le même jeu de données que le mode mock (comptes, missions, tickets,
  rapports...), voir "Passer en mode live" ci-dessous.

## Comment ça s'articule avec le reste du projet

- `people` étend `auth.users` : Supabase Auth gère l'email/mot de passe, et
  `people` porte le profil applicatif (nom, initiales, statut). Les rôles
  (RG1 — technicien/développeur cumulables, manager toujours seul) sont dans
  `person_roles`, pas une colonne unique.
- Chaque table correspond à une ressource déjà servie par le backend FastAPI
  en mémoire (`backend/app/store.py`). Tous les routeurs (`backend/app/routers/*.py`)
  sont **double mode** : si `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` sont
  vides dans `backend/.env`, ils continuent de lire/écrire dans `store.py`
  (démo, aucune configuration requise) ; dès que ces variables sont
  renseignées, ils basculent automatiquement sur `supabase.table(...)` (voir
  `backend/app/supabase_client.py::supabase_enabled()`), sans redémarrage de
  code différent — c'est le même `main.py` dans les deux cas.
- `evaluations` n'existe pas dans le mock (qui se contente de marquer la
  mission "Clôturé") — cette table comble ce manque pour que la note et le
  commentaire du client soient réellement conservés (RG31), écrite par
  `app/routers/evaluations.py::submit_evaluation`.
- Sécurité : RLS activée partout, sans policy. Le backend accède à Supabase
  avec la clé `service_role` (qui contourne RLS par conception), donc aucun
  accès direct n'est possible ailleurs — cohérent avec la règle
  d'architecture du projet (le frontend ne parle qu'au backend, jamais à
  Supabase, voir `backend/README.md`).

## Passer en mode live

1. Créer un projet Supabase, exécuter `schema.sql` dans le SQL Editor.
2. Renseigner dans `backend/.env` : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   (clé secrète, jamais la clé publique), `SUPABASE_ANON_KEY`.
3. Peupler les données de démonstration (depuis `backend/`, avec un accès
   réseau réel vers `*.supabase.co` — un sandbox à accès réseau restreint ne
   convient pas) :
   ```
   source .venv/bin/activate
   python -m scripts.seed_supabase
   ```
   Le script crée les vrais comptes Supabase Auth (mot de passe commun
   affiché à la fin de l'exécution, à communiquer aux utilisateurs de test)
   puis insère missions/tickets/rapports/etc. Rejouable sans dupliquer les
   comptes ; les données "métier" (missions, tickets...), elles, sont
   ré-insérées à chaque exécution — à réserver à un projet neuf.
4. Relancer le backend (`uvicorn app.main:app`) : `/auth/login` et toutes les
   ressources basculent automatiquement en mode réel.

## Pièce jointe (rapports, tickets)

`piece_jointe_url` / `dev_ticket_attachments.url` restent des URLs texte —
brancher un vrai bucket Supabase Storage et y stocker le fichier reste un
TODO (déjà signalé dans le code mock), ce schéma prévoit juste la colonne
pour recevoir l'URL une fois ce stockage branché.
