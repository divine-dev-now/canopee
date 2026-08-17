# Auto-évaluation du projet CONTEOPRO SAV

_État au 15 août 2026. Ce document évalue honnêtement **où en est le projet**
(taux de réalisation fonctionnelle) et **à quel point il est prêt pour une mise
en production** (solidité). Il distingue volontairement les deux : un produit peut
être « fini fonctionnellement » sans être « prêt pour la prod »._

---

## 1. Synthèse (les deux chiffres)

| Axe | Note | Lecture |
|---|---:|---|
| **Réalisation fonctionnelle** | **~85 %** | Le cœur métier (missions, rapports, tickets, évaluations, permissions, notifications) est développé et cohérent bout-en-bout. |
| **Solidité / prêt pour la production** | **~60 %** | Bonne architecture et sécurité de conception, mais il manque les garde-fous d'exploitation : CI, migrations appliquées et vérifiées, monitoring, tests plus larges, extension à brancher. |

> En clair : **le produit fait ce qu'on attend de lui**, mais avant une mise en
> production « sérieuse » (clients réels, données réelles), il reste un **palier
> d'industrialisation** à franchir — surtout côté exploitation, pas côté
> fonctionnalités.

---

## 2. Réalisation fonctionnelle — le détail

**Périmètre couvert** (18 routers backend, 26 pages web) :

| Domaine | État | Remarques |
|---|:--:|---|
| Authentification (rôles manager / technicien / developpeur) | ✅ | JWT réel + mode mock de démo. |
| Permissions granulaires | ✅ | `role_permissions` / `effective_permissions` / `require_permission`, surfacées dans l'UI. |
| Missions (CRUD, statuts, dates, démarrage/arrêt anticipé + motif) | ✅ | Règles de gestion appliquées (dates cohérentes, édition si Planifié…). |
| Rapports de mission (rédaction, images, PDF branché, multi-intervenants) | ✅ | PDF reportlab au design CONTEOPRO SAV. |
| Évaluation client + gate de validation du rapport | ✅ | Page publique d'évaluation refondue. |
| Tickets de retour dev (création technicien, validation manager, import .docx) | ✅ | Champs alignés extension/technicien. |
| Recherche de tickets similaires (pgvector + embeddings) | 🟡 | Codée et documentée ; **nécessite le SQL + Ollama/HF** pour être active (dégradation gracieuse sinon). |
| Notifications (temps réel léger, toasts, cap) | ✅ | |
| Tableaux de bord (satisfaction, tuiles honnêtes) | ✅ | Faux graphiques supprimés. |
| Documentation client, clients, paramètres | ✅ | |
| **Extension VS Code** | 🟠 | UI alignée et renommée, **mais l'ApiClient est encore en MOCK** — pas branché au vrai backend. |

**Ce qui reste, fonctionnellement (~15 %)** :
- Brancher l'extension VS Code au backend réel (aujourd'hui `mockData.ts`).
- Activer réellement la recherche sémantique en prod (SQL + fournisseur d'embeddings).
- Finitions/écrans secondaires au fil des retours d'usage.

---

## 3. Solidité pour la production — le détail

C'est ici que se situe l'écart. Points **forts** et **manques**, sans complaisance.

### ✅ Points forts (déjà solides)
- **Architecture de sécurité saine** : le frontend ne parle **jamais** à Supabase
  directement ; tout passe par le backend. La clé `service_role` reste côté
  serveur. RLS en *deny-all*. C'est le bon modèle.
- **Séparation des responsabilités** claire (routers / services / store / schémas).
- **Dégradation gracieuse** : le code fonctionne même si une migration SQL n'est
  pas encore appliquée (fallbacks, best-effort) → pas de crash dur.
- **Documentation** présente : règles de gestion, recherche similaires, schéma BDD,
  fichiers SQL versionnés, `.env.example` des deux côtés.
- **Tests** désormais en place (unitaires + intégration, mode mock isolé).

### 🟠 Manques bloquants ou importants pour la prod
1. **Pas de CI/CD** (`.github/workflows` absent) : les tests ne tournent pas
   automatiquement, pas de build/déploiement reproductible. → **à ajouter**.
2. **Migrations SQL appliquées manuellement** : plusieurs fonctionnalités
   dépendent de fichiers `docs/database/*.sql` que l'on exécute à la main dans
   Supabase. En prod il faut un **processus de migration versionné et vérifié**
   (sinon « ça marche chez moi » mais colonnes/RPC absentes en prod).
3. **Extension encore en mock** : à brancher avant toute distribution.
4. **Observabilité absente** : pas de logs structurés, pas de suivi d'erreurs
   (type Sentry), pas de métriques. En prod, on est aveugle en cas d'incident.
5. **Couverture de tests partielle** : bon socle backend, mais **aucun test
   frontend** et les parcours réels contre Supabase ne sont pas testés en CI.
6. **Exploitation** : à cadrer avant prod — sauvegardes/restauration Supabase,
   rotation des secrets, limitation de débit (rate limiting), politique de
   rétention, RGPD/consentement sur la page publique d'évaluation.

### 🟡 À surveiller
- Cycle de vie des JWT (expiration/rafraîchissement) à valider en conditions réelles.
- Le service d'embeddings dépend d'Ollama (local) ou HF (réseau) → prévoir la
  disponibilité de ce composant en prod, ou l'assumer comme optionnel.

---

## 4. Feuille de route « prêt pour la prod » (par priorité)

1. **Appliquer et vérifier toutes les migrations** sur l'environnement cible
   (script d'application + contrôle que colonnes/RPC existent).
2. **Mettre en place une CI** qui lance `pytest` (déjà prêt) à chaque push, plus
   le build du frontend.
3. **Brancher l'extension** VS Code au backend réel (retirer le mock).
4. **Ajouter l'observabilité** : logs structurés + suivi d'erreurs + healthcheck.
5. **Élargir les tests** : quelques tests frontend (parcours critiques) + un jeu
   de tests d'intégration optionnels contre une base Supabase de staging.
6. **Durcir l'exploitation** : sauvegardes, secrets, rate limiting, rétention.

Une fois les points **1 à 4** faits, la solidité passerait raisonnablement de
**~60 %** à **~80–85 %**, niveau « mise en production maîtrisée ».

---

## 5. Verdict

- **Réalisation : ~85 %** — le produit est fonctionnellement abouti et cohérent.
- **Base solide pour la prod : ~60 %** — l'architecture et la sécurité sont bien
  posées ; ce qui manque est **de l'industrialisation** (CI, migrations
  vérifiées, monitoring, extension branchée), pas de la fonctionnalité.

C'est un projet en **fin de phase de développement**, à l'entrée de la **phase de
mise en production**. Rien de bloquant sur le fond ; le travail restant est
essentiellement du « rendre exploitable et vérifiable en continu ».
