// Modale manager pour créer un utilisateur (technicien et/ou développeur, ou manager — exclusif).
import { useState } from 'react';
import { AlertTriangle, Code2, KeyRound, ShieldCheck, Wrench } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { PERMISSION_CATALOG } from '../../data/permissions';
import { AppUser, NewUserInput, UserRole } from '../../types';

const EMPTY_FORM: NewUserInput = { nom: '', prenom: '', email: '', numero: '', roles: ['Technicien'], permissions: [] };

const ROLE_CARDS: { role: UserRole; icon: typeof Wrench; description: string }[] = [
  { role: 'Technicien', icon: Wrench, description: 'Peut créer et suivre des interventions.' },
  { role: 'Développeur', icon: Code2, description: 'Peut gérer le cycle de correction et de déploiement.' },
  { role: 'Manager', icon: ShieldCheck, description: 'Accès complet à la plateforme et aux rapports.' }
];

export function NewUserModal({ onClose, user }: { onClose: () => void; user?: AppUser }) {
  const { createUser, updateUser } = useAppData();
  const isEdit = !!user;
  const [form, setForm] = useState<NewUserInput>(
    user
      ? { nom: user.nom, prenom: user.prenom ?? '', email: user.email, numero: user.numero ?? '', roles: user.roles, permissions: user.permissions ?? [] }
      : EMPTY_FORM
  );
  const [submitting, setSubmitting] = useState(false);

  // RG1 : Technicien + Développeur sont cumulables ; Manager est toujours seul.
  const toggleRole = (role: UserRole) => {
    setForm((prev) => {
      if (role === 'Manager') {
        return { ...prev, roles: prev.roles.includes('Manager') ? [] : ['Manager'] };
      }
      const withoutManager = prev.roles.filter((r) => r !== 'Manager');
      const roles = withoutManager.includes(role) ? withoutManager.filter((r) => r !== role) : [...withoutManager, role];
      return { ...prev, roles };
    });
  };

  const togglePerm = (key: string) => {
    setForm((f) => {
      const cur = f.permissions ?? [];
      return { ...f, permissions: cur.includes(key) ? cur.filter((p) => p !== key) : [...cur, key] };
    });
  };

  const isManager = form.roles.includes('Manager');

  const submit = async () => {
    if (!form.nom.trim() || form.roles.length === 0) return;
    setSubmitting(true);
    try {
      if (isEdit && user) {
        await updateUser(user.id, { nom: form.nom, prenom: form.prenom, numero: form.numero, roles: form.roles, permissions: form.permissions ?? [] });
      } else {
        await createUser(form);
      }
      onClose();
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEdit ? "Modifier l'utilisateur" : 'Créer un utilisateur'}
      onClose={onClose}
      maxWidthClass="max-w-[460px]"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary px-5">
            Annuler
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting || form.roles.length === 0}
            className="btn-premium px-6"
          >
            {submitting ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer le compte'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-[7px] block text-[13px] font-bold text-ink">Nom</label>
            <input
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              placeholder="Ex. Dupont"
              className="input-premium"
            />
          </div>
          <div>
            <label className="mb-[7px] block text-[13px] font-bold text-ink">Prénom</label>
            <input
              value={form.prenom}
              onChange={(e) => setForm({ ...form, prenom: e.target.value })}
              placeholder="Ex. Jean"
              className="input-premium"
            />
          </div>
        </div>
        <div>
          <label className="mb-[7px] block text-[13px] font-bold text-ink">Email (identifiant de connexion)</label>
          <input
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Ex. jean.dupont@conteopro.sn"
            disabled={isEdit}
            title={isEdit ? "L'email de connexion ne peut pas être modifié" : undefined}
            className="input-premium disabled:cursor-not-allowed disabled:bg-app disabled:text-ink-muted"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[13px] font-bold text-ink">Numéro de téléphone</label>
          <input
            value={form.numero}
            onChange={(e) => setForm({ ...form, numero: e.target.value })}
            placeholder="Ex. +221 77 123 45 67"
            className="input-premium"
          />
        </div>

        {!isEdit && (
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-app px-3.5 py-3 text-[12.5px] text-ink-soft">
            <KeyRound width={16} height={16} strokeWidth={2.25} className="mt-0.5 flex-none text-brand-forest" />
            <div>
              Mot de passe par défaut : <span className="font-bold text-ink">123456</span>. L'utilisateur devra le changer obligatoirement à sa première connexion.
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-[13px] font-bold text-ink">Rôles autorisés</label>
          <p className="mb-2.5 text-[12px] text-ink-muted">Vous pouvez attribuer plusieurs rôles à un utilisateur.</p>
          <div className="flex flex-col gap-2">
            {ROLE_CARDS.map(({ role, icon: Icon, description }) => {
              const checked = form.roles.includes(role);
              const disabled = role !== 'Manager' && isManager;
              return (
                <label
                  key={role}
                  className={`flex items-start gap-3 rounded-xl border p-3 transition-colors duration-150 ${
                    checked ? 'border-brand-deep bg-status-progressBg' : 'border-border-input bg-white'
                  } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-app'}`}
                >
                  <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggleRole(role)} className="mt-0.5" />
                  <Icon width={17} height={17} strokeWidth={2.25} className="mt-0.5 flex-none text-brand-deep" />
                  <div>
                    <div className="text-[13.5px] font-bold text-ink">{role}</div>
                    <div className="text-[12px] text-ink-muted">{description}</div>
                  </div>
                </label>
              );
            })}
          </div>
          {isManager && (
            <p className="mt-2 flex items-start gap-1.5 text-[12px] font-semibold text-[#B2543D]">
              <AlertTriangle width={13} height={13} strokeWidth={2.25} className="mt-0.5 flex-none" />
              Le rôle manager est exclusif : il ne peut pas être cumulé avec les autres rôles.
            </p>
          )}
          {form.roles.length === 0 && <p className="mt-1.5 text-[12px] text-[#B2543D]">Au moins un rôle est requis.</p>}
        </div>

        {/* Division du rôle manager : droits accordés à un tech/dev (le manager a déjà tout). */}
        {!isManager && (
          <div>
            <label className="mb-1 block text-[13px] font-bold text-ink">Permissions supplémentaires</label>
            <p className="mb-2.5 text-[12px] text-ink-muted">Accordez à ce compte des droits normalement réservés au manager.</p>
            <div className="flex flex-col gap-1.5">
              {PERMISSION_CATALOG.map((p) => (
                <label
                  key={p.key}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-input px-3 py-2 text-[13px] text-ink transition-colors duration-150 hover:bg-app"
                >
                  <input type="checkbox" checked={(form.permissions ?? []).includes(p.key)} onChange={() => togglePerm(p.key)} />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
