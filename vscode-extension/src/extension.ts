import * as vscode from 'vscode';
import { ApiClient } from './api/client';
import { AuthStore, promptForToken } from './auth';
import { SidebarViewProvider } from './sidebar/sidebarViewProvider';
import { TicketPanelManager } from './ticketPanel/ticketPanelManager';
import { StatusBarController } from './statusBar';

export function activate(context: vscode.ExtensionContext): void {
  const auth = new AuthStore(context.secrets);
  const api = new ApiClient(auth);

  let panelManager: TicketPanelManager;
  const sidebarProvider = new SidebarViewProvider(context.extensionUri, api, auth, (id) => panelManager.openTicket(id));
  panelManager = new TicketPanelManager(context.extensionUri, api, sidebarProvider);

  const statusBar = new StatusBarController(sidebarProvider);

  context.subscriptions.push(
    statusBar,
    vscode.window.registerWebviewViewProvider(SidebarViewProvider.viewType, sidebarProvider),

    vscode.commands.registerCommand('canopeeTickets.connect', async () => {
      const token = await promptForToken();
      if (token) {
        await auth.setToken(token);
      }
    }),
    vscode.commands.registerCommand('canopeeTickets.disconnect', async () => {
      await auth.clearToken();
    }),
    vscode.commands.registerCommand('canopeeTickets.refresh', () => sidebarProvider.refresh()),
    vscode.commands.registerCommand('canopeeTickets.openSettings', () => {
      vscode.commands.executeCommand('workbench.action.openSettings', 'canopeeTickets');
    }),
    vscode.commands.registerCommand('canopeeTickets.openTicket', async () => {
      const tickets = sidebarProvider.getTicketsSnapshot();
      const picked = await vscode.window.showQuickPick(
        tickets.map((t) => ({ label: t.id, description: t.titre, id: t.id })),
        { title: 'Ouvrir un ticket CONTEOPRO SAV' }
      );
      if (picked) {
        panelManager.openTicket(picked.id);
      }
    }),

    sidebarProvider.onDidReceiveNewTickets((newTickets) => {
      const notify = vscode.workspace.getConfiguration('canopeeTickets').get<boolean>('notifyNewTickets') ?? true;
      if (!notify) return;
      for (const ticket of newTickets) {
        vscode.window
          .showInformationMessage(`Nouveau ticket assigné — ${ticket.id} · ${ticket.titre}`, 'Ouvrir')
          .then((choice) => {
            if (choice === 'Ouvrir') {
              panelManager.openTicket(ticket.id);
            }
          });
      }
    })
  );
}

export function deactivate(): void {}
