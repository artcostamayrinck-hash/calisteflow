import React, { forwardRef } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      className = '',
      type = 'button',
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-semibold rounded-[var(--cf-radius-md)] select-none transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cf-bg)] cursor-pointer touch-manipulation';

    const variantStyles: Record<ButtonVariant, string> = {
      primary:
        'bg-[var(--cf-accent)] hover:bg-[var(--cf-accent-strong)] text-[var(--cf-accent-ink)] font-bold shadow-[var(--cf-shadow-card)] border border-transparent',
      secondary:
        'bg-[var(--cf-surface-2)] hover:bg-[var(--cf-track)] text-[var(--cf-text)] border border-[var(--cf-border)] font-semibold',
      ghost:
        'bg-transparent hover:bg-[var(--cf-surface-2)] text-[var(--cf-muted)] hover:text-[var(--cf-text)] font-semibold',
      danger:
        'bg-[var(--cf-danger)] hover:opacity-90 text-[var(--cf-bg)] font-bold shadow-[var(--cf-shadow-card)] border border-transparent',
    };

    const sizeStyles: Record<ButtonSize, string> = {
      sm: 'min-h-[44px] px-3 text-xs gap-1.5',
      md: 'min-h-[48px] px-4 text-sm gap-2',
      lg: 'min-h-[56px] px-6 text-base gap-2.5',
      icon: 'h-11 w-11 min-h-[44px] min-w-[44px] p-0',
    };

    // CTA primario nunca fica abaixo de 48 px, mesmo no tamanho compacto.
    const ctaFloor = variant === 'primary' ? 'min-h-[48px]' : '';
    const widthStyle = fullWidth ? 'w-full' : '';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${ctaFloor} ${widthStyle} ${className}`}
        {...props}
      >
        {isLoading ? (
          <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
