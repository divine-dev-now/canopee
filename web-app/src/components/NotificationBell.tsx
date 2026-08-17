// Cloche de notifications : badge du nombre de non-lues + panneau déroulant.
// Données réelles via useAppData (backend), rafraîchies en temps réel (WebSocket).
import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';

/** "il y a 3 min", "il y a 2 h", "hier"… — repère temporel court en français. */
function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  return j === 1 ? 'hier' : `il y a ${j} j`;
}

export function NotificationBell() {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useAppData();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const unread = notifications.filter((n) => !n.read).length;

  // Fermer au clic à l'extérieur.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-app"
        aria-label={`Notifications${unread ? ` (${unread} non lues)` : ''}`}
      >
        <Bell width={18} height={18} strokeWidth={2.25} className="text-brand-forest" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#B2543D] px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[46px] z-[100] w-[340px] max-w-[calc(100vw-32px)] animate-fadeIn overflow-hidden rounded-2xl border border-border bg-white shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)]">
          <div className="flex items-center justify-between border-b border-border-hairline px-4 py-3">
            <div className="text-[13px] font-bold text-ink">Notifications</div>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead()}
                className="flex items-center gap-1 text-[11.5px] font-semibold text-brand-forest hover:underline"
              >
                <CheckCheck width={13} height={13} strokeWidth={2.5} />
                Tout marquer lu
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto">
            {notifications.length === 0 && (
              <div className="px-4 py-8 text-center text-[12.5px] text-ink-muted">Aucune notification.</div>
            )}
            {notifications.slice(0, 30).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => !n.read && markNotificationRead(n.id)}
                className={`flex w-full gap-2.5 border-b border-border-hairline px-4 py-3 text-left transition-colors duration-150 hover:bg-app ${
                  n.read ? '' : 'bg-[#F4F8F5]'
                }`}
              >
                <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${n.read ? 'bg-transparent' : 'bg-[#B2543D]'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-bold text-ink">{n.title}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-ink-soft">{n.body}</span>
                  <span className="mt-1 block text-[11px] text-ink-muted">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
