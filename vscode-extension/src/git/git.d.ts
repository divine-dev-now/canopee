// Minimal subset of the typings published by the built-in "vscode.git"
// extension (microsoft/vscode extensions/git/src/api/git.d.ts), trimmed to
// only what Canopée Tickets needs. Kept local so this project doesn't need
// a runtime dependency on the git extension, only its exported API object.
import { Uri, Event, Disposable } from 'vscode';

export interface Commit {
  hash: string;
  message: string;
  authorDate?: Date;
  authorName?: string;
}

export interface Branch {
  name?: string;
  upstream?: { name: string; remote: string };
}

export interface RepositoryState {
  HEAD: Branch | undefined;
  readonly onDidChange: Event<void>;
}

export interface Change {
  uri: Uri;
  originalUri: Uri;
  renameUri: Uri | undefined;
}

export interface LogOptions {
  maxEntries?: number;
}

export interface Repository {
  readonly rootUri: Uri;
  readonly state: RepositoryState;
  createBranch(name: string, checkout: boolean, ref?: string): Promise<void>;
  getBranch(name: string): Promise<Branch>;
  checkout(treeish: string): Promise<void>;
  log(options?: LogOptions): Promise<Commit[]>;
  diffBetween(ref1: string, ref2: string): Promise<Change[]>;
}

export interface API {
  readonly repositories: Repository[];
  readonly onDidOpenRepository: Event<Repository>;
  toGitUri(uri: Uri, ref: string): Uri;
}

export interface GitExtension {
  readonly enabled: boolean;
  getAPI(version: 1): API;
}
