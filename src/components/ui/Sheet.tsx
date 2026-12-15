import React from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface SheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Sheet de tela cheia no mobile, altura limitada no desktop. Foco visual e Esc. */
export const Sheet: React.FC<SheetProps> = ({ title, subtitle, onClose, children, footer }) => {
  useBodyScrollLock(true, onClose);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cf-sheet-title"
      className="fixed inset-0 z-50 bg-[var(--cf-overlay)] backdrop-blur-sm flex justify-center"
    >
      <div className="w-full max-w-lg bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col min-h-0 max-h-[100dvh] sm:my-4 sm:rounded-[var(--cf-radius-xl)] sm:border sm:border-[var(--cf-border)] sm:shadow-[var(--cf-shadow-overlay)] sm:max-h-[calc(100dvh-2rem)]">
        <header className="flex items-center justify-between gap-3 px-4 py-2 border-b border-[var(--cf-border)] shrink-0">
          <div className="min-w-0 py-1">
            <h2 id="cf-sheet-title" className="cf-display text-[length:var(--cf-text-lg)] leading-tight font-bold truncate">{title}</h2>
            {subtitle && <p className="text-[length:var(--cf-text-xs)] leading-snug text-[var(--cf-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-11 h-11 min-w-[44px] min-h-[44px] shrink-0 rounded-[var(--cf-radius-md)] flex items-center justify-center text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface)] active:bg-[var(--cf-surface-2)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-accent)] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 cf-body">{children}</div>
        {footer && <div className="shrink-0 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] border-t border-[var(--cf-border)]">{footer}</div>}
      </div>
    </div>
  );
};

interface FieldProps {
  label: string;
  unit?: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export const Field: React.FC<FieldProps> = ({ label, unit, error, hint, children }) => (
  <label className="block">
    <span className="flex items-baseline justify-between gap-2 text-[length:var(--cf-text-sm)] font-semibold text-[var(--cf-text)]">
      {label}
      {unit && <span className="text-[length:var(--cf-text-xs)] font-normal text-[var(--cf-muted)]">{unit}</span>}
    </span>
    <span className="mt-1 block">{children}</span>
    {hint && !error && <span className="mt-1 block text-[length:var(--cf-text-xs)] text-[var(--cf-muted)]">{hint}</span>}
    {error && <span className="mt-1 block text-[length:var(--cf-text-xs)] text-[var(--cf-danger)]" role="alert"><b aria-hidden="true">! </b>{error}</span>}
  </label>
);

export const inputClass =
  'w-full min-h-11 rounded-[var(--cf-radius-md)] bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 text-[length:var(--cf-text-base)] text-[var(--cf-text)] placeholder:text-[var(--cf-muted)] focus:outline-none focus:border-[var(--cf-accent)] focus-visible:ring-2 focus-visible:ring-[var(--cf-accent)]';

export const primaryButtonClass =
  'w-full min-h-12 px-4 rounded-[var(--cf-radius-md)] bg-[var(--cf-accent)] hover:bg-[var(--cf-accent-strong)] text-[var(--cf-accent-ink)] font-bold cf-display text-[length:var(--cf-text-base)] flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.98] disabled:opacity-50';

export const secondaryButtonClass =
  'w-full min-h-11 px-4 rounded-[var(--cf-radius-md)] border border-[var(--cf-border)] bg-[var(--cf-surface)] hover:bg-[var(--cf-surface-2)] text-[var(--cf-text)] font-semibold cf-display text-[length:var(--cf-text-base)] flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.98]';
