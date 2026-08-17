// Widget "cycle de vie de la mission" (RG8) : les 5 étapes reliées par une ligne, étape courante en surbrillance.
import { Calendar, CheckCircle2, ClipboardCheck, Flag, Loader } from 'lucide-react';
import { MissionStatus } from '../types';

// RG8 : "Annulé" n'entre pas dans ce cycle (voir types.ts) — le stepper ne couvre que les 5 étapes normales.
const STEPS: { key: MissionStatus; label: string; icon: typeof Calendar }[] = [
  { key: 'Planifié', label: 'Planifié', icon: Calendar },
  { key: 'En cours', label: 'En cours', icon: Loader },
  { key: 'Terminé', label: 'Terminé', icon: CheckCircle2 },
  { key: "En cours d'évaluation", label: 'Évaluation', icon: ClipboardCheck },
  { key: 'Clôturé', label: 'Clôturé', icon: Flag }
];

interface MissionStepperProps {
  /** Détail d'une mission précise : l'étape correspondant à `current` est mise en avant. */
  current?: MissionStatus;
  /** Vue agrégée (dashboard) : nombre de missions par étape, affiché sous chaque icône. */
  counts?: Partial<Record<MissionStatus, number>>;
  size?: 'sm' | 'md';
}

export function MissionStepper({ current, counts, size = 'md' }: MissionStepperProps) {
  const currentIndex = current ? STEPS.findIndex((s) => s.key === current) : -1;
  // Sans mission précise (vue agrégée), on met en avant l'étape qui compte le plus de missions.
  const highlightIndex =
    currentIndex >= 0
      ? currentIndex
      : STEPS.reduce((best, s, i) => ((counts?.[s.key] ?? 0) > (counts?.[STEPS[best].key] ?? 0) ? i : best), 0);

  const circle = size === 'sm' ? 32 : 48;
  const iconSize = size === 'sm' ? 16 : 22;
  const fontSize = size === 'sm' ? 11 : 13.5;

  return (
    <div className="flex w-full items-start justify-between">
      {STEPS.map((step, i) => {
        const isDone = currentIndex >= 0 && i <= currentIndex;
        const isActive = i === highlightIndex;
        // Donne de la couleur à toutes les étapes ayant des missions en vue agrégée
        const hasMissions = counts && (counts[step.key] ?? 0) > 0;
        const isPast = isDone || isActive || hasMissions;

        return (
          <div key={step.key} className="group relative z-10 flex flex-1 flex-col items-center">
            <div className="relative flex w-full items-center justify-center py-2">
              {/* Demi-ligne gauche */}
              {i > 0 && (
                <div className="absolute left-0 -z-10 h-[3px] w-1/2">
                  <div className="h-full w-full bg-[#E5E9E6]" />
                  {currentIndex >= i && <div className="absolute inset-0 bg-brand-mid transition-all duration-700" />}
                </div>
              )}
              {/* Demi-ligne droite */}
              {i < STEPS.length - 1 && (
                <div className="absolute right-0 -z-10 h-[3px] w-1/2">
                  <div className="h-full w-full bg-[#E5E9E6]" />
                  {currentIndex > i && <div className="absolute inset-0 bg-brand-mid transition-all duration-700" />}
                </div>
              )}

              {/* Cercle d'icône */}
              <div
                className={`relative flex flex-none items-center justify-center rounded-full transition-all duration-500 group-hover:-translate-y-1 ${isActive ? 'shadow-[0_4px_16px_rgba(122,30,53,0.3)]' : 'shadow-sm'}`}
                style={{
                  width: circle,
                  height: circle,
                  background: isActive ? 'linear-gradient(135deg, #0F4030 0%, #2E7D5B 100%)' : isPast ? '#E3F0E8' : '#FFFFFF',
                  border: isActive ? 'none' : isPast ? '1px solid #A8D5BA' : '1px solid #E5E9E6'
                }}
              >
                {isActive && (
                  <div className="animate-ping absolute inset-0 rounded-full bg-brand-mid opacity-40" style={{ animationDuration: '3s' }} />
                )}
                <step.icon
                  width={iconSize}
                  height={iconSize}
                  strokeWidth={isActive ? 2.5 : 2.25}
                  className={`relative z-10 ${isActive ? 'text-white' : isPast ? 'text-brand-deep' : 'text-ink-muted'}`}
                />
              </div>
            </div>

            {/* Libellé et Compteur */}
            <div className="mt-2 flex flex-col items-center text-center transition-transform duration-300 group-hover:scale-105">
              <div
                className={`font-bold leading-tight tracking-tight ${isActive ? 'text-brand-deep' : isPast ? 'text-ink' : 'text-ink-muted'}`}
                style={{ fontSize }}
              >
                {step.label}
              </div>
              {counts && (
                <div
                  className={`mt-1 font-black leading-none transition-all duration-500 ${isActive ? 'text-[22px] text-brand-deep' : 'text-[16px] text-ink'}`}
                >
                  {counts[step.key] ?? 0}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
