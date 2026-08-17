// Espace technicien : liste de MES missions (avec statut), détail + actions
// (démarrer / terminer / rédiger le rapport) et tickets à valider.
// L'agenda hebdomadaire vit sur la page Planning dédiée — ici c'est la liste
// complète des missions assignées, tous statuts, la plus utile au quotidien.
import { useMemo, useState } from 'react';
import { CalendarClock, CheckSquare, ClipboardList, Plus, Wrench } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { MISSION_STATUS_COLORS, PRIO_COLORS, initials } from '../../data/seed';
import { personName, personColor } from '../../data/team';
import { hasPermission } from '../../data/permissions';
import { StatCard } from '../../components/StatCard';
import { TechAvatar } from '../../components/TechAvatar';
import { MissionStepper } from '../../components/MissionStepper';
import { StatusBadge } from '../../components/Badge';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { NewRapportModal } from '../../modals/technicien/NewRapportModal';
import { NewMissionModal } from '../../modals/manager/NewMissionModal';
import { Mission, MissionStatus } from '../../types';
import { formatDate } from '../../utils/format';

// Ordre d'affichage : le technicien voit d'abord ce qui l'occupe (en cours,
// planifié), puis ce qui est derrière lui (terminé, évaluation, clôturé, annulé).
const STATUS_ORDER: Record<MissionStatus, number> = {
  'En cours': 0,
  'Planifié': 1,
  'Terminé': 2,
  "En cours d'évaluation": 3,
  'Clôturé': 4,
  'Annulé': 5
};

