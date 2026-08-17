import * as vscode from 'vscode';
import { AuthStore } from '../auth';
import { ApiError, CorrectionSubmission, HistoryEntry, SimilarTicket, Ticket, TicketAction, TicketDetail, User } from './types';

export interface ListTicketsParams {
  statut?: string;
  priorite?: string;
  q?: string;
  since?: string;
}

/**
 * Client REST du contrat documenté dans API.md — BRANCHÉ sur le vrai backend
 * (FastAPI) sous `<platformUrl>/api/v1`. `platformUrl` se règle dans les
 * réglages (`canopeeTickets.platformUrl`, défaut http://localhost:8000).
 * L'authentification utilise le jeton d'accès personnel du développeur
 * (généré côté web-app, collé via « CONTEOPRO SAV : Se connecter »).
 */
export class ApiClient {
  constructor(private readonly auth: AuthStore) {}

  private baseUrl(): string {
    const configured = vscode.workspace.getConfiguration('canopeeTickets').get<string>('platformUrl');
    return (configured || 'http://localhost:8000').replace(/\/+$/, '');
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.auth.getToken();
    if (!token) throw new ApiError('Aucun jeton configuré.', 'unauthenticated');
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}/api/v1${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init.headers ?? {}) }
      });
    } catch (err) {
      throw new ApiError(`Impossible de contacter le serveur : ${(err as Error).message}`, 'network');
    }
    if (response.status === 401) {
      let body: { error?: string; detail?: string } = {};
      try {
        body = await response.json();
      } catch {
        /* corps non-JSON */
      }
      if (body.error === 'session_expired') throw new ApiError('Session expirée.', 'session-expired');
      throw new ApiError('Non authentifié — vérifiez votre jeton.', 'unauthenticated');
    }
    if (response.status === 403) {
      // Le backend distingue deux 403 : rôle insuffisant ({error:'forbidden'})
      // et ticket non assigné (detail = message lisible). On affiche le message
      // du backend quand il existe, au lieu d'un « pas les droits » trompeur.
      let detail = '';
      try {
        const body = (await response.json()) as { detail?: unknown };
        if (typeof body.detail === 'string') detail = body.detail;
      } catch {
        /* corps non-JSON */
      }
      throw new ApiError(detail || 'Accès refusé — ce compte n’a pas les droits développeur.', 'unknown');
    }
    if (response.status === 503) throw new ApiError('Serveur indisponible.', 'server-down');
    if (!response.ok) {
      let detail = response.statusText;
      try {
        const body = (await response.json()) as { detail?: string };
        if (body.detail) detail = body.detail;
      } catch {
        /* corps non-JSON */
      }
      throw new ApiError(`Erreur API (${response.status}) : ${detail}`, 'unknown');
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  async me(): Promise<User> {
    return this.request<User>('/me');
  }

  async listTickets(params: ListTicketsParams = {}): Promise<Ticket[]> {
    const query = new URLSearchParams();
    if (params.statut) query.set('statut', params.statut);
    if (params.priorite) query.set('priorite', params.priorite);
    if (params.q) query.set('q', params.q);
    if (params.since) query.set('since', params.since);
    const qs = query.toString();
    return this.request<Ticket[]>(`/tickets${qs ? `?${qs}` : ''}`);
  }

  async getTicket(id: string): Promise<TicketDetail> {
    return this.request<TicketDetail>(`/tickets/${encodeURIComponent(id)}`);
  }

  /** Recherche sémantique : tickets proches par le sens (pgvector). [] si non configuré. */
  async getSimilar(id: string, limit = 5): Promise<SimilarTicket[]> {
    try {
      return await this.request<SimilarTicket[]>(`/tickets/${encodeURIComponent(id)}/similaires?limit=${limit}`);
    } catch {
      return [];
    }
  }

  async applyAction(id: string, action: TicketAction, motif?: string): Promise<TicketDetail> {
    return this.request<TicketDetail>(`/tickets/${encodeURIComponent(id)}/actions`, {
      method: 'POST',
      body: JSON.stringify({ action, motif })
    });
  }

  async addComment(id: string, texte: string): Promise<HistoryEntry> {
    return this.request<HistoryEntry>(`/tickets/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ texte })
    });
  }

  async linkGit(id: string, payload: { branche?: string; commits?: string[] }): Promise<void> {
    await this.request<void>(`/tickets/${encodeURIComponent(id)}/git-link`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async submitCorrection(id: string, payload: CorrectionSubmission): Promise<TicketDetail> {
    return this.request<TicketDetail>(`/tickets/${encodeURIComponent(id)}/corrections`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * RG27 — historise l'usage de l'assistant IA côté serveur. Fire-and-forget :
   * ne doit jamais bloquer l'affichage de la réponse si l'appel échoue.
   */
  async logAiInteraction(ticketId: string, queryType: string, message: string): Promise<void> {
    await this.request<void>('/ai-interactions', {
      method: 'POST',
      body: JSON.stringify({ ticketId, queryType, message })
    });
  }

  /**
   * RG22-28 — question à l'agent IA sur un ticket. Le modèle est appelé par le
   * BACKEND (la clé API n'existe qu'en variable d'environnement serveur) ;
   * l'extension n'envoie que {ticketId, message} et affiche la réponse.
   */
  async askAssistant(ticketId: string, message: string): Promise<string> {
    const { reply } = await this.request<{ reply: string }>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ ticketId, message })
    });
    return reply;
  }
}
