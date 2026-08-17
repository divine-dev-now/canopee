// Espace manager : paramètres de l'organisation + sécurité (mot de passe).
import { useEffect, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import { getOrgSettings, OrgSettings, updateOrgSettings } from '../../api/settings';
import { changePassword } from '../../api/auth';
import { useAppData } from '../../context/AppDataContext';
import { FormSkeleton } from '../../components/skeletons/CardSkeleton';

const CARD = 'flex max-w-[560px] animate-fadeIn flex-col gap-5 rounded-[24px] bg-white border border-border p-7';

export function SettingsPage() {
  const { showToast } = useAppData();
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Section mot de passe
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  useEffect(() => {
    getOrgSettings().then(setSettings);
  }, []);

  if (!settings) return <FormSkeleton fields={2} toggles={2} />;

  const patch = (p: Partial<OrgSettings>) => {
    setSettings({ ...settings, ...p });
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateOrgSettings(settings);
      setDirty(false);
      showToast('Paramètres enregistrés');
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setSaving(false);
    }
  };

  const submitPassword = async () => {
    if (pwd.length < 6) return showToast('Le mot de passe doit contenir au moins 6 caractères.', 'error');
    if (pwd !== pwd2) return showToast('Les deux mots de passe ne correspondent pas.', 'error');
    setChangingPwd(true);
    try {
      await changePassword(pwd);
      setPwd('');
      setPwd2('');
      showToast('Mot de passe modifié');
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className={CARD}>
        <div className="text-[15px] font-black text-ink">Organisation</div>
        <div>
          <label className="mb-2 block text-[13px] font-bold text-ink">Nom de l'organisation</label>
          <input value={settings.orgName} onChange={(e) => patch({ orgName: e.target.value })} className="input-premium" />
        </div>
        <div>
          <label className="mb-2 block text-[13px] font-bold text-ink">Fuseau horaire</label>
          <select value={settings.timezone} onChange={(e) => patch({ timezone: e.target.value })} className="select-premium">
            <option>Africa/Dakar (GMT)</option>
            <option>Europe/Paris (GMT+2)</option>
          </select>
        </div>
        <div className="border-t border-border-hairline pt-4">
          <label className="mb-2 block text-[13px] font-bold text-ink">Numéro WhatsApp de l'organisation</label>
          <input
            value={settings.whatsappNumber}
            onChange={(e) => patch({ whatsappNumber: e.target.value })}
            placeholder="Ex. +221 77 123 45 67"
            className="input-premium"
          />
          <p className="mt-1.5 text-[12px] text-ink-muted">
            Affiché en rappel lors de l'envoi du lien d'évaluation par WhatsApp — l'envoi part toujours du WhatsApp du manager qui clique.
          </p>
        </div>
        <div className="flex items-center justify-between border-t border-border-hairline pt-4">
          <div>
            <div className="text-[13.5px] font-semibold text-ink">Notifications par email</div>
            <div className="text-[12px] text-ink-muted">Recevoir un résumé des nouvelles missions</div>
          </div>
          <input type="checkbox" checked={settings.notifEmail} onChange={(e) => patch({ notifEmail: e.target.checked })} />
        </div>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[13.5px] font-semibold text-ink">Alertes tickets critiques</div>
            <div className="text-[12px] text-ink-muted">Notification immédiate si priorité haute</div>
          </div>
          <input type="checkbox" checked={settings.notifTickets} onChange={(e) => patch({ notifTickets: e.target.checked })} />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="flex h-[46px] items-center justify-center gap-2 rounded-xl text-[14px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
        >
          <Save width={16} height={16} strokeWidth={2.25} />
          {saving ? 'Enregistrement…' : dirty ? 'Enregistrer les modifications' : 'Enregistré'}
        </button>
      </div>

      <div className={CARD}>
        <div className="flex items-center gap-2 text-[15px] font-black text-ink">
          <ShieldCheck width={18} height={18} strokeWidth={2.25} className="text-brand-forest" />
          Sécurité
        </div>
        <div>
          <label className="mb-2 block text-[13px] font-bold text-ink">Nouveau mot de passe</label>
          <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="••••••••" className="input-premium" />
        </div>
        <div>
          <label className="mb-2 block text-[13px] font-bold text-ink">Confirmer le mot de passe</label>
          <input type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} placeholder="••••••••" className="input-premium" />
        </div>
        <button
          type="button"
          onClick={submitPassword}
          disabled={changingPwd || !pwd || !pwd2}
          className="h-[46px] rounded-xl border border-border-input bg-white text-[14px] font-bold text-ink transition-colors hover:bg-app disabled:opacity-50"
        >
          {changingPwd ? 'Modification…' : 'Changer mon mot de passe'}
        </button>
      </div>
    </div>
  );
}
