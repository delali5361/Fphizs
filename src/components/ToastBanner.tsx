import React from 'react';
import { useAtelier } from '../context/AtelierContext';
import type { ToastType } from '../types/atelier';

const TOAST_STYLES: Record<
  ToastType,
  { border: string; icon: string; iconColor: string }
> = {
  success: {
    border: 'border-primary',
    icon: 'check_circle',
    iconColor: 'text-primary-container',
  },
  error: {
    border: 'border-error',
    icon: 'error',
    iconColor: 'text-error',
  },
  info: {
    border: 'border-accent',
    icon: 'info',
    iconColor: 'text-accent',
  },
};

export const ToastBanner: React.FC = () => {
  const { toasts, dismissToast } = useAtelier();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-gutter-md left-gutter-md right-gutter-md sm:left-auto sm:bottom-gutter-lg sm:right-gutter-lg sm:w-full sm:max-w-sm z-50 flex flex-col gap-gutter-xs pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type];
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto bg-on-surface text-surface px-gutter-md py-gutter-sm border-l-4 ${style.border} border-y border-r border-on-surface-variant shadow-xl flex items-start justify-between gap-gutter-sm`}
          >
            <div className="flex items-start gap-gutter-xs min-w-0">
              <span
                className={`material-symbols-outlined text-title-md shrink-0 mt-0.5 ${style.iconColor}`}
                aria-hidden="true"
              >
                {style.icon}
              </span>
              <p className="font-body text-body-md text-surface break-words">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-surface-container-high hover:text-surface shrink-0 p-0.5"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
};

