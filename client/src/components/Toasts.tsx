import { X } from 'lucide-react';
import type { Toast } from '../hooks/useGameSession';

interface ToastsProps {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}

const SEALS = {
  success: '✦',
  warning: '!',
  info: '✧',
};

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="toast-strip pointer-events-auto flex animate-slide-up items-center gap-3"
        >
          <span className="wax-seal" aria-hidden>
            {SEALS[toast.tone]}
          </span>
          <span className="flex-1 font-body text-base font-semibold text-[#33210f]">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="text-[#6b4a21]/60 transition-colors hover:text-[#6b1110]"
            aria-label="Hinweis schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
