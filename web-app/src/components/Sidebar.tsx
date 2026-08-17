// Menu de navigation latéral (dégradé bordeaux) : rail réductible sur desktop, tiroir sur mobile.
import { NavLink } from 'react-router-dom';
import { LogOut, LucideIcon } from 'lucide-react';
import { tourSlug } from './tour/tours';

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Section visible mais non cliquable (ex. module "Tickets d'assistance", grisé pour cette première version — reste accessible en tapant directement l'URL). */
  disabled?: boolean;
}

interface SidebarProps {
  navItems: SidebarNavItem[];
  userName: string;
  userInitials: string;
  roleLabel: string;
  onLogout: () => void;
  /** Ouverture du tiroir sur mobile (piloté par le bouton hamburger du Header, état porté par AppShell). */
  mobileOpen: boolean;
  /** Fermeture du tiroir (clic sur le fond, sur un lien, ou sur la croix). */
  onClose: () => void;
}

// Responsive :
// - Desktop (lg+) : rail fixe de 68px qui s'élargit à 236px au survol
//   (via group-hover, plus besoin d'état JS). `mobileOpen` est ignoré.
// - Mobile/tablette (<lg) : tiroir hors-écran par défaut, qui glisse par la
//   gauche quand `mobileOpen` est vrai ; libellés toujours visibles (il y a
//   la place dans le tiroir). Un fond semi-opaque permet de refermer.
export function Sidebar({ navItems, userName, userInitials, roleLabel, onLogout, mobileOpen, onClose }: SidebarProps) {
  // Sur mobile les libellés sont toujours affichés ; sur desktop ils
  // apparaissent au survol du rail (group-hover). D'où la double série de
  // classes opacity/translate ci-dessous.
  const labelClasses =
    'whitespace-nowrap text-sm font-semibold transition-[opacity,transform] duration-200 ease-in-out ' +
    'opacity-100 translate-x-0 lg:opacity-0 lg:-translate-x-1.5 lg:group-hover:opacity-100 lg:group-hover:translate-x-0';

  return (
    <>
      {/* Fond cliquable pour refermer le tiroir — mobile uniquement. */}
      {mobileOpen && <div className="fixed inset-0 z-30 bg-[rgba(22,33,27,0.45)] lg:hidden" onClick={onClose} aria-hidden="true" />}

      <aside
        className={
          'group fixed inset-y-0 left-0 z-40 flex h-screen w-[236px] flex-none flex-col overflow-hidden rounded-r-[28px] p-3 ' +
          'shadow-[0_20px_40px_-18px_rgba(22,58,43,0.55)] transition-[width,transform] duration-[260ms] ease-in-out ' +
          'lg:sticky lg:top-0 lg:z-20 lg:w-[68px] lg:translate-x-0 lg:hover:w-[236px] ' +
          (mobileOpen ? 'translate-x-0' : '-translate-x-full')
        }
        style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
      >
        <div className="mb-[30px] flex h-10 items-center gap-3 px-2.5">
          <div className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-xl bg-white/10">
           {/* <Leaf width={19} height={19} strokeWidth={2.5} className="text-brand-deep" />*/}
           <img src="/assets/logoS.svg" alt="" className="w-full h-full " /> 
          </div>
          <span className={`text-base font-extrabold tracking-[0.2px] text-white ${labelClasses}`}><img src="/assets/logo.svg" alt="" className="w-full h-full " />  </span>
          
         
     
        </div>

        <nav className="flex flex-1 flex-col gap-2.5">
          {navItems.map((item) =>
            item.disabled ? (
              // Section visible mais volontairement non cliquable (voir SidebarNavItem.disabled).
              <div
                key={item.to}
                data-tour={tourSlug(item.to)}
                title="Bientôt disponible"
                className="flex h-[46px] cursor-not-allowed items-center gap-3.5 rounded-2xl px-3 opacity-40"
              >
                <div className="flex h-[22px] w-[22px] flex-none items-center justify-center">
                  <item.icon width={20} height={20} strokeWidth={2.25} className="text-[#E7F2EC]" />
                </div>
                <span className={`text-white ${labelClasses}`}>{item.label}</span>
              </div>
            ) : (
              <NavLink
                key={item.to}
                data-tour={tourSlug(item.to)}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex h-[46px] items-center gap-3.5 rounded-2xl px-3 transition-colors duration-200 ease-in-out ${
                    isActive ? 'bg-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.25)]' : 'hover:bg-white/10'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex h-[22px] w-[22px] flex-none items-center justify-center">
                      <item.icon width={20} height={20} strokeWidth={2.25} className={isActive ? 'text-brand-deep' : 'text-[#E7F2EC]'} />
                    </div>
                    <span className={`${isActive ? 'text-brand-deep' : 'text-white'} ${labelClasses}`}>{item.label}</span>
                  </>
                )}
              </NavLink>
            )
          )}
        </nav>

        <div className="mt-2 flex h-[50px] items-center gap-3 border-t border-white/[0.14] px-3 pt-4">
          <div className="flex h-8 w-8 flex-none items-center justify-center rounded-[11px] bg-brand-sage text-[13px] font-bold text-brand-deep">
            {userInitials}
          </div>
          <div className={`min-w-0 flex-1 ${labelClasses}`}>
            <div className="truncate text-[13px] font-bold text-white">{userName}</div>
            <div className="text-[11px] text-brand-sage">{roleLabel}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Se déconnecter"
            className={`flex h-8 w-8 flex-none items-center justify-center rounded-[11px] text-brand-sage transition-[opacity] duration-200 ease-in-out hover:bg-white/10 ${labelClasses}`}
          >
            <LogOut width={16} height={16} strokeWidth={2.25} />
          </button>
        </div>
      </aside>
    </>
  );
}
