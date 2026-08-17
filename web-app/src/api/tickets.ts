// Appels API liés aux tickets de retour développeur (création, actions, validation, import .docx).
import { HistoryEntry, ImportTicketsInput, ManagerValidationDecision, NewTicketInput, SimilarTicket, Ticket, TicketValidationDecision } from '../types';
import { buildTickets, DEVS } from '../data/seed';
import { apiFetch, API_BASE_URL, API_MODE, mockDelay, TOKEN_STORAGE_KEY } from './config';

// RG16-21 : ressource FUSIONNÉE avec l'extension VS Code — même contrat que
// backend/app/routers/ext_tickets.py, monté à la fois sous /api/v1 (extension)
// et /api (ici). Le développeur fait le gros du workflow depuis l'extension ;
// ce fichier ne couvre que ce que le technicien/manager font depuis le web :
// créer, commenter, et valider/renvoyer une fois "À tester" (RG20).
let tickets: Ticket[] = buildTickets();

function findTicket(id: string): Ticket {
  const ticket = tickets.find((t) => t.id === id);
  if (!ticket) throw new Error('Ticket introuvable.');
  return ticket;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function listTickets(): Promise<Ticket[]> {
  if (API_MODE === 'live') {
    return apiFetch<Ticket[]>('/tickets');
  }

  await mockDelay();
  return tickets;
}

export async function addTicketComment(ticketId: string, text: string, author: { nom: string }): Promise<HistoryEntry> {
  if (API_MODE === 'live') {
    void author; // le backend résout l'auteur depuis le jeton (identity), pas depuis le body.
    return apiFetch<HistoryEntry>(`/tickets/${ticketId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ texte: text })
    });
  }

  await mockDelay(200);
  const entry: HistoryEntry = { utilisateur: author.nom, action: `a commenté : « ${text} »`, date: today() };
  tickets = tickets.map((t) => (t.id === ticketId ? { ...t, historique: [...t.historique, entry] } : t));
  return entry;
}

/** RG16 — un technicien crée un ticket de retour développeur ; assigné par défaut au premier développeur (RGc5 : répartition entre plusieurs développeurs, périmètre futur). */
export async function createTicket(input: NewTicketInput, reporter: { id: string; nom: string }): Promise<Ticket> {
  if (API_MODE === 'live') {
    void reporter; // le backend résout signalePar/signaleParId depuis le jeton (require_role('technicien')).
    return apiFetch<Ticket>('/tickets', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(300);
  const assignee = DEVS[0];
  const date = today();
  const ticket: Ticket = {
    id: `DEV-${100 + tickets.length}`,
    titre: input.titre,
    priorite: input.priorite,
    statut: 'Signalé', // RG17 — statut initial toujours "Signalé"
    projet: 'Application Client',
    dateCreation: date,
    branche: '',
    signalePar: reporter.nom,
    signaleParId: reporter.id,
    assigneA: assignee.name,
    assigneAId: assignee.id,
    environnement: 'Production',
    description: input.description || 'Aucune description fournie.',
    resultatAttendu: '',
    resultatObtenu: '',
    etapesReproduction: [],
    piecesJointes: [],
    assistanceTicketId: input.assistanceTicketId, // RG21
    historique: [{ utilisateur: reporter.nom, action: 'a créé le ticket', date }]
  };
  tickets = [ticket, ...tickets];
  return ticket;
}

/**
 * RG20 — une fois le ticket "À tester", seul le technicien peut le faire
 * passer à "Validé" (après tests fonctionnels) ou le renvoyer en
 * "En correction" (le développeur reprend la main dans l'extension).
 */
export async function validateOrRejectTicket(
  ticketId: string,
  decision: TicketValidationDecision,
  actor: { nom: string }
): Promise<Ticket> {
  if (API_MODE === 'live') {
    void actor; // le backend résout l'auteur depuis le jeton (require_role('technicien')).
    return apiFetch<Ticket>(`/tickets/${ticketId}/validation`, {
      method: 'PATCH',
      body: JSON.stringify({ decision })
    });
  }

  await mockDelay(250);
  const ticket = findTicket(ticketId);
  if (ticket.statut !== 'À tester') {
    throw new Error('Ce ticket n’est pas en attente de validation.');
  }
  const date = today();
  const nextStatut = decision === 'valider' ? 'Validé' : 'En correction';
  const label = decision === 'valider' ? 'a validé le ticket après tests fonctionnels' : 'a renvoyé le ticket en correction';
  tickets = tickets.map((t) =>
    t.id === ticketId ? { ...t, statut: nextStatut, historique: [...t.historique, { utilisateur: actor.nom, action: label, date }] } : t
  );
  return findTicket(ticketId);
}

/**
 * Import .docx — étape 1 : analyse du document et aperçu des points détectés
 * (aucun ticket n'est créé). Le parsing (python-docx) est fait côté backend :
 * pas d'équivalent mock utile, on exige donc le mode live.
 */
export async function importTicketsPreview(file: File): Promise<string[]> {
  if (API_MODE !== 'live') {
    throw new Error("L'import de document nécessite le backend (mode live).");
  }
  const formData = new FormData();
  formData.append('file', file);
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(`${API_BASE_URL}/tickets/import/preview`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: formData
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail.replace(/^\{"detail":"?|"?\}$/g, '') || `Analyse impossible (${response.status}).`);
  }
  const { points } = (await response.json()) as { points: string[] };
  return points;
}

/** Import .docx — étape 2 : création des tickets à partir des points (édités). */
export async function importTickets(input: ImportTicketsInput): Promise<Ticket[]> {
  if (API_MODE === 'live') {
    return apiFetch<Ticket[]>('/tickets/import', { method: 'POST', body: JSON.stringify(input) });
  }
  await mockDelay(300);
  const created: Ticket[] = input.points.map((point, i) => ({
    id: `DEV-${900 + tickets.length + i}`,
    titre: point.length <= 80 ? point : point.slice(0, 77) + '…',
    priorite: input.priorite,
    statut: 'Signalé',
    projet: input.concerneClient ? 'Import client' : 'Import interne',
    dateCreation: today(),
    branche: '',
    signalePar: 'Manager',
    signaleParId: 'manager',
    assigneA: DEVS[0].name,
    assigneAId: input.devId,
    environnement: 'Production',
    description: point,
    resultatAttendu: '',
    resultatObtenu: '',
    etapesReproduction: [],
    piecesJointes: [],
    historique: [{ utilisateur: 'Manager', action: 'a importé le ticket depuis un document', date: today() }],
    origine: 'import',
    validationManager: input.concerneClient ? 'en_attente' : undefined
  }));
  tickets = [...created, ...tickets];
  return created;
}

/**
 * Recherche sémantique : tickets les plus proches (par le sens) du ticket donné.
 * Renvoie [] si la fonctionnalité n'est pas configurée côté backend (pas de clé
 * d'embedding / SQL pgvector non appliqué) — jamais d'erreur.
 */
export async function getSimilarTickets(ticketId: string, limit = 5): Promise<SimilarTicket[]> {
  if (API_MODE === 'live') {
    try {
      return await apiFetch<SimilarTicket[]>(`/tickets/${ticketId}/similaires?limit=${limit}`);
    } catch {
      return [];
    }
  }
  await mockDelay(150);
  return [];
}

/** Décision du manager sur un ticket importé « demande client » : valider / rejeter / réflexion (+ note optionnelle). */
export async function setManagerValidation(ticketId: string, decision: ManagerValidationDecision, motif?: string): Promise<Ticket> {
  if (API_MODE === 'live') {
    return apiFetch<Ticket>(`/tickets/${ticketId}/validation-manager`, { method: 'PATCH', body: JSON.stringify({ decision, motif: motif || null }) });
  }
  await mockDelay(200);
  const map: Record<ManagerValidationDecision, Ticket['validationManager']> = { valider: 'valide', rejeter: 'rejete', reflexion: 'reflexion' };
  tickets = tickets.map((t) => (t.id === ticketId ? { ...t, validationManager: map[decision], validationManagerPar: 'Manager' } : t));
  return findTicket(ticketId);
}
