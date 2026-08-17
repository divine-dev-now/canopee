// Contexte de la visite guidée : démarrage (auto à la 1re fois, ou manuel via
// le bouton « ? »), navigation entre les pas, et rendu de l'overlay.
import { createContext, useCallback, useContext, useRef, useState, ReactNode } from 'react';
import { TourStep } from './tours';
import { TourOverlay } from './TourOverlay';

interface TourContextValue {
  /** Démarre une visite immédiatement. */
  startTour: (steps: TourStep[]) => void;
  /** Démarre une visite uniquement si elle n'a jamais été vue (mémorisé par `id`). */
  autoStart: (id: string, steps: TourStep[]) => void;
  /** Rejoue la dernière visite enregistrée (bouton d'aide). */
  replay: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour doit être utilisé dans un <TourProvider>.');
  return ctx;
}

const SEEN_PREFIX = 'conteopro_tour_seen_';

export function TourProvider({ children }: { children: ReactNode }) {
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const lastSteps = useRef<TourStep[]>([]);

  const startTour = useCallback((s: TourStep[]) => {
    if (!s.length) return;
    lastSteps.current = s;
    setIndex(0);
    setSteps(s);
  }, []);

  const autoStart = useCallback((id: string, s: TourStep[]) => {
    if (!s.length) return;
    lastSteps.current = s; // le « ? » pourra rejouer même une fois la visite déjà vue
    let seen = false;
    try {
      seen = !!localStorage.getItem(SEEN_PREFIX + id);
    } catch {
      /* localStorage indisponible -> on montre la visite */
    }
    if (seen) return;
    try {
      localStorage.setItem(SEEN_PREFIX + id, '1');
    } catch {
      /* ignore */
    }
    setIndex(0);
    setSteps(s);
  }, []);

  const replay = useCallback(() => {
    if (lastSteps.current.length) {
      setIndex(0);
      setSteps(lastSteps.current);
    }
  }, []);

  const close = useCallback(() => setSteps(null), []);
  const next = useCallback(() => setIndex((i) => (steps && i < steps.length - 1 ? i + 1 : i)), [steps]);
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  return (
    <TourContext.Provider value={{ startTour, autoStart, replay }}>
      {children}
      {steps && <TourOverlay steps={steps} index={index} onNext={next} onPrev={prev} onClose={close} />}
    </TourContext.Provider>
  );
}
