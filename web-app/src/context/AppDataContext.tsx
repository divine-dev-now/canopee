// Contexte React qui charge et partage toutes les données métier (missions, tickets...) entre les pages.
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppUser,
  AssistanceStats,
  AssistanceTicket,
  AssistanceTicketStatus,
  Client,
  DevFeedback,
  ExportMissionsInput,
  Mission,
  MissionStatus,
  NewClientInput,
  NewMissionInput,
  NewRapportInput,
  NewTicketInput,
  NewUserInput,
  UserUpdateInput,
  Rapport,
  Ticket,
  TicketValidationDecision,
  ImportTicketsInput,
  ManagerValidationDecision
} from '../types';
import {
  listAssistanceTickets,
  assignAssistanceTicket as apiAssignAssistanceTicket,
  reassignAssistanceTicket as apiReassignAssistanceTicket,
  updateAssistanceTicketStatus as apiUpdateAssistanceTicketStatus,
  getAssistanceStats
} from '../api/assistanceTickets';
import {
  listMissions,
  createMission as apiCreateMission,
  updateMission as apiUpdateMission,
  deleteMission as apiDeleteMission,
  updateMissionStatus as apiUpdateMissionStatus,
  demarrerMission as apiDemarrerMission,
  terminerMission as apiTerminerMission,
  generateEvaluationLink as apiGenerateEvaluationLink
} from '../api/missions';
import { subscribeRealtime } from '../api/realtime';
import {
  AppNotification,
  listNotifications,
  markNotificationRead as apiMarkNotificationRead,
  markAllNotificationsRead as apiMarkAllNotificationsRead
} from '../api/notifications';
import {
  listTickets,
  addTicketComment as apiAddTicketComment,
  createTicket as apiCreateTicket,
  validateOrRejectTicket as apiValidateOrRejectTicket,
  importTickets as apiImportTickets,
  setManagerValidation as apiSetManagerValidation
} from '../api/tickets';
import { listClients, createClient as apiCreateClient, updateClient as apiUpdateClient, deleteClient as apiDeleteClient } from '../api/clients';
import { listUsers, createUser as apiCreateUser, updateUser as apiUpdateUser, toggleUserStatus as apiToggleUserStatus } from '../api/users';
import { getSatisfactionData, SatisfactionData } from '../api/satisfaction';
import { getDevTicketStats, DevTicketStats } from '../api/devTicketStats';
import { exportMissions as apiExportMissions } from '../api/exportMissions';
import {
  listRapports,
  createRapport as apiCreateRapport,
  updateRapport as apiUpdateRapport,
  validateRapport as apiValidateRapport,
  sendRapportByEmail as apiSendRapportByEmail,
  attachFileToRapport as apiAttachFileToRapport
} from '../api/rapports';
import { listFeedback, postFeedback as apiPostFeedback } from '../api/feedback';
import { useAuth } from './AuthContext';

