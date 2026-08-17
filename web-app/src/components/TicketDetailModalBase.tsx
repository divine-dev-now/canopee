// Structure commune (en-tête, historique, mise en page) partagée par les 3 modales de détail de ticket par rôle.
import { ReactNode, useEffect, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { useAppData } from '../context/AppDataContext';
import { getSimilarTickets } from '../api/tickets';
import { SimilarTicket, Ticket, ValidationManagerStatut } from '../types';

// Encadré « décision du manager » mis en évidence (demande client importée).
const VM_DETAIL: Record<ValidationManagerStatut, { label: string; bg: string; border: string; color: string }> = {
  en_attente: { label: 'En attente de validation du manager', bg: '#FBF3DE', border: '#EBD9A6', color: '#9C7A16' },
  valide: { label: 'Demande validée', bg: '#E3F0E8', border: '#BFE0CC', color: '#0F4030' },
  rejete: { label: 'Demande rejetée', bg: '#FBEDEF', border: '#E4C4CC', color: '#B2543D' },
  reflexion: { label: 'Demande mise en réflexion', bg: '#F1ECF8', border: '#D9C9EC', color: '#7A4FA6' }
};

interface TicketDetailModalBaseProps {
  ticket: Ticket;
  onClose: () => void;
  /** Badges / status row rendered under the title — differs per role. */
  meta: ReactNode;
}

/**
 * Shared skeleton (title, description, history timeline, comments, add
 * comment) for the ticket detail popup shown to all three roles. Only the
 * meta row (status/priority badges, who's assigned) differs, which is
 * supplied by each role's own thin wrapper component.
 */
export function TicketDetailModalBase({ ticket, onClose, meta }: TicketDetailModalBaseProps) {
  const { addTicketComment } = useAppData();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // Recherche sémantique : tickets proches par le sens (vide si non configuré).
  const [similar, setSimilar] = useState<SimilarTicket[]>([]);
  useEffect(() => {
    let cancelled = false;
    getSimilarTickets(ticket.id).then((res) => {
      if (!cancelled) setSimilar(res);
    });
    return () => {
      cancelled = true;
    };
  }, [ticket.id]);

  const submitComment = async () => {
    if (!draft.trim()) return;
    setSending(true);
    await addTicketComment(ticket.id, draft);
    setDraft('');
    setSending(false);
  };

  return (
    <Modal title={ticket.titre} onClose={onClose} maxWidthClass="max-w-[600px]">
      <div className="-mt-2 mb-[18px]">
        <div className="mb-1 text-[11.5px] font-bold text-ink-muted">{ticket.id}</div>
      </div>

      <div className="mb-[18px] flex flex-wrap items-center gap-2.5">{meta}</div>

      <div className="mb-[18px] rounded-2xl bg-app p-[14px_16px] text-[13px] leading-relaxed text-ink-soft">{ticket.description}</div>

      {/* Décision du manager mise en évidence (+ note remontée au dev et au technicien). */}
      {ticket.validationManager && (
        <div
          className="mb-[18px] rounded-2xl border p-[12px_16px]"
          style={{ background: VM_DETAIL[ticket.validationManager].bg, borderColor: VM_DETAIL[ticket.validationManager].border }}
        >
          <div className="text-[12.5px] font-black" style={{ color: VM_DETAIL[ticket.validationManager].color }}>
            {VM_DETAIL[ticket.validationManager].label}
            {ticket.validationManagerPar ? ` · par ${ticket.validationManagerPar}` : ''}
          </div>
          {ticket.validationManagerNote && (
            <div className="mt-1.5 text-[12.5px] leading-relaxed text-ink">
              <span className="font-bold">Note : </span>
              {ticket.validationManagerNote}
            </div>
          )}
        </div>
      )}

      {/* Recherche sémantique : tickets proches par le SENS (pgvector). Masqué si non configuré. */}
      {similar.length > 0 && (
        <div className="mb-6">
          <div className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <Sparkles width={14} height={14} strokeWidth={2.5} className="text-brand-forest" />
            Tickets similaires
          </div>
          <div className="flex flex-col gap-2">
            {similar.map((s) => (
              <div key={s.code} className="flex items-center justify-between gap-2 rounded-xl bg-app px-3 py-2 text-[12.5px]">
                <div className="min-w-0 truncate">
                  <span className="font-bold text-ink">{s.code}</span> <span className="text-ink-soft">{s.titre}</span>
                </div>
                <span
                  className="flex-none rounded-full bg-brand-sage/20 px-2 py-0.5 text-[11px] font-bold text-brand-deep"
                  title="Score de similarité (1 = identique)"
                >
                  {Math.round(s.score * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fusion RG16-21 : une seule timeline (actions de workflow + commentaires mélangés), comme côté extension VS Code — plus de séparation Historique/Commentaires. */}
      <div className="mb-3 text-[13px] font-bold text-ink">Historique</div>
      <div className="mb-6 flex flex-col">
        {(ticket.historique ?? []).map((h, i) => (
          <div key={i} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className="mt-[5px] h-2 w-2 rounded-full bg-brand-forest" />
              {i < ticket.historique.length - 1 && <div className="w-[1.5px] flex-1 bg-border" />}
            </div>
            <div className="pb-4">
              <div className="text-[12.5px] text-ink">
                <span className="font-bold text-ink">{h.utilisateur}</span> {h.action}
              </div>
              <div className="mt-0.5 text-[11.5px] text-ink-muted">{h.date}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-end gap-2.5">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ajouter un commentaire..."
          rows={2}
          className="flex-1 resize-none rounded-xl border border-border-input px-3.5 py-2.5 text-[13px]"
        />
        <button
          type="button"
          onClick={submitComment}
          disabled={sending}
          className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-xl bg-brand-deep text-white transition-colors duration-150 hover:bg-brand-forest disabled:opacity-60"
          aria-label="Envoyer le commentaire"
        >
          <Send width={16} height={16} />
        </button>
      </div>
    </Modal>
  );
}
