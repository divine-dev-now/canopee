// Page publique (sans connexion) de demande d'assistance client, accessible par lien direct.
import { useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { createAssistanceTicket } from '../../api/assistanceTickets';
import { NewAssistanceTicketInput } from '../../types';

const EMPTY_FORM: NewAssistanceTicketInput = {
  etablissement: '',
  demandeurNom: '',
  demandeurPrenom: '',
  demandeurFonction: '',
  description: ''
};

/**
 * Lien public /assistance — totalement indépendant du lien d'évaluation de
 * satisfaction (RG13-15). Aucune authentification requise : un client
 * (hôtel/restaurant) transmet directement une demande d'assistance, ce qui
 * crée automatiquement un ticket.
 *
 * TODO (périmètre futur) : après création, fournir un numéro de ticket +
 * lien de suivi sécurisé à jeton unique par email — pour l'instant on
 * affiche juste une confirmation avec la référence.
 */
export function AssistanceRequestPage() {
  const [form, setForm] = useState<NewAssistanceTicketInput>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const valid = form.etablissement.trim() && form.demandeurNom.trim() && form.demandeurPrenom.trim() && form.description.trim();

  const submit = async () => {
    if (!valid) return;
    setSubmitting(true);
    setError(null);
    try {
      const { id } = await createAssistanceTicket(form);
      setTicketId(id);
    } catch (err) {
      setError((err as Error).message);
    }
    setSubmitting(false);
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-app p-6">
      <div className="w-full max-w-[520px] rounded-[24px] bg-white border border-border p-8 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-sage">
            <LifeBuoy width={20} height={20} strokeWidth={2.25} className="text-brand-deep" />
          </div>
          <div>
            <div className="text-[18px] font-extrabold text-ink">Demande d'assistance</div>
            <div className="text-[12.5px] text-ink-muted">Un technicien vous répondra dans les meilleurs délais.</div>
          </div>
        </div>

        {ticketId ? (
          <div className="rounded-xl bg-app p-5 text-center">
            <div className="mb-1 text-[13px] text-ink-muted">Votre demande a bien été enregistrée.</div>
            <div className="text-[20px] font-extrabold text-brand-deep">{ticketId}</div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div>
              <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Nom de l'hôtel ou du restaurant</label>
              <input
                value={form.etablissement}
                onChange={(e) => setForm({ ...form, etablissement: e.target.value })}
                className="h-[42px] w-full rounded-xl border border-border-input px-3.5 text-[13px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Prénom</label>
                <input
                  value={form.demandeurPrenom}
                  onChange={(e) => setForm({ ...form, demandeurPrenom: e.target.value })}
                  className="h-[42px] w-full rounded-xl border border-border-input px-3.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Nom</label>
                <input
                  value={form.demandeurNom}
                  onChange={(e) => setForm({ ...form, demandeurNom: e.target.value })}
                  className="h-[42px] w-full rounded-xl border border-border-input px-3.5 text-[13px]"
                />
              </div>
            </div>
            <div>
              <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Fonction / poste</label>
              <input
                value={form.demandeurFonction}
                onChange={(e) => setForm({ ...form, demandeurFonction: e.target.value })}
                className="h-[42px] w-full rounded-xl border border-border-input px-3.5 text-[13px]"
              />
            </div>
            <div>
              <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Description de la demande</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={4}
                className="w-full resize-y rounded-xl border border-border-input px-3.5 py-2.5 text-[13px]"
              />
            </div>
            {error && <p className="text-[12.5px] text-[#B2543D]">{error}</p>}
            <button
              type="button"
              onClick={submit}
              disabled={!valid || submitting}
              className="h-[44px] w-full rounded-xl bg-brand-deep text-[13.5px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest disabled:opacity-60"
            >
              {submitting ? 'Envoi...' : 'Envoyer la demande'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
