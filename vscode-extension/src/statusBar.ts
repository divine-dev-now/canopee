import * as vscode from 'vscode';
import { SidebarViewProvider } from './sidebar/sidebarViewProvider';

/** Mirrors the mockup's status bar: active ticket + branch on the left, sync state on the right. */
export class StatusBarController implements vscode.Disposable {
  private readonly ticketItem: vscode.StatusBarItem;
  private readonly syncItem: vscode.StatusBarItem;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly tickTimer: ReturnType<typeof setInterval>;

  constructor(private readonly sidebar: SidebarViewProvider) {
    this.ticketItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.ticketItem.command = 'canopeeTickets.sidebar.focus';
    this.syncItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.syncItem.command = 'canopeeTickets.refresh';

    this.disposables.push(
      this.sidebar.onDidChangeActiveTicket(() => this.update()),
      vscode.Disposable.from(this.ticketItem, this.syncItem)
    );

    this.update();
    this.ticketItem.show();
    this.syncItem.show();

    this.tickTimer = setInterval(() => this.update(), 30_000);
  }

  update(): void {
    const id = this.sidebar.activeTicketId;
    const ticket = id ? this.sidebar.getTicket(id) : undefined;
    if (ticket) {
      this.ticketItem.text = `$(git-branch) ${ticket.branche}  $(ticket) ${ticket.id} actif`;
      this.ticketItem.tooltip = ticket.titre;
    } else {
      this.ticketItem.text = '$(ticket) Aucun ticket actif';
      this.ticketItem.tooltip = 'CONTEOPRO SAV';
    }
    this.syncItem.text = `$(sync) ${this.sidebar.lastSyncLabel()}`;
    this.syncItem.tooltip = 'Actualiser les tickets CONTEOPRO SAV';
  }

  dispose(): void {
    clearInterval(this.tickTimer);
    this.disposables.forEach((d) => d.dispose());
  }
}
