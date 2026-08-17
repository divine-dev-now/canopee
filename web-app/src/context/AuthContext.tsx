// Contexte React de session : utilisateur connecté, connexion, déconnexion, changement de rôle actif.
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { AuthUser, Role } from '../types';
import { getCurrentUser, login as apiLogin, logout as apiLogout } from '../api/auth';

const TOKEN_STORAGE_KEY = 'canopee.token';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /**
   * RG1 (double rôle) — bascule l'espace actif (`user.role`) vers un autre
   * rôle déjà détenu par le compte (`user.roles`). Purement un choix
   * d'affichage/navigation : les droits réels sont vérifiés côté backend
   * sur `roles` en entier, jamais sur ce seul `role` actif (voir
   * backend/app/deps.py::require_role).
   */
  switchRole: (role: Role) => void;
  /** Lève le drapeau `mustChangePassword` du compte courant (après un changement réussi). */
  clearMustChangePassword: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    getCurrentUser(token)
      .then(setUser)
      .catch(() => localStorage.removeItem(TOKEN_STORAGE_KEY))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const { token, user } = await apiLogin(email, password);
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      setUser(user);
    } catch (err) {
      setError((err as Error).message);
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    apiLogout();
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
  }, []);

  // Ne fait que changer l'espace affiché parmi les rôles déjà détenus par ce
  // compte — pas d'appel réseau nécessaire, `roles` ne change jamais ici.
  const switchRole = useCallback((role: Role) => {
    setUser((prev) => (prev && prev.roles.includes(role) ? { ...prev, role } : prev));
  }, []);

  const clearMustChangePassword = useCallback(() => {
    setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, error, login, logout, switchRole, clearMustChangePassword }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
