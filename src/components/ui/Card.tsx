import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'solid' | 'interactive' | 'elevated' | 'outline';
}

export const Card: React.FC<CardProps> = ({
  variant = 'glass',
  className = '',
  children,
  ...props
}) => {
  const variantStyles = {
    glass: 'bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-lg)] shadow-[var(--cf-shadow-card)]',
    solid: 'bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-lg)] shadow-[var(--cf-shadow-card)]',
    interactive:
      'bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-lg)] shadow-[var(--cf-shadow-card)] transition-all duration-150 hover:border-[var(--cf-green-line)] cursor-pointer active:scale-[0.99]',
    elevated:
      'bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[var(--cf-radius-xl)] shadow-[var(--cf-shadow-overlay)]',
    outline:
      'bg-transparent border border-[var(--cf-border)] hover:border-[var(--cf-green-line)] rounded-[var(--cf-radius-lg)]',
  };

  return (
    <div
      className={`p-4 sm:p-5 text-[var(--cf-text)] ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <div className={`flex flex-col gap-1 mb-3 ${className}`} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <h3 className={`text-base sm:text-lg font-bold text-[var(--cf-text)] flex items-center gap-2 ${className}`} {...props}>
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <p className={`text-xs sm:text-sm text-[var(--cf-muted)] leading-relaxed ${className}`} {...props}>
    {children}
  </p>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <div className={`space-y-3 ${className}`} {...props}>
    {children}
  </div>
);

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <div className={`mt-4 pt-3 border-t border-[var(--cf-border)] flex items-center justify-between gap-2 ${className}`} {...props}>
    {children}
  </div>
);
