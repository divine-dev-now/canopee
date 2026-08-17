// Modale manager : consultation (lecture seule) d'un ticket de retour développeur.
import { useAppData } from '../../context/AppDataContext';
import { PRIO_COLORS, TICKET_STATUS_COLORS } from '../../data/seed';
import { TicketDetailModalBase } from '../../components/TicketDetailModalBase';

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
          <span className="rounded-lg bg-[#F0F3F0] px-2.5 py-[5px] text-[11.5px] font-bold" style={{ color: PRIO_COLORS[ticket.priorite] }}>
            Priorité {ticket.priorite}
          </span>
          <span className="px-0.5 py-[5px] text-[11.5px] text-ink-muted">
            Signalé par {ticket.signalePar} · Assigné à {ticket.assigneA}
          </span>
        </>
      }
    />
  );
}
