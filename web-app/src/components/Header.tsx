// Bandeau du haut : titre de page, bouton menu mobile, sélecteur de rôle et avatar utilisateur.
import { useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle, Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationBell } from './NotificationBell';
import { useTour } from './tour/TourProvider';
import { Role } from '../types';

interface HeaderProps {
  titles: Record<string, [string, string]>;
  basePath: string;
  userInitials: string;
  /** Ouvre le tiroir de navigation sur mobile (bouton hamburger, masqué en lg+). */
  onMenuClick: () => void;
}

const ROLE_LABEL: Record<Role, string> = { manager: 'Manager', technicien: 'Technicien', developpeur: 'Développeur' };

export function Header({ titles, basePath, userInitials, onMenuClick }: HeaderProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, switchRole } = useAuth();
  const { replay } = useTour();
  const relative = pathname === basePath ? '/' : pathname.slice(basePath.length) || '/';
  const [title, subtitle] = titles[relative] ?? titles['/'];

  // RG1 (double rôle) : un compte technicien+développeur voit un petit
  // sélecteur pour changer d'espace applicatif. Les comptes à un seul rôle
  // (l'immense majorité) ne voient rien de plus qu'avant.
  const canSwitchRole = !!user && user.roles.length > 1;

  return (
    <header className="flex items-center justify-between gap-3 border-b border-border bg-white px-4 py-4 sm:px-6 lg:px-10 lg:py-[26px]">
      <div className="flex min-w-0 items-center gap-3">
        {/* Hamburger — mobile/tablette uniquement (le rail est toujours visible en lg+). */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Ouvrir le menu"
          className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xl bg-app lg:hidden"
        >
          <Menu width={20} height={20} strokeWidth={2.25} className="text-brand-forest" />
        </button>
        <div className="min-w-0">
          <div className="truncate text-[18px] font-extrabold text-ink sm:text-[22px]">{title}</div>
          <div className="mt-0.5 hidden truncate text-[13px] text-ink-muted sm:block">{subtitle}</div>
        </div>
      </div>
      <div className="flex flex-none items-center gap-2 sm:gap-2.5">
        {canSwitchRole && (
          <select
            aria-label="Changer d'espace"
            value={user!.role}
            onChange={(e) => {
              const role = e.target.value as Role;
              switchRole(role);
              navigate(`/${role}`);
            }}
            className="h-[38px] max-w-[130px] rounded-xl border border-border-input bg-app px-2 text-[12.5px] font-semibold text-ink sm:px-3"
          >
            {user!.roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={replay}
          aria-label="Revoir la visite guidée"
          title="Revoir la visite guidée"
          className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xl bg-app text-brand-forest transition-colors hover:bg-brand-sage/40"
        >
          <HelpCircle width={19} height={19} strokeWidth={2.25} />
        </button>
        <NotificationBell />
        <div className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-xl bg-brand-deep text-[13px] font-bold text-white">
          {userInitials}
        </div>
      </div>
    </header>
  );
}
