import * as vscode from 'vscode';
import { ApiClient } from '../api/client';
import { AssistantMessage, ResultatTests, TicketAction, TicketDetail } from '../api/types';
import { PanelWebviewMessage, PanelHostMessage } from '../protocol';
import { ThemeName } from '../../media/theme';
import { getWebviewHtml } from '../webviewHtml';
import { SidebarViewProvider } from '../sidebar/sidebarViewProvider';

interface PanelState {
  ticket?: TicketDetail;
  loading: boolean;
  error?: string;
  aiMessages: AssistantMessage[];
  aiBusy: boolean;
  submitting: boolean;
}

// RG19 : deux actions de statut seulement ("analyser", "corriger") — plus de
// saut direct vers "À tester" (submitCorrection s'en charge) ni "Validé"
// (RG20, réservé au technicien depuis le web-app).
const ACTION_LABELS: Record<TicketAction, { title: string; body: (t: TicketDetail) => string }> = {
  analyser: { title: 'Analyse commencée', body: (t) => `${t.id} est maintenant en analyse.` },
  corriger: { title: 'Correction commencée', body: (t) => `${t.id} est maintenant en correction.` },
  info: { title: 'Informations demandées', body: (t) => `Demande envoyée à ${t.signalePar}.` }
};

// L'onglet Assistant IA passe par ApiClient.askAssistant (src/api/client.ts) :
// en mock il répond avec des réponses pré-écrites, et une fois le backend
// branché c'est le SERVEUR qui appelle le vrai modèle (peu importe le
// fournisseur — la clé API n'existe que côté backend, voir
// backend/app/routers/ai_assistant.py). Aucun changement à faire ici pour
// brancher un vrai modèle.

