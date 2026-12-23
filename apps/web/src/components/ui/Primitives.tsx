import React from 'react';
import { cn } from '../../lib/api';

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'glow';
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-sans text-xs uppercase tracking-[0.14em] transition disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'px-3.5 py-2 text-[11px]',
        size === 'md' && 'px-5 py-2.5',
        size === 'lg' && 'px-7 py-3.5',
        variant === 'primary' && 'bg-ink text-paper hover:bg-night',
        variant === 'glow' && 'bg-glow text-night hover:bg-glow/90',
        variant === 'secondary' && 'border border-stone bg-transparent text-ink hover:border-ink',
        variant === 'ghost' && 'text-ink-2 hover:bg-paper-2 hover:text-ink',
        variant === 'danger' && 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100',
        className
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full border border-stone bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full border border-stone bg-paper px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:outline-none',
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'glow';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em]',
        tone === 'neutral' && 'bg-paper-2 text-ink-2',
        tone === 'success' && 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        tone === 'warning' && 'bg-amber-50 text-amber-800 border border-amber-200',
        tone === 'danger' && 'bg-red-50 text-red-800 border border-red-200',
        tone === 'glow' && 'bg-glow/20 text-ink border border-glow/40',
        className
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone pb-6 md:flex-row md:items-end">
      <div>
        {eyebrow && (
          <p className="mb-2 text-[11px] uppercase tracking-[0.18em] text-ink-3">{eyebrow}</p>
        )}
        <h1 className="font-serif text-3xl text-ink md:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-stone bg-paper-2/40 px-6 py-14 text-center">
      <h3 className="font-serif text-xl text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function StatusBanner({
  tone = 'warning',
  children,
}: {
  tone?: 'warning' | 'info' | 'danger' | 'success';
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'border px-4 py-3 text-sm',
        tone === 'warning' && 'border-amber-200 bg-amber-50/70 text-amber-900',
        tone === 'info' && 'border-stone bg-paper-2 text-ink-2',
        tone === 'danger' && 'border-red-200 bg-red-50 text-red-900',
        tone === 'success' && 'border-emerald-200 bg-emerald-50 text-emerald-900'
      )}
    >
      {children}
    </div>
  );
}

export function KpiStat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="border border-stone bg-paper p-5">
      <p className="text-[11px] uppercase tracking-[0.14em] text-ink-3">{label}</p>
      <p className={cn('mt-2 font-serif text-3xl tabular-nums', accent ? 'text-glow' : 'text-ink')}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-2">{hint}</p>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/50 p-4 backdrop-blur-[2px]">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-stone bg-paper p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between border-b border-stone pb-4">
          <h2 className="font-serif text-2xl text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs uppercase tracking-[0.14em] text-ink-3 hover:text-ink"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
