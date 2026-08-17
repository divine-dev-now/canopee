// Espace manager : liste et création des comptes utilisateurs.
import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { Pagination, usePagination } from '../../components/Pagination';
import { NewUserModal } from '../../modals/manager/NewUserModal';
import { AppUser, UserRole } from '../../types';

const COLUMNS = '1.8fr 2fr 1.1fr 1fr';
const MIN_W = 640; // largeur mini avant scroll horizontal (mobile/tablette)

// Une couleur par rôle — le manager se distingue nettement (RG1 : toujours exclusif).
const ROLE_BADGE_STYLE: Record<UserRole, { background: string; color: string }> = {
  'Technicien': { background: '#E7F2EC', color: '#0F4030' },
  'Développeur': { background: '#FBF3DE', color: '#9C7A16' },
  'Manager': { background: '#F1ECF8', color: '#7A4FA6' }
};

export function UsersPage() {
  const { users, loading, toggleUserStatus } = useAppData();
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<AppUser | null>(null);
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(users, 8);

  return (
    <>
      <div className="mb-[18px] flex justify-end">
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="flex h-[42px] items-center gap-2 rounded-xl bg-brand-deep px-[18px] text-[13px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest"
        >
          <Plus width={15} height={15} strokeWidth={2.5} />
          Nouvel utilisateur
        </button>
      </div>

      {loading ? (
        <TableSkeleton columns={COLUMNS} columnCount={4} rows={6} minWidth={MIN_W} />
      ) : (
        <TableCard minWidth={MIN_W}>
          <div
            className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
            style={{ gridTemplateColumns: COLUMNS }}
          >
            <div>Nom</div>
            <div>Email</div>
            <div>Rôle</div>
            <div>Statut</div>
          </div>
          {pageItems.map((u) => (
            <div
              key={u.id}
              className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div className="font-semibold text-ink">{u.nom}</div>
              <div className="text-ink-muted">{u.email}</div>
              <div className="flex flex-wrap gap-1.5">
                {/* RG1 : un utilisateur peut cumuler les deux rôles — on affiche donc un badge par rôle plutôt qu'un seul. */}
                {u.roles.map((role) => (
                  <span
                    key={role}
                    className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold"
                    style={ROLE_BADGE_STYLE[role]}
                  >
                    {role}
                  </span>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleUserStatus(u.id)}
                  title="Activer / désactiver le compte"
                  className="rounded-lg border-none px-2.5 py-[5px] text-[11.5px] font-bold transition-transform duration-150 active:scale-95"
                  style={{
                    background: u.statut === 'Actif' ? '#E3F0E8' : '#F5E7E1',
                    color: u.statut === 'Actif' ? '#0F4030' : '#B2543D'
                  }}
                >
                  {u.statut}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(u)}
                  title="Modifier l'utilisateur"
                  className="flex h-7 w-7 flex-none items-center justify-center rounded-lg text-brand-forest transition-colors duration-150 hover:bg-brand-sage/15"
                >
                  <Pencil width={14} height={14} strokeWidth={2.25} />
                </button>
              </div>
            </div>
          ))}
          {users.length === 0 && <div className="p-8 text-center text-[13px] text-ink-muted">Aucun utilisateur.</div>}
          <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
        </TableCard>
      )}

      {showNew && <NewUserModal onClose={() => setShowNew(false)} />}
      {editing && <NewUserModal user={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
