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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-center"
    >
      <div className="w-full max-w-lg bg-[var(--cf-bg)] text-[var(--cf-text)] flex flex-col min-h-0 max-h-[100dvh] sm:my-4 sm:rounded-2xl sm:border sm:border-[var(--cf-border)] sm:max-h-[calc(100dvh-2rem)]">
        <header className="flex items-center justify-between gap-3 px-4 py-2 border-b border-[var(--cf-border)] shrink-0">
          <div className="min-w-0 py-1">
            <h2 id="cf-sheet-title" className="cf-display text-[18px] leading-tight font-bold truncate">{title}</h2>
            {subtitle && <p className="text-[12px] leading-snug text-[var(--cf-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-[var(--cf-muted)] hover:text-[var(--cf-text)] hover:bg-[var(--cf-surface)] active:bg-[var(--cf-surface-2)]"
          >
            <X className="w-5 h-5" />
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
    <span className="flex items-baseline justify-between gap-2 text-[13px] font-semibold text-[var(--cf-text)]">
      {label}
      {unit && <span className="text-[12px] font-normal text-[var(--cf-muted)]">{unit}</span>}
    </span>
    <span className="mt-1 block">{children}</span>
    {hint && !error && <span className="mt-1 block text-[11.5px] text-[var(--cf-muted)]">{hint}</span>}
    {error && <span className="mt-1 block text-[11.5px] text-[var(--cf-text)]"><b aria-hidden="true">! </b>{error}</span>}
  </label>
);

export const inputClass =
  'w-full min-h-11 rounded-[11px] bg-[var(--cf-surface)] border border-[var(--cf-border)] px-3 text-[15px] text-[var(--cf-text)] placeholder:text-[var(--cf-muted)] focus:outline-none focus:border-[var(--cf-accent)]';

export const primaryButtonClass =
  'w-full min-h-11 px-4 rounded-[11px] bg-[var(--cf-accent)] text-[var(--cf-accent-ink)] font-bold cf-display text-[14px] flex items-center justify-center gap-2 disabled:opacity-50';

export const secondaryButtonClass =
  'w-full min-h-11 px-4 rounded-[11px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-[var(--cf-text)] font-semibold cf-display text-[14px] flex items-center justify-center gap-2';