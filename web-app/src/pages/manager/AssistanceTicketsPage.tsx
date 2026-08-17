// Espace manager : supervision des tickets d'assistance client (lecture, commentaire).
import { useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { PRIO_COLORS } from '../../data/seed';
import { technicians } from '../../data/team';
import { AssistanceTicketStatus } from '../../types';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';

const COLUMNS = '1.4fr 1.6fr 1.1fr 1fr 1fr 0.9fr 1fr';
const MIN_W = 860; // largeur mini avant scroll horizontal (mobile/tablette)
const STATUS_COLORS: Record<AssistanceTicketStatus, { bg: string; color: string }> = {
  'Nouveau': { bg: '#FBF3DE', color: '#9C7A16' },
  'Assigné': { bg: '#EAF0FB', color: '#3B5FA6' },
  'En cours': { bg: '#E7F2EC', color: '#2E7D5B' },
  'Résolu': { bg: '#E3F0E8', color: '#0F4030' }
};

/** RG4-like : le manager consulte et peut réaffecter en cas de besoin, mais ne traite pas les tickets lui-même. */
export function AssistanceTicketsPage() {
  const { assistanceTickets, users, loading, reassignAssistanceTicket } = useAppData();
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={7} rows={5} minWidth={MIN_W} />;

  return (
    <TableCard minWidth={MIN_W}>
      <div
        className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
        style={{ gridTemplateColumns: COLUMNS }}
      >
        <div>ID</div>
        <div>Établissement</div>
        <div>Priorité</div>
        <div>Statut</div>
        <div>Technicien</div>
        <div>Source</div>
        <div />
      </div>
      {assistanceTickets.map((t) => {
        const sc = STATUS_COLORS[t.statut];
        return (
          <div key={t.id}>
            <div
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold text-ink-muted">{t.id}</div>
              <div className="font-semibold text-ink">{t.etablissement}</div>
              <div className="text-[11.5px] font-bold" style={{ color: PRIO_COLORS[t.priorite] }}>
                {t.priorite}
              </div>
              <div>
                <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
                  {t.statut}
                </span>
              </div>
              <div className="text-ink-muted">{t.assigneA ?? 'Non attribué'}</div>
              <div className="text-[11.5px] text-ink-muted">{t.source === 'api_integree' ? 'API intégrée' : 'Lien direct'}</div>
              <div>
                <button
                  type="button"
                  onClick={() => setReassigningId(reassigningId === t.id ? null : t.id)}
                  className="h-8 rounded-[9px] border border-border-input px-3 text-[11.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
                >
                  Réaffecter
                </button>
              </div>
            </div>
            {reassigningId === t.id && (
              <div className="flex flex-wrap gap-1.5 border-b border-border-hairline px-[22px] py-3">
                {technicians(users).filter((tech) => tech.id !== t.assigneAId).map((tech) => (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => {
                      reassignAssistanceTicket(t.id, tech.id);
                      setReassigningId(null);
                    }}
                    className="h-7 rounded-lg border border-border-input px-2.5 text-[11px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
                  >
                    {tech.nom}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </TableCard>
  );
}
