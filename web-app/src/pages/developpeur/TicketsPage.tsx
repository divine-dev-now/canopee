// Espace développeur : liste des tickets de retour à traiter.
import { useState } from 'react';
import { Eye } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { PRIO_COLORS, TICKET_STATUS_COLORS } from '../../data/seed';
import { TicketDetailModal } from '../../modals/developpeur/TicketDetailModal';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';

import { TableCard } from '../../components/TableCard';
const COLUMNS = '60px 2fr 1.2fr 1fr 1fr 1fr 44px';
const MIN_W = 800; // largeur mini avant scroll horizontal (mobile/tablette)

export function DeveloppeurTicketsPage() {
  const { user } = useAuth();
  const { tickets, loading } = useAppData();
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  if (!user) return null;
  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={7} rows={5} minWidth={MIN_W} />;

  const myTickets = tickets.filter((t) => t.assigneAId === user.id);

  return (
    <>
      <TableCard minWidth={MIN_W}>
        <div
          className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
          style={{ gridTemplateColumns: COLUMNS }}
        >
          <div>ID</div>
          <div>Ticket</div>
          <div>Signalé par</div>
          <div>Statut</div>
          <div>Priorité</div>
          <div>Date</div>
          <div />
        </div>
        {myTickets.map((t) => {
          const sc = TICKET_STATUS_COLORS[t.statut];
          return (
            <div
              key={t.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold text-ink-muted">{t.id}</div>
              <div className="font-semibold text-ink">{t.titre}</div>
              <div className="text-ink-muted">{t.signalePar}</div>
              <div>
                <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
                  {t.statut}
                </span>
              </div>
              <div className="text-[11.5px] font-bold" style={{ color: PRIO_COLORS[t.priorite] }}>
                {t.priorite}
              </div>
              <div className="text-ink-muted">{t.dateCreation}</div>
              <div>
                <button
                  type="button"
                  onClick={() => setActiveTicketId(t.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
                  aria-label={`Voir le ticket ${t.id}`}
                >
                  <Eye width={15} height={15} strokeWidth={2.25} className="text-brand-forest" />
                </button>
              </div>
            </div>
          );
        })}
      </TableCard>

      {activeTicketId && <TicketDetailModal ticketId={activeTicketId} onClose={() => setActiveTicketId(null)} />}
    </>
  );
}
