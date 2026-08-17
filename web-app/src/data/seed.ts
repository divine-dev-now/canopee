// Données de démonstration (mock) utilisées tant que le backend réel n'est pas branché.
import {
  AppUser,
  Client,
  DevFeedback,
  Mission,
  MissionStatus,
  MissionType,
  PlanningDay,
  Priorite,
  Rapport,
  Tech,
  Ticket,
  TicketStatus
} from '../types';

// Seed data reproduced from the Claude Design prototype
// (project/Manager Dashboard.dc.html, Technicien Dashboard.dc.html,
// Developpeur Dashboard.dc.html) so the frontend renders a realistic,
// stable dataset while the FastAPI/Supabase backend doesn't exist yet.

// "td1" (Cheikh Diouf) apparaît volontairement dans TECHS ET DANS DEVS avec
// le même id : c'est le compte de démonstration à double rôle (RG1 — un
// compte peut cumuler technicien + développeur). buildUsers() ci-dessous
// détecte cet id partagé et fusionne les deux en un seul AppUser avec
// roles=['Technicien', 'Développeur'], au lieu de créer deux comptes.
export const TECHS: Tech[] = [
  { id: 't1', name: 'Amadou Diallo', color: '#0F4030' },
  { id: 't2', name: 'Fatou Ndiaye', color: '#2E7D5B' },
  { id: 't3', name: 'Ibrahima Sarr', color: '#7FAE8C' },
  { id: 't4', name: 'Awa Ba', color: '#C9A227' },
  { id: 't5', name: 'Moussa Cissé', color: '#B2703D' },
  { id: 't6', name: 'Khady Fall', color: '#5C7A5A' },
  { id: 'td1', name: 'Cheikh Diouf', color: '#8A6FA3' }
];

export const DEVS: Tech[] = [
  { id: 'd1', name: 'Sékou Traoré', color: '#0F4030' },
  { id: 'd2', name: 'Bineta Sow', color: '#2E7D5B' },
  { id: 'd3', name: 'Omar Ndoye', color: '#7FAE8C' },
  { id: 'd4', name: 'Aïssatou Diagne', color: '#B2703D' },
  { id: 'td1', name: 'Cheikh Diouf', color: '#8A6FA3' }
];

export const MANAGER = { id: 'mgr1', name: 'Mariama Kane' };

export const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin'];

export const SATISFACTION: Record<string, number[]> = {
  t1: [4.4, 4.5, 4.6, 4.7, 4.8, 4.9],
  t2: [4.1, 4.3, 4.2, 4.4, 4.5, 4.6],
  t3: [3.9, 4.0, 4.2, 4.1, 4.3, 4.4],
  t4: [4.6, 4.7, 4.6, 4.8, 4.9, 4.9],
  t5: [3.8, 4.0, 4.1, 4.2, 4.2, 4.3],
  t6: [4.2, 4.3, 4.4, 4.3, 4.5, 4.6],
  td1: [4.3, 4.4, 4.4, 4.5, 4.6, 4.7]
};

export const CLIENTS_SEED = [
  'Sonatel Business', 'Teranga Assurances', 'Bio24 Pharma', 'Dakar Logistique',
  'Baobab Finance', 'Atlantique Trading', 'NovaTech Sénégal', 'Groupe Sahel'
];
export const MISSION_TYPES = [
  'Installation réseau', 'Maintenance serveur', 'Audit sécurité',
  'Déploiement logiciel', 'Migration cloud', 'Support infrastructure'
];

// RG7 : type d'intervention structuré, indépendant du libellé descriptif de
// MISSION_TYPES ci-dessus (qui ne sert qu'à générer un titre de mission lisible).
export const MISSION_TYPE_VALUES: MissionType[] = ['Installation', 'Configuration', 'Formation', 'Maintenance', 'Assistance', 'Autre'];

