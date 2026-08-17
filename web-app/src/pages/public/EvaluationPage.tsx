// Page publique (sans connexion) d'évaluation de satisfaction après une mission.
// RG14 — accessible via le lien à usage unique (RG13). RG15 — une fois soumise,
// la mission passe « Clôturé » et le lien affiche l'écran de remerciement.
import { ReactNode, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Star, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { getEvaluationInfo, submitEvaluation, EvaluationInfo } from '../../api/evaluations';

// Libellé affiché sous les étoiles selon la note survolée/choisie.
const RATING_LABELS = ['', 'Très insatisfait', 'Peu satisfait', 'Correct', 'Satisfait', 'Excellent'];
const GRADIENT = 'linear-gradient(135deg, #051D15 0%, #114232 50%, #2E7D5B 100%)';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-5" style={{ background: GRADIENT }}>
      <div className="pointer-events-none absolute -left-32 -top-32 h-[500px] w-[500px] rounded-full bg-white/5 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full bg-[#7FAE8C]/10 blur-3xl" />
      <div className="z-10 w-full max-w-[480px] animate-fadeIn">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-[16px] bg-white shadow-xl">
            <img src="/assets/logoS.svg" alt="Logo" className="h-8 w-8" />
          </div>
          <img src="/assets/logo.svg" alt="CONTEOPRO SAV" className="h-5 w-auto brightness-0 invert" />
        </div>
        <div className="relative overflow-hidden rounded-[24px] bg-white p-8 shadow-[0_24px_60px_-12px_rgba(5,29,21,0.5)]">{children}</div>
        <div className="mt-6 text-center text-[12px] font-medium text-white/50">© {new Date().getFullYear()} CONTEOPRO SAV</div>
      </div>
    </div>
  );
}

export function EvaluationPage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<EvaluationInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState(0);
  const [hover, setHover] = useState(0);
  const [commentaire, setCommentaire] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    getEvaluationInfo(token)
      .then(setInfo)
      .catch((err) => setError((err as Error).message));
  }, [token]);

  const submit = async () => {
    if (!token || note === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitEvaluation(token, { note, commentaire: commentaire.trim() || undefined });
      setSubmitted(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setSubmitting(false);
  };

  // 1) Lien invalide / expiré.
  if (error && !info) {
    return (
      <Shell>
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#FBEDEF]">
            <AlertCircle width={26} height={26} strokeWidth={2.25} className="text-[#B2543D]" />
          </div>
          <h1 className="text-[20px] font-black text-ink">Lien indisponible</h1>
          <p className="mt-2 text-[14px] text-ink-muted">Ce lien d'évaluation est invalide ou a expiré. Vous pouvez fermer cette page.</p>
        </div>
      </Shell>
    );
  }

  // 2) Chargement.
  if (!info) {
    return (
      <Shell>
        <div className="flex flex-col items-center py-6 text-center text-ink-muted">
          <Loader2 width={26} height={26} className="mb-3 animate-spin text-brand-forest" />
          <div className="text-[13.5px]">Chargement de votre évaluation…</div>
        </div>
      </Shell>
    );
  }

  // 3) Déjà soumise / vient d'être soumise -> remerciement.
  if (info.alreadySubmitted || submitted) {
    return (
      <Shell>
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand-sage/20">
            <CheckCircle2 width={34} height={34} strokeWidth={2} className="text-brand-forest" />
          </div>
          <h1 className="text-[22px] font-black text-ink">Merci pour votre retour !</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">
            {submitted
              ? 'Votre évaluation a bien été enregistrée. Elle nous aide à améliorer la qualité de nos interventions.'
              : 'Cette évaluation a déjà été soumise. Merci de votre confiance.'}
          </p>
          <p className="mt-4 text-[12.5px] text-ink-muted">Vous pouvez fermer cette page.</p>
        </div>
      </Shell>
    );
  }

  // 4) Formulaire d'évaluation.
  const display = hover || note;
  return (
    <Shell>
      <div className="mb-6 text-center">
        <h1 className="text-[22px] font-black leading-snug text-ink">Comment s'est passée notre intervention ?</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-muted">
          Votre avis compte pour <span className="font-semibold text-brand-deep">{info.client}</span>. Prenez un instant pour évaluer notre
          prestation « {info.titre} » — cela nous aide à mieux vous servir.
        </p>
      </div>

      {/* Étoiles + libellé dynamique */}
      <div className="mb-2 flex justify-center gap-2" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setNote(n)}
            onMouseEnter={() => setHover(n)}
            aria-label={`${n} étoile${n > 1 ? 's' : ''} — ${RATING_LABELS[n]}`}
            className="transition-transform duration-150 hover:scale-110"
          >
            <Star
              width={40}
              height={40}
              strokeWidth={1.5}
              className={n <= display ? 'fill-[#E8B923] text-[#E8B923]' : 'text-[#DDE3DD]'}
            />
          </button>
        ))}
      </div>
      <div className="mb-6 h-5 text-center text-[13.5px] font-bold text-brand-deep">{display ? RATING_LABELS[display] : ''}</div>

      <label className="mb-2 block text-[12.5px] font-bold text-ink">Un commentaire ? (facultatif)</label>
      <textarea
        value={commentaire}
        onChange={(e) => setCommentaire(e.target.value)}
        placeholder="Dites-nous ce qui vous a plu, ou ce que nous pourrions améliorer…"
        rows={3}
        className="mb-4 w-full resize-y rounded-[14px] border border-border bg-[#FAFBFA] px-3.5 py-3 text-[13.5px] text-ink outline-none transition-all focus:border-brand-mid focus:bg-white focus:ring-4 focus:ring-brand-sage/20"
      />

      {error && (
        <div className="mb-3 rounded-[12px] border border-[#E4C4CC] bg-[#FBEDEF] px-3.5 py-2.5 text-[13px] font-semibold text-[#B2543D]">{error}</div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={note === 0 || submitting}
        className="flex h-[52px] w-full items-center justify-center rounded-[16px] text-[15.5px] font-bold text-white transition-all duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        style={{ background: GRADIENT }}
      >
        {submitting ? 'Envoi en cours…' : note === 0 ? 'Sélectionnez une note' : 'Envoyer mon évaluation'}
      </button>
      <p className="mt-3 text-center text-[11.5px] text-ink-muted">Votre réponse est confidentielle et transmise à l'équipe CONTEOPRO SAV.</p>
    </Shell>
  );
}
