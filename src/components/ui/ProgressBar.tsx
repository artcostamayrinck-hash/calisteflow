import React from 'react';

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number; // 0 to 100
  max?: number;
  variant?: 'accent' | 'warn' | 'danger' | 'neutral';
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  variant = 'accent',
  size = 'md',
  showLabel = false,
  label,
  className = '',
  ...props
}) => {
  const percentage = Math.max(0, Math.min(100, (value / max) * 100));

  const variantStyles = {
    accent: 'bg-[var(--cf-accent)]',
    warn: 'bg-[var(--cf-warn)]',
    danger: 'bg-[var(--cf-danger)]',
    neutral: 'bg-[var(--cf-rest)]',
  };

  const sizeStyles = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  };

  return (
    <div className={`w-full flex flex-col gap-1.5 ${className}`} {...props}>
      {(showLabel || label) && (
        <div className="flex justify-between items-center text-xs font-semibold text-[var(--cf-text)]">
          <span>{label || 'Progresso'}</span>
          <span className="font-mono text-[var(--cf-muted)]">{Math.round(percentage)}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(percentage)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full bg-[var(--cf-track)] rounded-full overflow-hidden p-0.5 border border-[var(--cf-border)] ${sizeStyles[size]}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ease-out ${variantStyles[variant]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
