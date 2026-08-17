// Modale technicien : détail d'un ticket de retour développeur (lecture, validation/renvoi).
import { useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { TICKET_STATUS_COLORS } from '../../data/seed';
import { TicketDetailModalBase } from '../../components/TicketDetailModalBase';

/**
 * RG20 — le technicien ne peut agir sur le statut que lorsque le ticket est
 * "À tester" (après que le développeur a soumis sa correction dans
 * l'extension) : soit valider après tests fonctionnels, soit renvoyer en
 * correction. Aucune autre transition de statut n'est possible depuis le
 * web-app pour le technicien.
 */
export function TicketDetailModal({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const { tickets, validateOrRejectTicket } = useAppData();
  const ticket = tickets.find((t) => t.id === ticketId);
  const [submitting, setSubmitting] = useState(false);
  if (!ticket) return null;
  const sc = TICKET_STATUS_COLORS[ticket.statut];

  const decide = async (decision: 'valider' | 'renvoyer') => {
    setSubmitting(true);
    await validateOrRejectTicket(ticket.id, decision);
    setSubmitting(false);
  };

  return (
    <TicketDetailModalBase
      ticket={ticket}
      onClose={onClose}
      meta={
        <>
          <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
            {ticket.statut}
          </span>
          <span className="text-[11.5px] text-ink-muted">Assigné à {ticket.assigneA}</span>
          {ticket.statut === 'À tester' && (
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => decide('renvoyer')}
                disabled={submitting}
                className="h-8 rounded-[9px] border border-border-input px-3 text-[11.5px] font-bold text-ink transition-colors duration-150 hover:bg-app disabled:opacity-60"
              >
                Renvoyer en correction
              </button>
              <button
                type="button"
                onClick={() => decide('valider')}
                disabled={submitting}
                className="h-8 rounded-[9px] bg-brand-deep px-3 text-[11.5px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest disabled:opacity-60"
              >
                Valider
              </button>
            </div>
          )}
        </>
      }
    />
  );
}
