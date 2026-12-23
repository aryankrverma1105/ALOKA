import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';

type PillVariant = 'primary' | 'secondary' | 'ghost' | 'light';

interface BaseProps {
  variant?: PillVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<PillVariant, string> = {
  primary: 'bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--night)] border border-transparent',
  secondary: 'bg-transparent text-[var(--ink)] border border-[var(--ink)]/30 hover:border-[var(--ink)] hover:bg-[var(--paper-2)]',
  ghost: 'bg-transparent text-[var(--ink)] hover:bg-[var(--paper-2)] border border-transparent',
  light: 'bg-[var(--paper)] text-[var(--ink)] hover:bg-white border border-transparent',
};

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 h-12 min-h-[44px] px-7 rounded-full text-sm font-medium tracking-wide transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glow)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

export function PillButton({ variant = 'primary', className = '', children, ...props }: BaseProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function PillLink({ to, variant = 'primary', className = '', children }: BaseProps & { to: string }) {
  return (
    <Link to={to} className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className}`}>
      {children}
    </Link>
  );
}
