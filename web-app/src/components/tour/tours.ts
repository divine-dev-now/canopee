// Contenu et construction de la visite guidée (tour d'accueil).
// Une "visite de bienvenue" par rôle = introduction + un pas par entrée de menu
// (explication de ce à quoi elle sert) + les widgets du tableau de bord.
import type { SidebarNavItem } from '../Sidebar';

export interface TourStep {
  /** Valeur de l'attribut data-tour de l'élément à mettre en surbrillance. Absent = bulle centrée. */
  anchor?: string;
  title: string;
  body: string;
}

export type RoleKey = 'manager' | 'technicien' | 'developpeur';

/** Ancre data-tour d'une entrée de menu, dérivée de sa route (ex. "/manager/missions" -> "nav-manager-missions"). */
export function tourSlug(to: string): string {
  return 'nav-' + to.replace(/^\//, '').replace(/\//g, '-');
}

/** Segment relatif d'une route par rapport à l'espace du rôle (l'index -> "dashboard"). */
function segmentOf(to: string, basePath: string): string {
  if (to === basePath) return 'dashboard';
  return to.startsWith(basePath + '/') ? to.slice(basePath.length + 1) : to.replace(/^\//, '');
}

// Explication de chaque menu, indexée par segment de route (commune aux 3 rôles).
const MENU_HINTS: Record<string, { title: string; body: string }> = {
  dashboard: { title: 'Tableau de bord', body: "Votre page d'accueil : une vue d'ensemble chiffrée de l'activité. On la détaille juste après." },
  missions: { title: 'Missions', body: 'Planifiez et suivez les interventions terrain : dates, techniciens assignés, statut (planifiée, en cours, terminée).' },
  planning: { title: 'Planning', body: 'Votre agenda : les interventions qui vous sont assignées, organisées dans le temps.' },
  rapports: { title: 'Rapports de mission', body: "Les comptes-rendus d'intervention. Le technicien les rédige (avec export PDF) ; le manager les valide." },
  tickets: { title: 'Tickets de retour développeur', body: "Le suivi des anomalies logicielles, du signalement jusqu'à la validation de la correction." },
  'tickets-assistance': { title: "Tickets d'assistance", body: "Les demandes d'aide des clients (hôtels, restaurants). Un module dédié au support de premier niveau." },
  'agent-ia': { title: 'Agent IA', body: "L'historique des interactions avec l'assistant d'intelligence artificielle qui aide au traitement des tickets." },
  clients: { title: 'Clients', body: 'Le répertoire des établissements clients : coordonnées, contact principal et statut.' },
  documentation: { title: 'Documentation client', body: 'Les demandes et résolutions regroupées par client, pour garder une trace claire de chaque compte.' },
  utilisateurs: { title: 'Utilisateurs', body: 'La gestion des comptes techniciens et développeurs, avec leurs rôles et permissions.' },
  indicateurs: { title: 'Indicateurs de performance', body: 'Vos statistiques personnelles de résolution : délais, taux, volume traité.' },
  retours: { title: 'Retours développeurs', body: "Un espace de notes partagées avec l'équipe de développement." },
  parametres: { title: 'Paramètres', body: 'Vos préférences et, pour le manager, les réglages de l\'organisation.' },
  // Entrées débloquées par permission (division du rôle manager)
  'gestion-missions': { title: 'Gestion des missions', body: 'Droits de gestion des missions qui vous ont été accordés (création, modification…).' },
  'gestion-clients': { title: 'Clients', body: 'Accès au répertoire clients accordé à votre compte.' },
  'gestion-utilisateurs': { title: 'Utilisateurs', body: 'Accès à la gestion des comptes accordé à votre compte.' },
  'validation-rapports': { title: 'Validation des rapports', body: 'Droit de valider les comptes-rendus des techniciens.' }
};

// Widgets de tableau de bord, par rôle (les ancres data-tour sont posées dans les pages Dashboard*.tsx).
const DASHBOARD_STEPS: Record<RoleKey, TourStep[]> = {
  manager: [
    { anchor: 'dash-period', title: 'Filtre de période', body: "Choisissez l'intervalle de dates : tous les indicateurs du tableau de bord s'y adaptent." },
    { anchor: 'dash-hero', title: 'Vos chiffres clés', body: 'Missions actives, satisfaction, tickets non attribués et corrections à tester. Cliquez une carte pour aller au détail.' },
    { anchor: 'dash-cycle', title: 'Cycle des missions', body: 'La répartition des missions entre en cours, terminées et clôturées, en un coup d\'œil.' },
    { anchor: 'dash-activite', title: 'Activité récente', body: 'Les derniers événements : rapports validés, liens d\'évaluation générés et corrections à tester.' },
    { anchor: 'dash-satisfaction', title: 'Évolution de la satisfaction', body: 'La note moyenne des clients par technicien et par mois, ainsi que les indicateurs qualité (délais, taux).' },
    { anchor: 'dash-gauge', title: 'Satisfaction client globale', body: 'La moyenne de toutes les évaluations clients reçues, sous forme de jauge.' },
    { anchor: 'dash-newmission', title: 'Créer une mission', body: 'Le raccourci pour planifier une nouvelle intervention. Voilà, vous êtes prêt(e) !' }
  ],
  technicien: [
    { anchor: 'dash-stats', title: 'Vos missions en un coup d\'œil', body: 'Le nombre de vos missions par statut : en cours, clôturées, planifiées, annulées.' },
    { anchor: 'dash-gauge', title: 'Ma satisfaction client', body: 'La moyenne des notes laissées par vos clients (elle reste à 0 tant qu\'aucune évaluation n\'a été reçue).' },
    { anchor: 'dash-evals', title: 'Évaluations reçues', body: 'Le détail des notes et commentaires laissés par les clients sur vos missions.' },
    { anchor: 'dash-chart', title: 'Évolution de ma satisfaction', body: 'Votre note moyenne mois par mois, pour suivre votre progression.' },
    { anchor: 'dash-tickets', title: 'Mes tickets de retour', body: 'Le nombre de tickets que vous avez signalés et leur répartition par statut. Bonne prise en main !' },
    { anchor: 'dash-upcoming', title: 'Missions à venir', body: 'Vos prochaines interventions planifiées ou en cours, les plus proches en premier.' }
  ],
  developpeur: [
    { anchor: 'dash-stats', title: 'Vos tickets par statut', body: 'Signalés, en correction, à tester, validés : le volume qui vous est assigné, en un coup d\'œil.' },
    { anchor: 'dash-metrics', title: 'Vos indicateurs', body: 'Temps de résolution moyen, taux de résolution et nombre de tickets résolus ce mois.' },
    { anchor: 'dash-feedback', title: 'Derniers retours', body: 'Les notes partagées par l\'équipe de développement. Vous êtes prêt(e) à traiter vos tickets !' }
  ]
};

/** Construit la visite de bienvenue : intro + menus réellement affichés + widgets du tableau de bord. */
export function buildWelcomeTour(items: SidebarNavItem[], basePath: string, role: RoleKey): TourStep[] {
  const intro: TourStep = {
    title: 'Bienvenue sur CONTEOPRO SAV 👋',
    body: "Petite visite guidée pour découvrir l'application. On passe en revue le menu, puis votre tableau de bord. Vous pourrez la relancer à tout moment via le « ? » en haut à droite."
  };
  const menu: TourStep[] = items.map((it) => {
    const seg = segmentOf(it.to, basePath);
    const hint = MENU_HINTS[seg] ?? { title: it.label, body: `Accédez à « ${it.label} ».` };
    return { anchor: tourSlug(it.to), title: hint.title, body: hint.body };
  });
  return [intro, ...menu, ...DASHBOARD_STEPS[role]];
}
