// Configuration de navigation (libellés, icônes, routes) propre à chaque rôle.
import {
  BookText,
  Bug,
  Building2,
  Calendar,
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  FileCheck,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LucideIcon,
  MessageSquare,
  Settings,
  Sparkles,
  Users
} from 'lucide-react';
import { SidebarNavItem } from '../components/Sidebar';
import { hasPermission } from '../data/permissions';
import { AuthUser } from '../types';

export const MANAGER_NAV: SidebarNavItem[] = [
  { to: '/manager', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/manager/missions', label: 'Missions', icon: ClipboardList },
  { to: '/manager/rapports', label: 'Rapports de mission', icon: FileText },
  { to: '/manager/tickets', label: 'Tickets de retour développeur', icon: Bug },
  { to: '/manager/tickets-assistance', label: "Tickets d'assistance", icon: LifeBuoy },
  { to: '/manager/agent-ia', label: 'Agent IA', icon: Sparkles },
  { to: '/manager/clients', label: 'Clients', icon: Building2 },
  { to: '/manager/documentation', label: 'Documentation client', icon: BookText },
  { to: '/manager/utilisateurs', label: 'Utilisateurs', icon: Users },
  { to: '/manager/parametres', label: 'Paramètres', icon: Settings }
];
export const MANAGER_TITLES: Record<string, [string, string]> = {
  '/': ['Tableau de bord', "Vue d'ensemble de l'activité"],
  '/missions': ['Missions', 'Suivi et gestion des interventions'],
  '/rapports': ['Rapports de mission', 'Validation des comptes-rendus techniciens'],
  '/tickets': ['Tickets de retour développeur', 'Suivi des anomalies remontées'],
  '/tickets-assistance': ["Tickets d'assistance", 'Demandes des clients hôtels/restaurants'],
  '/agent-ia': ['Agent IA', "Historique des interactions (RG27)"],
  '/clients': ['Clients', 'Répertoire des comptes clients'],
  '/documentation': ['Documentation client', 'Demandes et résolutions regroupées par client'],
  '/utilisateurs': ['Utilisateurs', 'Gestion des comptes techniciens et développeurs'],
  '/parametres': ['Paramètres', "Préférences de l'organisation"]
};

export const TECHNICIEN_NAV: SidebarNavItem[] = [
  { to: '/technicien', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/technicien/missions', label: 'Mes missions', icon: ClipboardList },
  { to: '/technicien/planning', label: 'Planning', icon: Calendar },
  { to: '/technicien/rapports', label: 'Rapports de mission', icon: FileText },
  { to: '/technicien/tickets', label: 'Tickets de retour développeur', icon: Bug },
  // Nouveau module (tickets clients hôtels/restaurants) : présent dans le
  // menu mais grisé/non cliquable pour cette première version — accessible
  // uniquement en tapant l'URL directement (voir Sidebar.tsx pour le rendu grisé).
  { to: '/technicien/tickets-assistance', label: "Tickets d'assistance", icon: LifeBuoy, disabled: true },
  { to: '/technicien/parametres', label: 'Paramètres', icon: Settings }
];
export const TECHNICIEN_TITLES: Record<string, [string, string]> = {
  '/': ['Tableau de bord', "Vue d'ensemble de mon activité"],
  '/missions': ['Mes missions', 'Missions qui me sont assignées'],
  '/planning': ['Planning', 'Mon agenda de la semaine'],
  '/rapports': ['Rapports de mission', 'Comptes-rendus de mes interventions'],
  '/tickets': ['Tickets de retour développeur', 'Suivi des tickets que vous avez signalés'],
  '/tickets-assistance': ["Tickets d'assistance", 'Demandes des clients hôtels/restaurants'],
  '/parametres': ['Paramètres', 'Mes préférences']
};

export const DEVELOPPEUR_NAV: SidebarNavItem[] = [
  { to: '/developpeur', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/developpeur/tickets', label: 'Tickets de retour développeur', icon: Bug },
  { to: '/developpeur/indicateurs', label: 'Indicateurs de performance', icon: BarChart3 },
  { to: '/developpeur/retours', label: 'Retours développeurs', icon: MessageSquare },
  { to: '/developpeur/parametres', label: 'Paramètres', icon: Settings }
];
export const DEVELOPPEUR_TITLES: Record<string, [string, string]> = {
  '/': ['Tableau de bord', "Vue d'ensemble de mon activité"],
  '/tickets': ['Tickets de retour développeur', 'Tickets qui vous sont assignés'],
  '/indicateurs': ['Indicateurs de performance', 'Mes statistiques de résolution'],
  '/retours': ['Retours développeurs', "Notes partagées avec l'équipe"],
  '/parametres': ['Paramètres', 'Mes préférences']
};

// ---------------------------------------------------------------------------
// Division du rôle manager : entrées de menu débloquées individuellement quand
// un technicien/développeur reçoit une permission "manager" (voir
// data/permissions.ts). Le segment relatif est réutilisé sous /technicien/* et
// /developpeur/*, gardé côté route par RequirePermission (routes/guards.tsx).
// ---------------------------------------------------------------------------
interface PermNavDescriptor {
  segment: string;
  label: string;
  icon: LucideIcon;
  /** L'entrée apparaît si l'utilisateur possède AU MOINS une de ces permissions. */
  anyOf: string[];
  title: [string, string];
}

export const PERMISSION_NAV: PermNavDescriptor[] = [
  {
    segment: '/gestion-missions',
    label: 'Gestion des missions',
    icon: ClipboardCheck,
    anyOf: ['missions.creer', 'missions.modifier', 'missions.annuler', 'missions.supprimer'],
    title: ['Gestion des missions', 'Toutes les interventions (droits accordés)']
  },
  { segment: '/gestion-clients', label: 'Clients', icon: Building2, anyOf: ['clients.gerer'], title: ['Clients', 'Répertoire des comptes clients'] },
  { segment: '/gestion-utilisateurs', label: 'Utilisateurs', icon: Users, anyOf: ['users.gerer'], title: ['Utilisateurs', 'Gestion des comptes'] },
  {
    segment: '/validation-rapports',
    label: 'Validation des rapports',
    icon: FileCheck,
    anyOf: ['rapports.valider'],
    title: ['Validation des rapports', 'Valider les comptes-rendus techniciens']
  }
];

/** Entrées de menu supplémentaires accordées à ce compte (hors espace manager, qui a déjà tout). */
export function buildPermissionNav(user: AuthUser | null, basePath: string): SidebarNavItem[] {
  if (!user || user.roles.includes('manager')) return [];
  return PERMISSION_NAV.filter((d) => d.anyOf.some((p) => hasPermission(user, p))).map((d) => ({
    to: basePath + d.segment,
    label: d.label,
    icon: d.icon
  }));
}

/** Titres d'en-tête pour les pages accordées (fusionnés dans les titres tech/dev). */
export const PERMISSION_TITLES: Record<string, [string, string]> = Object.fromEntries(PERMISSION_NAV.map((d) => [d.segment, d.title]));
