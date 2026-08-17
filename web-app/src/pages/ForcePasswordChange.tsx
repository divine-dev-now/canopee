// Écran bloquant de 1re connexion : tant que le mot de passe par défaut (123456)
// n'est pas remplacé, l'utilisateur ne peut RIEN faire d'autre. Monté par
// RequireAuth quand user.mustChangePassword === true, avant même l'AppShell.
import { FormEvent, useState } from 'react';
import { KeyRound, Lock, ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { changePassword } from '../api/auth';
import { ApiError } from '../api/config';

export function ForcePasswordChange() {
  const { user, logout, clearMustChangePassword } = useAuth();
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pwd.length < 6) return setError('Le mot de passe doit contenir au moins 6 caractères.');
    if (pwd !== pwd2) return setError('Les deux mots de passe ne correspondent pas.');
    setSubmitting(true);
    try {
      await changePassword(pwd);
      clearMustChangePassword(); // débloque l'accès à l'application
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      if (status === 0) setError('Problème de connexion — impossible de joindre le serveur.');
      else setError((err as Error).message || 'Impossible de mettre à jour le mot de passe. Réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-5"
      style={{ background: 'linear-gradient(135deg, #051D15 0%, #114232 50%, #2E7D5B 100%)' }}
    >
      <div className="pointer-events-none absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-white/5 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full bg-[#7FAE8C]/10 blur-3xl" />

      <div className="z-10 w-full max-w-[440px] animate-fadeIn">
        <div className="relative overflow-hidden rounded-[24px] bg-white p-8 shadow-[0_24px_60px_-12px_rgba(5,29,21,0.5)]">
          <div className="mb-5 flex flex-col items-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] bg-brand-sage/15">
              <KeyRound width={24} height={24} strokeWidth={2.25} className="text-brand-forest" />
            </div>
            <h1 className="text-[22px] font-black text-ink">Choisissez votre mot de passe</h1>
            <p className="mt-2 text-[14px] font-medium text-ink-muted">
              Pour votre sécurité, vous devez remplacer le mot de passe par défaut avant d'accéder à l'application.
            </p>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-4">
            <div>
              <label className="mb-2 block text-[13px] font-bold text-ink">Nouveau mot de passe</label>
              <div className="relative">
                <Lock width={18} height={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="password"
                  value={pwd}
                  onChange={(e) => setPwd(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoFocus
                  className="h-[52px] w-full rounded-[16px] border border-border bg-[#FAFBFA] pl-11 pr-4 text-[15px] font-medium text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-[13px] font-bold text-ink">Confirmer le mot de passe</label>
              <div className="relative">
                <Lock width={18} height={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="password"
                  value={pwd2}
                  onChange={(e) => setPwd2(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="h-[52px] w-full rounded-[16px] border border-border bg-[#FAFBFA] pl-11 pr-4 text-[15px] font-medium text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
                />
              </div>
            </div>

            {error && (
              <div className="animate-toastIn rounded-[14px] border border-[#E4C4CC] bg-[#FBEDEF] px-4 py-3 text-[14px] font-semibold text-[#B2543D]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="group mt-1 flex h-[52px] items-center justify-center gap-2 rounded-[16px] text-[16px] font-bold text-white transition-all duration-200 hover:brightness-110 disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #051D15 0%, #114232 100%)' }}
            >
              {submitting ? 'Enregistrement…' : 'Valider et continuer'}
              {!submitting && <ArrowRight width={18} height={18} strokeWidth={2.5} className="transition-transform duration-200 group-hover:translate-x-1" />}
            </button>
          </form>
        </div>

        <button
          type="button"
          onClick={logout}
          className="mx-auto mt-6 flex items-center gap-2 text-[13px] font-semibold text-white/60 transition-colors hover:text-white"
        >
          <LogOut width={15} height={15} strokeWidth={2.25} />
          Se déconnecter{user ? ` (${user.email})` : ''}
        </button>
      </div>
    </div>
  );
}
