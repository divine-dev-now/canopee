// Espace technicien : tableau de bord (missions, tickets, indicateurs personnels).
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Loader, XCircle } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/StatCard';
import { SatisfactionGauge } from '../../components/SatisfactionGauge';
import { SatisfactionChart } from '../../components/SatisfactionChart';
import { TICKET_STATUS_COLORS, MISSION_STATUS_COLORS } from '../../data/seed';
import { MissionStatus, TicketStatus } from '../../types';
import { StatCardsSkeleton } from '../../components/skeletons/StatCardsSkeleton';
import { GaugeSkeleton, ChartSkeleton, ListPanelSkeleton, CardSkeleton } from '../../components/skeletons/CardSkeleton';
import { Skeleton } from '../../components/Skeleton';

export function TechnicienDashboardPage() {
  const { user } = useAuth();
  const { missions, tickets, rapports, satisfaction, loading } = useAppData();
  if (loading || !user) {
    return (
      <div className="animate-fadeIn">
        <StatCardsSkeleton count={4} showPct={false} />
        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <GaugeSkeleton />
          <div className="lg:col-span-2">
            <ChartSkeleton />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1.7fr]">
          <ListPanelSkeleton rows={4} />
          <CardSkeleton>
            <Skeleton className="mb-3.5 h-3.5 w-32" />
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-[52px] w-full rounded-2xl" />
              ))}
            </div>
          </CardSkeleton>
        </div>
      </div>
    );
  }

  // Identité réelle du technicien connecté (plus de correspondance sur les ids mock t1..t6).
  const me = { id: user.id, name: user.nom, color: '#2E7D5B' };
  const myMissions = missions.filter((m) => m.techIds.includes(user.id));
  const myTickets = tickets.filter((t) => t.signaleParId === user.id);

  // RG8 : voir la même remarque que le dashboard manager sur le choix des 4 cartes affichées.
  const counts: Record<MissionStatus, number> = {
    'Planifié': 0,
    'En cours': 0,
    'Terminé': 0,
    "En cours d'évaluation": 0,
    'Clôturé': 0,
    'Annulé': 0
  };
  myMissions.forEach((m) => counts[m.statut]++);
  const statCards = [
    { label: 'En cours', value: counts['En cours'], icon: Loader, color: '#2E7D5B', bgSoft: '#E7F2EC' },
    { label: 'Clôturées', value: counts['Clôturé'], icon: CheckCircle2, color: '#0F4030', bgSoft: '#E3F0E8' },
    { label: 'Planifiées', value: counts['Planifié'], icon: Clock, color: '#3B5FA6', bgSoft: '#EAF0FB' },
    { label: 'Annulées', value: counts['Annulé'], icon: XCircle, color: '#B2543D', bgSoft: '#F5E7E1' }
  ];

  // Satisfaction réelle : série du technicien (clé = son UUID) agrégée par le
  // backend depuis les évaluations clients ; repli sur le score global.
  const mySeries = satisfaction?.seriesByTech[user.id] ?? [];
  // Aucune évaluation reçue -> 0 (et non le score global) : un nouveau technicien
  // ne doit pas hériter d'une note qu'il n'a jamais obtenue.
  const satisfactionScore = mySeries.length ? mySeries[mySeries.length - 1] : 0;
  const hasEval = mySeries.length > 0;

  // Évaluations clients reçues sur mes missions (via les rapports qui portent l'éval).
  const myEvaluations = rapports
    .filter((r) => r.technicienId === user.id && r.evaluationNote != null)
    .map((r) => ({ id: r.id, client: missions.find((m) => m.titre === r.mission)?.client ?? r.mission, note: r.evaluationNote as number, comment: r.evaluationCommentaire }))
    .slice(0, 6);

  const ticketCounts: Record<TicketStatus, number> = { 'Signalé': 0, 'En analyse': 0, 'En correction': 0, 'À tester': 0, 'Validé': 0 };
  myTickets.forEach((t) => ticketCounts[t.statut]++);
  const ticketStatusRows = (Object.keys(ticketCounts) as TicketStatus[]).map((k) => ({
    label: k,
    value: ticketCounts[k],
    color: TICKET_STATUS_COLORS[k].color
  }));

  // Missions actives/à venir RÉELLES (planifiées ou en cours), les plus proches d'abord.
  const upcomingMissions = myMissions
    .filter((m) => m.statut === 'Planifié' || m.statut === 'En cours')
    .slice()
    .sort((a, b) => (a.dateDebut < b.dateDebut ? -1 : a.dateDebut > b.dateDebut ? 1 : 0))
    .slice(0, 4);

  return (
    <div className="animate-fadeIn">
      <div data-tour="dash-stats" className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {statCards.map((card, i) => (
          <div key={card.label} className={`transition-transform duration-500 ${i % 2 === 1 ? 'lg:translate-y-4' : ''}`}>
            <StatCard {...card} />
          </div>
        ))}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5">
          <div data-tour="dash-gauge">
            <SatisfactionGauge
              score={satisfactionScore}
              title="Ma satisfaction client"
              caption={hasEval ? 'Moyenne des notes clients sur mes missions' : 'Aucune évaluation client pour le moment'}
            />
          </div>
          {/* Lignes d'évaluation client (hôtels/restaurants) reçues sur mes missions. */}
          <div data-tour="dash-evals" className="rounded-[24px] bg-white border border-border p-5 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
            <div className="mb-3 text-[13px] font-bold text-ink">Évaluations clients reçues</div>
            {myEvaluations.length === 0 ? (
              <div className="text-[12px] text-ink-muted">Aucune évaluation pour le moment.</div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {myEvaluations.map((e) => (
                  <div key={e.id} className="flex items-start justify-between gap-2 border-b border-[#F0F3F0] pb-2 text-[12.5px] last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-ink">{e.client}</div>
                      {e.comment && <div className="truncate text-ink-muted">« {e.comment} »</div>}
                    </div>
                    <span className="flex-none text-brand-mid" title={`${e.note}/5`}>
                      {'★'.repeat(e.note)}
                      {'☆'.repeat(5 - e.note)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div data-tour="dash-chart" className="lg:col-span-2">
          <SatisfactionChart
            techs={[me]}
            seriesByTech={{ [user.id]: mySeries }}
            title="Évolution de ma satisfaction"
            subtitle="Note moyenne client par mois"
            showLegend={false}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1.7fr]">
        <div data-tour="dash-tickets" className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-[18px] text-[13px] font-bold text-ink">Mes tickets d'assistance</div>
          <div className="text-[34px] font-extrabold text-brand-deep">{myTickets.length}</div>
          <div className="mb-4 text-xs text-ink-muted">tickets créés</div>
          <div className="flex flex-col gap-2.5">
            {ticketStatusRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between text-[12.5px]">
                <div className="flex items-center gap-2 text-ink-muted">
                  <div className="h-2 w-2 rounded-full" style={{ background: row.color }} />
                  {row.label}
                </div>
                <div className="font-bold text-ink">{row.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div data-tour="dash-upcoming" className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="text-[13px] font-bold text-ink">Missions à venir</div>
            <Link to="/technicien/missions" className="text-xs font-bold text-brand-forest">
              Voir tout →
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {upcomingMissions.length === 0 && <div className="text-[12.5px] text-ink-muted">Aucune mission planifiée ou en cours.</div>}
            {upcomingMissions.map((m) => {
              const sc = MISSION_STATUS_COLORS[m.statut];
              return (
                <div key={m.id} className="flex items-center gap-3.5 rounded-2xl bg-app p-3.5">
                  <div className="w-[92px] flex-none text-[12px] font-bold text-brand-forest">{m.dateDebut}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-ink">{m.titre}</div>
                    <div className="truncate text-xs text-ink-muted">{m.client}</div>
                  </div>
                  <span className="flex-none rounded-lg px-2 py-[3px] text-[10.5px] font-bold" style={{ background: sc.bg, color: sc.color }}>
                    {m.statut}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
