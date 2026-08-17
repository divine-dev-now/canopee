// Diagrammes du tableau de bord : on privilégie le rendu SVG local (plus net,
// à la charte) plutôt que les images matplotlib du backend.

/**
 * On renvoie TOUJOURS `null` : chaque composant dessine alors son propre
 * graphique en SVG/CSS (voir DashboardPage.Donut, barres CSS, SatisfactionChart).
 * On garde le paramètre `path` pour ne rien changer aux appels existants, mais
 * plus aucun appel réseau vers matplotlib n'est fait.
 */
export function useBackendChart(_path: string): string | null {
  return null;
}
