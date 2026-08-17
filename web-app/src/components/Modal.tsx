// Conteneur générique de fenêtre modale (fond, cadre, animation) utilisé par toutes les modales de l'app.
import { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({ title, onClose, maxWidthClass = 'max-w-[460px]', children, footer }: ModalProps) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex animate-overlayIn items-center justify-center bg-[rgba(22,33,27,0.45)] p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[88vh] animate-modalIn overflow-auto rounded-[24px] bg-white border border-border p-[28px_30px] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.35)] text-black`}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="text-[18px] font-black text-black">{title}</div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 flex-none items-center justify-center rounded-[9px] border-none bg-[#F0F3F0] transition-colors duration-150 hover:bg-[#e4e9e4]"
            aria-label="Fermer"
          >
            <X width={15} height={15} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex justify-end gap-2.5">{footer}</div>}
      </div>
    </div>
  );
}