interface AppDataContextValue {
  loading: boolean;
  missions: Mission[];
  tickets: Ticket[];
  clients: Client[];
  users: AppUser[];
  rapports: Rapport[];
  feedback: DevFeedback[];
  assistanceTickets: AssistanceTicket[];
  assistanceStats: AssistanceStats | null;
  devTicketStats: DevTicketStats | null;
  satisfaction: SatisfactionData | null;
  toast: { message: string; variant: 'success' | 'error' } | null;
  showToast: (message: string, variant?: 'success' | 'error') => void;
  /** Confirmation in-app (remplace window.confirm) — renvoie true si l'utilisateur confirme. */
  confirm: (options: { title: string; message?: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
  toggleMissionChecked: (id: string) => void;
  toggleAllMissions: (checked: boolean) => void;
  notifications: AppNotification[];
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  createMission: (input: NewMissionInput) => Promise<void>;
  updateMission: (id: string, input: NewMissionInput) => Promise<void>;
  deleteMission: (id: string) => Promise<void>;
  /** RG8 — un technicien assigné démarre sa mission planifiée. */
  demarrerMission: (id: string, justification?: string) => Promise<void>;
  /** Dialog de confirmation avec saisie d'un motif — renvoie le motif saisi (''), ou null si annulé. `optional` autorise un motif vide. */
  confirmMotif: (options: {
    title: string;
    message?: string;
    confirmLabel?: string;
    placeholder?: string;
    optional?: boolean;
    danger?: boolean;
  }) => Promise<string | null>;
  /** RG8 — un technicien assigné marque sa mission terminée (justification si en retard). */
  terminerMission: (id: string, justification?: string) => Promise<void>;
  createClient: (input: NewClientInput) => Promise<void>;
  updateClient: (id: string, input: NewClientInput) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  updateUser: (id: string, input: UserUpdateInput) => Promise<void>;
  createUser: (input: NewUserInput) => Promise<void>;
  toggleUserStatus: (id: string) => Promise<void>;
  addTicketComment: (ticketId: string, text: string) => Promise<void>;
  createTicket: (input: NewTicketInput) => Promise<void>;
  validateOrRejectTicket: (ticketId: string, decision: TicketValidationDecision) => Promise<void>;
  /** Import .docx → crée un ticket de retour dev par point. */
  importTicketsFromDoc: (input: ImportTicketsInput) => Promise<void>;
  /** Décision manager sur un ticket importé « demande client » (valider/rejeter/réflexion + note optionnelle). */
  setManagerValidation: (ticketId: string, decision: ManagerValidationDecision, motif?: string) => Promise<void>;
  /** RG8 — annulation d'une mission par le manager (seule transition manuelle autorisée). */
  updateMissionStatus: (id: string, statut: MissionStatus) => Promise<void>;
  /** RG13 — retourne l'URL générée pour que l'appelant (modale manager) puisse l'afficher/copier. */
  generateEvaluationLink: (missionId: string) => Promise<string>;
  createRapport: (input: NewRapportInput) => Promise<void>;
  /** RG12bis — modification par l'auteur, uniquement tant que le rapport n'est pas encore validé. */
  updateRapport: (id: string, input: Omit<NewRapportInput, 'mission' | 'dateIntervention'>) => Promise<void>;
  validateRapport: (id: string) => Promise<void>;
  sendRapportByEmail: (id: string, emails: string) => Promise<void>;
  attachFileToRapport: (id: string, file: File) => Promise<void>;
  postFeedback: (text: string) => Promise<void>;
  exportMissions: (input: ExportMissionsInput) => Promise<void>;
  assignAssistanceTicket: (ticketId: string) => Promise<void>;
  reassignAssistanceTicket: (ticketId: string, technicienId: string) => Promise<void>;
  updateAssistanceTicketStatus: (ticketId: string, statut: AssistanceTicketStatus) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [rapports, setRapports] = useState<Rapport[]>([]);
  const [feedback, setFeedback] = useState<DevFeedback[]>([]);
  const [assistanceTickets, setAssistanceTickets] = useState<AssistanceTicket[]>([]);
  const [assistanceStats, setAssistanceStats] = useState<AssistanceStats | null>(null);
  const [devTicketStats, setDevTicketStats] = useState<DevTicketStats | null>(null);
  const [satisfaction, setSatisfaction] = useState<SatisfactionData | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  // Ids de notifications déjà « vues » — pour n'alerter (toast) que sur les
  // NOUVELLES qui arrivent en cours de session (pas au premier chargement).
  const seenNotifIds = useRef<Set<string> | null>(null);
  const [confirmState, setConfirmState] = useState<
    { title: string; message?: string; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void } | null
  >(null);

  const confirm = useCallback(
    (options: { title: string; message?: string; confirmLabel?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => setConfirmState({ ...options, resolve })),
    []
  );
  const closeConfirm = (result: boolean) => {
    setConfirmState((c) => {
      c?.resolve(result);
      return null;
    });
  };

  // Dialog avec motif OBLIGATOIRE (arrêt/démarrage anticipé d'une mission).
  const [motifState, setMotifState] = useState<
    {
      title: string;
      message?: string;
      confirmLabel?: string;
      placeholder?: string;
      optional?: boolean;
      danger?: boolean;
      resolve: (v: string | null) => void;
    } | null
  >(null);
  const [motifValue, setMotifValue] = useState('');
  const confirmMotif = useCallback(
    (options: { title: string; message?: string; confirmLabel?: string; placeholder?: string; optional?: boolean; danger?: boolean }) =>
      new Promise<string | null>((resolve) => {
        setMotifValue('');
        setMotifState({ ...options, resolve });
      }),
    []
  );
  const closeMotif = (value: string | null) => {
    setMotifState((s) => {
      s?.resolve(value);
      return null;
    });
  };

  // Cache local par utilisateur : la vue s'affiche INSTANTANÉMENT au
  // rechargement avec les dernières données connues, puis on revalide en
  // arrière-plan (stale-while-revalidate).
  const cacheKey = user ? `canopee.cache.${user.id}` : null;

  // Recharge toutes les ressources (allSettled : un 403 sur un endpoint
  // réservé au manager ne bloque pas le reste). Utilisé au démarrage ET à
  // chaque événement temps réel.
  const refresh = useCallback(async () => {
    const results = await Promise.allSettled([
      listMissions(),
      listTickets(),
      listClients(),
      listUsers(),
      getSatisfactionData(),
      listRapports(),
      listFeedback(),
      listAssistanceTickets(),
      // Indicateurs d'assistance : endpoint réservé au manager — on ne
      // l'appelle QUE pour un manager (évite un 403 inutile côté serveur pour
      // les techniciens/développeurs, cf. dashboard manager seul consommateur).
      user?.roles.includes('manager') ? getAssistanceStats() : Promise.resolve(null),
      listNotifications()
    ]);
    const val = <T,>(i: number, fallback: T): T =>
      results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
    const snap = {
      missions: val(0, [] as Mission[]),
      tickets: val(1, [] as Ticket[]),
      clients: val(2, [] as Client[]),
      users: val(3, [] as AppUser[]),
      satisfaction: val(4, null as SatisfactionData | null),
      rapports: val(5, [] as Rapport[]),
      feedback: val(6, [] as DevFeedback[]),
      assistanceTickets: val(7, [] as AssistanceTicket[]),
      assistanceStats: val(8, null as AssistanceStats | null),
      notifications: val(9, [] as AppNotification[])
    };
    setMissions(snap.missions);
    setTickets(snap.tickets);
    setClients(snap.clients);
    setUsers(snap.users);
    setSatisfaction(snap.satisfaction);
    setRapports(snap.rapports);
    setFeedback(snap.feedback);
    setAssistanceTickets(snap.assistanceTickets);
    setAssistanceStats(snap.assistanceStats);
    setNotifications(snap.notifications);
    setLoading(false);
    if (cacheKey) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(snap));
      } catch {
        /* quota/localStorage indisponible : sans gravité */
      }
    }
  }, [cacheKey, user]);

