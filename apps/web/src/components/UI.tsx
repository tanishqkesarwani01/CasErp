import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export const PageHeader: React.FC<{
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, actions }) => (
  <div className="mb-6 flex flex-col gap-3 border-b border-hairline pb-5 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {eyebrow && (
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brass">
          {eyebrow}
        </p>
      )}
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-navy">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`border border-hairline bg-white ${className}`}>{children}</div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
}> = ({ label, value, hint }) => (
  <div className="border border-hairline bg-white px-5 py-4">
    <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{label}</p>
    <p className="mt-2 font-sans text-3xl font-semibold tracking-tight text-navy tabular-nums">{value}</p>
    {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
  </div>
);

export const Badge: React.FC<{
  tone?: 'navy' | 'brass' | 'forest' | 'oxblood' | 'amber' | 'stone';
  children: React.ReactNode;
}> = ({ tone = 'stone', children }) => {
  const styles: Record<string, string> = {
    navy: 'border-navy/20 bg-navy-soft text-navy',
    brass: 'border-brass/30 bg-brass-soft text-brass',
    forest: 'border-forest/25 bg-forest-soft text-forest',
    oxblood: 'border-oxblood/25 bg-oxblood-soft text-oxblood',
    amber: 'border-amberink/25 bg-amberink-soft text-amberink',
    stone: 'border-hairline bg-stone text-muted',
  };
  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 text-[11px] font-medium tracking-wide ${styles[tone]}`}
    >
      {children}
    </span>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center border border-dashed border-hairline bg-white px-6 py-12 text-center">
    <p className="font-serif text-xl font-semibold text-navy">{title}</p>
    <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'primary', size = 'md', className = '', ...props }) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 border font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
  };
  const variants = {
    primary: 'border-navy bg-navy text-paper hover:bg-navy-hover',
    secondary: 'border-hairline bg-white text-navy hover:bg-stone',
    danger: 'border-oxblood/40 bg-oxblood-soft text-oxblood hover:bg-oxblood hover:text-white',
    ghost: 'border-transparent bg-transparent text-navy hover:bg-stone',
  };
  return (
    <button
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
};

export const Field: React.FC<{
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, htmlFor, required, hint, children }) => (
  <div className="flex flex-col gap-1">
    <label htmlFor={htmlFor} className="text-xs font-medium text-ink">
      {label}
      {required && <span className="ml-0.5 text-oxblood">*</span>}
    </label>
    {children}
    {hint && <span className="text-[11px] text-muted">{hint}</span>}
  </div>
);

export const inputClass =
  'w-full border border-hairline bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:border-navy focus:outline-none';

export const Alert: React.FC<{
  tone?: 'error' | 'success' | 'info';
  children: React.ReactNode;
}> = ({ tone = 'info', children }) => {
  const styles = {
    error: 'border-oxblood/30 bg-oxblood-soft text-oxblood',
    success: 'border-forest/30 bg-forest-soft text-forest',
    info: 'border-brass/30 bg-brass-soft text-navy',
  };
  return (
    <div role="alert" className={`border px-4 py-2.5 text-sm ${styles[tone]}`}>
      {children}
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}> = ({ open, title, onClose, children, wide }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`max-h-[90vh] w-full overflow-y-auto border border-hairline bg-white p-6 ${
          wide ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        <div className="mb-4 flex items-center justify-between border-b border-hairline pb-3">
          <h2 className="font-serif text-2xl font-semibold text-navy">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted hover:text-navy"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const TableWrap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="w-full overflow-x-auto border border-hairline bg-white">
    <table className="w-full border-collapse text-left text-sm">{children}</table>
  </div>
);

export const Th: React.FC<React.ThHTMLAttributes<HTMLTableCellElement>> = ({
  className = '',
  ...props
}) => (
  <th
    className={`border-b border-hairline bg-stone px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted ${className}`}
    {...props}
  />
);

export const Td: React.FC<React.TdHTMLAttributes<HTMLTableCellElement>> = ({
  className = '',
  ...props
}) => <td className={`border-b border-hairline px-4 py-2.5 text-ink ${className}`} {...props} />;
