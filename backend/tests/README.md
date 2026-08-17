# Tests — backend CONTEOPRO SAV

Deux niveaux de tests, **documentés** et **sans dépendance externe** (ni Supabase,
ni réseau, ni Ollama) : ils sont **isolés et reproductibles** sur n'importe quelle
machine.

## Lancer les tests

```bash
cd backend
.venv/Scripts/python.exe -m pytest tests/ -v
```

(sous Linux/macOS : `.venv/bin/python -m pytest tests/ -v`)

## Ce qui est couvert

| Fichier | Type | Contenu |
|---|---|---|
| `test_unit.py` | **Unitaire** | Fonctions pures, sans app ni réseau : validation des dates de mission (`_validate_dates`, `_est_anticipe`, `_jours_entre`), rapports (`_safe_name`, `_is_missing_column_error`), import .docx (`_derive_title`, `_parse_docx_points`), permissions (`role_permissions`, `effective_permissions`), effets d'action sur un ticket importé (`_import_action_effects`, 422 si motif manquant), embeddings (`ticket_text`, `_to_vector` mean-pooling, `_hf_url`). |
| `test_integration.py` | **Intégration** | Via l'API HTTP (FastAPI `TestClient`) : login + rôle + permissions, `/api/me`, refus sans token, validation des dates à la création de mission (400), autorisation par rôle/permission (technicien interdit de créer une mission → 403 ; manager interdit de créer un ticket → 403), alignement des champs du ticket technicien, recherche de similaires en dégradation gracieuse (`[]`). |

## Comment ça marche (mode mock)

`tests/conftest.py` force le **mode mock** pour toute la session :

```python
settings.supabase_url = ""          # -> supabase_enabled() renvoie False
settings.supabase_service_role_key = ""
```

Sans Supabase, tous les routers basculent sur le **store en mémoire**
(`app/store.py`), seedé avec des comptes de démo. En mode mock, **n'importe quel
mot de passe non vide** connecte :

| Rôle | Email |
|---|---|
| manager | `mariama.kane@canopee.sn` |
| technicien | `amadou.diallo@canopee.sn` |
| developpeur | `cheikh.diouf@canopee.sn` |

Fixtures fournies : `client` (TestClient en mode mock), `manager_token` /
`tech_token` / `dev_token` (JWT réels obtenus via `/api/auth/login`), et l'aide
`auth(token)` qui produit l'en-tête `Authorization: Bearer …`.

## Pourquoi le mode mock plutôt que la vraie base

- **Reproductible** : aucun état partagé, aucun jeu de données à préparer.
- **Rapide et hors-ligne** : pas d'appel réseau, la CI n'a besoin d'aucun secret.
- **Fidèle** : c'est le **même code de routeur** qui s'exécute ; seule la couche
  de persistance change (store mémoire vs PostgREST). Les règles métier testées
  (validation des dates, autorisations, statuts) sont identiques dans les deux
  modes.

Pour tester en conditions réelles contre Supabase, il suffirait de ne pas vider
`supabase_url`/`service_role_key` — mais ces tests ne seraient plus isolés.
