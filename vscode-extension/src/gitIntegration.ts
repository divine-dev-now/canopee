import * as vscode from 'vscode';
import type { API as GitAPI, GitExtension, Repository } from './git/git';
import { ApiClient } from './api/client';
import { Ticket } from './api/types';

async function getGitApi(): Promise<GitAPI | undefined> {
  const ext = vscode.extensions.getExtension<GitExtension>('vscode.git');
  if (!ext) {
    return undefined;
  }
  const exports = ext.isActive ? ext.exports : await ext.activate();
  if (!exports.enabled) {
    return undefined;
  }
  return exports.getAPI(1);
}

function pickRepository(git: GitAPI): Repository | undefined {
  if (git.repositories.length === 0) {
    return undefined;
  }
  if (git.repositories.length === 1) {
    return git.repositories[0];
  }
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder) {
    const match = git.repositories.find((r) => r.rootUri.fsPath === folder.uri.fsPath);
    if (match) {
      return match;
    }
  }
  return git.repositories[0];
}

async function requireRepository(): Promise<Repository | undefined> {
  const git = await getGitApi();
  if (!git) {
    vscode.window.showErrorMessage("L'extension Git intégrée de VS Code n'est pas disponible.");
    return undefined;
  }
  const repo = pickRepository(git);
  if (!repo) {
    vscode.window.showErrorMessage('Aucun dépôt Git ouvert dans cet espace de travail.');
    return undefined;
  }
  return repo;
}

/** Crée (ou bascule sur) la branche de correction associée au ticket. */
export async function gitCreateBranch(ticket: Pick<Ticket, 'id' | 'branche'>): Promise<void> {
  const repo = await requireRepository();
  if (!repo) {
    return;
  }
  try {
    await repo.getBranch(ticket.branche);
    const checkout = await vscode.window.showInformationMessage(
      `La branche "${ticket.branche}" existe déjà. Basculer dessus ?`,
      'Basculer',
      'Annuler'
    );
    if (checkout === 'Basculer') {
      await repo.checkout(ticket.branche);
      vscode.window.showInformationMessage(`Basculé sur ${ticket.branche}.`);
    }
    return;
  } catch {
    // La branche n'existe pas encore : on la crée.
  }
  try {
    await repo.createBranch(ticket.branche, true);
    vscode.window.showInformationMessage(`Branche "${ticket.branche}" créée et active pour ${ticket.id}.`);
  } catch (err) {
    vscode.window.showErrorMessage(`Impossible de créer la branche : ${(err as Error).message}`);
  }
}

/** Propose les commits récents et enregistre le lien ticket ↔ commit côté plateforme. */
export async function gitAssocierCommit(ticket: Pick<Ticket, 'id'>, api: ApiClient): Promise<void> {
  const repo = await requireRepository();
  if (!repo) {
    return;
  }
  const commits = await repo.log({ maxEntries: 30 });
  if (commits.length === 0) {
    vscode.window.showInformationMessage('Aucun commit trouvé dans ce dépôt.');
    return;
  }
  const picked = await vscode.window.showQuickPick(
    commits.map((c) => ({
      label: c.hash.slice(0, 7),
      description: c.message.split('\n')[0],
      commit: c
    })),
    { title: `Associer un commit à ${ticket.id}`, placeHolder: 'Sélectionnez un commit récent' }
  );
  if (!picked) {
    return;
  }
  try {
    await api.linkGit(ticket.id, { commits: [picked.commit.hash] });
    vscode.window.showInformationMessage(`Commit ${picked.label} associé à ${ticket.id}.`);
  } catch (err) {
    vscode.window.showErrorMessage(`Impossible d'associer le commit : ${(err as Error).message}`);
  }
}

/** Ouvre les diffs des fichiers modifiés entre la branche par défaut et la branche du ticket. */
export async function gitVoirDiff(ticket: Pick<Ticket, 'id' | 'branche'>): Promise<void> {
  const git = await getGitApi();
  const repo = await requireRepository();
  if (!git || !repo) {
    return;
  }
  const base = (await pickBaseBranch(repo)) ?? 'HEAD';
  try {
    const changes = await repo.diffBetween(base, ticket.branche);
    if (changes.length === 0) {
      vscode.window.showInformationMessage(`Aucune différence entre ${base} et ${ticket.branche}.`);
      return;
    }
    for (const change of changes) {
      const left = git.toGitUri(change.uri, base);
      const right = git.toGitUri(change.uri, ticket.branche);
      const fileName = change.uri.path.split('/').pop();
      await vscode.commands.executeCommand(
        'vscode.diff',
        left,
        right,
        `${fileName} (${base} ↔ ${ticket.branche})`
      );
    }
  } catch (err) {
    vscode.window.showErrorMessage(`Impossible d'afficher le diff : ${(err as Error).message}`);
  }
}

async function pickBaseBranch(repo: Repository): Promise<string | undefined> {
  const head = repo.state.HEAD;
  if (head?.upstream) {
    return `${head.upstream.remote}/${head.upstream.name}`;
  }
  for (const candidate of ['main', 'master']) {
    try {
      await repo.getBranch(candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  return undefined;
}
