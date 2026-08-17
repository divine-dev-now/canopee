// Espace manager : tableau de bord global — adapté sur la disposition 3-colonnes
// de la maquette (transactions / revenue+sales report / donut+promo).
// Fond blanc, cartes bordées (pas de flou/ombre), typographie resserrée,
// filtre de période par défaut sur le mois en cours -> aujourd'hui.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Briefcase, Calendar, ClipboardList, Plus, Sparkles, Star, Timer } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { StatCard } from '../../components/StatCard';
import { SatisfactionChart } from '../../components/SatisfactionChart';
import { SatisfactionGauge } from '../../components/SatisfactionGauge';
import { StatCardsSkeleton } from '../../components/skeletons/StatCardsSkeleton';
import { ChartSkeleton, ListPanelSkeleton, BarsPanelSkeleton } from '../../components/skeletons/CardSkeleton';
import { Mission, MissionStatus, Ticket } from '../../types';
import { NewMissionModal } from '../../modals/manager/NewMissionModal';

// Palette de repli pour les pastilles techniciens (les comptes réels n'ont pas
// de couleur en base).
const TECH_COLORS = ['#2E7D5B', '#3E8E63', '#3B5FA6', '#9C7A16', '#7A4FA6', '#1F513A'];

const CYCLE_COLORS: Record<'actives' | 'terminees' | 'cloturees', string> = {
  actives: '#051D15',
  terminees: '#2E7D5B',
  cloturees: '#E8EEEA'
};

// Bordure et fond communs à toutes les cartes : fond blanc plein, liseré fin.
const CARD = 'rounded-[20px] bg-white border border-border p-7';
const CARD_SM = 'rounded-[20px] bg-white border border-border p-6';

const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function formatDateFr(d: Date) {
  return `${d.getDate()} ${MOIS_FR[d.getMonth()]} ${d.getFullYear()}`;
}
function toInputValue(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Fusionne quelques événements récents (rapports validés, liens générés, tickets à tester) en un seul flux, triés par date. */
function buildActivite(missions: Mission[], rapports: ReturnType<typeof useAppData>['rapports'], tickets: Ticket[]) {
  type Item = { key: string; icon: typeof ClipboardList; label: string; meta: string; date: string; statut: string; to: string };
  const items: Item[] = [];
  rapports
    .filter((r) => r.statutValidation === 'Validé')
    .forEach((r) =>
      items.push({ key: `rap-${r.id}`, icon: ClipboardList, label: `Rapport ${r.id.toUpperCase()}`, meta: r.mission, date: r.date, statut: 'Validé', to: '/manager/rapports' })
    );
  missions
    .filter((m) => m.evaluationToken)
    .forEach((m) =>
      items.push({ key: `mis-${m.id}`, icon: Star, label: "Lien d'évaluation", meta: `Mission ${m.ordre}`, date: m.dateFin, statut: 'Généré', to: '/manager/missions' })
    );
  tickets
    .filter((t) => t.statut === 'À tester')
    .forEach((t) =>
      items.push({ key: `tk-${t.id}`, icon: Sparkles, label: `Ticket ${t.id}`, meta: `Par ${t.assigneA}`, date: t.dateCreation, statut: 'À tester', to: '/manager/tickets' })
    );
  return items.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
}


/** Petit donut SVG pur (pas de lib) : segments en stroke-dasharray sur un cercle. */
function Donut({ segments, size = 168, thickness = 20 }: { segments: { value: number; color: string }[]; size?: number; thickness?: number }) {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(1, segments.reduce((s, x) => s + x.value, 0));
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#EFF3EF" strokeWidth={thickness} />
      {segments.map((seg, i) => {
        const frac = seg.value / total;
        const dash = frac * circumference;
        const circle = (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth={thickness}
            strokeDasharray={`${dash} ${circumference - dash}`}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
            className="transition-all duration-700 ease-out"
          />
        );
        offset += dash;
        return circle;
      })}
    </svg>
  );
}

