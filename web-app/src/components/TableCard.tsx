// Carte enveloppant un tableau de données pour lui donner un défilement horizontal sur petit écran.
import { ReactNode } from 'react';

interface TableCardProps {
  /**
   * Largeur minimale (px) en-dessous de laquelle le tableau défile
   * horizontalement plutôt que d'écraser ses colonnes. À dimensionner selon
   * le nombre/la largeur des colonnes de la page.
   */
  minWidth: number;
  children: ReactNode;
}

/**
 * Carte de tableau responsive. Sur grand écran, le contenu remplit la
 * largeur disponible comme avant ; sur mobile/tablette, dès que la place
 * manque, un défilement horizontal apparaît (au lieu de colonnes illisibles
 * ou d'un débordement de page). Le conteneur extérieur porte le fond/arrondi
 * et gère le scroll ; l'enfant impose la largeur minimale.
 */
export function TableCard({ minWidth, children }: TableCardProps) {
  return (
    <div className="animate-fadeIn overflow-x-auto rounded-[24px] bg-white border border-border shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
      <div style={{ minWidth }}>{children}</div>
    </div>
  );
}
