# API Canopée Tickets — contrat REST

Ce document décrit le contrat REST attendu par l'extension VS Code **Canopée
Tickets** pour la ressource **ticket de retour développeur** (RG16-21, voir
`docs/REGLES_GESTION.md`). Un backend de référence existe désormais dans
`backend/` (FastAPI) et implémente ce contrat exactement —
`backend/app/routers/ext_tickets.py`.

**Ressource fusionnée avec le web-app.** Cette même ressource est aussi
consommée par `web-app/src/api/tickets.ts` (le technicien crée/valide, le
manager consulte) — voir `backend/README.md` pour le détail du partage. Le
contrat ci-dessous reste la référence côté extension.

**État actuel : mock.** `src/api/client.ts` répond avec les données de test
de `src/api/mockData.ts` (mêmes tickets que le prototype de design) au lieu
d'appeler un vrai serveur. Chaque méthode garde l'implémentation réelle
(fetch + gestion des erreurs) juste au-dessus, en commentaire, prête à être
réactivée dès qu'un backend conforme à ce contrat existe.

## Conventions générales

- **Base URL** : configurable via le paramètre `canopeeTickets.platformUrl`
  (défaut `https://app.canopee.sn`). Tous les chemins ci-dessous sont
  relatifs à `<baseUrl>/api/v1`.
