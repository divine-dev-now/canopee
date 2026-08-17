// Helpers d'affichage pour les membres de l'équipe résolus depuis les VRAIES
// données Supabase (table `users`), en remplacement des constantes mock TECHS
// dont les ids (t1..t6) ne correspondent pas aux UUID réels.
import { AppUser } from '../types';

const PALETTE = ['#2E7D5B', '#3E8E63', '#3B5FA6', '#9C7A16', '#7A4FA6', '#1F513A'];

/** Couleur stable dérivée de l'UUID (les comptes réels n'ont pas de couleur en base). */
export function personColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Nom d'un membre depuis la liste réelle des utilisateurs, ou '—' si introuvable. */
export function personName(users: AppUser[], id: string): string {
  return users.find((u) => u.id === id)?.nom ?? '—';
}

/** Techniciens réels (RG1 : un compte peut cumuler Technicien + Développeur). */
export function technicians(users: AppUser[]): AppUser[] {
  return users.filter((u) => u.roles.includes('Technicien'));
}
