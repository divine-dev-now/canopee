// Espace manager : liste et création des missions, panneau de détail et génération du lien d'évaluation.
import { useEffect, useMemo, useState } from 'react';
import { Copy, LayoutGrid, Link2, List, Mail, MessageCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { MissionKanban } from '../../components/MissionKanban';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { hasPermission } from '../../data/permissions';
import { MISSION_STATUS_COLORS, PRIO_COLORS, initials } from '../../data/seed';
import { personName, personColor } from '../../data/team';
import { StatusBadge } from '../../components/Badge';
import { TechAvatar } from '../../components/TechAvatar';
import { MissionStepper } from '../../components/MissionStepper';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';
import { Pagination, usePagination } from '../../components/Pagination';
import { NewMissionModal } from '../../modals/manager/NewMissionModal';
import { ExportModal } from '../../modals/manager/ExportModal';
import { openRapportPdf } from '../../api/rapports';
import { Mission, MissionStatus } from '../../types';
import { buildWhatsappEvaluationUrl, sendEvaluationLinkByEmail } from '../../api/missions';
import { formatDate } from '../../utils/format';

const COLUMNS = '36px 44px 2fr 1.2fr 1.4fr 1fr 0.9fr';
const MIN_W = 900; // largeur mini avant scroll horizontal (mobile/tablette)

// Onglets de filtre du haut de page — "Toutes" en plus des 5 étapes du cycle RG8 (Annulé reste visible via "Toutes").
const TABS: { label: string; statut: MissionStatus | 'Toutes' }[] = [
  { label: 'Toutes', statut: 'Toutes' },
  { label: 'Planifiées', statut: 'Planifié' },
  { label: 'En cours', statut: 'En cours' },
  { label: 'Terminées', statut: 'Terminé' },
  { label: 'Évaluation', statut: "En cours d'évaluation" },
  { label: 'Clôturées', statut: 'Clôturé' }
];

export function MissionsPage() {
  const { missions, rapports, clients, users, loading, toggleMissionChecked, toggleAllMissions, updateMissionStatus, deleteMission, generateEvaluationLink, showToast, confirm } = useAppData();
  const { user } = useAuth();
  // Cette page sert aussi d'espace "Gestion des missions" à un tech/dev qui a
  // reçu des droits manager : on n'affiche que les actions réellement accordées
  // (le manager les a toutes). Le backend applique les droits de toute façon.
  const canCreate = hasPermission(user, 'missions.creer');
  const canModify = hasPermission(user, 'missions.modifier');
  const canCancel = hasPermission(user, 'missions.annuler');
  const canDelete = hasPermission(user, 'missions.supprimer');
  const isManager = !!user?.roles.includes('manager');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<MissionStatus | 'Toutes'>('Toutes');
  const [view, setView] = useState<'liste' | 'tableau'>('liste');
  const [modal, setModal] = useState<'new' | 'edit' | 'export' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const openRapportPreview = async (id: string) => {
    try {
      await openRapportPdf(id);
    } catch {
      showToast('Impossible de générer le rapport.', 'error');
    }
  };
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return missions
      .filter((m) => tab === 'Toutes' || m.statut === tab)
      .filter((m) => !q || m.titre.toLowerCase().includes(q) || m.client.toLowerCase().includes(q))
      // Tri par date : missions les plus récentes (date de début) en premier.
      .slice()
      .sort((a, b) => (a.dateDebut < b.dateDebut ? 1 : a.dateDebut > b.dateDebut ? -1 : 0));
  }, [missions, search, tab]);

  // Pagination de la liste (vue tableau/liste).
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(filtered, 8);
  useEffect(() => setPage(1), [tab, search, setPage]);

  // Sélectionne la première mission de la liste filtrée par défaut — seulement
  // quand l'utilisateur change d'onglet/recherche (pas à chaque mutation) :
  // sinon générer le lien d'évaluation d'une mission "Terminée" la ferait
  // sortir de cet onglet et déselectionnerait aussitôt le panneau qu'on
  // vient juste de mettre à jour.
  useEffect(() => {
    if (filtered.length === 0) {
      setSelectedId(null);
    } else if (!filtered.some((m) => m.id === selectedId)) {
      setSelectedId(filtered[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, search, missions.length]);

  // Dérivé de la liste complète (pas `filtered`) : le panneau garde la
  // mission sélectionnée à jour même si elle vient de sortir du filtre actif.
  const selected = missions.find((m) => m.id === selectedId) ?? null;
  const selectedRapport = selected ? rapports.find((r) => r.mission === selected.titre) : undefined;
  const evaluationUrl = selected?.evaluationToken ? `${window.location.origin}/evaluation/${selected.evaluationToken}` : null;
  const selectedClient = selected ? clients.find((c) => c.nom === selected.client) : undefined;

  const removeSelectedMission = async () => {
    if (!selected) return;
    if (!(await confirm({ title: 'Supprimer cette mission ?', message: `« ${selected.titre} » et ses rapports seront supprimés. Action irréversible.`, confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      await deleteMission(selected.id);
      setSelectedId(null);
    } catch {
      /* toast d'erreur déjà affiché */
    }
  };

  const cancelSelectedMission = async () => {
    if (!selected) return;
    if (!(await confirm({ title: 'Annuler cette mission ?', message: `« ${selected.titre} » passera au statut « Annulé ».`, confirmLabel: 'Annuler la mission', danger: true }))) return;
    try {
      await updateMissionStatus(selected.id, 'Annulé');
    } catch {
      /* toast d'erreur déjà affiché */
    }
  };

  // Glisser-déposer Kanban (manager) : la seule transition manuelle autorisée
  // est l'annulation ; le reste du cycle est piloté par le workflow.
  const kanbanMove = async (mission: Mission, target: MissionStatus) => {
    if (target === 'Annulé') {
      if (mission.statut === 'Clôturé') {
        showToast('Une mission clôturée ne peut pas être annulée.', 'error');
        return;
      }
      if (await confirm({ title: 'Annuler cette mission ?', message: `« ${mission.titre} » passera au statut « Annulé ».`, confirmLabel: 'Annuler la mission', danger: true })) {
        updateMissionStatus(mission.id, 'Annulé');
      }
    } else {
      showToast('Transition non autorisée : le statut suit le workflow (démarrage technicien → rapport validé → évaluation).', 'error');
    }
  };

  const onGenerateLink = async (missionId: string) => {
    setGeneratingId(missionId);
    try {
      await generateEvaluationLink(missionId);
    } finally {
      setGeneratingId(null);
    }
  };

  const sendByEmail = async (missionId: string) => {
    setSendingEmail(true);
    try {
      const { sent, destination } = await sendEvaluationLinkByEmail(missionId);
      showToast(sent ? `Email envoyé à ${destination}` : `Email simulé (RESEND_API_KEY non configurée) — destinataire : ${destination}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'envoyer l'email.");
    } finally {
      setSendingEmail(false);
    }
  };

  // RG13 — le lien part réellement, mais depuis le WhatsApp du manager qui
  // clique (voir api/missions.ts::buildWhatsappEvaluationUrl) : pas de vraie
  // API WhatsApp Business branchée, donc pas d'appel backend ici.
  const sendByWhatsapp = (tel: string, url: string, missionTitre: string) => {
    const message = `Bonjour, merci de prendre un instant pour évaluer notre intervention « ${missionTitre} » : ${url}`;
    window.open(buildWhatsappEvaluationUrl(tel, message), '_blank', 'noopener,noreferrer');
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Lien copié dans le presse-papiers');
    } catch {
      showToast("Impossible de copier automatiquement — sélectionnez et copiez le lien.");
    }
  };

  const allSelected = missions.length > 0 && missions.every((m) => m.checked);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex h-[42px] min-w-[220px] max-w-[340px] flex-1 items-center gap-2.5 rounded-2xl bg-white px-3.5 shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <Search width={16} height={16} className="text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une mission..."
            className="flex-1 border-none bg-transparent text-[13px] text-ink outline-none"
          />
        </div>
        <div className="flex gap-2.5">
          {isManager && (
            <button
              type="button"
              onClick={() => setModal('export')}
              className="flex h-[42px] items-center gap-2 rounded-xl border border-border-input bg-white px-[18px] text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
            >
              <Mail width={15} height={15} strokeWidth={2.25} />
              Exporter par email
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setModal('new')}
              className="flex h-[42px] items-center gap-2 rounded-xl px-[18px] text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90"
              style={{ background: 'linear-gradient(135deg,#051D15,#2E7D5B)' }}
            >
              <Plus width={15} height={15} strokeWidth={2.5} />
              Créer une mission
            </button>
          )}
        </div>
      </div>

      {/* Onglets de filtre par étape du cycle (RG8) + bascule Liste / Tableau. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => setTab(t.statut)}
              className={`h-8 rounded-full px-3.5 text-[12px] font-semibold transition-colors duration-150 ${
                tab === t.statut ? 'bg-brand-deep text-white' : 'bg-white text-ink-muted hover:bg-app'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-none items-center rounded-xl border border-border-input bg-white p-0.5">
          <button
            type="button"
            onClick={() => setView('liste')}
            title="Vue liste"
            className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-colors duration-150 ${view === 'liste' ? 'bg-brand-deep text-white' : 'text-ink-muted hover:bg-app'}`}
          >
            <List width={14} height={14} strokeWidth={2.25} />
            Liste
          </button>
          <button
            type="button"
            onClick={() => setView('tableau')}
            title="Vue tableau (Kanban)"
            className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold transition-colors duration-150 ${view === 'tableau' ? 'bg-brand-deep text-white' : 'text-ink-muted hover:bg-app'}`}
          >
            <LayoutGrid width={14} height={14} strokeWidth={2.25} />
            Tableau
          </button>
        </div>
      </div>

      {loading ? (
        <TableSkeleton columns={COLUMNS} columnCount={7} rows={7} minWidth={MIN_W} />
      ) : view === 'tableau' ? (
        <MissionKanban missions={filtered} users={users} selectedId={selectedId} onSelect={setSelectedId} onMove={kanbanMove} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
          <TableCard minWidth={MIN_W}>
            <div
              className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <div>
                <input type="checkbox" checked={allSelected} onChange={(e) => toggleAllMissions(e.target.checked)} />
              </div>
              <div>N°</div>
              <div>Mission</div>
              <div>Client</div>
              <div>Techniciens</div>
              <div>Statut</div>
              <div>Échéance</div>
            </div>
            {pageItems.map((m) => {
              const sc = MISSION_STATUS_COLORS[m.statut];
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedId(m.id)}
                  className={`grid cursor-pointer items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 ${
                    selectedId === m.id ? 'bg-brand-sage/10 shadow-[inset_4px_0_0_0_#2E7D5B]' : 'hover:bg-brand-sage/5'
                  }`}
                  style={{ gridTemplateColumns: COLUMNS }}
                >
                  <div onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={m.checked} onChange={() => toggleMissionChecked(m.id)} />
                  </div>
                  <div className="font-semibold text-ink-muted">{m.ordre}</div>
                  <div className="font-semibold uppercase text-ink">{m.titre}</div>
                  <div className="uppercase text-ink-muted">{m.client}</div>
                  <div className="flex flex-wrap gap-[5px]">
                    {m.techIds.map((id) => {
                      const nom = personName(users, id);
                      return <TechAvatar key={id} name={nom} color={personColor(id)} initials={initials(nom)} />;
                    })}
                  </div>
                  <div>
                    <StatusBadge label={m.statut} bg={sc.bg} color={sc.color} />
                  </div>
                  <div className="text-ink-muted">{formatDate(m.dateFin)}</div>
                </div>
              );
            })}
            {filtered.length === 0 && <div className="p-8 text-center text-[13px] text-ink-muted">Aucune mission pour ce filtre.</div>}
            <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} onPage={setPage} />
          </TableCard>

          {/* Panneau de détail — mission sélectionnée dans le tableau à gauche. */}
          <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)] lg:sticky lg:top-6 lg:self-start">
            {!selected ? (
              <div className="text-[13px] text-ink-muted">Sélectionnez une mission pour voir son détail.</div>
            ) : (
              <>
                <div className="mb-1 text-[15px] font-extrabold text-ink">
                  {selected.ordre} · {selected.types?.length ? selected.types.join(' · ') : selected.type}
                </div>
                <div className="mb-3 text-[12.5px] text-ink-muted">{selected.client}</div>

                <div className="mb-4 flex gap-2">
                  {canModify && (
                    <button
                      type="button"
                      onClick={() => setModal('edit')}
                      disabled={selected.statut !== 'Planifié'}
                      title={selected.statut !== 'Planifié' ? 'Seule une mission « Planifié » peut être modifiée.' : undefined}
                      className="flex h-8 items-center gap-1.5 rounded-[9px] border border-border-input px-3 text-[12px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white"
                    >
                      <Pencil width={13} height={13} strokeWidth={2.25} />
                      Modifier
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={removeSelectedMission}
                      className="flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E4C4CC] px-3 text-[12px] font-semibold text-[#B2543D] transition-colors duration-150 hover:bg-[#E7F2EC]"
                    >
                      <Trash2 width={13} height={13} strokeWidth={2.25} />
                      Supprimer
                    </button>
                  )}
                </div>

                <div className="mb-4 flex flex-wrap gap-4 text-[12.5px]">
                  <div>
                    <div className="text-ink-muted">Période</div>
                    <div className="font-semibold text-ink">
                      {formatDate(selected.dateDebut)} → {formatDate(selected.dateFin)}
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

                {/* Motif d'un démarrage / arrêt anticipé, remonté par le technicien. */}
                {(selected.demarrageMotif || selected.arretMotif) && (
                  <div className="mb-5 flex flex-col gap-2">
                    {selected.demarrageMotif && (
                      <div className="rounded-xl border border-[#EBD9A6] bg-[#FBF3DE] p-3 text-[12px] text-ink">
                        <span className="font-bold text-[#9C7A16]">Démarrage anticipé — motif : </span>
                        {selected.demarrageMotif}
                      </div>
                    )}
                    {selected.arretMotif && (
                      <div className="rounded-xl border border-[#E4C4CC] bg-[#FBEDEF] p-3 text-[12px] text-ink">
                        <span className="font-bold text-[#B2543D]">Arrêt anticipé — motif : </span>
                        {selected.arretMotif}
                      </div>
                    )}
                  </div>
                )}

                <div className="mb-5 overflow-x-auto">
                  <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-muted">Cycle de vie de la mission</div>
                  <MissionStepper current={selected.statut} size="sm" />
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] leading-snug text-ink-muted">
                      Le statut suit le workflow (démarrage technicien → rapport validé → évaluation client). Le manager peut seulement annuler.
                    </span>
                    {canCancel && selected.statut !== 'Clôturé' && selected.statut !== 'Annulé' && (
                      <button
                        type="button"
                        onClick={cancelSelectedMission}
                        className="flex h-8 flex-none items-center gap-1.5 rounded-[9px] border border-[#E4C4CC] px-3 text-[12px] font-semibold text-[#B2543D] transition-colors duration-150 hover:bg-[#E7F2EC]"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                </div>

                <div className="mb-5 rounded-2xl bg-app p-4">
                  <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-muted">Rapport de mission</div>
                  {selectedRapport ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-bold text-ink">{selectedRapport.id.toUpperCase()}</div>
                        <StatusBadge
                          label={selectedRapport.statutValidation}
                          bg={selectedRapport.statutValidation === 'Validé' ? '#E3F0E8' : '#FBF3DE'}
                          color={selectedRapport.statutValidation === 'Validé' ? '#0F4030' : '#9C7A16'}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => selectedRapport && openRapportPreview(selectedRapport.id)}
                        className="text-[12px] font-bold text-brand-forest hover:underline"
                      >
                        Voir le rapport
                      </button>
                    </div>
                  ) : (
                    <div className="text-[12.5px] text-ink-muted">Aucun rapport pour le moment.</div>
                  )}
                </div>

                <div>
                  <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-muted">Évaluation de satisfaction</div>
                  {evaluationUrl ? (
                    <>
                      <p className="mb-2 text-[12px] text-ink-muted">Le lien est unique et a été généré manuellement (RG13/14/15).</p>
                      <div className="mb-2.5 flex items-center gap-2">
                        <div className="flex-1 truncate rounded-xl border border-border-input bg-app px-3 py-2 text-[12px] text-ink">
                          {evaluationUrl}
                        </div>
                        <button
                          type="button"
                          onClick={() => copyLink(evaluationUrl)}
                          className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-brand-deep text-white transition-colors duration-150 hover:bg-brand-forest"
                          aria-label="Copier le lien"
                        >
                          <Copy width={14} height={14} strokeWidth={2.25} />
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => sendByEmail(selected.id)}
                          disabled={sendingEmail || !selectedClient?.email}
                          title={selectedClient?.email ? undefined : 'Aucun email connu pour ce client'}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-input text-[12px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:opacity-50"
                        >
                          <Mail width={13} height={13} strokeWidth={2.25} />
                          {sendingEmail ? 'Envoi...' : 'Par email'}
                        </button>
                        <button
                          type="button"
                          onClick={() => selectedClient?.tel && sendByWhatsapp(selectedClient.tel, evaluationUrl, selected.titre)}
                          disabled={!selectedClient?.tel}
                          title={selectedClient?.tel ? undefined : 'Aucun numéro connu pour ce client'}
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-input text-[12px] font-semibold text-ink transition-colors duration-150 hover:bg-app disabled:opacity-50"
                        >
                          <MessageCircle width={13} height={13} strokeWidth={2.25} />
                          WhatsApp
                        </button>
                      </div>
                    </>
                  ) : selected.statut === 'Terminé' ? (
                    <button
                      type="button"
                      onClick={() => onGenerateLink(selected.id)}
                      disabled={generatingId === selected.id}
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-bold text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
                      style={{ background: 'linear-gradient(135deg,#051D15,#2E7D5B)' }}
                    >
                      <Link2 width={15} height={15} strokeWidth={2.25} />
                      {generatingId === selected.id ? 'Génération...' : "Générer le lien d'évaluation"}
                    </button>
                  ) : (
                    <div className="text-[12.5px] text-ink-muted">Disponible une fois la mission marquée "Terminé".</div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {modal === 'new' && <NewMissionModal onClose={() => setModal(null)} />}
      {modal === 'edit' && selected && <NewMissionModal mission={selected} onClose={() => setModal(null)} />}
      {modal === 'export' && <ExportModal onClose={() => setModal(null)} />}

    </>
  );
}
