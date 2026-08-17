// Popup d'aperçu/impression du rapport de mission — document PDF généré côté backend (Python), avec repli HTML imprimable si le backend n'est pas branché.
import { Check, Printer, X } from 'lucide-react';
import { Rapport } from '../types';
import { useRapportPdf } from '../api/rapports';

interface RapportPrintModalProps {
  rapport: Rapport;
  client: string;
  technicienNom: string;
  onClose: () => void;
  /** RG12bis — fourni uniquement côté manager sur un rapport pas encore validé : affiche un bouton "Valider" dans l'en-tête. */
  onValidate?: () => void;
  validating?: boolean;
}

export function RapportPrintModal({ rapport, client, technicienNom, onClose, onValidate, validating }: RapportPrintModalProps) {
  // Document mis en forme côté backend (reportlab) — voir backend/app/routers/rapports.py::rapport_pdf.
  const pdfUrl = useRapportPdf(rapport.id);

  return (
    <div onClick={onClose} className="fixed inset-0 z-[100] flex animate-overlayIn items-center justify-center bg-[rgba(22,33,27,0.45)] p-5">
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-[720px] animate-modalIn flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.35)]"
      >
        <div className="flex items-center justify-between border-b border-border-hairline p-4">
          <div className="text-[15px] font-extrabold text-ink">Aperçu du rapport {rapport.id.toUpperCase()}</div>
          <div className="flex items-center gap-2">
            {onValidate && (
              <button
                type="button"
                onClick={onValidate}
                disabled={validating}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-status-successBg px-3.5 text-[12.5px] font-bold text-brand-deep transition-colors duration-150 hover:opacity-90 disabled:opacity-60"
              >
                <Check width={14} height={14} strokeWidth={2.5} />
                {validating ? 'Validation...' : 'Valider'}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-brand-deep px-3.5 text-[12.5px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest"
            >
              <Printer width={14} height={14} strokeWidth={2.25} />
              Imprimer
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-9 w-9 flex-none items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
            >
              <X width={15} height={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#EEF0EE] p-5">
          {pdfUrl ? (
            // Version "pro" générée par le backend (PDF, mise en forme complète).
            <iframe title={`Rapport ${rapport.id}`} src={pdfUrl} className="print-area h-[75vh] w-full rounded-xl border border-border-input bg-white" />
          ) : (
            // Repli local (mode mock, backend éteint) : aperçu HTML imprimable via window.print().
            <div className="print-area mx-auto max-w-[600px] rounded-xl bg-white p-8 shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-brand-deep">Canopée — Rapport de mission</div>
              <div className="mb-6 text-[11px] text-ink-muted">Référence {rapport.id.toUpperCase()}</div>

              <table className="mb-6 w-full text-[12.5px]">
                <tbody>
                  <DocRow label="Mission" value={rapport.mission} />
                  <DocRow label="Client" value={client} />
                  <DocRow label="Technicien" value={technicienNom} />
                  <DocRow label="Date d'intervention" value={rapport.date} />
                  <DocRow label="Durée effective" value={rapport.dureeEffective} />
                  <DocRow label="Statut de validation" value={rapport.statutValidation} />
                </tbody>
              </table>

              <div className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.03em] text-brand-deep">Actions menées</div>
              <p className="mb-5 text-[13px] leading-relaxed text-ink-soft">{rapport.description}</p>

              <div className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.03em] text-brand-deep">Conclusion</div>
              <p className="text-[13px] leading-relaxed text-ink-soft">{rapport.conclusion}</p>

              {(rapport.evaluationNote != null || rapport.evaluationCommentaire) && (
                <>
                  <div className="mb-1 mt-5 text-[11.5px] font-bold uppercase tracking-[0.03em] text-brand-deep">Évaluation client</div>
                  {rapport.evaluationNote != null && (
                    <p className="text-[13px] text-ink-soft">
                      <span className="text-brand-mid">{'★'.repeat(rapport.evaluationNote)}{'☆'.repeat(5 - rapport.evaluationNote)}</span> {rapport.evaluationNote}/5
                    </p>
                  )}
                  {rapport.evaluationCommentaire && <p className="text-[13px] italic leading-relaxed text-ink-soft">« {rapport.evaluationCommentaire} »</p>}
                </>
              )}

              {rapport.pieceJointe && (
                <>
                  <div className="mb-1 mt-5 text-[11.5px] font-bold uppercase tracking-[0.03em] text-brand-deep">Pièce jointe</div>
                  <p className="text-[13px] text-ink-soft">{rapport.pieceJointe.nom}</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DocRow({ label, value }: { label: string; value: string }) {
  return (
    <tr className="border-b border-border-hairline">
      <td className="w-[160px] py-1.5 pr-3 align-top font-bold text-ink-muted">{label}</td>
      <td className="py-1.5 align-top text-ink">{value}</td>
    </tr>
  );
}
