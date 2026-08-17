// Espace développeur : tableau de bord (tickets par statut, indicateurs).
import { CheckCircle2, CircleAlert, Clock, Loader } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/StatCard';
import { avgResolutionDays, resolvedInLatestMonth } from '../../data/seed';
import { TicketStatus } from '../../types';
import { StatCardsSkeleton } from '../../components/skeletons/StatCardsSkeleton';
import { MetricTilesSkeleton, FeedListSkeleton } from '../../components/skeletons/CardSkeleton';

export function DeveloppeurDashboardPage() {
  const { user } = useAuth();
  const { tickets, feedback, loading } = useAppData();
  if (loading || !user) {
    return (
      <div className="animate-fadeIn">
        <StatCardsSkeleton count={4} showPct={false} />
        <MetricTilesSkeleton count={3} />
        <FeedListSkeleton rows={3} />
      </div>
    );
  }

  const myTickets = tickets.filter((t) => t.assigneAId === user.id);

  //  les 4 cartes reflètent maintenant le cycle signalé -> en analyse -> en correction -> à tester/validé.
  const counts: Record<TicketStatus, number> = { 'Signalé': 0, 'En analyse': 0, 'En correction': 0, 'À tester': 0, 'Validé': 0 };
  myTickets.forEach((t) => counts[t.statut]++);
  const statCards = [
    { label: 'Signalés', value: counts['Signalé'], icon: CircleAlert, color: '#9C7A16', bgSoft: '#FBF3DE' },
    { label: 'En correction', value: counts['En correction'], icon: Loader, color: '#2E7D5B', bgSoft: '#E7F2EC' },
    { label: 'À tester', value: counts['À tester'], icon: Clock, color: '#7A4FA6', bgSoft: '#F1ECF8' },
    { label: 'Validés', value: counts['Validé'], icon: CheckCircle2, color: '#0F4030', bgSoft: '#E3F0E8' }
  ];

  const resolved = counts['Validé'];
  const resolutionRate = myTickets.length ? Math.round((resolved / myTickets.length) * 100) + '%' : '—';
  const avgResolution = myTickets.length ? avgResolutionDays(myTickets).toFixed(1).replace('.', ',') + ' jour(s)' : '—';
  const resolvedThisMonth = resolvedInLatestMonth(myTickets);

  return (
    <div className="animate-fadeIn">
      <div data-tour="dash-stats" className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {statCards.map((card, i) => (
          <div key={card.label} className={`transition-transform duration-500 ${i % 2 === 1 ? 'lg:translate-y-4' : ''}`}>
            <StatCard {...card} />
          </div>
        ))}
      </div>

      <div data-tour="dash-metrics" className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-[24px] bg-white border border-border p-[22px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Temps de résolution moyen</div>
          <div className="text-[26px] font-extrabold text-brand-deep">{avgResolution}</div>
        </div>
        <div className="rounded-[24px] bg-white border border-border p-[22px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Taux de résolution</div>
          <div className="text-[26px] font-extrabold text-brand-deep">{resolutionRate}</div>
        </div>
        <div className="rounded-[24px] bg-white border border-border p-[22px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-2.5 text-[12.5px] font-semibold text-ink-muted">Résolus ce mois</div>
          <div className="text-[26px] font-extrabold text-brand-deep">{resolvedThisMonth}</div>
        </div>
      </div>

      <div data-tour="dash-feedback" className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="mb-3.5 text-[13px] font-bold text-ink">Derniers retours développeurs</div>
        <div className="flex flex-col gap-3">
          {feedback.slice(0, 3).map((fb) => (
            <div key={fb.id} className="flex gap-3 rounded-2xl bg-app p-3.5">
              <div className="flex h-7 w-7 flex-none items-center justify-center rounded-[9px] bg-brand-sage text-[11px] font-bold text-brand-deep">
                {fb.initials}
              </div>
              <div className="flex-1">
                <div className="text-[13px] text-ink">
                  <span className="font-bold">{fb.author}</span> <span className="text-ink-muted">· {fb.date}</span>
                </div>
                <div className="mt-0.5 text-[13px] text-ink-soft">{fb.text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
