// Modale technicien pour rédiger un nouveau rapport de mission, ou modifier un rapport pas encore validé par le manager.
import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { attachFileToRapport as apiAttachFile } from '../../api/rapports';
import { NewRapportInput, Rapport, RapportAttachment } from '../../types';

const EMPTY_EXTRA = {
  dateIntervention: new Date().toISOString().slice(0, 10),
  dureeEffective: '',
  description: '',
  conclusion: '',
  contexte: '',
  resultats: '',
  difficultes: '',
  competences: ''
};

interface NewRapportModalProps {
  onClose: () => void;
  /** Présent = mode modification (RG12bis) ; absent = mode rédaction d'un nouveau rapport. */
  rapport?: Rapport;
}

export function NewRapportModal({ onClose, rapport }: NewRapportModalProps) {
  const { user } = useAuth();
  const { missions, rapports, createRapport, updateRapport, showToast } = useAppData();
  const isEdit = !!rapport;
  const fileInput = useRef<HTMLInputElement | null>(null);
  // Pièces jointes (max 3 IMAGES) — état local pour l'affichage immédiat des vignettes.
  const [pieces, setPieces] = useState<RapportAttachment[]>(
    rapport?.piecesJointes ?? (rapport?.pieceJointe ? [rapport.pieceJointe] : [])
  );
  const [uploading, setUploading] = useState(false);
  const addImage = async (file: File) => {
    if (!rapport || pieces.length >= 3) return;
    setUploading(true);
    try {
      const updated = await apiAttachFile(rapport.id, file);
      setPieces(updated.piecesJointes ?? (updated.pieceJointe ? [updated.pieceJointe] : []));
    } catch (e) {
      showToast(e instanceof Error ? e.message.replace(/^API error \d+:\s*/, '') : 'Ajout impossible.', 'error');
    } finally {
      setUploading(false);
    }
  };
  // Missions du technicien qui n'ont PAS ENCORE de rapport de sa part : une
  // mission déjà rapportée par lui disparaît de la liste (rédaction uniquement).
  const reportedByMe = new Set(user ? rapports.filter((r) => r.technicienId === user.id).map((r) => r.mission) : []);
  const availableMissionTitles = user
    ? missions.filter((m) => m.techIds.includes(user.id) && !reportedByMe.has(m.titre)).map((m) => m.titre)
    : [];
  // RG12 : le rapport doit préciser date d'intervention (implicite = aujourd'hui),
  // durée effective, description des actions menées, et conclusion.
  const [form, setForm] = useState<NewRapportInput>(
    rapport
      ? {
          mission: rapport.mission,
          dateIntervention: rapport.date,
          dureeEffective: rapport.dureeEffective,
          description: rapport.description,
          conclusion: rapport.conclusion,
          contexte: rapport.contexte ?? '',
          resultats: rapport.resultats ?? '',
          difficultes: rapport.difficultes ?? '',
          competences: rapport.competences ?? ''
        }
      : { mission: availableMissionTitles[0] ?? '', ...EMPTY_EXTRA }
  );
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!form.mission || !form.description.trim() || !form.conclusion.trim()) return;
    setSubmitting(true);
    try {
      if (isEdit && rapport) {
        await updateRapport(rapport.id, {
          dureeEffective: form.dureeEffective,
          description: form.description,
          conclusion: form.conclusion,
          contexte: form.contexte,
          resultats: form.resultats,
          difficultes: form.difficultes,
          competences: form.competences
        });
      } else {
        await createRapport(form);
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
      title={isEdit ? `Modifier le rapport ${rapport!.id.toUpperCase()}` : 'Nouveau rapport de mission'}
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
            disabled={submitting || (!isEdit && availableMissionTitles.length === 0)}
            className="btn-premium px-6 disabled:opacity-50"
          >
            {submitting ? 'Enregistrement...' : isEdit ? 'Enregistrer les modifications' : 'Enregistrer'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Mission concernée</label>
          {isEdit ? (
            // La mission d'un rapport déjà créé ne se change pas — seuls le contenu et la durée sont modifiables.
            <div className="h-[42px] w-full rounded-xl border border-border-input bg-app px-3.5 text-[13px] leading-[42px] text-ink-muted">{form.mission}</div>
          ) : availableMissionTitles.length === 0 ? (
            <div className="rounded-xl border border-border-input bg-app px-3.5 py-3 text-[12.5px] text-ink-muted">
              Toutes vos missions ont déjà un rapport — aucune mission à rédiger pour le moment.
            </div>
          ) : (
            <select
              value={form.mission}
              onChange={(e) => setForm({ ...form, mission: e.target.value })}
              className="select-premium"
            >
              {availableMissionTitles.map((mt) => (
                <option key={mt} value={mt}>
                  {mt}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Date d'intervention</label>
          <input
            type="date"
            value={form.dateIntervention}
            disabled={isEdit}
            onChange={(e) => setForm({ ...form, dateIntervention: e.target.value })}
            className="input-premium disabled:bg-app disabled:text-ink-muted"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Durée effective</label>
          <input
            value={form.dureeEffective}
            onChange={(e) => setForm({ ...form, dureeEffective: e.target.value })}
            placeholder="Ex: 2h30"
            className="input-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Contexte et objectifs</label>
          <textarea
            value={form.contexte ?? ''}
            onChange={(e) => setForm({ ...form, contexte: e.target.value })}
            placeholder="Contexte de la mission et objectifs visés."
            className="textarea-premium min-h-[64px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Travaux réalisés (actions menées)</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="textarea-premium"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Résultats obtenus</label>
          <textarea
            value={form.resultats ?? ''}
            onChange={(e) => setForm({ ...form, resultats: e.target.value })}
            placeholder="Un résultat par ligne (affiché en liste à coche dans le PDF)."
            className="textarea-premium min-h-[64px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Difficultés rencontrées et solutions</label>
          <textarea
            value={form.difficultes ?? ''}
            onChange={(e) => setForm({ ...form, difficultes: e.target.value })}
            placeholder="Difficultés rencontrées et solutions apportées."
            className="textarea-premium min-h-[64px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Compétences acquises</label>
          <textarea
            value={form.competences ?? ''}
            onChange={(e) => setForm({ ...form, competences: e.target.value })}
            placeholder="Une compétence par ligne (affichée en liste à coche dans le PDF)."
            className="textarea-premium min-h-[64px]"
          />
        </div>
        <div>
          <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Bilan et conclusion</label>
          <textarea
            value={form.conclusion}
            onChange={(e) => setForm({ ...form, conclusion: e.target.value })}
            className="textarea-premium min-h-[80px]"
          />
        </div>
        <p className="-mt-1 text-[11.5px] leading-snug text-ink-muted">
          Ces informations alimentent les sections du rapport de mission (PDF). Les champs laissés vides sont automatiquement masqués.
        </p>

        {/* Pièces jointes IMAGES (max 3) — pertinent une fois le rapport créé. */}
        {isEdit && rapport && (
          <div>
            <label className="mb-[7px] block text-[12.5px] font-bold text-ink">Pièces jointes (images, max 3)</label>
            <div className="flex flex-wrap gap-2.5">
              {pieces.map((p, i) =>
                p.url ? (
                  <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" title={p.nom} className="block h-16 w-16 overflow-hidden rounded-xl border border-border-input">
                    <img src={p.url} alt={p.nom} className="h-full w-full object-cover" />
                  </a>
                ) : (
                  <div key={i} className="flex h-16 w-16 items-center justify-center rounded-xl border border-border-input bg-app text-[10px] text-ink-muted" title={p.nom}>
                    image
                  </div>
                )
              )}
              {pieces.length < 3 && (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading}
                  className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-input text-[10px] font-semibold text-ink-muted transition-colors hover:bg-app disabled:opacity-50"
                >
                  <ImagePlus width={16} height={16} strokeWidth={2.25} />
                  {uploading ? '...' : 'Ajouter'}
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) addImage(file);
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
