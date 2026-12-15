import React from 'react';

export type BadgeVariant = 'accent' | 'neutral' | 'warn' | 'danger';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'accent',
  size = 'md',
  icon,
  className = '',
  ...props
}) => {
  const variantStyles: Record<BadgeVariant, string> = {
    accent: 'bg-[var(--cf-green-bg)] text-[var(--cf-accent)] border-[var(--cf-green-line)]',
    neutral: 'bg-[var(--cf-surface-2)] text-[var(--cf-muted)] border-[var(--cf-border)]',
    warn: 'bg-[var(--cf-warn-bg)] text-[var(--cf-warn)] border-[var(--cf-warn)]',
    danger: 'bg-[var(--cf-danger-bg)] text-[var(--cf-danger)] border-[var(--cf-danger)]',
  };

  const sizeStyles: Record<BadgeSize, string> = {
    sm: 'text-[length:var(--cf-text-xs)] px-2 py-0.5 gap-1 font-semibold',
    md: 'text-[length:var(--cf-text-xs)] px-2.5 py-1 gap-1.5 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center rounded-[var(--cf-radius-sm)] border leading-none tracking-wide ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex shrink-0">{icon}</span>}
      {children}
    </span>
  );
};
