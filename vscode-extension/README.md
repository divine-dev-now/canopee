# Canopée Tickets — extension VS Code

Extension VS Code pour les développeurs de la plateforme Canopée : liste des
tickets assignés, détail avec actions de workflow, assistant IA (simulé),
soumission de correction, et intégration Git réelle (création de branche,
association de commit, visualisation de diff).

Implémentation du design `project/VSCode Extension.dc.html` du dossier de
handoff Claude Design (voir `../chats/chat1.md` pour le contexte de
conception).

## Choix d'implémentation

- **Thème** : palette personnalisée (vert forêt `#1F513A` / vert tendre
  `#A8D5BA`) avec bascule clair/sombre indépendante du thème VS Code réel,
  reproduite à l'identique du prototype plutôt que de s'appuyer sur les
  variables de thème natives de VS Code.
- **Données** : aucun backend n'existe encore dans ce dépôt, donc
  `src/api/client.ts` répond avec des données de test en mémoire
  (`src/api/mockData.ts` — les mêmes tickets que le prototype de design,
  dont `DEV-042`) plutôt que d'appeler un vrai serveur. Le contrat REST
  visé est documenté dans [`API.md`](./API.md) ; chaque méthode de
  `client.ts` garde son implémentation `fetch()` réelle juste au-dessus,
  en commentaire, prête à remplacer le mock une fois une vraie plateforme
  Canopée branchée via `canopeeTickets.platformUrl`.
- **Authentification** : jeton d'accès personnel saisi via
  `Canopée Tickets: Se connecter`, stocké dans le SecretStorage de VS Code
  (jamais dans les settings).
- **Git** : intégration réelle via l'API exposée par l'extension Git
  intégrée de VS Code (`vscode.git`) — création/bascule de branche,
  association de commit (choisi parmi l'historique local), diff réel entre
  la branche par défaut et la branche du ticket.
- **Assistant IA** : volontairement simulé (réponses pré-écrites à partir
  des données réelles du ticket), aucune intégration à un modèle n'a été
  demandée pour cette passe.

## Développement

```bash
npm install
npm run watch     # esbuild en mode watch (extension + webviews)
```

Puis `F5` dans VS Code (répertoire `vscode-extension/` ouvert comme
dossier racine) pour lancer une fenêtre "Extension Development Host".

- `npm run build` — build de production (esbuild, minifié)
- `npm run typecheck` — `tsc --noEmit`
- `npm run package` — génère un `.vsix` via `vsce` (nécessite
  `npm i -g @vscode/vsce` ou `npx vsce`)

## Structure

```
src/               logique de l'extension (Node, extension host)
  api/             client REST + types
  git/             typings minimaux de l'API vscode.git
  sidebar/         WebviewViewProvider de la barre latérale
  ticketPanel/     gestion des panneaux de détail de ticket
  extension.ts     activation, commandes
media/             code des webviews (navigateur), compilé par esbuild
  sidebar.ts/css   UI de la barre latérale
  panel.ts/css     UI du panneau de détail (onglets détail / IA / soumission)
  theme.ts         palette + variables CSS partagées
  icons.ts         icônes SVG inline (sous-ensemble de Lucide, hors-ligne)
  dom.ts           utilitaires de rendu (préservation du focus au re-render)
resources/         icône de la barre d'activité
API.md             contrat REST attendu par l'extension
```

## Paramètres

| Paramètre | Description | Défaut |
|---|---|---|
| `canopeeTickets.platformUrl` | URL de base de la plateforme (API sous `/api/v1`) | `https://app.canopee.sn` |
| `canopeeTickets.notifyNewTickets` | Notifier les nouveaux tickets assignés | `true` |
| `canopeeTickets.autoSync` | Synchronisation périodique automatique | `true` |
| `canopeeTickets.syncInterval` | Intervalle de synchronisation (minutes) | `5` |
| `canopeeTickets.theme` | Thème de l'interface (`light` / `dark`) | `light` |
