// Squelettes de chargement pour les cartes (jauge, courbe, listes, barres) des tableaux de bord.
import { ReactNode } from 'react';
import { Skeleton } from '../Skeleton';

export function CardSkeleton({ className = '', children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={`rounded-xl2 bg-white p-6 shadow-[0_1px_3px_rgba(23,33,27,0.06)] ${className}`}>
      {children}
    </div>
  );
}

export function GaugeSkeleton({ title = true }: { title?: boolean }) {
  return (
    <CardSkeleton className="flex flex-col items-center justify-center">
      {title && <Skeleton className="mb-[18px] h-3.5 w-32 self-start" />}
      <Skeleton className="h-[150px] w-[150px] rounded-full" />
      <Skeleton className="mt-4 h-2.5 w-40" />
    </CardSkeleton>
  );
}

export function ChartSkeleton() {
  return (
    <CardSkeleton>
      <Skeleton className="mb-1.5 h-3.5 w-44" />
      <Skeleton className="mb-3.5 h-2.5 w-56" />
      <Skeleton className="h-[200px] w-full" />
    </CardSkeleton>
  );
}

export function ListPanelSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <CardSkeleton>
      <Skeleton className="mb-[18px] h-3.5 w-40" />
      <Skeleton className="mb-4 h-8 w-16" />
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-6" />
          </div>
        ))}
      </div>
    </CardSkeleton>
  );
}

export function MetricTilesSkeleton({ count = 3, big = false }: { count?: number; big?: boolean }) {
  return (
    <div className="mb-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl2 bg-white p-[22px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
          <Skeleton className="mb-2.5 h-3 w-32" />
          <Skeleton className={big ? 'h-[30px] w-24' : 'h-[26px] w-20'} />
        </div>
      ))}
    </div>
  );
}

export function FeedListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <CardSkeleton>
      <Skeleton className="mb-3.5 h-3.5 w-48" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-3 rounded-2xl bg-app p-3.5">
            <Skeleton className="h-7 w-7 flex-none rounded-[9px]" />
            <div className="flex-1">
              <Skeleton className="mb-1.5 h-3 w-40" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>
    </CardSkeleton>
  );
}

export function VerticalBarsSkeleton({ bars = 6 }: { bars?: number }) {
  const heights = [60, 100, 45, 80, 55, 70];
  return (
    <CardSkeleton>
      <Skeleton className="mb-1 h-3.5 w-44" />
      <Skeleton className="mb-[18px] h-2.5 w-32" />
      <div className="flex h-[160px] items-end gap-[18px]">
        {Array.from({ length: bars }).map((_, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <Skeleton className="h-3 w-5" />
            <Skeleton className="w-full max-w-[36px] rounded-t-lg" style={{ height: `${heights[i % heights.length]}px` }} />
            <Skeleton className="h-2.5 w-6" />
          </div>
        ))}
      </div>
    </CardSkeleton>
  );
}

export function FormSkeleton({ fields = 2, toggles = 2 }: { fields?: number; toggles?: number }) {
  return (
    <div className="flex max-w-[560px] animate-fadeIn flex-col gap-5 rounded-xl2 bg-white p-7 shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i}>
          <Skeleton className="mb-2 h-3 w-40" />
          <Skeleton className="h-[42px] w-full rounded-xl" />
        </div>
      ))}
      {Array.from({ length: toggles }).map((_, i) => (
        <div key={i} className="flex items-center justify-between">
          <div>
            <Skeleton className="mb-1.5 h-3 w-44" />
            <Skeleton className="h-2.5 w-56" />
          </div>
          <Skeleton className="h-5 w-9 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function BarsPanelSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <CardSkeleton>
      <Skeleton className="mb-1 h-3.5 w-52" />
      <Skeleton className="mb-[18px] h-2.5 w-40" />
      <div className="flex flex-col gap-3.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i}>
            <div className="mb-[5px] flex justify-between">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-5" />
            </div>
            <Skeleton className="h-[9px] w-full rounded-md" />
          </div>
        ))}
      </div>
    </CardSkeleton>
  );
}
