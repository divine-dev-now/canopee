// Modale manager pour créer une nouvelle fiche client (hôtel/restaurant).
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { Client, NewClientInput } from '../../types';

const EMPTY_FORM: NewClientInput = { nom: '', contact: '', email: '', tel: '' };

export function NewClientModal({ onClose, client }: { onClose: () => void; client?: Client }) {
  const { createClient, updateClient } = useAppData();
  const isEdit = !!client;
  const [form, setForm] = useState<NewClientInput>(
    client ? { nom: client.nom, contact: client.contact, email: client.email, tel: client.tel } : EMPTY_FORM
  );
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!form.nom.trim()) return;
    setSubmitting(true);
    try {
      if (isEdit && client) await updateClient(client.id, form);
      else await createClient(form);
      onClose();
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEdit ? 'Modifier le client' : 'Nouveau client'}
      onClose={onClose}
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
            {submitting ? 'Enregistrement...' : isEdit ? 'Enregistrer' : 'Créer le client'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Nom de l'établissement</label>
          <input
            value={form.nom}
            onChange={(e) => setForm({ ...form, nom: e.target.value })}
            placeholder="Ex. Résidence Deloria"
            className="input-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Nom du contact principal</label>
          <input
            value={form.contact}
            onChange={(e) => setForm({ ...form, contact: e.target.value })}
            placeholder="Ex. Fatou Cissé (personne à contacter)"
            className="input-premium"
          />
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="nom@etablissement.sn"
              className="input-premium"
            />
          </div>
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Téléphone du contact</label>
            <input
              type="tel"
              inputMode="tel"
              value={form.tel}
              onChange={(e) => setForm({ ...form, tel: e.target.value })}
              placeholder="Ex. +221 77 123 45 67"
              className="input-premium"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