// RG8 : cycle de vie complet, voir la clarification retenue dans types.ts / docs/REGLES_GESTION.md.
export const MISSION_STATUS_COLORS: Record<MissionStatus, { bg: string; color: string }> = {
  'Planifié': { bg: '#EAF0FB', color: '#3B5FA6' },
  'En cours': { bg: '#E7F2EC', color: '#2E7D5B' },
  'Terminé': { bg: '#F1ECF8', color: '#7A4FA6' },
  "En cours d'évaluation": { bg: '#FBF3DE', color: '#9C7A16' },
  'Clôturé': { bg: '#E3F0E8', color: '#0F4030' },
  'Annulé': { bg: '#F5E7E1', color: '#B2543D' }
};
// RG17 : statut du ticket de retour développeur (ressource fusionnée, voir types.ts).
export const TICKET_STATUS_COLORS: Record<TicketStatus, { bg: string; color: string }> = {
  'Signalé': { bg: '#FBF3DE', color: '#9C7A16' },
  'En analyse': { bg: '#EAF0FB', color: '#3B5FA6' },
  'En correction': { bg: '#E7F2EC', color: '#2E7D5B' },
  'À tester': { bg: '#F1ECF8', color: '#7A4FA6' },
  'Validé': { bg: '#E3F0E8', color: '#0F4030' }
};
export const PRIO_COLORS: Record<Priorite, string> = { Haute: '#B2543D', Moyenne: '#9C7A16', Basse: '#2E7D5B' };

export function initials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function emailFor(name: string, domain = 'canopee.sn'): string {
  // Normalise les accents (é, ï, ô...) vers leur lettre de base avant de
  // filtrer, sinon "Sékou" produit un email cassé ("s.kou") au lieu de
  // "sekou" — important ici puisque ces adresses servent aussi d'identifiants
  // de connexion (voir api/auth.ts), pas seulement d'affichage.
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return normalized.replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') + '@' + domain;
}

export function buildMissions(): Mission[] {
  // RG8 : répartition des 20 missions de démo sur le cycle complet (voir la
  // clarification retenue dans types.ts) — Planifié(3) / En cours(7) /
  // Terminé(3) / En cours d'évaluation(3) / Clôturé(2) / Annulé(2).
  const statuses: MissionStatus[] = [
    'Planifié', 'Planifié', 'Planifié',
    'En cours', 'En cours', 'En cours', 'En cours', 'En cours', 'En cours', 'En cours',
    'Terminé', 'Terminé', 'Terminé',
    "En cours d'évaluation", "En cours d'évaluation", "En cours d'évaluation",
    'Clôturé', 'Clôturé',
    'Annulé', 'Annulé'
  ];
  const priorites: Priorite[] = ['Haute', 'Moyenne', 'Basse'];
  const list: Mission[] = [];
  for (let i = 0; i < 20; i++) {
    const client = CLIENTS_SEED[i % CLIENTS_SEED.length];
    const type = MISSION_TYPES[i % MISSION_TYPES.length];
    const techIds = [TECHS[i % 6].id];
    if (i % 3 === 0) techIds.push(TECHS[(i + 2) % 6].id);
    if (i % 5 === 0) techIds.push(TECHS[(i + 4) % 6].id);
    const day = 2 + (i % 26);
    const statut = statuses[i];
    list.push({
      id: 'm' + i,
      ordre: String(i + 1).padStart(2, '0'),
      titre: `${type} - ${client}`,
      type: MISSION_TYPE_VALUES[i % MISSION_TYPE_VALUES.length],
      client,
      techIds: [...new Set(techIds)],
      statut,
      priorite: priorites[i % 3],
      dateDebut: `2026-0${1 + (i % 6)}-${String(day).padStart(2, '0')}`,
      dateFin: `2026-0${2 + (i % 6)}-${String(day).padStart(2, '0')}`,
      checked: false,
      // Les missions déjà "en cours d'évaluation" ou "clôturées" ont
      // forcément un lien déjà généré dans un jeu de données cohérent.
      evaluationToken: statut === "En cours d'évaluation" || statut === 'Clôturé' ? `seed-token-${i}` : undefined
    });
  }
  return list;
}

