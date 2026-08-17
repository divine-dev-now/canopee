// Carte « Sécurité » réutilisable : changer son mot de passe. Utilisée dans les
// pages Paramètres des espaces technicien et développeur (le manager a sa
// propre version intégrée à SettingsPage).
import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { changePassword } from '../api/auth';
import { useAppData } from '../context/AppDataContext';

const CARD = 'flex max-w-[520px] animate-fadeIn flex-col gap-5 rounded-[24px] bg-white border border-border p-7';

export function ChangePasswordCard() {
  const { showToast } = useAppData();
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (pwd.length < 6) return showToast('Le mot de passe doit contenir au moins 6 caractères.', 'error');
    if (pwd !== pwd2) return showToast('Les deux mots de passe ne correspondent pas.', 'error');
    setSaving(true);
    try {
      await changePassword(pwd);
      setPwd('');
      setPwd2('');
      showToast('Mot de passe modifié');
    } catch {
      /* toast d'erreur déjà affiché par la couche API */
    } finally {
      setSaving(false);
    }
  };

  return (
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
        onClick={submit}
        disabled={saving || !pwd || !pwd2}
        className="h-[46px] rounded-xl border border-border-input bg-white text-[14px] font-bold text-ink transition-colors hover:bg-app disabled:opacity-50"
      >
        {saving ? 'Modification…' : 'Changer mon mot de passe'}
      </button>
    </div>
  );
}