export class TicketPanelManager {
  private panels = new Map<string, vscode.WebviewPanel>();
  private state = new Map<string, PanelState>();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly api: ApiClient,
    private readonly sidebar: SidebarViewProvider
  ) {
    this.sidebar.onDidChangeActiveTicket(() => this.postAll());
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('canopeeTickets.theme')) {
        this.postAll();
      }
    });
  }

  private get theme(): ThemeName {
    return vscode.workspace.getConfiguration('canopeeTickets').get<ThemeName>('theme') ?? 'light';
  }

  openTicket(id: string): void {
    const existing = this.panels.get(id);
    if (existing) {
      existing.reveal(vscode.ViewColumn.Active);
      return;
    }

    const panel = vscode.window.createWebviewPanel('canopeeTicketDetail', id, vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [this.extensionUri]
    });
    panel.webview.html = getWebviewHtml(panel.webview, this.extensionUri, 'panel');
    this.panels.set(id, panel);
    this.state.set(id, {
      loading: true,
      aiMessages: [
        {
          role: 'ai',
          text: 'Bonjour, je peux analyser ce ticket ou répondre à vos questions à partir de son contexte.'
        }
      ],
      aiBusy: false,
      submitting: false
    });

    panel.webview.onDidReceiveMessage((message: PanelWebviewMessage) => this.handleMessage(id, message));
    panel.onDidDispose(() => {
      this.panels.delete(id);
      this.state.delete(id);
    });

    this.loadTicket(id);
  }

  private async loadTicket(id: string): Promise<void> {
    const state = this.state.get(id);
    if (!state) return;
    state.loading = true;
    state.error = undefined;
    this.postState(id);
    try {
      state.ticket = await this.api.getTicket(id);
    } catch (err) {
      state.error = `Impossible de charger le ticket : ${(err as Error).message}`;
    }
    state.loading = false;
    this.postState(id);
  }

  private async handleMessage(id: string, message: PanelWebviewMessage): Promise<void> {
    const state = this.state.get(id);
    if (!state) return;

    switch (message.type) {
      case 'ready':
        this.postState(id);
        break;
      case 'action':
        await this.applyAction(id, message.action);
        break;
      case 'sendAi':
        await this.sendAi(id, message.message);
        break;
      case 'submitCorrection':
        await this.submitCorrection(id, message.payload);
        break;
    }
  }

  private async applyAction(id: string, action: TicketAction): Promise<void> {
    const state = this.state.get(id);
    if (!state) return;
    // "Demander des infos" : on demande d'abord AU DÉVELOPPEUR le motif (ce
    // qu'il veut savoir), transmis au technicien avec la demande.
    let motif: string | undefined;
    if (action === 'info') {
      motif = await vscode.window.showInputBox({
        title: 'Demander des informations complémentaires',
        prompt: 'Quelles informations demandez-vous au technicien ?',
        placeHolder: 'Ex. Pouvez-vous préciser les étapes de reproduction ou joindre une capture ?',
        ignoreFocusOut: true
      });
      if (motif === undefined) return; // annulé
    }
    try {
      state.ticket = await this.api.applyAction(id, action, motif);
      // Le ticket "actif" (suivi git, barre de statut) démarre quand le
      // développeur commence vraiment à corriger, pas dès l'analyse.
      if (action === 'corriger') {
        this.sidebar.setActiveTicket(id);
      }
      const label = ACTION_LABELS[action];
      vscode.window.showInformationMessage(`${label.title} — ${label.body(state.ticket)}`);
      this.sidebar.refresh();
    } catch (err) {
      vscode.window.showErrorMessage(`Action impossible : ${(err as Error).message}`);
    }
    this.postState(id);
  }

  private async sendAi(id: string, message: string): Promise<void> {
    const state = this.state.get(id);
    if (!state || !state.ticket || !message.trim()) return;
    state.aiMessages.push({ role: 'user', text: message });
    state.aiBusy = true;
    this.postState(id);

    // RG27 — fire-and-forget : n'attend pas la réponse et ne bloque jamais
    // l'affichage de la réponse si l'historisation échoue. (Une fois le
    // backend branché, /ai/assistant historise déjà côté serveur — cet
    // appel pourra alors être retiré.)
    this.api.logAiInteraction(id, message, message).catch(() => undefined);
    try {
      // Mock : réponses pré-écrites. Backend branché : vrai modèle IA appelé
      // côté serveur — même ligne de code dans les deux cas.
      const reply = await this.api.askAssistant(id, message);
      state.aiMessages.push({ role: 'ai', text: reply });
    } catch (err) {
      state.aiMessages.push({ role: 'ai', text: `L'assistant est indisponible : ${(err as Error).message}` });
    }
    state.aiBusy = false;
    this.postState(id);
  }

  private async submitCorrection(
    id: string,
    payload: { resume: string; commits: string; fichiers: string; tests: string; resultatTests: ResultatTests; commentaire: string }
  ): Promise<void> {
    const state = this.state.get(id);
    if (!state || !state.ticket) return;
    state.submitting = true;
    this.postState(id);
    try {
      state.ticket = await this.api.submitCorrection(id, { ...payload, branche: state.ticket.branche });
      vscode.window.showInformationMessage(`Correction soumise — ${id} envoyé pour validation.`);
      this.sidebar.refresh();
    } catch (err) {
      vscode.window.showErrorMessage(`Impossible de soumettre la correction : ${(err as Error).message}`);
    }
    state.submitting = false;
    this.postState(id);
  }

  private postState(id: string): void {
    const panel = this.panels.get(id);
    const state = this.state.get(id);
    if (!panel || !state) return;
    const message: PanelHostMessage = {
      type: 'state',
      state: {
        theme: this.theme,
        loading: state.loading,
        error: state.error,
        ticket: state.ticket,
        isActiveTicket: id === this.sidebar.activeTicketId,
        aiMessages: state.aiMessages,
        aiBusy: state.aiBusy,
        submitting: state.submitting
      }
    };
    panel.webview.postMessage(message);
  }

  private postAll(): void {
    for (const id of this.panels.keys()) {
      this.postState(id);
    }
  }
}