- **Authentification** : jeton d'accès personnel, envoyé sur chaque requête
  via `Authorization: Bearer <token>`. Le jeton est généré côté plateforme
  web (`POST /api/auth/extension-token`, bouton "Générer un jeton" dans
  l'espace Développeur → Paramètres — voir `backend/app/routers/web_auth.py`),
  valable 1 an, et collé dans VS Code via la commande
  `Canopée Tickets: Se connecter`.
- **Format** : JSON (`Content-Type: application/json`) dans les deux sens.
- **Codes d'erreur significatifs pour l'extension** :
  - `401 Unauthorized` avec `{ "error": "invalid_token" }` → jeton absent ou
    invalide → état "Non authentifié".
  - `401 Unauthorized` avec `{ "error": "session_expired" }` → jeton expiré
    → état "Session expirée".
  - `503 Service Unavailable` → état "Serveur indisponible".
  - Échec réseau (timeout, DNS, connexion refusée) → état "Erreur réseau".
- Tous les horodatages sont des chaînes ISO 8601 UTC.

## Modèles

### `User`
```jsonc
{ "id": "u_142", "nom": "Sékou Traoré", "initiales": "ST", "role": "developpeur" }
```

### `Ticket` (résumé, utilisé dans les listes)
```jsonc
{
  "id": "DEV-042",
  "titre": "Erreur lors de l'authentification",
  "priorite": "Haute",       // "Haute" | "Moyenne" | "Basse"
  "statut": "En analyse",    // "Signalé" | "En analyse" | "En correction" | "À tester" | "Validé" (RG17)
  "projet": "Application Client",
  "dateCreation": "2026-07-10T09:14:00Z",
  "branche": "fix/dev-042-authentication-error",
  "signalePar": "Amadou Diallo",   // technicien à l'origine du ticket (RG16)
  "signaleParId": "t1",
  "assigneA": "Sékou Traoré",       // développeur assigné (RG3 : seul lui peut le traiter)
  "assigneAId": "d1"
}
```

### `TicketDetail` (extension du résumé)
```jsonc
{
  ...Ticket,
  "environnement": "Production — iOS 17, App v2.4.1",
  "description": "Les utilisateurs signalent une déconnexion inattendue...",
  "resultatAttendu": "L'utilisateur est authentifié et redirigé...",
  "resultatObtenu": "Une erreur 401 est renvoyée même avec un code OTP valide...",
  "etapesReproduction": ["Ouvrir l'application...", "Recevoir et saisir le code OTP...", "Valider le formulaire..."],
  "piecesJointes": [{ "nom": "capture-erreur-401.png", "url": "https://..." }],
  "assistanceTicketId": null,       // RG21 — rattachement optionnel à un ticket d'assistance d'origine
  "historique": [
    { "utilisateur": "Amadou Diallo", "action": "a créé le ticket", "date": "2026-07-10T09:14:00Z" },
    { "utilisateur": "Sékou Traoré", "action": "a commencé l'analyse", "date": "2026-07-10T11:02:00Z" }
  ]
}
```

### `AssistantMessage`
```jsonc
{ "role": "user", "text": "Analyse ce ticket et propose une stratégie de correction." }
```

## Endpoints

### `GET /me`
Retourne l'utilisateur authentifié (`User`). Utilisé pour valider le jeton
lors de la connexion et peupler l'en-tête de la sidebar.

### `GET /tickets`
Liste les tickets assignés à l'utilisateur courant.

Paramètres de requête optionnels : `statut`, `priorite`, `q` (recherche
texte sur id/titre), `since` (ISO 8601 — ne renvoie que les tickets créés ou
modifiés après cette date, utilisé pour la synchronisation périodique).

Réponse : `Ticket[]`.

### `GET /tickets/:id`
Détail complet d'un ticket. Réponse : `TicketDetail`.

### `POST /tickets/:id/actions`
Applique une action de workflow sur le ticket — réservée au développeur
assigné (RG3), une seule étape à la fois (RG19) :
```jsonc
// requête
{ "action": "analyser" }   // "analyser" (Signalé -> En analyse) | "corriger" (En analyse -> En correction) | "info" (pas de changement de statut)
```
Réponse : `TicketDetail` mis à jour, ou `409` si le statut courant ne
correspond pas à l'action (ex. "corriger" alors que le ticket n'est pas "En
analyse"). Le backend est responsable d'ajouter l'entrée d'historique
correspondante.

Le passage à `"À tester"` se fait uniquement via `POST /tickets/:id/corrections`
ci-dessous ; le passage de `"À tester"` à `"Validé"` (ou son renvoi en
`"En correction"`) est réservé au technicien via `PATCH /tickets/:id/validation`
depuis le web-app (RG20) — cette dernière route n'est jamais appelée par
l'extension.

### `POST /tickets/:id/comments`
Ajoute un commentaire à l'historique du ticket.
```jsonc
// requête
{ "texte": "J'ai reproduit le bug en local." }
```
Réponse : l'entrée d'historique créée.

### `POST /tickets/:id/git-link`
Associe des informations Git au ticket (branche créée, commits liés).
```jsonc
// requête
{ "branche": "fix/dev-042-authentication-error", "commits": ["a3f21c", "9be04d"] }
```
Réponse : `204 No Content`.

### `POST /tickets/:id/corrections`
Soumet une correction pour validation.
```jsonc
// requête
{
  "resume": "Correction de l'expiration prématurée du token OTP",
  "branche": "fix/dev-042-authentication-error",
  "commits": "a3f21c, 9be04d",
  "fichiers": "auth.service.ts, login.controller.ts",
  "tests": "Tests unitaires, test manuel",
  "resultatTests": "Réussi",           // "Réussi" | "Échoué" | "Partiel"
  "commentaire": "Prêt pour revue."
}
```
Réponse : `TicketDetail` mis à jour, toujours avec `statut: "À tester"`
(RG19 — seule façon d'atteindre cet état).

### Assistant IA

L'onglet **Assistant IA** passe par un endpoint unique — c'est le backend
qui appelle le modèle IA (peu importe le fournisseur : OpenAI, Claude,
Mistral, Ollama local... configuré via `AI_API_KEY`/`AI_BASE_URL`/`AI_MODEL`
dans `backend/.env`). Tant qu'aucune clé n'est configurée, le backend (et le
mock local de l'extension) répondent avec des réponses simulées — RG24-26
fonctionnent donc en mode dégradé sans configuration.

### `POST /ai/assistant`
```jsonc
// requête
{ "ticketId": "DEV-042", "message": "Proposer une stratégie" }
// réponse
{ "reply": "Stratégie suggérée : ..." }
```
Réservé aux développeurs (RG22), `404` si le ticket n'existe pas (RG23).
Le backend historise automatiquement chaque appel (RG27).

L'historisation reste aussi disponible séparément (utile tant que le mock
local répond sans passer par le serveur) :

### `POST /ai-interactions`
```jsonc
// requête
{ "ticketId": "DEV-042", "queryType": "Analyser le ticket", "message": "Analyser le ticket" }
```
Réponse : l'entrée créée. Appelé en tâche de fond (fire-and-forget) après
chaque message envoyé à l'assistant — ne doit jamais bloquer ni faire
échouer l'affichage de la réponse simulée. Consultable ensuite par le
manager via `GET /ai-interactions` côté web-app (pas d'équivalent extension).

## Synchronisation

L'extension interroge périodiquement `GET /tickets?since=<dernier
timestamp connu>` selon l'intervalle défini dans les paramètres
(`canopeeTickets.syncInterval`, 1/5/15 minutes). Tout ticket nouvellement
assigné déclenche une notification native VS Code si
`canopeeTickets.notifyNewTickets` est activé.
