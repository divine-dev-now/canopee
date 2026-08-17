# Recherche de tickets similaires (recherche sémantique)

Ce document explique **comment est construite** et **comment fonctionne** la
fonctionnalité « Tickets similaires » de CONTEOPRO SAV, pour pouvoir la
présenter et la justifier (mémoire).

---

## 1. Le problème

Un développeur (ou le manager) ouvre un ticket de retour développeur. On veut
lui montrer automatiquement les **tickets les plus proches par le sens** :
- détecter les **doublons** (deux fois le même bug remonté) ;
- retrouver un problème **déjà résolu** et sa correction ;
- regrouper des demandes liées à un même client (documentation).

Une simple recherche par mots-clés ne suffit pas : « le paiement plante » et
« la transaction échoue » parlent de la même chose sans partager de mots. Il
faut comparer le **sens**, pas les mots exacts.

## 2. L'idée : représenter chaque ticket par un **vecteur**

On transforme le texte d'un ticket (titre + description + résultat attendu +
résultat obtenu + étapes) en un **vecteur** de 384 nombres — un *embedding* —
produit par un **modèle de langue multilingue** pré-entraîné. Propriété clé de
ces modèles : **deux textes de sens proche produisent des vecteurs proches**,
même s'ils n'utilisent pas les mêmes mots.

La **similarité** entre deux tickets = la proximité de leurs vecteurs, mesurée
par la **similarité cosinus** :

```
similarité(A, B) = (A · B) / (‖A‖ · ‖B‖)      ∈ [-1, 1]   (≈ [0, 1] en pratique)
```

- 1 = vecteurs identiques (même sens) ;
- 0 = aucun rapport.

`pgvector` fournit l'opérateur de **distance** cosinus `<=>` ; on affiche
`score = 1 - distance`.

## 3. L'architecture retenue (pgvector + embeddings HuggingFace)

```
                 (1) texte du ticket
 dev_tickets  ───────────────────────►  Service embeddings (backend)
   │  embedding vector(384) ◄───────────  API HuggingFace Inference (modèle
   │                        (2) vecteur     multilingue MiniLM, gratuit)
   │
   │  (3) recherche : fonction SQL match_dev_tickets(query, k)
   └──────────────────────────────────►  pgvector : plus proches voisins (<=>)
```

**Pourquoi ces choix**
- **pgvector** : l'extension vectorielle de PostgreSQL/Supabase. Les vecteurs
  sont stockés **dans la même base** que les tickets ; la recherche des plus
  proches voisins se fait en SQL, avec un **index ANN** (`ivfflat`). C'est
  l'approche « base de données vectorielle », standard et scalable.
- **Embeddings via l'API HuggingFace** : le modèle tourne **chez HuggingFace**
  (gratuit, jeton gratuit) — aucune dépendance ML lourde (`torch`) à installer
  côté serveur, ce qui **évite les problèmes de compatibilité** (le backend est
  en Python 3.14). La clé du modèle reste **côté serveur** (`backend/.env`).

## 4. Les pièces (où c'est dans le code)

| Élément | Fichier |
|---|---|
| SQL : extension `vector`, colonne `embedding`, index, fonction `match_dev_tickets` | `docs/database/similar_search.sql` |
| Service d'embedding (appel HuggingFace, mean-pooling) | `backend/app/services/embeddings.py` |
| Config (clé, modèle, URL, dimension) | `backend/app/config.py` (`EMBEDDING_*`) |
| Calcul + stockage à la création du ticket | `backend/app/routers/ext_tickets.py::create_ticket` / `import_tickets` |
| Endpoint de recherche | `GET /api/tickets/{code}/similaires` (`ext_tickets.py::similar_tickets`) |
| Backfill des tickets existants | `backend/scripts/backfill_embeddings.py` |
| Affichage web | `web-app/src/components/TicketDetailModalBase.tsx` (section « Tickets similaires ») |

## 5. Le flux, étape par étape

