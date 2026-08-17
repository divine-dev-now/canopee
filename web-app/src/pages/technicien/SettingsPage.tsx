// Espace technicien : page de paramètres du compte.
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ChangePasswordCard } from '../../components/ChangePasswordCard';

export function TechnicienSettingsPage() {
  const { user } = useAuth();
  const [notifMissions, setNotifMissions] = useState(true);
  if (!user) return null;

  // Préférence purement locale pour cette passe frontend — le vrai backend
  // exposerait un PATCH /users/me/preferences pour la persister.
  const toggleNotif = () => setNotifMissions((v) => !v);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[520px] animate-fadeIn flex-col gap-5 rounded-[24px] bg-white border border-border p-7 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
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
            <div className="text-[13px] font-semibold text-ink">Notifications missions</div>
            <div className="text-xs text-ink-muted">Nouvelle mission assignée</div>
          </div>
          <input type="checkbox" checked={notifMissions} onChange={toggleNotif} />
        </div>
      </div>
      <ChangePasswordCard />
    </div>
  );
}
