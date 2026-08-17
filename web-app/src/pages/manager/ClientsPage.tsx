// Espace manager : liste et création des fiches client (hôtels/restaurants).
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { Client } from '../../types';
import { StatusBadge } from '../../components/Badge';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { Pagination, usePagination } from '../../components/Pagination';
import { NewClientModal } from '../../modals/manager/NewClientModal';

const COLUMNS = '2fr 1.4fr 1.6fr 1.2fr 0.9fr 0.9fr';
const MIN_W = 760; // largeur mini avant scroll horizontal (mobile/tablette)

export function ClientsPage() {
  const { clients, deleteClient, confirm, loading } = useAppData();
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(clients, 8);

  const removeClient = async (c: Client) => {
    if (!(await confirm({ title: 'Supprimer ce client ?', message: `« ${c.nom} » sera définitivement supprimé.`, confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      await deleteClient(c.id);
    } catch {
      /* toast d'erreur déjà affiché (ex. client avec missions) */
    }
  };
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);

  return (
    <>
      <div className="mb-[18px] flex justify-end">
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="flex h-[42px] items-center gap-2 rounded-xl bg-brand-deep px-[18px] text-[13px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest"
        >
          <Plus width={15} height={15} strokeWidth={2.5} />
          Nouveau client
        </button>
      </div>

      {loading ? (
        <TableSkeleton columns={COLUMNS} columnCount={6} rows={6} minWidth={MIN_W} />
      ) : (
        <TableCard minWidth={MIN_W}>
          <div
            className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
            style={{ gridTemplateColumns: COLUMNS }}
          >
            <div>Société</div>
            <div>Contact</div>
            <div>Email</div>
            <div>Téléphone</div>
            <div>Missions</div>
            <div>Statut</div>
          </div>
          {pageItems.map((c) => (
            <div
              key={c.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold uppercase text-ink">{c.nom}</div>
              <div className="text-ink-muted">{c.contact}</div>
              <div className="text-ink-muted">{c.email}</div>
              <div className="text-ink-muted">{c.tel}</div>
              <div className="font-semibold text-ink">{c.missions}</div>
              <div className="flex items-center justify-between gap-2">
                <StatusBadge
                  label={c.statut}
                  bg={c.statut === 'Actif' ? '#E7F2EC' : '#EEF0EE'}
                  color={c.statut === 'Actif' ? '#0F4030' : '#6B756F'}
                />
                <div className="flex flex-none items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing(c)}
                    title="Modifier la fiche client"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-brand-forest transition-colors duration-150 hover:bg-brand-sage/15"
                  >
                    <Pencil width={14} height={14} strokeWidth={2.25} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeClient(c)}
                    title="Supprimer le client"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#B2543D] transition-colors duration-150 hover:bg-[#F7E7E1]"
                  >
                    <Trash2 width={14} height={14} strokeWidth={2.25} />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {clients.length === 0 && <div className="p-8 text-center text-[13px] text-ink-muted">Aucun client pour le moment.</div>}
          <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
        </TableCard>
      )}

      {showNew && <NewClientModal onClose={() => setShowNew(false)} />}
      {editing && <NewClientModal client={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
