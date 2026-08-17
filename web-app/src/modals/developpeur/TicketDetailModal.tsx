// Modale développeur : détail d'un ticket, actions d'analyse/correction et assistant IA.
import { useAppData } from '../../context/AppDataContext';
import { TICKET_STATUS_COLORS } from '../../data/seed';
import { TicketDetailModalBase } from '../../components/TicketDetailModalBase';

/**
 * RG18/RG19 — le développeur fait tout le travail de correction (Signalé ->
 * En analyse -> En correction -> À tester) depuis l'extension VS Code, pas
 * depuis le web-app. Cette vue reste donc en lecture seule (statut +
 * commentaires) ; RG20 réserve la validation/le renvoi au technicien (voir
 * modals/technicien/TicketDetailModal.tsx).
 */
export function TicketDetailModal({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const { tickets } = useAppData();
  const ticket = tickets.find((t) => t.id === ticketId);
  if (!ticket) return null;
  const sc = TICKET_STATUS_COLORS[ticket.statut];

  return (
    <TicketDetailModalBase
      ticket={ticket}
      onClose={onClose}
      meta={
        <>
          <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
            {ticket.statut}
          </span>
          <span className="text-[11.5px] text-ink-muted">Signalé par {ticket.signalePar}</span>
        </>
      }
    />
  );
}
