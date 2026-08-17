// Squelette de chargement pour la rangée de StatCard en haut des tableaux de bord.
import { Skeleton } from '../Skeleton';

export function StatCardsSkeleton({ count = 4, showPct = true }: { count?: number; showPct?: boolean }) {
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl2 bg-white p-[20px_22px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <div className="mb-3.5 flex items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-[30px] w-[30px] rounded-[10px]" />
          </div>
          <Skeleton className="h-7 w-12" />
          {showPct && <Skeleton className="mt-2 h-2.5 w-16" />}
        </div>
      ))}
    </div>
  );
}
