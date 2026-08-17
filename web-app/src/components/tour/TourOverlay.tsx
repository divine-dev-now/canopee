// Surbrillance (spotlight) + bulle explicative pour la visite guidée.
// Sans dépendance externe : on localise l'élément [data-tour="..."], on le met
// en évidence via un box-shadow qui assombrit tout le reste, et on positionne
// une carte à côté. Si l'ancre est absente ou hors écran, la bulle est centrée.
import { CSSProperties, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { TourStep } from './tours';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface Props {
  steps: TourStep[];
  index: number;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export function TourOverlay({ steps, index, onNext, onPrev, onClose }: Props) {
  const step = steps[index];
  const [box, setBox] = useState<Box | null>(null);
  const [tick, setTick] = useState(0); // recalcul sur resize/scroll

  // Localisation de la cible, avec réessais (le contenu du tableau de bord peut
  // arriver après un court squelette de chargement).
  useLayoutEffect(() => {
    let cancelled = false;
    let tries = 0;
    setBox(null);
    const locate = () => {
      if (cancelled) return;
      if (!step.anchor) return;
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.anchor}"]`);
      if (el) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        window.setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
        }, 240);
        return;
      }
      if (tries++ < 12) window.setTimeout(locate, 180); // ~2 s max
    };
    locate();
    return () => {
      cancelled = true;
    };
  }, [step.anchor, index, tick]);

  useEffect(() => {
    const recalc = () => setTick((t) => t + 1);
    window.addEventListener('resize', recalc);
    window.addEventListener('scroll', recalc, true);
    return () => {
      window.removeEventListener('resize', recalc);
      window.removeEventListener('scroll', recalc, true);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onNext();
      else if (e.key === 'ArrowLeft') onPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, onPrev, onClose]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Ancre inutilisable (introuvable ou hors écran) -> bulle centrée.
  const usable = !!box && box.width > 0 && box.top < vh - 4 && box.top + box.height > 4 && box.left < vw - 4 && box.left + box.width > 4;
  const target = usable ? box! : null;

  const CARD_W = Math.min(340, vw - 24);
  let cardStyle: CSSProperties;
  if (target) {
    const spaceBelow = vh - (target.top + target.height);
    const below = spaceBelow > 200 || spaceBelow > target.top;
    let left = target.left + target.width / 2 - CARD_W / 2;
    left = Math.max(12, Math.min(left, vw - CARD_W - 12));
    const top = below ? target.top + target.height + 14 : target.top - 14;
    cardStyle = { position: 'fixed', width: CARD_W, left, top, transform: below ? 'none' : 'translateY(-100%)' };
  } else {
    cardStyle = { position: 'fixed', width: CARD_W, left: vw / 2 - CARD_W / 2, top: Math.max(24, vh / 2 - 120) };
  }

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="Visite guidée">
      {/* Bloqueur de clics + assombrissement quand aucune cible n'est mise en évidence. */}
      <div className="absolute inset-0" style={target ? undefined : { background: 'rgba(5,20,15,0.62)' }} onClick={(e) => e.stopPropagation()} />

      {/* Spotlight : cadre clair autour de la cible, le reste assombri par le box-shadow. */}
      {target && (
        <div
          className="pointer-events-none absolute rounded-2xl transition-all duration-300"
          style={{
            top: target.top - 6,
            left: target.left - 6,
            width: target.width + 12,
            height: target.height + 12,
            boxShadow: '0 0 0 9999px rgba(5,20,15,0.62)',
            border: '2px solid rgba(255,255,255,0.92)'
          }}
        />
      )}

      {/* Carte explicative */}
      <div style={cardStyle} className="rounded-2xl border border-border bg-white p-5 shadow-[0_24px_60px_-12px_rgba(5,20,15,0.55)]">
        <div className="mb-1.5 flex items-start justify-between gap-2">
          <div className="text-[15px] font-black tracking-tight text-ink">{step.title}</div>
          <button type="button" onClick={onClose} title="Fermer" className="-mr-1 -mt-1 flex-none rounded-lg p-1 text-ink-muted transition-colors hover:bg-app hover:text-ink">
            <X width={16} height={16} strokeWidth={2.5} />
          </button>
        </div>
        <div className="text-[13px] leading-relaxed text-ink-soft">{step.body}</div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-4 bg-brand-forest' : 'w-1.5 bg-border'}`} />
            ))}
          </div>
          <div className="flex flex-none items-center gap-2">
            {!isFirst && (
              <button type="button" onClick={onPrev} className="rounded-lg px-3 py-1.5 text-[12.5px] font-bold text-ink-muted transition-colors hover:bg-app">
                Précédent
              </button>
            )}
            <button
              type="button"
              onClick={isLast ? onClose : onNext}
              className="rounded-lg px-4 py-1.5 text-[12.5px] font-bold text-white transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(175deg,#051D15,#114232)' }}
            >
              {isLast ? 'Terminer' : 'Suivant'}
            </button>
          </div>
        </div>

        {!isLast && (
          <button type="button" onClick={onClose} className="mt-2.5 text-[11.5px] font-semibold text-ink-muted transition-colors hover:text-ink">
            Passer la visite
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
