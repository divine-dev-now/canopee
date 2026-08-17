// Espace technicien : liste des tickets d'assistance client, prise en charge et suivi.
import { useState } from 'react';
import { Bug } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { PRIO_COLORS } from '../../data/seed';
import { technicians } from '../../data/team';
import { AssistanceTicketStatus, NewTicketInput } from '../../types';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { NewTicketModal } from '../../modals/technicien/NewTicketModal';

const COLUMNS = '1.4fr 1.6fr 1.1fr 1fr 1fr 1.8fr';
const MIN_W = 900; // largeur mini avant scroll horizontal (mobile/tablette)
const STATUS_COLORS: Record<AssistanceTicketStatus, { bg: string; color: string }> = {
  'Nouveau': { bg: '#FBF3DE', color: '#9C7A16' },
  'Assigné': { bg: '#EAF0FB', color: '#3B5FA6' },
  'En cours': { bg: '#E7F2EC', color: '#2E7D5B' },
  'Résolu': { bg: '#E3F0E8', color: '#0F4030' }
};

/**
 * Nouveau module — accessible uniquement par sa route directe pour cette
 * première version (entrée de menu grisée, voir roleConfig.ts/Sidebar.tsx).
 * "Prendre en charge" verrouille le ticket (un seul technicien à la fois) ;
 * "Réaffecter" reste possible si le technicien titulaire manque des
 * compétences nécessaires.
 */
export function AssistanceTicketsPage() {
  const { user } = useAuth();
  const { assistanceTickets, users, loading, assignAssistanceTicket, reassignAssistanceTicket, updateAssistanceTicketStatus } = useAppData();
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  // RG21 — pré-remplit le formulaire de ticket de retour développeur avec le rattachement à ce ticket d'assistance.
  const [devTicketPrefill, setDevTicketPrefill] = useState<Partial<NewTicketInput> | null>(null);
  if (!user) return null;
  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={6} rows={5} minWidth={MIN_W} />;

  return (
    <>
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
          <div />
        </div>
        {assistanceTickets.map((t) => {
          const sc = STATUS_COLORS[t.statut];
          const isMine = t.assigneAId === user.id;
          const isLocked = !!t.assigneAId && !isMine;
          return (
            <div
              key={t.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold text-ink-muted">{t.id}</div>
              <div>
                <div className="font-semibold text-ink">{t.etablissement}</div>
                <div className="text-[11.5px] text-ink-muted">
                  {t.demandeurPrenom} {t.demandeurNom} · {t.demandeurFonction}
                </div>
              </div>
              <div className="text-[11.5px] font-bold" style={{ color: PRIO_COLORS[t.priorite] }}>
                {t.priorite}
              </div>
              <div>
                <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
                  {t.statut}
                </span>
              </div>
              <div className="text-ink-muted">{t.assigneA ?? 'Non attribué'}</div>
              <div className="flex flex-wrap gap-1.5">
                {!t.assigneAId && (
                  <button
                    type="button"
                    onClick={() => assignAssistanceTicket(t.id)}
                    className="h-8 rounded-[9px] bg-brand-deep px-3 text-[11.5px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest"
                  >
                    Prendre en charge
                  </button>
                )}
                {isMine && t.statut !== 'Résolu' && (
                  <>
                    {t.statut === 'Assigné' && (
                      <button
                        type="button"
                        onClick={() => updateAssistanceTicketStatus(t.id, 'En cours')}
                        className="h-8 rounded-[9px] border border-border-input px-3 text-[11.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
                      >
                        Démarrer
                      </button>
                    )}
                    {t.statut === 'En cours' && (
                      <button
                        type="button"
                        onClick={() => updateAssistanceTicketStatus(t.id, 'Résolu')}
                        className="h-8 rounded-[9px] bg-status-progressBg px-3 text-[11.5px] font-bold text-brand-forest transition-colors duration-150"
                      >
                        Marquer résolu
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReassigningId(reassigningId === t.id ? null : t.id)}
                      className="h-8 rounded-[9px] border border-border-input px-3 text-[11.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
                    >
                      Réaffecter
                    </button>
                    {/* RG21 — rattache le ticket de retour développeur créé à ce ticket d'assistance. */}
                    <button
                      type="button"
                      onClick={() =>
                        setDevTicketPrefill({
                          titre: `[${t.id}] ${t.etablissement}`,
                          priorite: t.priorite,
                          description: t.description,
                          assistanceTicketId: t.id
                        })
                      }
                      className="flex h-8 items-center gap-1.5 rounded-[9px] border border-border-input px-3 text-[11.5px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
                    >
                      <Bug width={13} height={13} strokeWidth={2.25} />
                      Créer un ticket de retour développeur
                    </button>
                  </>
                )}
                {isLocked && <span className="text-[11.5px] italic text-ink-muted">Verrouillé</span>}
              </div>
              {reassigningId === t.id && (
                <div className="col-span-6 mt-1 flex flex-wrap gap-1.5">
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

      {devTicketPrefill && <NewTicketModal onClose={() => setDevTicketPrefill(null)} prefill={devTicketPrefill} />}
    </>
  );
}
