// Squelette de chargement pour les tableaux de données, avec défilement horizontal identique au tableau réel.
import { Skeleton } from '../Skeleton';

interface TableSkeletonProps {
  columns: string;
  columnCount: number;
  rows?: number;
  /** Même largeur minimale que le TableCard de la page, pour que le squelette et le vrai tableau aient le même comportement responsive. */
  minWidth?: number;
}

/** Placeholder rows matching a data table's own grid template, so the layout doesn't jump once real rows arrive. */
export function TableSkeleton({ columns, columnCount, rows = 6, minWidth = 720 }: TableSkeletonProps) {
  return (
    <div className="animate-fadeIn overflow-x-auto rounded-xl2 bg-white shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
      <div style={{ minWidth }}>
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[15px] last:border-b-0"
            style={{ gridTemplateColumns: columns }}
          >
            {Array.from({ length: columnCount }).map((_, c) => (
              <Skeleton key={c} className={`h-3.5 ${c === 0 ? 'w-8' : 'w-[70%]'}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
