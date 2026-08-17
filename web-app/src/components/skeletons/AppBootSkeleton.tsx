// Écran de chargement complet (sidebar + header + contenu) affiché le temps que l'app démarre.
import { Skeleton } from '../Skeleton';

/** Shown for the brief moment the session is being restored on page load — mirrors the app shell instead of a bare spinner. */
export function AppBootSkeleton() {
  return (
    <div className="flex min-h-screen w-full bg-app">
      {/* Rail masqué sur mobile (comme la vraie sidebar, qui devient un tiroir). */}
      <div
        className="sticky top-0 hidden h-screen w-[68px] flex-none flex-col items-center gap-3 rounded-r-[28px] p-3 pt-[22px] lg:flex"
        style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
      >
        <div className="mb-[18px] h-[34px] w-[34px] animate-pulse rounded-xl bg-white/15" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-[46px] w-[46px] animate-pulse rounded-2xl bg-white/10" />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-border bg-white px-4 py-4 sm:px-6 lg:px-10 lg:py-[26px]">
          <div>
            <Skeleton className="mb-2 h-5 w-40" />
            <Skeleton className="hidden h-3 w-56 sm:block" />
          </div>
          <Skeleton className="h-[38px] w-[38px] rounded-xl" />
        </div>
        <div className="flex-1 p-4 sm:p-6 lg:p-[32px_40px_60px]">
          <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[100px] rounded-xl2" />
            ))}
          </div>
          <Skeleton className="h-[260px] rounded-xl2" />
        </div>
      </div>
    </div>
  );
}
