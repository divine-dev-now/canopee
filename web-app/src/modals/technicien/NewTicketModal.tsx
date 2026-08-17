// Modale technicien pour créer un nouveau ticket de retour développeur.
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { NewTicketInput, Priorite } from '../../types';

interface NewTicketModalProps {
  onClose: () => void;
  /** RG21 — pré-rempli quand le ticket est créé depuis un ticket d'assistance (voir AssistanceTicketsPage.tsx). */
  prefill?: Partial<NewTicketInput>;
}

export function NewTicketModal({ onClose, prefill }: NewTicketModalProps) {
  const { createTicket } = useAppData();
  const [form, setForm] = useState<NewTicketInput>({
    titre: '',
    priorite: 'Moyenne',
    description: '',
    environnement: 'Production',
    resultatAttendu: '',
    resultatObtenu: '',
    ...prefill
  });
  // Étapes de reproduction : une par ligne (converties en tableau à l'envoi).
  const [etapesText, setEtapesText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!form.titre.trim()) return;
    setSubmitting(true);
    try {
      const etapes = etapesText.split('\n').map((s) => s.trim()).filter(Boolean);
      await createTicket({ ...form, etapesReproduction: etapes });
      onClose();
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Nouveau ticket de retour développeur"
      onClose={onClose}
      maxWidthClass="max-w-[480px]"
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
            {submitting ? 'Envoi...' : 'Créer le ticket'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {form.assistanceTicketId && (
          <div className="rounded-xl bg-app px-3.5 py-2.5 text-[12px] text-ink-muted">
            Rattaché au ticket d'assistance <span className="font-bold text-ink">{form.assistanceTicketId}</span>
          </div>
        )}
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Titre</label>
          <input
            value={form.titre}
            onChange={(e) => setForm({ ...form, titre: e.target.value })}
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
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="textarea-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Environnement</label>
          <input
            value={form.environnement ?? ''}
            onChange={(e) => setForm({ ...form, environnement: e.target.value })}
            placeholder="Ex. Production, Recette, Poste client…"
            className="input-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Résultat attendu</label>
          <textarea
            value={form.resultatAttendu ?? ''}
            onChange={(e) => setForm({ ...form, resultatAttendu: e.target.value })}
            placeholder="Ce qui devrait se passer."
            className="textarea-premium min-h-[60px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Résultat obtenu</label>
          <textarea
            value={form.resultatObtenu ?? ''}
            onChange={(e) => setForm({ ...form, resultatObtenu: e.target.value })}
            placeholder="Ce qui se passe réellement (le bug)."
            className="textarea-premium min-h-[60px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Étapes de reproduction</label>
          <textarea
            value={etapesText}
            onChange={(e) => setEtapesText(e.target.value)}
            placeholder="Une étape par ligne."
            className="textarea-premium min-h-[60px]"
          />
        </div>
        <p className="-mt-1 text-[11.5px] leading-snug text-ink-muted">
          Ces informations sont affichées au développeur dans l'extension — plus elles sont précises, plus la correction est rapide.
        </p>
      </div>
    </Modal>
  );
}
