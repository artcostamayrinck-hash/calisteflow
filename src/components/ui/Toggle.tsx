import React from 'react';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

/** Checkbox nativo invisível sobre um switch estilizado, com alvo de 44 px. */
export const SwitchControl: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}> = ({ checked, onChange, ariaLabel, disabled }) => (
  <span className="relative inline-flex h-11 w-12 items-center justify-center shrink-0">
    <input
      type="checkbox"
      checked={checked}
      onChange={e => onChange(e.target.checked)}
      aria-label={ariaLabel}
      disabled={disabled}
      className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
    />
    <span
      aria-hidden="true"
      className={`pointer-events-none relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-150 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--cf-accent)] ${
        checked ? 'bg-[var(--cf-accent)]' : 'bg-[var(--cf-track)]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-[var(--cf-knob)] shadow-[var(--cf-shadow-card)] transition-transform duration-150 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </span>
);

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}) => {
  const handleClick = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!checked);
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`flex items-center justify-between gap-3 select-none cursor-pointer p-2 rounded-[var(--cf-radius-md)] transition-colors duration-150 hover:bg-[var(--cf-surface-2)] min-h-[44px] ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      } ${className}`}
    >
      {(label || description) && (
        <div className="flex flex-col">
          {label && <span className="text-sm font-semibold text-[var(--cf-text)]">{label}</span>}
          {description && <span className="text-xs text-[var(--cf-muted)]">{description}</span>}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cf-bg)] ${
          checked ? 'bg-[var(--cf-accent)] shadow-[var(--cf-shadow-card)]' : 'bg-[var(--cf-track)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-[var(--cf-knob)] shadow-[var(--cf-shadow-card)] transition-transform duration-150 ease-in-out ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
};
