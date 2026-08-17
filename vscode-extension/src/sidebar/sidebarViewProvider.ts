import * as vscode from 'vscode';
import { ApiClient } from '../api/client';
import { AuthStore, promptForToken } from '../auth';
import { ApiError, ConnectionState, Ticket, User } from '../api/types';
import { SidebarWebviewMessage, SidebarHostMessage } from '../protocol';
import { ThemeName } from '../../media/theme';
import { gitAssocierCommit, gitCreateBranch, gitVoirDiff } from '../gitIntegration';
import { getWebviewHtml } from '../webviewHtml';

function apiErrorToConnectionState(kind: ApiError['kind']): ConnectionState {
  switch (kind) {
    case 'network':
      return 'network-error';
    case 'session-expired':
      return 'session-expired';
    case 'unauthenticated':
      return 'unauthenticated';
    case 'server-down':
      return 'server-down';
    case 'unknown':
      return 'network-error';
  }
}

export class SidebarViewProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'canopeeTickets.sidebar';

  private view?: vscode.WebviewView;
  private tickets: Ticket[] = [];
  private user?: User;
  private connectionState: ConnectionState = 'loading';
  private lastSyncAt?: Date;
  private syncTimer?: ReturnType<typeof setInterval>;

  private readonly onDidChangeActiveTicketEmitter = new vscode.EventEmitter<string | undefined>();
  readonly onDidChangeActiveTicket = this.onDidChangeActiveTicketEmitter.event;

  private readonly onDidReceiveNewTicketsEmitter = new vscode.EventEmitter<Ticket[]>();
  readonly onDidReceiveNewTickets = this.onDidReceiveNewTicketsEmitter.event;

  private _activeTicketId?: string;
  private _activeTicketStartedAt?: Date;

  get activeTicketId(): string | undefined {
    return this._activeTicketId;
  }

  /** Called when a panel action marks a ticket as "commencé" — the ticket being actively worked on. */
  setActiveTicket(id: string | undefined): void {
    this._activeTicketId = id;
    this._activeTicketStartedAt = id ? new Date() : undefined;
    this.onDidChangeActiveTicketEmitter.fire(id);
    this.postState();
  }

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly api: ApiClient,
    private readonly auth: AuthStore,
    private readonly onOpenTicket: (id: string) => void
  ) {
    this.auth.onDidChange(() => this.refresh());
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('canopeeTickets')) {
        this.postState();
        this.restartSyncTimer();
      }
    });
  }

  private get theme(): ThemeName {
    return vscode.workspace.getConfiguration('canopeeTickets').get<ThemeName>('theme') ?? 'light';
  }

  private async setTheme(theme: ThemeName): Promise<void> {
    await vscode.workspace.getConfiguration('canopeeTickets').update('theme', theme, vscode.ConfigurationTarget.Global);
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = { enableScripts: true, localResourceRoots: [this.extensionUri] };
    webviewView.webview.html = getWebviewHtml(webviewView.webview, this.extensionUri, 'sidebar');

    webviewView.webview.onDidReceiveMessage((message: SidebarWebviewMessage) => this.handleMessage(message));
    webviewView.onDidDispose(() => {
      this.view = undefined;
      if (this.syncTimer) {
        clearInterval(this.syncTimer);
      }
    });

    this.refresh();
    this.restartSyncTimer();
  }

  private restartSyncTimer(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = undefined;
    }
    const config = vscode.workspace.getConfiguration('canopeeTickets');
    if (!config.get<boolean>('autoSync')) {
      return;
    }
    const minutes = Number(config.get<string>('syncInterval') ?? '5');
    this.syncTimer = setInterval(() => this.refresh({ background: true }), minutes * 60 * 1000);
  }

  private async handleMessage(message: SidebarWebviewMessage): Promise<void> {
    switch (message.type) {
      case 'ready':
        this.postState();
        break;
      case 'refresh':
        this.refresh();
        break;
      case 'toggleTheme':
        await this.setTheme(this.theme === 'dark' ? 'light' : 'dark');
        this.postState();
        break;
      case 'openTicket':
        this.onOpenTicket(message.id);
        break;
      case 'connect':
        await this.connect();
        break;
      case 'disconnect':
        await this.auth.clearToken();
        this.tickets = [];
        this.connectionState = 'unauthenticated';
        this.postState();
        break;
      case 'retry':
        this.refresh();
        break;
      case 'gitCreateBranch':
        await this.withTicket(message.id, (t) => gitCreateBranch(t));
        break;
      case 'gitAssocierCommit':
        await this.withTicket(message.id, (t) => gitAssocierCommit(t, this.api));
        break;
      case 'gitVoirDiff':
        await this.withTicket(message.id, (t) => gitVoirDiff(t));
        break;
      case 'updateSetting': {
        const config = vscode.workspace.getConfiguration('canopeeTickets');
        await config.update(message.key, message.value, vscode.ConfigurationTarget.Global);
        break;
      }
    }
  }

  private async withTicket(id: string, fn: (ticket: Ticket) => Promise<void>): Promise<void> {
    const ticket = this.tickets.find((t) => t.id === id);
    if (ticket) {
      await fn(ticket);
    }
  }

  private async connect(): Promise<void> {
    const token = await promptForToken();
    if (!token) {
      return;
    }
    await this.auth.setToken(token);
    await this.refresh();
  }

  async refresh(opts: { background?: boolean } = {}): Promise<Ticket[]> {
    const token = await this.auth.getToken();
    if (!token) {
      this.connectionState = 'unauthenticated';
      this.postState();
      return [];
    }

    const previousIds = new Set(this.tickets.map((t) => t.id));
    const hadPreviousSync = !!this.lastSyncAt;
    this.connectionState = opts.background ? 'syncing' : 'loading';
    this.postState();

    let newTickets: Ticket[] = [];
    try {
      const [user, tickets] = await Promise.all([this.api.me(), this.api.listTickets()]);
      this.user = user;
      this.tickets = tickets;
      this.lastSyncAt = new Date();
      this.connectionState = tickets.length === 0 ? 'empty' : 'ready';
      if (hadPreviousSync) {
        newTickets = tickets.filter((t) => !previousIds.has(t.id));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        this.connectionState = apiErrorToConnectionState(err.kind);
        if (err.kind === 'session-expired' || err.kind === 'unauthenticated') {
          await this.auth.clearToken();
        }
      } else {
        this.connectionState = 'network-error';
      }
    }
    this.postState();
    if (newTickets.length > 0) {
      this.onDidReceiveNewTicketsEmitter.fire(newTickets);
    }
    return newTickets;
  }

  getTicket(id: string): Ticket | undefined {
    return this.tickets.find((t) => t.id === id);
  }

  getTicketsSnapshot(): Ticket[] {
    return [...this.tickets];
  }

  lastSyncLabel(): string {
    if (this.connectionState === 'syncing') return 'Synchronisation...';
    if (!this.lastSyncAt) return 'Non synchronisé';
    const seconds = Math.round((Date.now() - this.lastSyncAt.getTime()) / 1000);
    if (seconds < 10) return "Synchronisé à l'instant";
    if (seconds < 60) return `Synchronisé il y a ${seconds}s`;
    const minutes = Math.round(seconds / 60);
    return `Synchronisé il y a ${minutes} min`;
  }

  private activeTicketElapsed(): string | undefined {
    if (!this._activeTicketStartedAt) return undefined;
    const minutes = Math.floor((Date.now() - this._activeTicketStartedAt.getTime()) / 60000);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}h ${m}min` : `${m}min`;
  }

  postState(): void {
    if (!this.view) return;
    const config = vscode.workspace.getConfiguration('canopeeTickets');
    const message: SidebarHostMessage = {
      type: 'state',
      state: {
        theme: this.theme,
        connectionState: this.connectionState,
        user: this.user,
        tickets: this.tickets,
        activeTicketId: this._activeTicketId,
        activeTicketElapsed: this.activeTicketElapsed(),
        syncLabel: this.lastSyncLabel(),
        platformUrl: config.get<string>('platformUrl') ?? '',
        notifyNewTickets: config.get<boolean>('notifyNewTickets') ?? true,
        autoSync: config.get<boolean>('autoSync') ?? true,
        syncInterval: config.get<string>('syncInterval') ?? '5'
      }
    };
    this.view.webview.postMessage(message);
  }
}
