# Idempotence des écritures API

## Le problème
Une même action d'écriture peut partir **deux fois** sans que l'utilisateur le
veuille : double-clic sur « Enregistrer », rejeu d'une requête par le réseau, ou
double montage d'un composant. Sans protection, on obtient **deux missions**,
**deux tickets**, **deux rapports** identiques.

## Le principe
Le client attache à chaque écriture un en-tête **`Idempotency-Key`**. Le backend
mémorise la réponse produite pour cette clé ; si la **même clé** revient (même
utilisateur, même route) dans une courte fenêtre, il **rejoue la première
réponse** au lieu de ré-exécuter l'endpoint. Résultat : une seule ressource
créée, et le second appel reçoit exactement la même réponse.

```
POST /api/tickets   Idempotency-Key: abc   -> 200 { ticket 42 }   (créé)
POST /api/tickets   Idempotency-Key: abc   -> 200 { ticket 42 }   (rejeu, rien créé)
                                               en-tête: Idempotent-Replay: true
```

## Côté backend
| Élément | Fichier |
|---|---|
| Cache en mémoire (TTL + verrou « en cours ») | `backend/app/idempotency.py` |
| Middleware qui intercepte les écritures | `backend/app/main.py` (`idempotency`) |
| Réglages (`IDEMPOTENCY_TTL_SECONDS`, `IDEMPOTENCY_ENABLED`) | `backend/app/config.py` |

- S'applique aux **POST / PUT / PATCH** sous `/api` (hors `/auth`), **seulement**
  si l'en-tête `Idempotency-Key` est présent.
- Clé de portée = `sha256(clé + méthode + chemin + jeton)` → pas de collision
  entre routes ni entre utilisateurs.
- Deux requêtes **concurrentes** de même clé : la seconde reçoit **409** (« déjà
  en cours de traitement »).
- On ne mémorise que les réponses **réussies** (`< 400`) : après une erreur, un
  nouvel essai corrigé reste possible.
- **TTL court** (300 s par défaut) : on vise les doublons **accidentels**, pas un
  système de retry longue durée — passé ce délai, un envoi identique volontaire
  est de nouveau accepté.
- **Ordre des middlewares** : CORS est déclaré en dernier (le plus externe) pour
  qu'une réponse **rejouée** (qui court-circuite les middlewares internes) reçoive
  quand même ses en-têtes CORS.

> Limite assumée : le cache est **en mémoire** (suffisant pour une instance
> unique). Pour une durabilité multi-instances, remplacer le store par Redis ou
> une table Postgres — seul `idempotency.py` changerait, pas le middleware.

## Côté frontend
`web-app/src/api/config.ts` — dans `apiFetch`, chaque écriture reçoit
automatiquement une `Idempotency-Key` **dérivée du contenu** (hash du chemin +
corps). Deux envois identiques rapprochés produisent donc la **même** clé et sont
dédupliqués. Un appelant peut fournir sa propre clé (en-tête `Idempotency-Key`)
s'il veut une idempotence explicite par action.

## Tests
`backend/tests/test_integration.py` :
- `test_idempotence_rejeu_ne_cree_pas_de_doublon` — deux POST de même clé → une
  seule création, réponse rejouée à l'identique, en-tête `Idempotent-Replay`.
- `test_idempotence_absente_sans_entete` — sans clé, comportement normal (deux
  créations).