// RG16-21 : ticket de retour développeur — ressource fusionnée avec
// l'extension VS Code, voir la note dans types.ts::Ticket. Ids au format
// "DEV-0xx" (repris du style extension, plus lisible que l'ancien "tk123").
export function buildTickets(): Ticket[] {
  const titles = [
    "Erreur d'affichage tableau de bord", 'Timeout API missions', 'Bug export PDF', 'Crash application mobile',
    'Notifications non reçues', 'Doublon dans la liste clients', 'Lenteur chargement planning', 'Erreur calcul satisfaction',
    'Bug filtre missions', 'Problème synchronisation données', 'Erreur 500 création ticket', 'Champ requis manquant formulaire',
    'Bug affichage graphique', 'Session expirée trop tôt', 'Erreur upload pièce jointe', 'Bug tri colonnes tableau',
    'Notification en double', 'Erreur permissions technicien', 'Bug responsive mobile', 'Décalage horaire dates'
  ];
  // RG17 : signalé -> en analyse -> en correction -> à tester -> validé.
  const statuses: TicketStatus[] = [
    'Signalé', 'Signalé', 'Signalé', 'Signalé', 'Signalé',
    'En analyse', 'En analyse', 'En analyse', 'En analyse',
    'En correction', 'En correction', 'En correction',
    'À tester', 'À tester', 'À tester',
    'Validé', 'Validé', 'Validé', 'Validé', 'Validé'
  ];
  const priorites: Priorite[] = ['Haute', 'Moyenne', 'Basse'];
  const projets = ['Application Client', 'Portail Manager', 'App Mobile Technicien'];
  const list: Ticket[] = [];
  for (let i = 0; i < 20; i++) {
    const tech = TECHS[i % 6];
    const dev = DEVS[i % 4];
    const day = 3 + (i % 25);
    const date = `2026-0${1 + (i % 6)}-${String(day).padStart(2, '0')}`;
    const statut = statuses[i];

    // Historique chronologique cohérent avec le statut courant — chaque
    // étape franchie laisse une trace, comme le ferait le vrai backend.
    const historique: Ticket['historique'] = [{ utilisateur: tech.name, action: 'a créé le ticket', date }];
    const STEP_ORDER: TicketStatus[] = ['Signalé', 'En analyse', 'En correction', 'À tester', 'Validé'];
    const STEP_LABEL: Record<TicketStatus, string> = {
      'Signalé': 'a créé le ticket',
      'En analyse': "a commencé l'analyse",
      'En correction': 'a commencé la correction',
      'À tester': 'a soumis une correction pour validation',
      'Validé': 'a validé le ticket après tests fonctionnels'
    };
    const reachedIndex = STEP_ORDER.indexOf(statut);
    for (let s = 1; s <= reachedIndex; s++) {
      const stepStatus = STEP_ORDER[s];
      const actor = stepStatus === 'Validé' ? tech.name : dev.name; // RG20 : seul le technicien valide
      historique.push({ utilisateur: actor, action: STEP_LABEL[stepStatus], date: `2026-0${1 + (i % 6)}-${String(day + s).padStart(2, '0')}` });
    }
    historique.push({ utilisateur: dev.name, action: 'a commenté : « Pris en compte, analyse en cours. »', date });

    list.push({
      id: `DEV-${String(100 + i).padStart(3, '0')}`,
      titre: titles[i],
      priorite: priorites[i % 3],
      statut,
      projet: projets[i % projets.length],
      dateCreation: date,
      branche: `fix/dev-${100 + i}-${titles[i].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`,
      signalePar: tech.name,
      signaleParId: tech.id,
      assigneA: dev.name,
      assigneAId: dev.id,
      environnement: 'Production',
      description:
        'Signalé pendant une intervention terrain. Impact sur ' +
        (i % 2 === 0 ? 'le suivi des missions' : 'la disponibilité du service') +
        ". À investiguer par l'équipe développement.",
      resultatAttendu: 'Comportement attendu conforme aux spécifications.',
      resultatObtenu: 'Comportement observé différent, à corriger.',
      etapesReproduction: ['Reproduire le contexte utilisateur', "Déclencher l'action concernée", 'Observer le résultat inattendu'],
      piecesJointes: [],
      historique
    });
  }
  return list;
}

