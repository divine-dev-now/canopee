// Espace manager : supervision de tous les tickets de retour développeur,
// import de points depuis un .docx, et validation des « demandes client ».
import { useState } from 'react';
import { Check, Clock, Eye, X } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { PRIO_COLORS, TICKET_STATUS_COLORS } from '../../data/seed';
import { StatusBadge } from '../../components/Badge';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { Pagination, usePagination } from '../../components/Pagination';
import { TicketDetailModal } from '../../modals/manager/TicketDetailModal';
import { ValidationManagerStatut } from '../../types';

const COLUMNS = '56px 1.9fr 1.1fr 1.1fr 1fr 0.8fr 150px';
const MIN_W = 960; // largeur mini avant scroll horizontal (mobile/tablette)

const VM_META: Record<ValidationManagerStatut, { label: string; bg: string; color: string }> = {
  en_attente: { label: 'En attente', bg: '#FBF3DE', color: '#9C7A16' },
  valide: { label: 'Validé', bg: '#E3F0E8', color: '#0F4030' },
  rejete: { label: 'Rejeté', bg: '#FBEDEF', color: '#B2543D' },
  reflexion: { label: 'En réflexion', bg: '#F1ECF8', color: '#7A4FA6' }
};

export function TicketsPage() {
  const { tickets, loading, setManagerValidation, confirmMotif } = useAppData();
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(tickets, 8);

  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={7} rows={7} minWidth={MIN_W} />;

  const DECISION_LABEL = { valider: 'Valider la demande', rejeter: 'Rejeter la demande', reflexion: 'Mettre en réflexion' } as const;

  const decide = async (id: string, decision: 'valider' | 'rejeter' | 'reflexion') => {
    let motif: string | undefined;
    // Note (confirmation) UNIQUEMENT pour les décisions définitives (valider /
    // rejeter). La mise en réflexion, réversible, s'applique directement.
    if (decision !== 'reflexion') {
      const res = await confirmMotif({
        title: `${DECISION_LABEL[decision]} ?`,
        message: 'Ajoutez une note (facultative) pour vous souvenir de cette décision — elle sera visible par le développeur et le technicien.',
        confirmLabel: DECISION_LABEL[decision],
        placeholder: 'Note / motif (facultatif)…',
        optional: true,
        danger: decision === 'rejeter'
      });
      if (res === null) return; // annulé
      motif = res || undefined;
    }
    setActingId(id);
    try {
      await setManagerValidation(id, decision, motif);
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setActingId(null);
    }
  };

  return (
    <>
      <TableCard minWidth={MIN_W}>
        <div
          className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
          style={{ gridTemplateColumns: COLUMNS }}
        >
          <div>ID</div>
          <div>Ticket</div>
          <div>Assigné à</div>
          <div>Statut</div>
          <div>Priorité</div>
          <div>Date</div>
          <div>Validation</div>
        </div>
        {pageItems.map((t) => {
          const sc = TICKET_STATUS_COLORS[t.statut];
          const vm = t.validationManager;
          return (
            <div
              key={t.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[16px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold text-ink-muted">{t.id}</div>
              <div className="min-w-0">
                <div className="truncate font-semibold text-ink">{t.titre}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {t.origine === 'import' && <span className="rounded bg-brand-sage/20 px-1.5 py-0.5 font-bold text-brand-deep">Import</span>}
                  {t.clientNom && <span className="text-ink-muted">{t.clientNom}</span>}
                  <span className="text-ink-muted">· par {t.signalePar}</span>
                </div>
              </div>
              <div className="truncate text-ink-muted">{t.assigneA}</div>
              <div>
                <StatusBadge label={t.statut} bg={sc.bg} color={sc.color} />
              </div>
              <div className="text-[11.5px] font-bold" style={{ color: PRIO_COLORS[t.priorite] }}>
                {t.priorite}
              </div>
              <div className="text-[12.5px] text-ink-muted">{t.dateCreation}</div>
              <div className="flex items-center justify-between gap-1.5">
                {/* Validation manager : actions tant que non tranché OU encore en
                    réflexion (le manager peut re-décider) ; label figé sinon. */}
                <div className="flex min-w-0 flex-col items-start gap-1">
                  {vm === 'reflexion' && (
                    <span className="rounded px-1.5 py-[2px] text-[10px] font-bold" style={{ background: VM_META.reflexion.bg, color: VM_META.reflexion.color }}>
                      En réflexion
                    </span>
                  )}
                  {vm === 'en_attente' || vm === 'reflexion' ? (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        title="Valider la demande"
                        disabled={actingId === t.id}
                        onClick={() => decide(t.id, 'valider')}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-status-successBg text-brand-deep transition-transform active:scale-95 disabled:opacity-50"
                      >
                        <Check width={14} height={14} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        title="Mettre en réflexion"
                        disabled={actingId === t.id || vm === 'reflexion'}
                        onClick={() => decide(t.id, 'reflexion')}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg bg-[#F1ECF8] text-[#7A4FA6] transition-transform active:scale-95 disabled:opacity-40 ${
                          vm === 'reflexion' ? 'ring-2 ring-[#7A4FA6]' : ''
                        }`}
                      >
                        <Clock width={14} height={14} strokeWidth={2.5} />
                      </button>
                      <button
                        type="button"
                        title="Rejeter la demande"
                        disabled={actingId === t.id}
                        onClick={() => decide(t.id, 'rejeter')}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBEDEF] text-[#B2543D] transition-transform active:scale-95 disabled:opacity-50"
                      >
                        <X width={14} height={14} strokeWidth={2.5} />
                      </button>
                    </div>
                  ) : vm ? (
                    <span
                      className="rounded-lg px-2 py-[3px] text-[11px] font-bold"
                      style={{ background: VM_META[vm].bg, color: VM_META[vm].color }}
                      title={t.validationManagerPar ? `par ${t.validationManagerPar}` : undefined}
                    >
                      {VM_META[vm].label}
                    </span>
                  ) : (
                    <span className="text-[11px] text-ink-muted">—</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTicketId(t.id)}
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
                  aria-label={`Voir le ticket ${t.id}`}
                >
                  <Eye width={15} height={15} strokeWidth={2.25} className="text-brand-forest" />
                </button>
              </div>
            </div>
          );
        })}
        {tickets.length === 0 && <div className="p-8 text-center text-[13px] text-ink-muted">Aucun ticket pour le moment.</div>}
        <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
      </TableCard>

      {activeTicketId && <TicketDetailModal ticketId={activeTicketId} onClose={() => setActiveTicketId(null)} />}
    </>
  );
}