/** Filtre de période, en pilule, avec repli sur 2 inputs date natifs. Défaut : 1er du mois en cours -> aujourd'hui. */
function PeriodFilter({ debut, fin, onChange }: { debut: Date; fin: Date; onChange: (debut: Date, fin: Date) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-[42px] items-center gap-2.5 rounded-xl border border-[#E7EBE7] bg-white px-4 text-[13px] font-bold text-ink transition-colors hover:border-brand-forest/40"
      >
        <Calendar width={15} height={15} strokeWidth={2.5} className="text-brand-forest" />
        {formatDateFr(debut)} — {formatDateFr(fin)}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 flex flex-col gap-3 rounded-[16px] border border-[#E7EBE7] bg-white p-4 shadow-[0_12px_36px_rgba(23,33,27,0.12)]">
          <label className="flex flex-col gap-1 text-[11.5px] font-bold uppercase tracking-wide text-ink-muted">
            Début
            <input
              type="date"
              value={toInputValue(debut)}
              max={toInputValue(fin)}
              onChange={(e) => onChange(new Date(e.target.value), fin)}
              className="rounded-lg border border-[#E7EBE7] px-2.5 py-1.5 text-[13px] font-semibold text-ink"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11.5px] font-bold uppercase tracking-wide text-ink-muted">
            Fin
            <input
              type="date"
              value={toInputValue(fin)}
              min={toInputValue(debut)}
              onChange={(e) => onChange(debut, new Date(e.target.value))}
              className="rounded-lg border border-[#E7EBE7] px-2.5 py-1.5 text-[13px] font-semibold text-ink"
            />
          </label>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-1 rounded-lg py-2 text-[12.5px] font-bold text-white"
            style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
          >
            Appliquer
          </button>
        </div>
      )}
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { missions, tickets, assistanceStats, devTicketStats, satisfaction, rapports, users, loading } = useAppData();
  const [showNewMission, setShowNewMission] = useState(false);

  // Période par défaut : du 1er jour du mois en cours à aujourd'hui.
  const today = useMemo(() => new Date(), []);
  const defaultStart = useMemo(() => new Date(today.getFullYear(), today.getMonth(), 1), [today]);
  const [periode, setPeriode] = useState<{ debut: Date; fin: Date }>({ debut: defaultStart, fin: today });

  if (loading || !satisfaction) {
    return (
      <div className="animate-fadeIn">
        <StatCardsSkeleton count={4} showPct={false} />
        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <ChartSkeleton />
          <BarsPanelSkeleton rows={5} />
          <ListPanelSkeleton rows={5} />
        </div>
      </div>
    );
  }

  // compteurs par étape du cycle, alimentent le donut "Cycle des missions".
  const missionCounts: Record<MissionStatus, number> = {
    'Planifié': 0,
    'En cours': 0,
    'Terminé': 0,
    "En cours d'évaluation": 0,
    'Clôturé': 0,
    'Annulé': 0
  };
  missions.forEach((m) => missionCounts[m.statut]++);

  const missionsActives = missionCounts['Planifié'] + missionCounts['En cours'];
  const missionsTerminees = missionCounts['Terminé'] + missionCounts["En cours d'évaluation"];
  const missionsCloturees = missionCounts['Clôturé'];
  const totalCycle = missionsActives + missionsTerminees + missionsCloturees + missionCounts['Annulé'];

  const ticketsATester = tickets.filter((t) => t.statut === 'À tester').length;
  const satisfactionPct = Math.round((satisfaction.overallScore / 5) * 100);

  const heroCards = [
    { label: 'Missions actives', value: String(missionsActives), icon: Briefcase, color: '#2E7D5B', bgSoft: '#E7F2EC', to: '/manager/missions' },
    { label: 'Satisfaction', value: `${satisfactionPct}%`, icon: Star, color: '#0F4030', bgSoft: '#E3F0E8', to: '/manager/missions' }
  ];
  const smallStatCards = [
    { label: 'Tickets non attribués', value: assistanceStats?.nonAttribues ?? 0, icon: ClipboardList, color: '#9C7A16', bgSoft: '#FBF3DE', to: '/manager/tickets-assistance' },
    { label: 'Corrections à tester', value: ticketsATester, icon: Timer, color: '#7A4FA6', bgSoft: '#F1ECF8', to: '/manager/tickets' }
  ];

  const activite = buildActivite(missions, rapports, tickets);

  const satisfactionByTech = Object.entries(satisfaction.seriesByTech)
    .map(([personId, series], i) => {
      const u = users.find((x) => x.id === personId);
      const last = series[series.length - 1] ?? 0;
      return { id: personId, name: u?.nom ?? 'Technicien', color: TECH_COLORS[i % TECH_COLORS.length], score: last };
    })
    .sort((a, b) => b.score - a.score);

  // Séries pour la courbe d'évolution (une ligne par technicien) — données réelles.
  const chartTechs = satisfactionByTech.map(({ id, name, color }) => ({ id, name, color }));

  return (
    <div className="animate-fadeIn bg-white p-1">
      {/* En-tête */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[24px] font-black tracking-tight text-ink"></div>
          <div className="text-[13px] font-medium text-ink-muted"></div>
        </div>
        <div className="flex items-center gap-3">
          <div data-tour="dash-period">
            <PeriodFilter debut={periode.debut} fin={periode.fin} onChange={(debut, fin) => setPeriode({ debut, fin })} />
          </div>
          <button
            type="button"
            data-tour="dash-newmission"
            onClick={() => setShowNewMission(true)}
            className="flex h-[42px] items-center gap-2 rounded-xl px-[18px] text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
            style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
          >
            <Plus width={15} height={15} strokeWidth={2.5} />
            Créer une mission
          </button>
        </div>
      </div>

      {/* Ligne du haut : 2 hero cards + 2 petites cards + donut */}
      <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div data-tour="dash-hero" className="grid grid-cols-2 gap-5 xl:col-span-8">
          {heroCards.map(({ to, ...c }) => (
            <div key={c.label} className={CARD_SM + ' cursor-pointer transition-all hover:border-brand-mid hover:bg-brand-sage/5'} onClick={() => navigate(to)}>
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-[12px]" style={{ background: c.bgSoft }}>
                <c.icon width={18} height={18} strokeWidth={2.5} style={{ color: c.color }} />
              </div>
              <div className="text-[25px] font-bold uppercase tracking-wide text-ink-muted">{c.label}</div>
              <div className="mt-1.5 text-[38px] font-black tracking-tight text-ink">{c.value}</div>
            </div>
          ))}
          {smallStatCards.map(({ to, ...card }) => (
            <div key={card.label} className="h-full">
              <StatCard {...card} onClick={() => navigate(to)} />
            </div>
          ))}
        </div>

        {/* Donut : cycle des missions */}
        <div data-tour="dash-cycle" className={`flex flex-col items-center justify-center ${CARD_SM} xl:col-span-4 cursor-pointer transition-all hover:border-brand-mid hover:bg-brand-sage/5`} onClick={() => navigate('/manager/missions')}>
          <div className="mb-4 self-start text-[25px] font-extrabold tracking-tight text-ink">Cycle des missions</div>
          <div className="relative flex items-center justify-center">
            <Donut
              segments={[
                { value: missionsActives, color: CYCLE_COLORS.actives },
                { value: missionsTerminees, color: CYCLE_COLORS.terminees },
                { value: missionsCloturees || 0.0001, color: CYCLE_COLORS.cloturees }
              ]}
            />
            <div className="absolute flex flex-col items-center">
              <div className="text-[20px] font-bold uppercase tracking-wide text-ink-muted">Total</div>
              <div className="text-[24px] font-black tracking-tight text-ink">{totalCycle}</div>
            </div>
          </div>
          <div className="mt-5 flex w-full flex-col gap-2.5">
            <div className="flex items-center justify-between text-[20px] font-bold text-ink-muted">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CYCLE_COLORS.actives }} /> En cours</span>
              <span className="text-ink">{missionsActives}</span>
            </div>
            <div className="flex items-center justify-between text-[20px] font-bold text-ink-muted">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CYCLE_COLORS.terminees }} /> Terminées</span>
              <span className="text-ink">{missionsTerminees}</span>
            </div>
            <div className="flex items-center justify-between text-[20px] font-bold text-ink-muted">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full border border-ink/10" style={{ background: CYCLE_COLORS.cloturees }} /> Clôturées</span>
              <span className="text-ink">{missionsCloturees}</span>
            </div>
          </div>
        </div>
      </div>

      
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Colonne 1 : Activité récente */}
        <div data-tour="dash-activite" className={`flex flex-col ${CARD} xl:col-span-4`}>
          <div className="mb-6 text-[28px] font-extrabold tracking-tight text-ink">Activité récente</div>
          <div className="flex flex-col gap-4">
            {activite.length === 0 && <div className="text-[20px] text-ink-muted">Aucune activité récente.</div>}
            {activite.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex w-full items-center gap-3.5 border-b border-[#F0F3F0] pb-4 text-left transition-colors last:border-0 last:pb-0 hover:opacity-80"
              >
                <div className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] border border-[#E7EBE7] bg-[#FAFBFA]">
                  <item.icon width={16} height={16} strokeWidth={2.5} className="text-brand-deep" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[20px] font-bold text-ink">{item.label}</div>
                  <div className="truncate text-[17px] text-ink-muted">{item.meta}</div>
                </div>
                <div className="flex-none text-right">
                  <div className="text-[16px] font-bold text-brand-forest">{item.statut}</div>
                  <div className="text-[16px] text-ink-muted">{item.date}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Colonne 2 : Évolution de la satisfaction (courbe par technicien) + Indicateurs qualité */}
        <div data-tour="dash-satisfaction" className="flex flex-col gap-6 xl:col-span-5">
          <SatisfactionChart
            techs={chartTechs}
            seriesByTech={satisfaction.seriesByTech}
            title="Évolution de la satisfaction"
            subtitle="Note moyenne client par technicien, par mois"
          />

          {devTicketStats && assistanceStats && (
            <div className={CARD}>
              <div className="mb-5 text-[25px] font-extrabold tracking-tight text-ink">Indicateurs qualité</div>
              <div className="flex flex-col gap-5">
                {/* Durées : pas de barre (aucune cible de référence) — valeur seule. */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-app p-4">
                    <div className="text-[16px] font-bold text-ink-muted">Temps de prise en charge</div>
                    <div className="mt-1 text-[26px] font-black text-brand-deep">{assistanceStats.tempsMoyenPriseEnCharge} h</div>
                    <div className="text-[13px] text-ink-muted">assistance (moyenne)</div>
                  </div>
                  <div className="rounded-2xl bg-app p-4">
                    <div className="text-[16px] font-bold text-ink-muted">Temps de traitement</div>
                    <div className="mt-1 text-[26px] font-black text-brand-deep">{devTicketStats.tempsMoyenTraitement} j</div>
                    <div className="text-[13px] text-ink-muted">correction dev (moyenne)</div>
                  </div>
                </div>
                {/* Taux : une vraie proportion (0-100%) -> barre fidèle. */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[18px] font-bold text-ink-muted">Validés du 1er coup</span>
                    <span className="text-[20px] font-black text-brand-deep">{devTicketStats.tauxValidationPremierCoup}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F0F3F0]">
                    <div
                      className="h-full rounded-full bg-brand-forest transition-[width] duration-700"
                      style={{ width: `${Math.max(0, Math.min(100, devTicketStats.tauxValidationPremierCoup))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Colonne 3 : Satisfaction client globale (diagramme) + carte promo */}
        <div className="flex flex-col gap-6 xl:col-span-3">
          <div data-tour="dash-gauge">
            <SatisfactionGauge
              score={satisfaction.overallScore}
              title="Satisfaction client globale"
              caption="Moyenne de toutes les évaluations clients"
            />
          </div>

          {/* Carte promo, façon "Level up your sales" */}
          <div
            className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[20px] p-6 text-white"
            style={{ background: 'linear-gradient(160deg,#051D15,#114232 65%,#3E8E63)' }}
          >
            <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
            <div>
              <div className="text-[25px] font-black leading-snug tracking-tight">Optimisez le suivi de vos interventions</div>
              <div className="mt-2 text-[18px] font-medium leading-relaxed text-white/70">
                Anticipez la charge de vos équipes et suivez la satisfaction client en un coup d'œil.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowNewMission(true)}
              className="mt-6 flex items-center justify-center gap-2 self-start rounded-xl bg-white/15 px-4 py-2.5 text-[15px] font-bold text-white transition-colors hover:bg-white/25"
            >
              Créer une mission
              <ArrowUpRight width={14} height={14} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>

      {showNewMission && <NewMissionModal onClose={() => setShowNewMission(false)} />}
    </div>
  );
}
