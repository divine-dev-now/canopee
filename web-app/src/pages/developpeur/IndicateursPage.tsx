// Espace développeur : indicateurs personnels de résolution de tickets.
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { avgResolutionDays, MONTHS, monthlyResolvedCounts } from '../../data/seed';
import { MetricTilesSkeleton, VerticalBarsSkeleton } from '../../components/skeletons/CardSkeleton';
import { useBackendChart } from '../../api/charts';

export function DeveloppeurIndicateursPage() {
  const { user } = useAuth();
  const { tickets, loading } = useAppData();
  // Diagramme matplotlib généré côté backend (null en mode mock -> barres CSS locales de repli).
  const backendChartUrl = useBackendChart('/dashboard/charts/tickets-mensuels');
  if (!user) return null;
  if (loading) {
    return (
      <div className="animate-fadeIn">
        <MetricTilesSkeleton count={3} big />
        <VerticalBarsSkeleton bars={6} />
      </div>
    );
  }

  const myTickets = tickets.filter((t) => t.assigneAId === user.id);
  const resolved = myTickets.filter((t) => t.statut === 'Validé').length; // RG17 — "Validé" est le seul statut terminal
  const resolutionRate = myTickets.length ? Math.round((resolved / myTickets.length) * 100) + '%' : '—';
  const avgResolution = myTickets.length ? avgResolutionDays(myTickets).toFixed(1).replace('.', ',') + ' jour(s)' : '—';
  const ticketsHandled = myTickets.length;

  const counts = monthlyResolvedCounts(myTickets);
  const maxCount = Math.max(1, ...counts);
  const monthlyBars = MONTHS.map((label, i) => ({ label, count: counts[i], height: Math.round((counts[i] / maxCount) * 130) }));

  return (
    <div className="animate-fadeIn">
      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-[24px] bg-white border border-border p-[22px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Temps de résolution moyen</div>
          <div className="text-[30px] font-extrabold text-brand-deep">{avgResolution}</div>
        </div>
        <div className="rounded-xl2 bg-white p-[22px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Taux de résolution</div>
          <div className="text-[30px] font-extrabold text-brand-deep">{resolutionRate}</div>
        </div>
        <div className="rounded-xl2 bg-white p-[22px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Tickets traités (total)</div>
          <div className="text-[30px] font-extrabold text-brand-deep">{ticketsHandled}</div>
        </div>
      </div>

      <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="mb-1 text-[13px] font-bold text-ink">Tickets résolus par mois</div>
        <div className="mb-[18px] text-xs text-ink-muted">Six derniers mois</div>
        {backendChartUrl ? (
          // Version "pro" dessinée par le backend (matplotlib, SVG vectoriel).
          <img src={backendChartUrl} alt="Tickets résolus par mois" className="w-full" />
        ) : (
          // Repli local (mode mock, backend éteint) : barres CSS.
          <div className="flex h-[160px] items-end gap-[18px]">
            {monthlyBars.map((b) => (
              <div key={b.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="text-[11.5px] font-bold text-ink">{b.count}</div>
                <div
                  className="w-full max-w-[36px] rounded-t-lg bg-brand-forest transition-[height] duration-700 ease-out"
                  style={{ height: `${b.height}px` }}
                />
                <div className="text-[11px] text-ink-muted">{b.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
