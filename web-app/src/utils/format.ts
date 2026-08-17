// Formatage d'affichage partagé (dates, etc.).

/**
 * Formate une date en `jj/mm/aaaa` (français), à partir d'une chaîne ISO
 * (`2026-08-14`) ou de toute date parsable. Renvoie l'entrée telle quelle si
 * elle n'est pas une date valide (ex. « — »), pour ne jamais afficher "NaN".
 */
export function formatDate(value?: string | null): string {
  if (!value) return '—';
  // Cas courant : "YYYY-MM-DD" (éventuellement avec une partie heure).
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const jj = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${jj}/${mm}/${d.getFullYear()}`;
}