  // Démarrage : hydrate depuis le cache (affichage immédiat) puis revalide.
  useEffect(() => {
    if (cacheKey) {
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const c = JSON.parse(raw);
          setMissions(c.missions ?? []);
          setTickets(c.tickets ?? []);
          setClients(c.clients ?? []);
          setUsers(c.users ?? []);
          setSatisfaction(c.satisfaction ?? null);
          setRapports(c.rapports ?? []);
          setFeedback(c.feedback ?? []);
          setAssistanceTickets(c.assistanceTickets ?? []);
          setAssistanceStats(c.assistanceStats ?? null);
          setNotifications(c.notifications ?? []);
          setLoading(false); // on montre le cache tout de suite
        }
      } catch {
        /* cache corrompu : ignoré */
      }
    }
    refresh();
  }, [cacheKey, refresh]);

  // Temps réel : le backend pousse un événement après chaque mutation (la
  // sienne ou celle d'un autre utilisateur/onglet) → on refetch (débounce
  // pour absorber les rafales). Voir api/realtime.ts + backend app/realtime.py.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeRealtime(() => {
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 300);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [refresh]);

  // RG29/30/32 — recalculé à chaque changement de `tickets` (validation,
  // renvoi, création) plutôt que figé au chargement initial.
  useEffect(() => {
    // Indicateurs des tickets développeur : endpoint réservé au manager. On ne
    // l'appelle QUE pour un manager — sinon on épargne au serveur un 403
    // répété (le dashboard manager en est le seul consommateur).
    if (tickets.length === 0 || !user?.roles.includes('manager')) return;
    let cancelled = false;
    getDevTicketStats(tickets)
      .then((stats) => {
        if (!cancelled) setDevTicketStats(stats);
      })
      .catch(() => {
        /* sans gravité */
      });
    return () => {
      cancelled = true;
    };
  }, [tickets, user]);

  const showToast = useCallback((message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), variant === 'error' ? 5000 : 3200);
  }, []);

  // Alerte (toast) quand une NOUVELLE notification arrive en cours de session.
  // Au 1er chargement on mémorise seulement, sans alerter (pas de spam).
  // Placé APRÈS `showToast` (référencé en dépendance) pour éviter le TDZ.
  useEffect(() => {
    if (seenNotifIds.current === null) {
      seenNotifIds.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const fresh = notifications.filter((n) => !n.read && !seenNotifIds.current!.has(n.id));
    notifications.forEach((n) => seenNotifIds.current!.add(n.id));
    if (fresh.length === 1) showToast(`🔔 ${fresh[0].title}`);
    else if (fresh.length > 1) showToast(`🔔 ${fresh.length} nouvelles notifications`);
  }, [notifications, showToast]);

  // Enveloppe commune à toutes les mutations : affiche un toast de succès, et
  // en cas d'échec un toast d'erreur lisible (nettoyé du préfixe technique)
  // PUIS relance l'erreur pour que l'appelant (modale) arrête son spinner et
  // reste ouvert. Fini les échecs silencieux et les boutons bloqués.
  const guard = useCallback(
    async <T,>(action: () => Promise<T>, successMsg?: string): Promise<T> => {
      try {
        const result = await action();
        if (successMsg) showToast(successMsg);
        return result;
      } catch (e) {
        const raw = e instanceof Error ? e.message : 'Action impossible';
        const clean = raw.replace(/^API error \d+:\s*/, '').replace(/^\{"detail":"?|"?\}$/g, '');
        showToast(clean.slice(0, 180) || 'Action impossible', 'error');
        throw e;
      }
    },
    [showToast]
  );

  // Row selection for export is a purely local UI concern (which rows are
  // checked in this session) — nothing to persist server-side.
  const toggleMissionChecked = useCallback((id: string) => {
    setMissions((prev) => prev.map((m) => (m.id === id ? { ...m, checked: !m.checked } : m)));
  }, []);
  const toggleAllMissions = useCallback((checked: boolean) => {
    setMissions((prev) => prev.map((m) => ({ ...m, checked })));
  }, []);

  const createMission = useCallback(
    (input: NewMissionInput) =>
      guard(async () => {
        const mission = await apiCreateMission(input);
        setMissions((prev) => [mission, ...prev]);
      }, 'Mission créée avec succès'),
    [guard]
  );

  const updateMission = useCallback(
    (id: string, input: NewMissionInput) =>
      guard(async () => {
        const mission = await apiUpdateMission(id, input);
        setMissions((prev) => prev.map((m) => (m.id === id ? mission : m)));
      }, 'Mission modifiée'),
    [guard]
  );

  const deleteMission = useCallback(
    (id: string) =>
      guard(async () => {
        await apiDeleteMission(id);
        setMissions((prev) => prev.filter((m) => m.id !== id));
      }, 'Mission supprimée'),
    [guard]
  );

  const demarrerMission = useCallback(
    (id: string, justification?: string) =>
      guard(async () => {
        const mission = await apiDemarrerMission(id, justification);
        setMissions((prev) => prev.map((m) => (m.id === id ? mission : m)));
      }, 'Mission démarrée'),
    [guard]
  );

  const terminerMission = useCallback(
    (id: string, justification?: string) =>
      guard(async () => {
        const mission = await apiTerminerMission(id, justification);
        setMissions((prev) => prev.map((m) => (m.id === id ? mission : m)));
      }, 'Mission marquée terminée'),
    [guard]
  );

  // Notifications : marquage lu (optimiste — pas de toast, action discrète).
  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await apiMarkNotificationRead(id);
    } catch {
      /* silencieux : sera resynchronisé au prochain refresh */
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiMarkAllNotificationsRead();
    } catch {
      /* silencieux */
    }
  }, []);

  const createClient = useCallback(
    (input: NewClientInput) =>
      guard(async () => {
        const client = await apiCreateClient(input);
        setClients((prev) => [client, ...prev]);
      }, 'Client créé avec succès'),
    [guard]
  );

  const updateClient = useCallback(
    (id: string, input: NewClientInput) =>
      guard(async () => {
        const client = await apiUpdateClient(id, input);
        setClients((prev) => prev.map((c) => (c.id === id ? client : c)));
      }, 'Fiche client modifiée'),
    [guard]
  );

  const deleteClient = useCallback(
    (id: string) =>
      guard(async () => {
        await apiDeleteClient(id);
        setClients((prev) => prev.filter((c) => c.id !== id));
      }, 'Client supprimé'),
    [guard]
  );

  const updateUser = useCallback(
    (id: string, input: UserUpdateInput) =>
      guard(async () => {
        const user = await apiUpdateUser(id, input);
        setUsers((prev) => prev.map((u) => (u.id === id ? user : u)));
      }, 'Utilisateur modifié'),
    [guard]
  );

  const createUser = useCallback(
    (input: NewUserInput) =>
      guard(async () => {
        const created = await apiCreateUser(input);
        setUsers((prev) => [created, ...prev]);
      }, 'Utilisateur créé avec succès'),
    [guard]
  );

  const toggleUserStatus = useCallback(
    (id: string) =>
      guard(async () => {
        const updated = await apiToggleUserStatus(id);
        setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
      }, 'Statut du compte mis à jour'),
    [guard]
  );

  const addTicketComment = useCallback(
    (ticketId: string, text: string) =>
      guard(async () => {
        if (!user) return;
        const entry = await apiAddTicketComment(ticketId, text, { nom: user.nom });
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, historique: [...t.historique, entry] } : t)));
      }),
    [user, guard]
  );

  const createTicket = useCallback(
    (input: NewTicketInput) =>
      guard(async () => {
        if (!user) return;
        const ticket = await apiCreateTicket(input, { id: user.id, nom: user.nom });
        setTickets((prev) => [ticket, ...prev]);
      }, 'Ticket envoyé au support'),
    [user, guard]
  );

  // RG20 : seule action de statut que le technicien peut effectuer, et
  // seulement quand le ticket est "À tester" (vérifié aussi côté backend).
  const validateOrRejectTicket = useCallback(
    (ticketId: string, decision: TicketValidationDecision) =>
      guard(async () => {
        if (!user) return;
        const updated = await apiValidateOrRejectTicket(ticketId, decision, { nom: user.nom });
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
      }, decision === 'valider' ? 'Ticket validé' : 'Ticket renvoyé en correction'),
    [user, guard]
  );

  const importTicketsFromDoc = useCallback(
    (input: ImportTicketsInput) =>
      guard(async () => {
        const created = await apiImportTickets(input);
        setTickets((prev) => [...created, ...prev]);
      }, 'Tickets importés'),
    [guard]
  );

  const setManagerValidation = useCallback(
    (ticketId: string, decision: ManagerValidationDecision, motif?: string) =>
      guard(async () => {
        const updated = await apiSetManagerValidation(ticketId, decision, motif);
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
      }, decision === 'valider' ? 'Demande validée' : decision === 'rejeter' ? 'Demande rejetée' : 'Demande mise en réflexion'),
    [guard]
  );

  // RG8 — changement de statut d'une mission, persisté en base (backend
  // PATCH /missions/{id}/statut).
  const updateMissionStatus = useCallback(
    (id: string, statut: MissionStatus) =>
      guard(async () => {
        const mission = await apiUpdateMissionStatus(id, statut);
        setMissions((prev) => prev.map((m) => (m.id === id ? mission : m)));
      }, 'Statut de la mission mis à jour'),
    [guard]
  );

  const generateEvaluationLink = useCallback(
    (missionId: string) =>
      guard(async () => {
        const { mission, url } = await apiGenerateEvaluationLink(missionId);
        setMissions((prev) => prev.map((m) => (m.id === missionId ? mission : m)));
        return url;
      }, "Lien d'évaluation généré"),
    [guard]
  );

  const createRapport = useCallback(
    (input: NewRapportInput) =>
      guard(async () => {
        if (!user) return;
        const rapport = await apiCreateRapport(input, user.id);
        setRapports((prev) => [rapport, ...prev]);
      }, 'Rapport enregistré'),
    [user, guard]
  );

  const updateRapport = useCallback(
    (id: string, input: Omit<NewRapportInput, 'mission' | 'dateIntervention'>) =>
      guard(async () => {
        const updated = await apiUpdateRapport(id, input);
        setRapports((prev) => prev.map((r) => (r.id === id ? updated : r)));
      }, 'Rapport modifié'),
    [guard]
  );

  // RG12bis (ajout utilisateur) : validation manager, transfert par email et
  // pièce jointe du rapport — trois actions indépendantes sur la même ressource.
  const validateRapport = useCallback(
    (id: string) =>
      guard(async () => {
        const updated = await apiValidateRapport(id);
        setRapports((prev) => prev.map((r) => (r.id === id ? updated : r)));
      }, 'Rapport validé'),
    [guard]
  );

  const sendRapportByEmail = useCallback(
    (id: string, emails: string) => guard(() => apiSendRapportByEmail(id, emails).then(() => undefined), 'Rapport transféré par email'),
    [guard]
  );

  const attachFileToRapport = useCallback(
    (id: string, file: File) =>
      guard(async () => {
        const updated = await apiAttachFileToRapport(id, file);
        setRapports((prev) => prev.map((r) => (r.id === id ? updated : r)));
      }, 'Pièce jointe ajoutée'),
    [guard]
  );

  const postFeedback = useCallback(
    (text: string) =>
      guard(async () => {
        if (!user) return;
        const entry = await apiPostFeedback(text, { nom: user.nom, initials: user.initials });
        setFeedback((prev) => [entry, ...prev]);
      }, 'Retour publié'),
    [user, guard]
  );

  const exportMissionsAction = useCallback(
    (input: ExportMissionsInput) => guard(() => apiExportMissions(input).then(() => undefined), 'Export envoyé par email'),
    [guard]
  );

  // Recalcule les indicateurs manager après toute mutation d'un ticket
  // d'assistance — pas d'appel réseau nécessaire pour le mock, mais garde le
  // même contrat (async) que la vraie API pour swap facile plus tard.
  const refreshAssistanceStats = useCallback(async () => {
    try {
      setAssistanceStats(await getAssistanceStats());
    } catch {
      // Stats réservées au manager : un 403 pour un technicien ne doit rien casser.
    }
  }, []);

  // Nouveau module — un technicien "prend en charge" (verrouille) un ticket
  // d'assistance ; personne d'autre ne peut le prendre tant qu'il est assigné.
  const assignAssistanceTicket = useCallback(
    (ticketId: string) =>
      guard(async () => {
        if (!user) return;
        const updated = await apiAssignAssistanceTicket(ticketId, { id: user.id, nom: user.nom });
        setAssistanceTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
        await refreshAssistanceStats();
      }, 'Ticket pris en charge'),
    [user, guard, refreshAssistanceStats]
  );

  const reassignAssistanceTicket = useCallback(
    (ticketId: string, technicienId: string) =>
      guard(async () => {
        const updated = await apiReassignAssistanceTicket(ticketId, technicienId);
        setAssistanceTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
        await refreshAssistanceStats();
      }, 'Ticket réaffecté'),
    [guard, refreshAssistanceStats]
  );

  const updateAssistanceTicketStatusAction = useCallback(
    (ticketId: string, statut: AssistanceTicketStatus) =>
      guard(async () => {
        const updated = await apiUpdateAssistanceTicketStatus(ticketId, statut);
        setAssistanceTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
        await refreshAssistanceStats();
      }, 'Statut mis à jour'),
    [guard, refreshAssistanceStats]
  );

  const value: AppDataContextValue = {
    loading,
    missions,
    tickets,
    clients,
    users,
    rapports,
    feedback,
    assistanceTickets,
    assistanceStats,
    devTicketStats,
    satisfaction,
    toast,
    showToast,
    confirm,
    confirmMotif,
    toggleMissionChecked,
    toggleAllMissions,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    createMission,
    updateMission,
    deleteMission,
    demarrerMission,
    terminerMission,
    createClient,
    updateClient,
    deleteClient,
    updateUser,
    createUser,
    toggleUserStatus,
    addTicketComment,
    createTicket,
    validateOrRejectTicket,
    importTicketsFromDoc,
    setManagerValidation,
    updateMissionStatus,
    generateEvaluationLink,
    createRapport,
    updateRapport,
    validateRapport,
    sendRapportByEmail,
    attachFileToRapport,
    postFeedback,
    exportMissions: exportMissionsAction,
    assignAssistanceTicket,
    reassignAssistanceTicket,
    updateAssistanceTicketStatus: updateAssistanceTicketStatusAction
  };

  return (
    <AppDataContext.Provider value={value}>
      {children}
      {confirmState && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-[rgba(5,29,21,0.45)] p-4 animate-overlayIn" onClick={() => closeConfirm(false)}>
          <div className="w-full max-w-[380px] animate-modalIn rounded-2xl border border-border bg-white p-6 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.35)]" onClick={(e) => e.stopPropagation()}>
            <div className="text-[16px] font-extrabold text-ink">{confirmState.title}</div>
            {confirmState.message && <div className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{confirmState.message}</div>}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="h-[42px] rounded-xl border border-border-input bg-white px-4 text-[13.5px] font-semibold text-ink transition-colors hover:bg-app"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => closeConfirm(true)}
                className="h-[42px] rounded-xl px-5 text-[13.5px] font-bold text-white transition-opacity hover:opacity-90"
                style={{ background: confirmState.danger ? '#B2543D' : 'linear-gradient(175deg,#051D15,#114232)' }}
              >
                {confirmState.confirmLabel ?? 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}
      {motifState && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-[rgba(5,29,21,0.45)] p-4 animate-overlayIn" onClick={() => closeMotif(null)}>
          <div className="w-full max-w-[420px] animate-modalIn rounded-2xl border border-border bg-white p-6 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.35)]" onClick={(e) => e.stopPropagation()}>
            <div className="text-[16px] font-extrabold text-ink">{motifState.title}</div>
            {motifState.message && <div className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{motifState.message}</div>}
            <textarea
              value={motifValue}
              onChange={(e) => setMotifValue(e.target.value)}
              placeholder={motifState.placeholder ?? 'Saisissez le motif…'}
              autoFocus
              className="mt-3 min-h-[80px] w-full rounded-xl border border-border-input bg-[#FAFBFA] px-3.5 py-2.5 text-[13.5px] text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
            />
            <div className="mt-4 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => closeMotif(null)}
                className="h-[42px] rounded-xl border border-border-input bg-white px-4 text-[13.5px] font-semibold text-ink transition-colors hover:bg-app"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => closeMotif(motifValue.trim())}
                disabled={!motifState.optional && !motifValue.trim()}
                className="h-[42px] rounded-xl px-5 text-[13.5px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                style={{ background: motifState.danger ? '#B2543D' : 'linear-gradient(175deg,#051D15,#114232)' }}
              >
                {motifState.confirmLabel ?? 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
