// Espace technicien : liste de ses rapports de mission — rédaction/modification en popup, aperçu imprimable séparé.
import { useState } from 'react';
import { CheckCircle2, Clock3, Eye, FileText, Pencil, Plus } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { personName } from '../../data/team';
import { formatDate } from '../../utils/format';
import { NewRapportModal } from '../../modals/technicien/NewRapportModal';
import { openRapportPdf } from '../../api/rapports';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/Badge';
import { TableCard } from '../../components/TableCard';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { Pagination, usePagination } from '../../components/Pagination';
import { Rapport } from '../../types';

const COLUMNS = '0.9fr 1.5fr 1.1fr 0.9fr 0.9fr 80px';
const MIN_W = 860; // largeur mini avant scroll horizontal (mobile/tablette)

export function TechnicienRapportsPage() {
  const { user } = useAuth();
  const { rapports, missions, users, loading, showToast } = useAppData();
  const [showNew, setShowNew] = useState(false);
  // RG12bis : la même popup sert à la fois à rédiger un nouveau rapport et à
  // modifier un rapport existant tant qu'il n'est pas validé — pas de "vue
  // de détail" séparée en lecture seule.
  const [editing, setEditing] = useState<Rapport | null>(null);

  // Aperçu = ouverture du vrai PDF (impression Windows native).
  const openPdf = async (id: string) => {
    try {
      await openRapportPdf(id);
    } catch {
      showToast('Impossible de générer le rapport.', 'error');
    }
  };

  // Rapports de TOUTES les missions auxquelles le technicien a participé
  // (pas seulement ceux qu'il a rédigés) — chacun avec la mention « écrit par ».
  // Les hooks (usePagination) doivent rester AVANT tout return conditionnel.
  const myMissionTitles = new Set(user ? missions.filter((m) => m.techIds.includes(user.id)).map((m) => m.titre) : []);
  const myRapports = user ? rapports.filter((r) => r.technicienId === user.id) : []; // les siens (stats + édition)
  const visibleRapports = user
    ? rapports
        .filter((r) => myMissionTitles.has(r.mission))
        .slice()
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    : [];
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(visibleRapports, 8);

  if (!user) return null;
  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={6} rows={4} minWidth={MIN_W} />;


  const aRediger = missions.filter(
    (m) => m.techIds.includes(user.id) && (m.statut === 'Terminé' || m.statut === 'En cours') && !myRapports.some((r) => r.mission === m.titre)
  ).length;
  const enAttente = myRapports.filter((r) => r.statutValidation === 'En attente de validation').length;
  const valides = myRapports.filter((r) => r.statutValidation === 'Validé').length;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-ink-muted">Rédigez et transmettez vos comptes rendus d'intervention.</div>
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="flex h-[42px] items-center gap-2 rounded-xl px-[18px] text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
          style={{ background: 'linear-gradient(135deg,#051D15,#2E7D5B)' }}
        >
          <Plus width={15} height={15} strokeWidth={2.5} />
          Nouveau rapport
        </button>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
        <StatCard label="À rédiger" value={aRediger} icon={FileText} color="#9C7A16" bgSoft="#FBF3DE" />
        <StatCard label="En attente de validation" value={enAttente} icon={Clock3} color="#7A4FA6" bgSoft="#F1ECF8" />
        <StatCard label="Validés" value={valides} icon={CheckCircle2} color="#0F4030" bgSoft="#E3F0E8" />
      </div>

      {visibleRapports.length === 0 ? (
        <div className="rounded-[24px] bg-white border border-border p-8 text-center text-[13px] text-ink-muted shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          Aucun rapport pour le moment.
        </div>
      ) : (
        <TableCard minWidth={MIN_W}>
          <div
            className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
            style={{ gridTemplateColumns: COLUMNS }}
          >
            <div>Référence</div>
            <div>Mission</div>
            <div>Rédigé par</div>
            <div>Date</div>
            <div>Statut</div>
            <div />
          </div>
          {pageItems.map((r) => {
            const isMine = r.technicienId === user.id;
            return (
              <div
                key={r.id}
                className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
                style={{ gridTemplateColumns: COLUMNS }}
              >
                <div className="font-semibold text-ink-muted">{r.id.toUpperCase()}</div>
                <div className="truncate font-semibold uppercase text-ink">{r.mission}</div>
                <div className="truncate text-ink-muted">
                  {personName(users, r.technicienId)}
                  {isMine && <span className="ml-1 text-[11px] font-bold text-brand-forest">(vous)</span>}
                </div>
                <div className="text-ink-muted">{formatDate(r.date)}</div>
                <div>
                  <StatusBadge
                    label={r.statutValidation}
                    bg={r.statutValidation === 'Validé' ? '#E3F0E8' : '#FBF3DE'}
                    color={r.statutValidation === 'Validé' ? '#0F4030' : '#9C7A16'}
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPdf(r.id)}
                    aria-label={`Aperçu du rapport ${r.id}`}
                    title="Aperçu / impression"
                    className="flex h-8 w-8 items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
                  >
                    <Eye width={14} height={14} strokeWidth={2.25} className="text-brand-forest" />
                  </button>
                  {/* Édition réservée à l'auteur, tant que non validé. */}
                  {isMine && r.statutValidation !== 'Validé' && (
                    <button
                      type="button"
                      onClick={() => setEditing(r)}
                      aria-label={`Modifier le rapport ${r.id}`}
                      title="Modifier"
                      className="flex h-8 w-8 items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
                    >
                      <Pencil width={14} height={14} strokeWidth={2.25} className="text-brand-forest" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
        </TableCard>
      )}

      {showNew && <NewRapportModal onClose={() => setShowNew(false)} />}
      {editing && <NewRapportModal rapport={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
