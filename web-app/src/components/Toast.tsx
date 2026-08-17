// Petites notifications temporaires (succès/erreur) affichées en bas à droite de l'écran.
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';

export function Toast() {
  const { toast } = useAppData();
  if (!toast) return null;

  const isError = toast.variant === 'error';

  return (
    <div
      className="fixed bottom-[26px] right-[26px] z-[200] flex max-w-[380px] animate-toastIn items-center gap-2.5 rounded-[14px] px-5 py-3.5 text-[13px] font-semibold text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.4)]"
      style={{ background: isError ? '#B2543D' : '#163A2B' }}
      role="status"
    >
      {isError ? (
        <AlertTriangle width={17} height={17} className="flex-none text-white" />
      ) : (
        <CheckCircle2 width={17} height={17} className="flex-none text-brand-sage" />
      )}
      {toast.message}
    </div>
  );
}
