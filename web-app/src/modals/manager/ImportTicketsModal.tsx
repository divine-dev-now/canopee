// Assistant d'import : un .docx -> un ticket de retour dev par point.
// Étapes : (1) déposer le document et analyser, (2) préciser client/dev/priorité
// + éditer les points, (3) créer les tickets. Rien n'est créé avant la validation.
import { useRef, useState } from 'react';
import { FileUp, Trash2, Upload } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { importTicketsPreview } from '../../api/tickets';
import { Priorite } from '../../types';

export function ImportTicketsModal({ onClose }: { onClose: () => void }) {
  const { clients, users, importTicketsFromDoc, showToast } = useAppData();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const developpeurs = users.filter((u) => u.roles.includes('Développeur'));

  const [fileName, setFileName] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [points, setPoints] = useState<string[] | null>(null);

  const [concerneClient, setConcerneClient] = useState(true);
  const [clientId, setClientId] = useState('');
  const [devId, setDevId] = useState(developpeurs[0]?.id ?? '');
  const [priorite, setPriorite] = useState<Priorite>('Moyenne');
  const [submitting, setSubmitting] = useState(false);

  const analyze = async (file: File) => {
    setAnalyzing(true);
    setFileName(file.name);
    try {
      const detected = await importTicketsPreview(file);
      setPoints(detected);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Analyse du document impossible.", 'error');
      setFileName(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const updatePoint = (i: number, value: string) => setPoints((p) => (p ? p.map((x, j) => (j === i ? value : x)) : p));
  const removePoint = (i: number) => setPoints((p) => (p ? p.filter((_, j) => j !== i) : p));

  const validPoints = (points ?? []).map((p) => p.trim()).filter(Boolean);
  const canImport =
    validPoints.length > 0 && !!devId && (!concerneClient || !!clientId) && !submitting;

  const submit = async () => {
    if (concerneClient && !clientId) {
      showToast('Sélectionnez le client concerné, ou décochez « concerne un client ».', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await importTicketsFromDoc({ concerneClient, clientId: concerneClient ? clientId : undefined, devId, priorite, points: validPoints });
      onClose();
    } catch {
      /* toast d'erreur déjà affiché */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Importer des points depuis un document"
      onClose={onClose}
      maxWidthClass="max-w-[620px]"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary px-5">
            Annuler
          </button>
          <button type="button" onClick={submit} disabled={!canImport} className="btn-premium px-6 disabled:opacity-50">
            {submitting ? 'Import...' : `Importer ${validPoints.length || ''} ticket${validPoints.length > 1 ? 's' : ''}`}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Étape 1 — dépôt du document */}
        {!points ? (
          <div
            onClick={() => fileInput.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-input bg-app px-4 py-10 text-center transition-colors hover:border-brand-mid hover:bg-brand-sage/5"
          >
            <FileUp width={28} height={28} strokeWidth={2} className="text-brand-forest" />
            <div className="text-[14px] font-bold text-ink">{analyzing ? 'Analyse en cours…' : 'Déposer un document Word (.docx)'}</div>
            <div className="text-[12px] text-ink-muted">
              {fileName ?? 'Chaque point (liste numérotée ou à puces) deviendra un ticket de retour dev.'}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".docx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) analyze(file);
              }}
            />
          </div>
        ) : (
          <>
            {/* Étape 2 — paramètres */}
            <div className="rounded-2xl border border-border bg-white p-4">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" checked={concerneClient} onChange={(e) => setConcerneClient(e.target.checked)} />
                <span className="text-[13px] font-bold text-ink">Ces points concernent un client (demande client)</span>
              </label>
              <p className="mt-1.5 pl-[26px] text-[11.5px] leading-snug text-ink-muted">
                Si oui, les tickets partent en <strong>attente de validation</strong> du manager (le dev peut quand même les traiter).
              </p>

              {concerneClient && (
                <div className="mt-3 pl-[26px]">
                  <label className="mb-1.5 block text-[12px] font-bold text-ink">Client concerné</label>
                  <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="select-premium">
                    <option value="">— Sélectionner —</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11.5px] text-ink-muted">
                    Client absent de la liste ? Demandez au <strong>manager</strong> de le créer d'abord, puis relancez l'import.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-ink">Développeur associé</label>
                <select value={devId} onChange={(e) => setDevId(e.target.value)} className="select-premium">
                  {developpeurs.length === 0 && <option value="">Aucun développeur</option>}
                  {developpeurs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nom}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-ink">Priorité</label>
                <select value={priorite} onChange={(e) => setPriorite(e.target.value as Priorite)} className="select-premium">
                  <option>Haute</option>
                  <option>Moyenne</option>
                  <option>Basse</option>
                </select>
              </div>
            </div>

            {/* Étape 3 — points éditables */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-[12px] font-bold text-ink">{validPoints.length} point(s) détecté(s)</label>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-forest hover:underline"
                >
                  <Upload width={12} height={12} strokeWidth={2.5} />
                  Changer de document
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setPoints(null);
                      analyze(file);
                    }
                  }}
                />
              </div>
              <div className="flex max-h-[240px] flex-col gap-2 overflow-y-auto pr-1">
                {points.map((p, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <textarea
                      value={p}
                      onChange={(e) => updatePoint(i, e.target.value)}
                      rows={2}
                      className="flex-1 rounded-xl border border-border-input bg-[#FAFBFA] px-3 py-2 text-[12.5px] text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
                    />
                    <button
                      type="button"
                      onClick={() => removePoint(i)}
                      aria-label="Retirer ce point"
                      className="mt-1 flex h-8 w-8 flex-none items-center justify-center rounded-[9px] border border-[#E4C4CC] text-[#B2543D] transition-colors hover:bg-[#FBEDEF]"
                    >
                      <Trash2 width={13} height={13} strokeWidth={2.25} />
                    </button>
                  </div>
                ))}
                {points.length === 0 && <div className="text-[12.5px] text-ink-muted">Aucun point — changez de document.</div>}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
