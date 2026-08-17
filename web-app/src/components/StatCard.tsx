// Carte chiffrée réutilisable : fond blanc, bordure nette (pas d'effet glass).
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: number | string;
  pct?: number;
  icon: LucideIcon;
  color: string;
  bgSoft: string;
  /** Si fourni, la carte devient cliquable (ex. renvoi vers le menu concerné). */
  onClick?: () => void;
}

export function StatCard({ label, value, pct, icon: Icon, color, bgSoft, onClick }: StatCardProps) {
  const clickable = !!onClick;
  return (
    <div
      onClick={onClick}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick!() : undefined}
      className={`rounded-[20px] border border-[2px] bg-white p-6 transition-all duration-150 ${
        clickable ? 'cursor-pointer hover:border-brand-mid hover:bg-brand-sage/5' : ''
      }`}
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="text-[14px] font-bold text-ink-muted">{label}</div>
        <div className="flex h-10 w-10 items-center justify-center rounded-[12px]" style={{ background: bgSoft }}>
          <Icon width={18} height={18} strokeWidth={2.5} style={{ color }} />
        </div>
      </div>
      <div className="text-[34px] font-black leading-none text-ink">{value}</div>
      {pct !== undefined && (
        <div className="mt-2 text-[12.5px] font-medium text-ink-muted">
          <span className="font-bold" style={{ color }}>
            {pct}%
          </span>{' '}
          du total
        </div>
      )}
    </div>
  );
}
