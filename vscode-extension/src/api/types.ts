export type Priorite = 'Haute' | 'Moyenne' | 'Basse';
/**
 * RG17 — statut du ticket de retour développeur. Ressource FUSIONNÉE avec
 * le web-app (voir docs/REGLES_GESTION.md et backend/README.md) : ce type
 * doit rester identique à web-app/src/types.ts::TicketStatus, les deux
 * consomment le même backend (backend/app/routers/ext_tickets.py, monté à
 * la fois sous /api/v1 ici et /api côté web).
 */
export type Statut = 'Signalé' | 'En analyse' | 'En correction' | 'À tester' | 'Validé';
export type ResultatTests = 'Réussi' | 'Échoué' | 'Partiel';
/**
 * RG19 — le développeur ne peut avancer le ticket que d'une étape à la
 * fois : "analyser" (Signalé -> En analyse) puis "corriger" (En analyse ->
 * En correction). Le passage à "À tester" se fait via submitCorrection
 * (soumission de la correction, pas une simple action de statut) ; le
 * passage "À tester" -> "Validé" est réservé au technicien depuis le
 * web-app (RG20), jamais depuis l'extension.
 */
export type TicketAction = 'analyser' | 'corriger' | 'info';

export interface User {
  id: string;
  nom: string;
  initiales: string;
  role: string; // rôle principal (roles[0]) — conservé pour compat
  roles?: string[]; // RG1 : tous les rôles cumulés par ce compte
}

export interface Ticket {
  id: string;
  titre: string;
  priorite: Priorite;
  statut: Statut;
  projet: string;
  dateCreation: string;
  branche: string;
  signalePar: string;
  signaleParId: string;
  assigneA: string;
  assigneAId: string;
}

export interface Attachment {
  nom: string;
  url: string;
}

export interface HistoryEntry {
  utilisateur: string;
  action: string;
  date: string;
}

export interface TicketDetail extends Ticket {
  environnement: string;
  description: string;
  resultatAttendu: string;
  resultatObtenu: string;
  etapesReproduction: string[];
  piecesJointes: Attachment[];
  /** RG21 — rattachement optionnel à un ticket d'assistance d'origine. */
  assistanceTicketId?: string;
  historique: HistoryEntry[];
}

/** Ticket proche (recherche sémantique pgvector) — GET /tickets/{code}/similaires. */
export interface SimilarTicket {
  code: string;
  titre: string;
  statut: Statut;
  score: number;
}

export interface AssistantMessage {
  role: 'user' | 'ai';
  text: string;
}

export interface CorrectionSubmission {
  resume: string;
  branche: string;
  commits: string;
  fichiers: string;
  tests: string;
  resultatTests: ResultatTests;
  commentaire: string;
}

export interface GitLinkPayload {
  branche?: string;
  commits?: string[];
}

/**
 * Discriminates the states the sidebar can render, mirroring the demo
 * states of the original design but driven by real API outcomes instead
 * of a manual selector.
 */
export type ConnectionState =
  | 'loading'
  | 'ready'
  | 'empty'
  | 'network-error'
  | 'session-expired'
  | 'unauthenticated'
  | 'server-down'
  | 'syncing';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly kind: 'network' | 'session-expired' | 'unauthenticated' | 'server-down' | 'unknown'
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
