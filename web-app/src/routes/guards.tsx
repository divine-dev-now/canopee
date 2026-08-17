// Garde-fous de routage : redirige vers la connexion ou le bon espace selon le rôle.
import { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppDataProvider } from '../context/AppDataContext';
import { Role } from '../types';
import { hasPermission } from '../data/permissions';
import { AppBootSkeleton } from '../components/skeletons/AppBootSkeleton';
import { ForcePasswordChange } from '../pages/ForcePasswordChange';

/** Blocks the whole authenticated area until a session exists; mounts AppDataProvider only once logged in. */
export function RequireAuth() {
  const { user, loading } = useAuth();

  if (loading) {
    return <AppBootSkeleton />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  // 1re connexion : tant que le mot de passe par défaut n'est pas changé, on
  // bloque TOUT le reste de l'app (aucune route, aucun AppDataProvider) —
  // seul l'écran de changement de mot de passe est accessible.
  if (user.mustChangePassword) {
    return <ForcePasswordChange />;
  }
  return (
    <AppDataProvider>
      <Outlet />
    </AppDataProvider>
  );
}

/**
 * Redirects a user away from a role-namespaced route that isn't theirs, back
 * to their own home. RG1 (double rôle) : on vérifie l'appartenance à
 * `user.roles` (tous les espaces détenus par le compte), pas une égalité
 * stricte avec le seul rôle actuellement affiché — un compte
 * technicien+développeur doit pouvoir ouvrir directement /developpeur/... ou
 * /technicien/... sans dépendre de l'espace affiché au moment de l'accès.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!user.roles.includes(role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }
  return <>{children}</>;
}

/**
 * Garde d'accès par PERMISSION (division du rôle manager) : un technicien /
 * développeur n'accède à une page "manager" accordée que s'il possède au moins
 * une des permissions requises — sinon retour à son espace. Le backend
 * applique de toute façon les droits sur chaque mutation ; cette garde évite
 * juste d'afficher une page vide/inutilisable à qui n'y a pas droit.
 */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!anyOf.some((p) => hasPermission(user, p))) {
    return <Navigate to={`/${user.role}`} replace />;
  }
  return <>{children}</>;
}

/** Landing route ("/") — sends the logged-in user straight to their own space. */
export function RoleRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}
