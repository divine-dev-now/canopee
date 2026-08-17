// Espace développeur : page de paramètres du compte + génération du jeton pour l'extension VS Code.
import { useState } from 'react';
import { Check, Copy, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { generateExtensionToken } from '../../api/auth';
import { ChangePasswordCard } from '../../components/ChangePasswordCard';

export function DeveloppeurSettingsPage() {
  const { user } = useAuth();
  const [notifTickets, setNotifTickets] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  if (!user) return null;

  // Préférence purement locale pour cette passe frontend — le vrai backend
  // exposerait un PATCH /users/me/preferences pour la persister.
  const toggleNotif = () => setNotifTickets((v) => !v);

  // RG22 — jeton d'accès personnel pour l'extension VS Code (voir
  // api/auth.ts::generateExtensionToken). Affiché UNE seule fois, comme un
  // token GitHub/GitLab classique : impossible de le retrouver après coup,
  // il faut alors en regénérer un nouveau.
  const generateToken = async () => {
    setGenerating(true);
    setCopied(false);
    try {
      const { token } = await generateExtensionToken();
      setFreshToken(token);
    } finally {
      setGenerating(false);
    }
  };

  const copyToken = async () => {
    if (!freshToken) return;
    try {
      await navigator.clipboard.writeText(freshToken);
      setCopied(true);
    } catch {
      // Le champ reste sélectionnable manuellement si le presse-papiers est indisponible.
    }
  };

  return (
    <div className="flex max-w-[560px] animate-fadeIn flex-col gap-5">
      <div className="flex flex-col gap-5 rounded-[24px] bg-white border border-border p-7 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div>
          <label className="mb-2 block text-[12.5px] font-bold text-ink">Nom complet</label>
          <input value={user.nom} readOnly className="input-premium bg-app" />
        </div>
        <div>
          <label className="mb-2 block text-[12.5px] font-bold text-ink">Email</label>
          <input value={user.email} readOnly className="input-premium bg-app" />
        </div>
        <div className="flex items-center justify-between border-t border-[#f0f3f0] pt-1.5">
          <div>
            <div className="text-[13px] font-semibold text-ink">Notifications tickets</div>
            <div className="text-xs text-ink-muted">Nouveau ticket qui m'est assigné</div>
          </div>
          <input type="checkbox" checked={notifTickets} onChange={toggleNotif} />
        </div>
      </div>

      <div className="flex flex-col gap-3.5 rounded-[24px] bg-white border border-border p-7 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="flex items-center gap-2">
          <KeyRound width={16} height={16} strokeWidth={2.25} className="text-brand-deep" />
          <div className="text-[13px] font-bold text-ink">Connecter l'extension VS Code</div>
        </div>
        <p className="text-xs leading-relaxed text-ink-muted">
          Générez un jeton d'accès personnel, puis collez-le dans VS Code via la commande{' '}
          <span className="font-semibold text-ink">Canopée Tickets : Se connecter</span>. Ce jeton est valable 1 an — il
          est distinct de votre session sur ce navigateur.
        </p>

        {freshToken ? (
          <>
            <div className="rounded-xl border border-border-input bg-app px-3.5 py-2.5 text-[12px] text-ink break-all select-all">
              {freshToken}
            </div>
            <p className="text-[11px] font-semibold text-[#B2543D]">
              Copiez-le maintenant : il ne sera plus jamais affiché après avoir quitté cette page.
            </p>
            <button
              type="button"
              onClick={copyToken}
              className="flex h-9 items-center justify-center gap-1.5 self-start rounded-xl border border-border-input px-3.5 text-[12px] font-semibold text-ink transition-colors duration-150 hover:bg-app"
            >
              {copied ? <Check width={13} height={13} strokeWidth={2.25} /> : <Copy width={13} height={13} strokeWidth={2.25} />}
              {copied ? 'Copié' : 'Copier le jeton'}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={generateToken}
            disabled={generating}
            className="btn-premium px-5 self-start"
          >
            <KeyRound width={15} height={15} strokeWidth={2.25} />
            {generating ? 'Génération...' : 'Générer un jeton'}
          </button>
        )}
      </div>

      <ChangePasswordCard />
    </div>
  );
}
