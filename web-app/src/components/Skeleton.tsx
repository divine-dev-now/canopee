// Brique de base de l'effet "shimmer" utilisée par tous les squelettes de chargement.
import { CSSProperties } from 'react';

export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} />;
}