export function buildClients(): Client[] {
  const contacts = ['Cheikh Fall', 'Awa Sy', 'Modou Ndiaye', 'Rama Diouf', 'Assane Sarr', 'Mame Diarra', 'Yankhoba Ba', 'Fanta Cissé'];
  return CLIENTS_SEED.map((nom, i) => ({
    id: 'c' + i,
    nom,
    contact: contacts[i],
    email: emailFor(nom, i % 2 === 0 ? 'entreprise.sn' : 'groupe.sn'),
    tel: `+221 77 ${100 + i * 7} ${20 + i} ${30 + i}`,
    missions: 2 + (i % 5),
    statut: i === 6 ? 'Inactif' : 'Actif'
  }));
}

export function buildUsers(): AppUser[] {
  // RG1 : "td1" est présent dans TECHS et DEVS — on ne veut qu'UNE seule
  // ligne dans la table Utilisateurs pour cette personne, avec ses deux
  // rôles, pas deux comptes distincts.
  const devIds = new Set(DEVS.map((d) => d.id));
  const techIds = new Set(TECHS.map((t) => t.id));

  const techUsers: AppUser[] = TECHS.map((t, i) => ({
    id: t.id,
    nom: t.name,
    email: emailFor(t.name),
    roles: devIds.has(t.id) ? ['Technicien', 'Développeur'] : ['Technicien'],
    statut: i === 3 ? 'Inactif' : 'Actif' // Awa Ba désactivée, pour montrer l'état dans le design
  }));
  const devUsers: AppUser[] = DEVS.filter((d) => !techIds.has(d.id)).map((d) => ({
    id: d.id,
    nom: d.name,
    email: emailFor(d.name),
    roles: ['Développeur'],
    statut: 'Actif'
  }));
  return [...techUsers, ...devUsers];
}

