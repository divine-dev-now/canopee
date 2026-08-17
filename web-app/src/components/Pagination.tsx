// Pagination réutilisable pour les listes (missions, rapports, clients, users…).
// `usePagination` découpe un tableau ; `<Pagination/>` rend la barre de contrôle.
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function usePagination<T>(items: T[], pageSize = 8) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));

  // Si la liste rétrécit (filtre, suppression…), on ramène la page dans les bornes.
  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [pageCount, page]);

  const start = (page - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);
  return { page, setPage, pageCount, pageItems, total: items.length, start, pageSize };
}

interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
}

/** Barre « X–Y sur N » + précédent/suivant + numéros de page. Rien si une seule page. */
export function Pagination({ page, pageCount, total, pageSize, onPage }: PaginationProps) {
  if (pageCount <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  // Fenêtre de numéros compacte autour de la page courante (max 5).
  const windowSize = 5;
  let startPage = Math.max(1, page - Math.floor(windowSize / 2));
  const endPage = Math.min(pageCount, startPage + windowSize - 1);
  startPage = Math.max(1, endPage - windowSize + 1);
  const pages = Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage + i);

  const btn = 'flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-[12.5px] font-bold transition-colors duration-150';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-[22px] py-3.5">
      <div className="text-[12.5px] font-medium text-ink-muted">
        {from}–{to} sur {total}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Page précédente"
          className={`${btn} border-border-input bg-white text-ink hover:bg-app disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <ChevronLeft width={15} height={15} strokeWidth={2.5} />
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPage(p)}
            className={`${btn} ${p === page ? 'border-brand-deep bg-brand-deep text-white' : 'border-border-input bg-white text-ink-muted hover:bg-app'}`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= pageCount}
          aria-label="Page suivante"
          className={`${btn} border-border-input bg-white text-ink hover:bg-app disabled:cursor-not-allowed disabled:opacity-40`}
        >
          <ChevronRight width={15} height={15} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
