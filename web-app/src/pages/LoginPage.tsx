// Page de connexion premium : carte blanche centrée sur un magnifique dégradé vert.
import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronUp, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listDemoAccounts } from '../api/auth';
import { ApiError } from '../api/config';

const ROLE_LABELS: Record<string, string> = { manager: 'Manager', technicien: 'Technicien', developpeur: 'Développeur' };
const DEMO_PASSWORD = 'Canopee2026!';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const demoAccounts = listDemoAccounts();
  const demoPicks = ['manager', 'technicien', 'developpeur'].map((role) => demoAccounts.find((a) => a.role === role)!);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      if (status === 0) setError('Problème de connexion — impossible de joindre le serveur.');
      else if (status === 401 || status === 400) setError('Email ou mot de passe incorrect.');
      else if (status === 403) setError("Ce compte n'a pas accès à l'application.");
      else setError((err as Error).message || 'Connexion impossible. Réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
    setDemoOpen(false);
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden" style={{ background: 'linear-gradient(135deg, #051D15 0%, #114232 50%, #2E7D5B 100%)' }}>
      
      {/* Éléments de fond décoratifs */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-white/5 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full bg-[#7FAE8C]/10 blur-3xl" />
      
      <div className="z-10 w-full max-w-[440px] animate-fadeIn p-5">
        <div className="mb-6 flex flex-col items-center justify-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[18px] bg-white shadow-xl">
            <img src="/assets/logoS.svg" alt="Logo" className="h-9 w-9" />
          </div>
          <img src="/assets/logo.svg" alt="CONTEOPRO SAV" className="h-6 w-auto brightness-0 invert" />
          <p className="mt-3 text-[15px] font-medium text-brand-sage/80">Pilotez votre SAV de bout en bout.</p>
        </div>

        <div className="relative overflow-hidden rounded-[24px] bg-white p-8 shadow-[0_24px_60px_-12px_rgba(5,29,21,0.5)]">
          <h1 className="mb-6 text-center text-[26px] font-black text-ink">Connexion</h1>

          <form onSubmit={submit} className="flex flex-col gap-5">
            <div>
              <label className="mb-2 block text-[13px] font-bold text-ink">Adresse email</label>
              <div className="relative">
                <Mail width={18} height={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@conteopro.sn"
                  required
                  className="h-[52px] w-full rounded-[16px] border border-border bg-[#FAFBFA] pl-11 pr-4 text-[15px] font-medium text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
                />
              </div>
            </div>
            
            <div>
              <label className="mb-2 block text-[13px] font-bold text-ink">Mot de passe</label>
              <div className="relative">
                <Lock width={18} height={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
              className="group mt-2 flex h-[52px] items-center justify-center gap-2 rounded-[16px] text-[16px] font-bold text-white transition-all duration-200 hover:brightness-110 disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #051D15 0%, #114232 100%)' }}
            >
              {submitting ? 'Connexion en cours…' : 'Accéder à mon espace'}
              {!submitting && <ArrowRight width={18} height={18} strokeWidth={2.5} className="transition-transform duration-200 group-hover:translate-x-1" />}
            </button>
          </form>

          {/* Section Demo */}
          <div className="mt-8 pt-6 border-t border-border/60">
            <button
              type="button"
              onClick={() => setDemoOpen((o) => !o)}
              className="mx-auto flex items-center gap-2 text-[13px] font-bold text-ink-muted transition-colors hover:text-brand-deep"
            >
              Comptes de démonstration
              <ChevronUp width={16} height={16} strokeWidth={3} className={`transition-transform duration-200 ${demoOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {demoOpen && (
              <div className="mt-4 animate-fadeIn flex flex-col gap-2 rounded-[16px] bg-brand-sage/10 p-2">
                {demoPicks.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => quickFill(account.email)}
                    className="flex w-full items-center justify-between rounded-[12px] bg-white/50 px-4 py-3 text-left transition-all hover:bg-white hover:shadow-sm"
                  >
                    <span className="text-[14px] font-bold text-brand-deep">{ROLE_LABELS[account.role]}</span>
                    <span className="text-[13px] font-medium text-ink-muted">{account.email}</span>
                  </button>
                ))}
                <div className="mt-1 text-center text-[11.5px] font-medium text-brand-mid/80">Mot de passe rempli automatiquement.</div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 text-center text-[13px] font-medium text-white/50">
          © {new Date().getFullYear()} CONTEOPRO SAV. Tous droits réservés.
        </div>
      </div>
    </div>
  );
}
