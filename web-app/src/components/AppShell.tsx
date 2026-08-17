// Ossature commune des pages connectées : assemble Sidebar, Header et la zone de contenu.
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar, SidebarNavItem } from './Sidebar';
import { Header } from './Header';
import { Toast } from './Toast';
import { useAuth } from '../context/AuthContext';
import { buildPermissionNav, PERMISSION_TITLES } from '../routes/roleConfig';
import { TourProvider, useTour } from './tour/TourProvider';
import { buildWelcomeTour, RoleKey } from './tour/tours';

interface AppShellProps {
  navItems: SidebarNavItem[];
  titles: Record<string, [string, string]>;
  basePath: string;
  roleLabel: string;
}

/** Insère les entrées supplémentaires juste avant l'entrée "Paramètres" (toujours en dernier). */
function withExtraNav(navItems: SidebarNavItem[], extras: SidebarNavItem[]): SidebarNavItem[] {
  if (!extras.length) return navItems;
  const idx = navItems.findIndex((i) => i.to.endsWith('/parametres'));
  if (idx === -1) return [...navItems, ...extras];
  return [...navItems.slice(0, idx), ...extras, ...navItems.slice(idx)];
}

/** Déclenche la visite de bienvenue à la première arrivée dans l'espace du rôle. */
function WelcomeTourStarter({ id, steps }: { id: string; steps: ReturnType<typeof buildWelcomeTour> }) {
  const { autoStart } = useTour();
  useEffect(() => {
    autoStart(id, steps);
    // On ne veut le déclenchement qu'au changement d'espace (id), pas à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}

export function AppShell({ navItems, titles, basePath, roleLabel }: AppShellProps) {
  const { user, logout } = useAuth();
  // Ouverture du tiroir de navigation sur mobile — porté ici car partagé
  // entre le bouton hamburger (Header) et la Sidebar (fermeture au clic).
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  if (!user) return null;

  // Division du rôle manager : un tech/dev voit en plus les pages "manager"
  // dont il a reçu la permission (voir roleConfig.buildPermissionNav).
  const extraNav = buildPermissionNav(user, basePath);
  const items = withExtraNav(navItems, extraNav);
  const mergedTitles = extraNav.length ? { ...titles, ...PERMISSION_TITLES } : titles;

  const roleKey = basePath.replace('/', '') as RoleKey;
  const welcomeSteps = buildWelcomeTour(items, basePath, roleKey);

  return (
    <TourProvider>
      <div className="flex min-h-screen w-full bg-app text-ink">
        <Sidebar
          navItems={items}
          userName={user.nom}
          userInitials={user.initials}
          roleLabel={roleLabel}
          onLogout={logout}
          mobileOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
        />
        <main className="flex min-w-0 max-w-full flex-1 flex-col">
          <Header titles={mergedTitles} basePath={basePath} userInitials={user.initials} onMenuClick={() => setMobileMenuOpen(true)} />
          <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-[32px_40px_60px]">
            <Outlet />
          </div>
        </main>
        <Toast />
        <WelcomeTourStarter id={`welcome-${roleKey}`} steps={welcomeSteps} />
      </div>
    </TourProvider>
  );
}
