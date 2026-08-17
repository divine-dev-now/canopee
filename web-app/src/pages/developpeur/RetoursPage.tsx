// Espace développeur : historique des interactions avec l'assistant IA.
import { useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { Skeleton } from '../../components/Skeleton';

export function DeveloppeurRetoursPage() {
  const { feedback, loading, postFeedback } = useAppData();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!draft.trim()) return;
    setSending(true);
    await postFeedback(draft);
    setDraft('');
    setSending(false);
  };

  return (
    <>
      <div className="mb-[18px] flex items-end gap-3 rounded-[24px] bg-white border border-border p-[20px_22px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Partager un retour avec l'équipe (pattern récurrent, blocage technique...)"
          rows={2}
          className="flex-1 resize-none rounded-xl border border-border-input px-3.5 py-2.5 text-[13px] transition-shadow duration-150 focus:shadow-[0_0_0_3px_rgba(31,81,58,0.1)]"
        />
        <button
          type="button"
          onClick={submit}
          disabled={sending}
          className="h-[42px] rounded-xl bg-brand-deep px-[18px] text-[13px] font-bold text-white transition-colors duration-150 hover:bg-brand-forest disabled:opacity-60"
        >
          Publier
        </button>
      </div>

      {loading ? (
        <div className="flex animate-fadeIn flex-col gap-3.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-3.5 rounded-[18px] bg-white p-[16px_20px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
              <Skeleton className="h-8 w-8 flex-none rounded-[10px]" />
              <div className="flex-1">
                <Skeleton className="mb-1.5 h-3 w-40" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex animate-fadeIn flex-col gap-3.5">
          {feedback.map((fb) => (
            <div key={fb.id} className="flex gap-3.5 rounded-[18px] bg-white p-[16px_20px] shadow-[0_1px_3px_rgba(23,33,27,0.06)]">
              <div className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-brand-sage text-xs font-bold text-brand-deep">
                {fb.initials}
              </div>
              <div className="flex-1">
                <div className="text-[13px] text-ink">
                  <span className="font-bold">{fb.author}</span>
                  <span className="text-ink-muted"> · {fb.date}</span>
                </div>
                <div className="mt-1 text-[13px] leading-relaxed text-ink-soft">{fb.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
