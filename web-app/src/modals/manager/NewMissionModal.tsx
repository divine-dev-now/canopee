// Modale manager pour planifier une nouvelle mission.
import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { MISSION_TYPE_VALUES, initials } from '../../data/seed';
import { Mission, MissionType, NewMissionInput, Priorite } from '../../types';

// Palette de repli pour les pastilles techniciens (les comptes réels n'ont pas
// de couleur en base — purement cosmétique).
const TECH_COLORS = ['#2E7D5B', '#3E8E63', '#3B5FA6', '#9C7A16', '#7A4FA6', '#1F513A'];

const EMPTY_FORM: NewMissionInput = {
  titre: '',
  type: 'Installation', // RG7 — type principal (= types[0])
  types: ['Installation'],
  client: '',
  techIds: [],
  dateDebut: '',
  dateFin: '',
  nombreJours: 1,
  priorite: 'Moyenne',
  description: ''
};

/** Nombre de jours (min 1) entre deux dates ISO — proposé automatiquement, modifiable. */
function joursEntre(debut: string, fin: string): number {
  if (!debut || !fin) return 1;
  const d1 = new Date(debut).getTime();
  const d2 = new Date(fin).getTime();
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 1;
  return Math.max(1, Math.round((d2 - d1) / 86_400_000));
}

export function NewMissionModal({ onClose, mission }: { onClose: () => void; mission?: Mission }) {
  // Vraies listes issues de Supabase (plus de constantes mock CLIENTS_SEED/TECHS).
  const { createMission, updateMission, clients, users, showToast } = useAppData();
  const isEdit = !!mission;
  const techniciens = users.filter((u) => u.roles.includes('Technicien'));
  const [form, setForm] = useState<NewMissionInput>(
    mission
      ? {
          titre: mission.titre,
          type: mission.type,
          types: mission.types?.length ? mission.types : [mission.type],
          client: mission.client,
          techIds: mission.techIds,
          dateDebut: mission.dateDebut,
          dateFin: mission.dateFin,
          nombreJours: joursEntre(mission.dateDebut, mission.dateFin),
          priorite: mission.priorite,
          description: ''
        }
      : EMPTY_FORM
  );
  const [submitting, setSubmitting] = useState(false);

  // Sélectionne le premier client réel une fois la liste chargée (création seulement).
  useEffect(() => {
    if (!isEdit && !form.client && clients.length) setForm((f) => ({ ...f, client: clients[0].nom }));
  }, [isEdit, clients, form.client]);

  const toggleTech = (id: string) => {
    setForm((f) => ({ ...f, techIds: f.techIds.includes(id) ? f.techIds.filter((x) => x !== id) : [...f.techIds, id] }));
  };

  // Multi-sélection du type : garde toujours au moins un type ; `type` (compat)
  // reste le premier de la liste.
  const toggleType = (t: MissionType) => {
    setForm((f) => {
      const cur = f.types ?? [];
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      const types = next.length ? next : [t];
      return { ...f, types, type: types[0] };
    });
  };

  // Met à jour une date et recalcule le nombre de jours proposé.
  // Garde-fou : la date de fin ne peut jamais être antérieure à la date de
  // début — si on avance la date de début au-delà de la fin, on aligne la fin.
  const setDate = (field: 'dateDebut' | 'dateFin', value: string) => {
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === 'dateDebut' && next.dateFin && next.dateFin < value) next.dateFin = value;
      if (field === 'dateFin' && next.dateDebut && value < next.dateDebut) next.dateFin = next.dateDebut;
      next.nombreJours = joursEntre(next.dateDebut, next.dateFin);
      return next;
    });
  };

  const submit = async () => {
    if (!form.titre.trim() || !form.client || !form.dateDebut || !form.dateFin) return;
    if (form.dateFin < form.dateDebut) {
      showToast('La date de fin ne peut pas être antérieure à la date de début.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (isEdit && mission) await updateMission(mission.id, form);
      else await createMission(form);
      onClose(); // ne ferme qu'en cas de succès
    } catch {
      // erreur déjà signalée par un toast — on garde la modale ouverte
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEdit ? 'Modifier la mission' : 'Nouvelle mission'}
      onClose={onClose}
      maxWidthClass="max-w-[520px]"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary px-5">
            Annuler
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting}
            className="btn-premium px-6"
          >
            {submitting ? 'Enregistrement...' : isEdit ? 'Enregistrer' : 'Créer la mission'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Titre de la mission</label>
          <input
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
            placeholder="Ex: Maintenance serveur"
            className="input-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Type(s) de mission</label>
          <div className="flex flex-wrap gap-2">
            {MISSION_TYPE_VALUES.map((t) => {
              const selected = (form.types ?? []).includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`rounded-[10px] border px-3 py-[7px] text-[12.5px] font-semibold transition-colors duration-150 ${
                    selected ? 'border-brand-mid bg-brand-sage/15 text-brand-deep' : 'border-border-input bg-white text-ink-muted hover:bg-app'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-ink-muted">Plusieurs choix possibles (ex. Installation + Formation).</p>
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Client</label>
          <select
            value={form.client}
            onChange={(e) => setForm({ ...form, client: e.target.value })}
            className="select-premium"
          >
            {clients.length === 0 && <option value="">Aucun client — créez-en un d'abord</option>}
            {clients.map((c) => (
              <option key={c.id} value={c.nom}>
                {c.nom}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Techniciens assignés</label>
          <div className="flex flex-wrap gap-2">
            {techniciens.length === 0 && <span className="text-[12px] text-ink-muted">Aucun technicien disponible.</span>}
            {techniciens.map((t, i) => {
              const selected = form.techIds.includes(t.id);
              const color = TECH_COLORS[i % TECH_COLORS.length];
              return (
                <div
                  key={t.id}
                  onClick={() => toggleTech(t.id)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 py-[7px] transition-colors duration-150"
                  style={{ background: selected ? '#E7F2EC' : '#fff', borderColor: selected ? color : '#d9e0da' }}
                >
                  <div className="flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold text-white" style={{ background: color }}>
                    {initials(t.nom)}
                  </div>
                  <span className="text-[12.5px] font-semibold" style={{ color: selected ? '#051D15' : '#17211B' }}>
                    {t.nom}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Date de début</label>
            <input
              type="date"
              value={form.dateDebut}
              onChange={(e) => setDate('dateDebut', e.target.value)}
              className="input-premium"
            />
          </div>
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Date de fin</label>
            <input
              type="date"
              value={form.dateFin}
              min={form.dateDebut || undefined}
              onChange={(e) => setDate('dateFin', e.target.value)}
              className="input-premium"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Nombre de jours</label>
            <input
              type="number"
              min={1}
              value={form.nombreJours}
              onChange={(e) => setForm({ ...form, nombreJours: Math.max(1, Number(e.target.value) || 1) })}
              className="input-premium"
            />
          </div>
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Priorité</label>
            <select
              value={form.priorite}
              onChange={(e) => setForm({ ...form, priorite: e.target.value as Priorite })}
              className="select-premium"
            >
              <option>Haute</option>
              <option>Moyenne</option>
              <option>Basse</option>
            </select>
          </div>
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="textarea-premium"
          />
        </div>
      </div>
    </Modal>
  );
}
