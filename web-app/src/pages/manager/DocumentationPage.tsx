// Espace manager : « Documentation client » — regroupe, par client, toutes les
// demandes remontées (tickets de retour dev issus des points clients) avec leur
// statut et leur suivi de résolution. Construit une base de connaissances claire
// à partir des points exportés par chaque client (aucune saisie supplémentaire).
import { useMemo, useState } from 'react';
import { Building2, ChevronDown, Search } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { TICKET_STATUS_COLORS } from '../../data/seed';
import { StatusBadge } from '../../components/Badge';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { formatDate } from '../../utils/format';
import { Ticket } from '../../types';

export function DocumentationPage() {
  const { tickets, loading } = useAppData();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  // Regroupe par client les tickets rattachés à un client (demandes clients).
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byClient = new Map<string, Ticket[]>();
    tickets
      .filter((t) => t.clientNom && (!q || t.clientNom.toLowerCase().includes(q)))
      .forEach((t) => {
        const list = byClient.get(t.clientNom!) ?? [];
        list.push(t);
        byClient.set(t.clientNom!, list);
      });
    return [...byClient.entries()]
      .map(([client, items]) => ({
        client,
        items: items.slice().sort((a, b) => (a.dateCreation < b.dateCreation ? 1 : -1)),
        resolus: items.filter((t) => t.statut === 'Validé').length
      }))
      .sort((a, b) => a.client.localeCompare(b.client));
  }, [tickets, search]);

  if (loading) return <TableSkeleton columns="1fr" columnCount={1} rows={5} minWidth={600} />;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-ink-muted">Base de connaissances : toutes les demandes remontées par chaque client et leur résolution.</div>
        <div className="flex h-[42px] min-w-[220px] max-w-[340px] flex-1 items-center gap-2.5 rounded-2xl bg-white px-3.5 shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <Search width={16} height={16} className="text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un client..."
            className="flex-1 border-none bg-transparent text-[13px] text-ink outline-none"
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-[24px] bg-white border border-border p-8 text-center text-[13px] text-ink-muted shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          Aucune demande rattachée à un client pour le moment.
          <div className="mt-1 text-[12px]">
            Les demandes apparaissent ici après un import « demande client » (côté technicien). Nécessite la migration
            <span className="font-semibold"> dev_ticket_import.sql</span>.
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((g) => {
            const isOpen = open === g.client;
            return (
              <div key={g.client} className="overflow-hidden rounded-[20px] bg-white border border-border shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : g.client)}
                  className="flex w-full items-center gap-3 px-[22px] py-[18px] text-left transition-colors hover:bg-brand-sage/5"
                >
                  <div className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-brand-sage/15">
                    <Building2 width={18} height={18} strokeWidth={2.25} className="text-brand-forest" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-black uppercase text-ink">{g.client}</div>
                    <div className="text-[12px] text-ink-muted">
                      {g.items.length} demande{g.items.length > 1 ? 's' : ''} · {g.resolus} résolue{g.resolus > 1 ? 's' : ''}
                    </div>
                  </div>
                  <ChevronDown width={18} height={18} className={`flex-none text-ink-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                  <div className="flex flex-col gap-3 border-t border-border-hairline bg-app/40 p-[18px]">
                    {g.items.map((t) => {
                      const sc = TICKET_STATUS_COLORS[t.statut];
                      return (
                        <div key={t.id} className="rounded-2xl bg-white border border-border-hairline p-4">
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[13px] font-bold text-ink">
                              {t.id} · {t.titre}
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge label={t.statut} bg={sc.bg} color={sc.color} />
                              <span className="text-[11.5px] text-ink-muted">{formatDate(t.dateCreation)}</span>
                            </div>
                          </div>
                          <div className="mb-2 text-[12.5px] leading-relaxed text-ink-soft">{t.description}</div>
                          {/* Suivi de résolution : la timeline d'actions du ticket. */}
                          {(t.historique ?? []).length > 0 && (
                            <div className="border-t border-border-hairline pt-2">
                              <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.03em] text-ink-muted">Suivi</div>
                              <div className="flex flex-col gap-1">
                                {t.historique.map((h, i) => (
                                  <div key={i} className="text-[11.5px] text-ink-muted">
                                    <span className="font-semibold text-ink">{h.utilisateur}</span> {h.action}{' '}
                                    <span className="text-ink-muted">· {formatDate(h.date)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