/** Comptes-rendus d'intervention, quelques-uns par technicien, dérivés de ses missions. */
export function buildRapports(missions: Mission[]): Rapport[] {
  // RG12 : description des actions menées + conclusion, plutôt qu'un seul champ libre.
  const DESCRIPTIONS = [
    "Intervention réalisée conformément au planning, aucun incident relevé sur site.",
    "Remplacement d'un composant défectueux puis tests de bon fonctionnement effectués sur site.",
    'Diagnostic complet du système suivi des ajustements nécessaires.',
    'Configuration mise à jour conformément au cahier des charges validé en amont.'
  ];
  const CONCLUSIONS = [
    'Client satisfait de la prestation, aucune action de suivi nécessaire.',
    'Quelques points de vigilance identifiés et transmis au client par email de suivi.',
    'Intervention concluante, à revoir dans 6 mois pour un contrôle de routine.',
    'Prestation validée sur site par le contact client.'
  ];
  const DUREES = ['1h30', '2h00', '2h45', '3h15'];
  const rapports: Rapport[] = [];
  TECHS.forEach((tech) => {
    const techMissions = missions.filter((m) => m.techIds.includes(tech.id) && (m.statut === 'Terminé' || m.statut === 'En cours'));
    techMissions.slice(0, 3).forEach((m, i) => {
      const idx = (i + tech.id.charCodeAt(1)) % DESCRIPTIONS.length;
      rapports.push({
        id: `r-${tech.id}-${i}`,
        technicienId: tech.id,
        mission: m.titre,
        date: m.dateDebut,
        dureeEffective: DUREES[idx % DUREES.length],
        description: DESCRIPTIONS[idx],
        conclusion: CONCLUSIONS[idx],
        // RG12bis : quelques rapports déjà validés dans le jeu de données pour montrer les deux états.
        statutValidation: i === 0 ? 'Validé' : 'En attente de validation'
      });
    });
  });
  return rapports.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * Planning hebdomadaire, calculé automatiquement à partir des missions
 * réellement assignées au technicien : chaque mission est rangée sous le
 * jour de semaine de sa propre date de début (`dateDebut`), pas selon une
 * répartition arbitraire — le planning se met donc à jour tout seul dès
 * qu'une mission est créée, déplacée ou annulée.
 */
export function buildPlanning(missions: Mission[], technicienId: string): PlanningDay[] {
  const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
  const techMissions = missions
    .filter((m) => m.techIds.includes(technicienId) && m.statut !== 'Annulé')
    .sort((a, b) => (a.dateDebut < b.dateDebut ? -1 : 1));

  const byDay: Mission[][] = [[], [], [], [], []];
  techMissions.forEach((m) => {
    const jsDay = new Date(m.dateDebut).getDay(); // 0 = dimanche ... 6 = samedi
    const col = jsDay === 0 || jsDay === 6 ? 4 : jsDay - 1; // week-end -> regroupé sur "Vendredi" (dernier jour ouvré)
    byDay[col].push(m);
  });

  return DAY_LABELS.map((label, i) => ({
    label,
    slots: byDay[i].slice(0, 3).map((m) => ({ time: m.dateDebut, titre: m.titre.split(' - ')[0], client: m.client }))
  }));
}

export function buildFeedback(): DevFeedback[] {
  return [
    {
      id: 'fb1',
      author: 'Bineta Sow',
      initials: 'BS',
      date: '2026-06-10',
      text: 'Plusieurs tickets liés au même bug de synchronisation planning — proposition de créer un correctif commun.'
    },
    {
      id: 'fb2',
      author: 'Omar Ndoye',
      initials: 'ON',
      date: '2026-06-05',
      text: "Le module d'export PDF a besoin d'une refonte, plusieurs signalements similaires ce mois-ci."
    },
    {
      id: 'fb3',
      author: 'Sékou Traoré',
      initials: 'ST',
      date: '2026-05-28',
      text: 'Ajout de logs supplémentaires côté API missions pour diagnostiquer les timeouts.'
    }
  ];
}

// RG17 : "Validé" est le seul statut terminal désormais (remplace l'ancien couple Résolu/Fermé).
const RESOLVED_STATUSES: TicketStatus[] = ['Validé'];

/** Délai moyen (en jours) entre la création d'un ticket et sa validation (RG29), pour les tickets validés de la liste donnée. */
export function avgResolutionDays(tickets: Ticket[]): number {
  const durations = tickets
    .filter((t) => RESOLVED_STATUSES.includes(t.statut))
    .map((t) => {
      const resolvedEntry = [...t.historique].reverse().find((h) => h.action.includes('validé'));
      const start = new Date(t.dateCreation).getTime();
      const end = resolvedEntry ? new Date(resolvedEntry.date).getTime() : start;
      return Math.max(0, (end - start) / 86_400_000);
    });
  if (durations.length === 0) return 0;
  return durations.reduce((a, b) => a + b, 0) / durations.length;
}

/** Nombre de tickets validés pendant le mois le plus récent présent dans le jeu de données (les données de seed s'arrêtent en juin 2026). */
export function resolvedInLatestMonth(tickets: Ticket[]): number {
  const resolved = tickets.filter((t) => RESOLVED_STATUSES.includes(t.statut));
  if (resolved.length === 0) return 0;
  const months = resolved.map((t) => new Date(t.dateCreation).getMonth());
  const latest = Math.max(...months);
  return resolved.filter((t) => new Date(t.dateCreation).getMonth() === latest).length;
}

/** Répartition mensuelle (Jan-Juin) des tickets validés de la liste donnée. */
export function monthlyResolvedCounts(tickets: Ticket[]): number[] {
  const counts = new Array(MONTHS.length).fill(0);
  tickets
    .filter((t) => RESOLVED_STATUSES.includes(t.statut))
    .forEach((t) => {
      const month = new Date(t.dateCreation).getMonth();
      if (month >= 0 && month < counts.length) counts[month]++;
    });
  return counts;
}