1. **À la création d'un ticket** : le backend construit le texte du ticket,
   appelle l'API HuggingFace → obtient un vecteur 384, et le stocke dans
   `dev_tickets.embedding` (best-effort : si ça échoue, le ticket est quand
   même créé).
2. **À l'ouverture d'un ticket** : le front appelle
   `GET /api/tickets/{code}/similaires`.
3. Le backend récupère l'embedding **déjà stocké** du ticket courant (ou le
   recalcule au besoin), puis appelle la fonction SQL
   `match_dev_tickets(query_embedding, k, exclude_id)`.
4. `pgvector` classe tous les tickets par distance cosinus croissante et renvoie
   les `k` plus proches, avec leur `similarity`.
5. Le front affiche « Tickets similaires » avec le **score en %**.

## 6. Mise en service

Étape commune : exécuter **`docs/database/similar_search.sql`** dans Supabase.

Puis **choisir le fournisseur d'embeddings** (`EMBEDDING_PROVIDER` dans `backend/.env`) :

### Option Ollama (local, recommandé — aucune clé, aucun cloud)
1. Installer Ollama (<https://ollama.com>) et le laisser tourner.
2. `ollama pull all-minilm` (modèle 384 dims, cohérent avec le SQL).
3. `backend/.env` :
   ```
   EMBEDDING_PROVIDER=ollama
   EMBEDDING_MODEL=all-minilm
   EMBEDDING_API_URL=http://localhost:11434/api/embeddings
   ```

### Option HuggingFace (routeur d'inférence — l'ancienne URL est décommissionnée)
1. Jeton *Read* (ou fine-grained « Inference ») sur <https://huggingface.co/settings/tokens>.
2. `backend/.env` :
   ```
   EMBEDDING_PROVIDER=hf
   EMBEDDING_API_KEY=hf_xxxxxxxx
   EMBEDDING_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
   EMBEDDING_API_URL=https://router.huggingface.co/hf-inference/models/
   ```

Ensuite, dans les deux cas :
```
cd backend
.venv/Scripts/python.exe -m scripts.backfill_embeddings   # affiche un test API puis vectorise
```
Ouvrir un ticket : la section « Tickets similaires » apparaît.

> **Sans configuration**, tout continue de fonctionner : l'endpoint renvoie une
> liste vide et la section reste masquée (dégradation gracieuse).

## 7. Comment le justifier (mémoire)

- **Représentation vectorielle du texte** (embeddings) par un modèle
  *sentence-transformer* multilingue : état de l'art de la représentation
  sémantique, dérivé de l'architecture *Transformer*.
- **Similarité cosinus** : mesure standard de proximité entre vecteurs, robuste
  à la longueur des textes.
- **Base de données vectorielle** (`pgvector`) + **index ANN** (`ivfflat`) :
  recherche des plus proches voisins efficace, directement en base — pas de
  service tiers, pas de duplication de données.
- **Séparation des responsabilités** : le modèle (et sa clé) restent côté
  serveur ; le client n'envoie qu'un identifiant de ticket.

## 8. Limites et évolutions

- La qualité dépend du **modèle d'embedding** ; on peut en changer (variable
  `EMBEDDING_MODEL`) en adaptant `EMBEDDING_DIM` et la dimension de la colonne.
- L'index `ivfflat` est **approximatif** (compromis vitesse/précision) ; pour
  quelques centaines de tickets, l'impact est négligeable.
- Évolution possible : héberger le modèle **en local** (offline) via `fastembed`
  (ONNX, sans `torch`) ou Ollama, sans changer le reste (seul le service
  `embeddings.py` change).

## 9. Tester

```bash
# 1) après SQL + clé + backfill, avec un jeton d'accès (dev) :
curl -s "http://localhost:8000/api/tickets/DEV-101/similaires?limit=5" \
  -H "Authorization: Bearer <token>"
# -> [{ "code": "...", "titre": "...", "statut": "...", "score": 0.82 }, ...]
```

Sans clé configurée, la réponse est `[]` (comportement attendu).
