// Catalogue des permissions "manager" accordables à un tech/dev (doit rester
// aligné avec backend/app/permissions.py::PERMISSIONS).
import { AuthUser } from '../types';

export const PERMISSION_CATALOG: { key: string; label: string }[] = [
  { key: 'missions.creer', label: 'Créer des missions' },
  { key: 'missions.modifier', label: 'Modifier des missions' },
  { key: 'missions.annuler', label: 'Annuler des missions' },
  { key: 'missions.supprimer', label: 'Supprimer des missions' },
  { key: 'clients.gerer', label: 'Gérer les clients' },
  { key: 'users.gerer', label: 'Gérer les utilisateurs' },
  { key: 'rapports.valider', label: 'Valider les rapports' }
];

/** L'utilisateur possède-t-il la permission (via son rôle manager ou un droit accordé) ? */
export function hasPermission(user: AuthUser | null | undefined, permission: string): boolean {
  if (!user) return false;
  if (user.roles.includes('manager')) return true;
  return (user.permissions ?? []).includes(permission);
}
