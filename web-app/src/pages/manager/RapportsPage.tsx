// Espace manager : liste des rapports de mission, aperçu complet et validation.
import { useState } from 'react';
import { Eye, Paperclip } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { personName } from '../../data/team';
import { openRapportPdf } from '../../api/rapports';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { Pagination, usePagination } from '../../components/Pagination';
import { formatDate } from '../../utils/format';

const COLUMNS = '1.6fr 1.4fr 0.9fr 1fr 1fr 1fr';
const MIN_W = 820; // largeur mini avant scroll horizontal (mobile/tablette)

/**
 * RG12bis — vue manager sur tous les rapports de mission, avec l'action de
 * validation (le technicien voit ensuite le nouveau statut sur sa propre
 * page). Le bouton "Voir" ouvre l'aperçu complet (description, conclusion,
 * pièce jointe) AVANT de valider — la validation depuis la seule ligne du
 * tableau ne montrait que les métadonnées, pas le contenu du rapport.
 */
export function RapportsPage() {
  const { rapports, users, loading, validateRapport, showToast } = useAppData();
  const [validatingId, setValidatingId] = useState<string | null>(null);

  // Aperçu = ouverture du vrai PDF (impression Windows native), plus de pop-up maison.
  const openPdf = async (id: string) => {
    try {
      await openRapportPdf(id);
    } catch {
      showToast('Impossible de générer le rapport.', 'error');
    }
  };

  // Tri par date (rapports les plus récents en premier) + pagination — les
  // hooks (usePagination) doivent rester AVANT tout return conditionnel.
  const sortedRapports = rapports.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(sortedRapports, 8);

  if (loading) return <TableSkeleton columns={COLUMNS} columnCount={6} rows={6} minWidth={MIN_W} />;

  const onValidate = async (id: string) => {
    setValidatingId(id);
    try {
      await validateRapport(id);
    } catch {
      showToast('Impossible de valider ce rapport.');
    } finally {
      setValidatingId(null);
    }
  };

  return (
    <>
      <TableCard minWidth={MIN_W}>
        <div
          className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
          style={{ gridTemplateColumns: COLUMNS }}
        >
          <div>Mission</div>
          <div>Technicien</div>
          <div>Durée</div>
          <div>Date</div>
          <div>Statut</div>
          <div />
        </div>
        {pageItems.map((r) => {
          return (
            <div
              key={r.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold uppercase text-ink">
                {r.mission}
                {r.pieceJointe && (
                  <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-normal text-brand-forest">
                    <Paperclip width={12} height={12} strokeWidth={2.25} />
                    {r.pieceJointe.nom}
                  </span>
                )}
              </div>
              <div className="text-ink-muted">{personName(users, r.technicienId)}</div>
              <div className="text-ink-muted">{r.dureeEffective}</div>
              <div className="text-ink-muted">{formatDate(r.date)}</div>
              <div>
                <span
                  className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold"
                  style={{
                    background: r.statutValidation === 'Validé' ? '#E3F0E8' : '#FBF3DE',
                    color: r.statutValidation === 'Validé' ? '#0F4030' : '#9C7A16'
                  }}
                >
                  {r.statutValidation}
                </span>
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => openPdf(r.id)}
                  aria-label={`Voir le rapport ${r.id}`}
                  title="Voir le rapport avant de valider"
                  className="flex h-8 w-8 items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
                >
                  <Eye width={14} height={14} strokeWidth={2.25} className="text-brand-forest" />
                </button>
                {r.statutValidation === 'En attente de validation' && (
                  <button
                    type="button"
                    onClick={() => onValidate(r.id)}
                    disabled={validatingId === r.id || r.evaluationNote == null}
                    title={r.evaluationNote == null ? "En attente de l'évaluation du client avant de pouvoir valider." : undefined}
                    className="h-8 rounded-[9px] bg-status-progressBg px-3 text-[11.5px] font-bold text-brand-forest transition-transform duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {validatingId === r.id ? '...' : 'Valider'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {sortedRapports.length === 0 && <div className="p-8 text-center text-[13px] text-ink-muted">Aucun rapport pour le moment.</div>}
        <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
      </TableCard>
    </>
  );
}
