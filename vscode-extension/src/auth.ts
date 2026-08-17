import * as vscode from 'vscode';

const TOKEN_KEY = 'canopeeTickets.apiToken';

/**
 * Wraps VS Code's SecretStorage so the personal access token never lives
 * in settings.json or anywhere else that could be synced/committed.
 */
export class AuthStore {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<void>();
  readonly onDidChange = this.onDidChangeEmitter.event;

  constructor(private readonly secrets: vscode.SecretStorage) {
    this.secrets.onDidChange((e) => {
      if (e.key === TOKEN_KEY) {
        this.onDidChangeEmitter.fire();
      }
    });
  }

  async getToken(): Promise<string | undefined> {
    return this.secrets.get(TOKEN_KEY);
  }

  async setToken(token: string): Promise<void> {
    await this.secrets.store(TOKEN_KEY, token);
  }

  async clearToken(): Promise<void> {
    await this.secrets.delete(TOKEN_KEY);
  }
}

export async function promptForToken(): Promise<string | undefined> {
  return vscode.window.showInputBox({
    title: 'CONTEOPRO SAV — Connexion',
    prompt: "Collez votre jeton d'accès personnel (généré depuis la plateforme web, espace Développeur → Paramètres)",
    password: true,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim().length === 0 ? 'Le jeton ne peut pas être vide.' : undefined)
  });
}