export function TechnicienMissionsPage() {
  const { user } = useAuth();
  const { missions, rapports, tickets, users, loading, demarrerMission, terminerMission, validateOrRejectTicket, confirm, confirmMotif } = useAppData();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRapport, setShowRapport] = useState(false);
  const [showNewMission, setShowNewMission] = useState(false);
  // Droit "manager" éventuellement accordé individuellement à ce technicien.
  const canCreateMission = hasPermission(user, 'missions.creer');

  const myMissions = useMemo(
    () =>
      user
        ? missions
            .filter((m) => m.techIds.includes(user.id))
            .slice()
            // Statut (actives d'abord) puis date de début décroissante.
            .sort((a, b) => STATUS_ORDER[a.statut] - STATUS_ORDER[b.statut] || (a.dateDebut < b.dateDebut ? 1 : a.dateDebut > b.dateDebut ? -1 : 0))
        : [],
    [missions, user]
  );

  if (!user) return null;
  if (loading) return <TableSkeleton columns="1fr 1fr 1fr 1fr" columnCount={4} rows={5} minWidth={720} />;

  const selected: Mission | undefined = myMissions.find((m) => m.id === selectedId) ?? myMissions.find((m) => m.statut === 'En cours') ?? myMissions[0];
  const today = new Date().toISOString().slice(0, 10);

  // RG8 — démarrer une mission. Démarrage ANTICIPÉ (avant la date de début) => motif obligatoire ; sinon simple confirmation.
  const handleDemarrer = async () => {
    if (!selected) return;
    const anticipe = !!selected.dateDebut && today < selected.dateDebut;
    try {
      if (anticipe) {
        const motif = await confirmMotif({
          title: 'Démarrage anticipé',
          message: `Cette mission est prévue à partir du ${selected.dateDebut}. Vous la démarrez avant la date prévue — indiquez le motif (transmis au manager).`,
          confirmLabel: 'Démarrer',
          placeholder: 'Motif du démarrage anticipé…'
        });
        if (motif === null) return;
        await demarrerMission(selected.id, motif);
      } else {
        if (!(await confirm({ title: 'Démarrer la mission ?', message: `« ${selected.titre} » passera au statut « En cours ».`, confirmLabel: 'Démarrer' }))) return;
        await demarrerMission(selected.id);
      }
    } catch {
      /* toast d'erreur déjà affiché */
    }
  };

  // RG8 — terminer une mission. Fin ANTICIPÉE (avant la date de fin) => motif obligatoire ; sinon confirmation.
  const handleTerminer = async () => {
    if (!selected) return;
    const anticipe = !!selected.dateFin && today < selected.dateFin;
    try {
      if (anticipe) {
        const motif = await confirmMotif({
          title: 'Arrêt anticipé de la mission',
          message: `Cette mission est prévue jusqu'au ${selected.dateFin}. Vous la terminez avant la date prévue — indiquez le motif de cet arrêt prématuré (transmis au manager).`,
          confirmLabel: 'Terminer',
          placeholder: "Motif de l'arrêt anticipé…"
        });
        if (motif === null) return;
        await terminerMission(selected.id, motif);
      } else {
        if (!(await confirm({ title: 'Terminer la mission ?', message: `« ${selected.titre} » passera au statut « Terminé ».`, confirmLabel: 'Terminer' }))) return;
        await terminerMission(selected.id);
      }
    } catch {
      /* toast d'erreur déjà affiché */
    }
  };

  const rapportsFait = new Set(rapports.filter((r) => r.technicienId === user.id).map((r) => r.mission));
  const selectedHasRapport = selected ? rapportsFait.has(selected.titre) : false;
  const aRediger = myMissions.filter((m) => (m.statut === 'Terminé' || m.statut === 'En cours') && !rapportsFait.has(m.titre)).length;
  const enCours = myMissions.filter((m) => m.statut === 'En cours').length;
  const planifiees = myMissions.filter((m) => m.statut === 'Planifié').length;
  const myTicketsATester = tickets.filter((t) => t.signaleParId === user.id && t.statut === 'À tester');

  const statCards = [
    { label: 'En cours', value: enCours, icon: Wrench, color: '#2E7D5B', bgSoft: '#E7F2EC' },
    { label: 'Planifiées', value: planifiees, icon: CalendarClock, color: '#3B5FA6', bgSoft: '#EAF0FB' },
    { label: 'Rapports à rédiger', value: aRediger, icon: ClipboardList, color: '#9C7A16', bgSoft: '#FBF3DE' },
    { label: 'Corrections à tester', value: myTicketsATester.length, icon: CheckSquare, color: '#0F4030', bgSoft: '#E3F0E8' }
  ];

  return (
    <div className="animate-fadeIn">
      {/* Droit "Créer une mission" accordé individuellement (division du rôle manager). */}
      {canCreateMission && (
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowNewMission(true)}
            className="flex h-[42px] items-center gap-2 rounded-xl px-[18px] text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
            style={{ background: 'linear-gradient(135deg,#051D15,#2E7D5B)' }}
          >
            <Plus width={15} height={15} strokeWidth={2.5} />
            Créer une mission
          </button>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {statCards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Liste de MES missions (toutes, avec statut) — sélectionnable. */}
        <div className="rounded-[24px] bg-white border border-border p-5 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-[13px] font-bold text-ink">Mes missions</div>
            <span className="rounded-full bg-app px-2.5 py-0.5 text-[11.5px] font-bold text-ink-muted">{myMissions.length}</span>
          </div>
          {myMissions.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-ink-muted">Aucune mission assignée pour le moment.</div>
          ) : (
            <div className="flex max-h-[520px] flex-col gap-2.5 overflow-y-auto pr-1">
              {myMissions.map((m) => {
                const sc = MISSION_STATUS_COLORS[m.statut];
                const active = selected?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`flex flex-col gap-2 rounded-2xl border p-3.5 text-left transition-all duration-150 ${
                      active ? 'border-brand-forest bg-brand-sage/10 ring-1 ring-brand-forest' : 'border-border-hairline bg-white hover:bg-brand-sage/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-bold uppercase text-ink">{m.titre}</div>
                        <div className="truncate text-[11.5px] uppercase text-ink-muted">{m.client}</div>
                      </div>
                      <StatusBadge label={m.statut} bg={sc.bg} color={sc.color} />
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-ink-muted">
                      <span className="font-semibold text-ink-muted">#{m.ordre}</span>
                      <span>·</span>
                      <span>{m.types?.length ? m.types.join(' · ') : m.type}</span>
                      <span className="ml-auto whitespace-nowrap">
                        {formatDate(m.dateDebut)} → {formatDate(m.dateFin)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Panneau de détail — mission sélectionnée dans la liste. */}
        <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)] lg:sticky lg:top-6 lg:self-start">
          {!selected ? (
            <div className="text-[13px] text-ink-muted">Sélectionnez une mission pour voir son détail.</div>
          ) : (
            <>
              <div className="mb-1 flex items-start justify-between gap-2">
                <div className="text-[15px] font-extrabold leading-snug text-ink">{selected.titre}</div>
                <StatusBadge label={selected.statut} bg={MISSION_STATUS_COLORS[selected.statut].bg} color={MISSION_STATUS_COLORS[selected.statut].color} />
              </div>
              <div className="mb-4 text-[12.5px] text-ink-muted">
                #{selected.ordre} · {selected.client}
              </div>

              <div className="mb-4 flex flex-wrap gap-4 text-[12.5px]">
                <div>
                  <div className="text-ink-muted">Type</div>
                  <div className="font-semibold text-ink">{selected.types?.length ? selected.types.join(' · ') : selected.type}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Période</div>
                  <div className="font-semibold text-ink">
                    {selected.dateDebut} → {selected.dateFin}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Priorité</div>
                  <div className="font-bold" style={{ color: PRIO_COLORS[selected.priorite] }}>
                    {selected.priorite}
                  </div>
                </div>
              </div>

              <div className="mb-5">
                <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-muted">Techniciens assignés</div>
                <div className="flex flex-wrap gap-2">
                  {selected.techIds.map((id) => {
                    const nom = personName(users, id);
                    return (
                      <span key={id} className="flex items-center gap-1.5 rounded-full bg-app px-2.5 py-1 text-[11.5px] font-semibold text-ink">
                        <TechAvatar name={nom} color={personColor(id)} initials={initials(nom)} />
                        {nom}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="mb-5 overflow-x-auto">
                <MissionStepper current={selected.statut} size="sm" />
              </div>

              <div className="flex flex-col gap-2">
                {selected.statut === 'Planifié' && (
                  <button
                    type="button"
                    onClick={handleDemarrer}
                    className="h-[42px] rounded-xl px-4 text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
                    style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
                  >
                    Démarrer la mission
                  </button>
                )}
                {selected.statut === 'En cours' && (
                  <button
                    type="button"
                    onClick={handleTerminer}
                    className="h-[42px] rounded-xl px-4 text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg,#051D15,#2E7D5B)' }}
                  >
                    Terminer la mission
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRapport(true)}
                  disabled={selectedHasRapport}
                  title={selectedHasRapport ? 'Un rapport existe déjà pour cette mission.' : undefined}
                  className="h-[42px] rounded-xl border border-border-input bg-white px-4 text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {selectedHasRapport ? 'Rapport déjà rédigé' : 'Rédiger le rapport'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* RG20 : seul le technicien peut valider ou renvoyer un ticket "À tester". */}
      <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="mb-4 text-[13px] font-bold text-ink">Tickets de retour développeur à valider ({myTicketsATester.length})</div>
        {myTicketsATester.length === 0 ? (
          <div className="text-[12.5px] text-ink-muted">Aucun ticket en attente de validation.</div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {myTicketsATester.map((t) => {
              const sc = MISSION_STATUS_COLORS['Terminé']; // teinte neutre "à tester" alignée sur le reste de la palette
              return (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-app p-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-ink">
                      {t.id} · {t.titre}
                    </div>
                    <div className="text-[11.5px] text-ink-muted">Assigné à {t.assigneA}</div>
                  </div>
                  <StatusBadge label={t.statut} bg={sc.bg} color={sc.color} />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => validateOrRejectTicket(t.id, 'valider')}
                      className="h-8 rounded-[9px] bg-status-successBg px-3 text-[11.5px] font-bold text-brand-forest transition-transform duration-150 active:scale-95"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => validateOrRejectTicket(t.id, 'renvoyer')}
                      className="h-8 rounded-[9px] border border-border-input px-3 text-[11.5px] font-semibold text-ink transition-transform duration-150 active:scale-95"
                    >
                      Renvoyer
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showRapport && <NewRapportModal onClose={() => setShowRapport(false)} />}
      {showNewMission && <NewMissionModal onClose={() => setShowNewMission(false)} />}
    </div>
  );
}
