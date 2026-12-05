// Small, reusable UI primitives (Tailwind based).
import { forwardRef, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Info } from 'lucide-react';

export const cx = (...c) => c.filter(Boolean).join(' ');

export function Button({ variant = 'primary', size = 'md', icon: Icon, children, className, loading, ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-ink-900 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';
  const sizes = { xs: 'text-xs px-2 py-1', sm: 'text-sm px-3 py-1.5', md: 'text-sm px-4 py-2', lg: 'text-base px-5 py-2.5' };
  const variants = {
    primary: 'bg-brand-500 text-white hover:bg-brand-600 shadow-sm active:scale-[.98]',
    secondary: 'bg-white text-ink-700 border border-ink-200 hover:bg-ink-50 hover:border-ink-300 dark:bg-ink-800 dark:text-ink-100 dark:border-ink-700 dark:hover:bg-ink-700',
    ghost: 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
    'danger-ghost': 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40',
    gradient: 'text-white bg-gradient-to-r from-brand-500 to-violet-500 hover:from-brand-600 hover:to-violet-600 shadow-md active:scale-[.98]',
  };
  return (
    <button type="button" className={cx(base, sizes[size], variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, size = 'md', ...props }) {
  return (
    <button type="button" aria-label={label} data-tip={label} className={cx('tip inline-flex items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-800 dark:text-ink-400 dark:hover:bg-ink-800 dark:hover:text-ink-100 transition-colors disabled:opacity-40', size === 'sm' ? 'h-7 w-7' : 'h-9 w-9', className)} {...props}>
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}

export const Card = forwardRef(function Card({ className, children, ...props }, ref) {
  return <div ref={ref} className={cx('rounded-2xl border border-ink-200/70 bg-white shadow-card dark:border-ink-800 dark:bg-ink-850', className)} {...props}>{children}</div>;
});

export function Badge({ color = 'gray', children, className }) {
  const colors = {
    gray: 'bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300',
    blue: 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  };
  return <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', colors[color], className)}>{children}</span>;
}

export function Spinner({ className, label }) {
  return (
    <div className={cx('flex items-center gap-2 text-sm text-ink-500', className)}>
      <Loader2 className="h-4 w-4 animate-spin text-brand-500" />
      {label}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'md', subtitle }) {
  useEffect(() => {
    if (!open) return undefined;
    const fn = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open, onClose]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-950/50 p-4 backdrop-blur-sm sm:items-center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={cx('w-full animate-fadeIn rounded-2xl bg-white shadow-pop dark:bg-ink-850 dark:ring-1 dark:ring-ink-700', widths[size])} role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4 dark:border-ink-800">
          <div>
            <h3 className="text-base font-semibold text-ink-900 dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} size="sm" />
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-100 px-5 py-3 dark:border-ink-800">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState({ icon: Icon = Info, title, text, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 px-6 py-14 text-center dark:border-ink-700', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-violet-50 text-brand-500 dark:from-brand-900/30 dark:to-violet-900/30">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-ink-900 dark:text-white">{title}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-ink-500">{text}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="mb-1 flex items-center gap-1 text-xs font-medium text-ink-600 dark:text-ink-300">{label}{hint && <Hint text={hint} />}</span>}
      {children}
    </label>
  );
}

export function Hint({ text }) {
  return <span className="tip inline-flex cursor-help text-ink-400" data-tip={text}><Info className="h-3 w-3" /></span>;
}

const inputCls = 'rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-800 placeholder-ink-400 shadow-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-100 dark:focus:ring-brand-900/50';

const widthCls = (className) => (/(^|\s)(w-|flex-1)/.test(className || '') ? '' : 'w-full');

export function Input({ className, ...props }) {
  return <input className={cx(inputCls, widthCls(className), className)} {...props} />;
}

export function Select({ className, options, value, onChange, placeholder, ...props }) {
  return (
    <select className={cx(inputCls, widthCls(className), 'pr-8', className)} value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value ?? o.id} value={o.value ?? o.id} disabled={o.disabled}>{o.label}</option>))}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-ink-800 dark:text-ink-100">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-ink-500">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cx('relative mt-0.5 inline-flex h-5 w-9 flex-shrink-0 rounded-full transition-colors', checked ? 'bg-brand-500' : 'bg-ink-300 dark:bg-ink-700')}>
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-4' : 'translate-x-0.5')} />
      </button>
    </label>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx('flex gap-1 overflow-x-auto rounded-xl bg-ink-100 p-1 dark:bg-ink-900', className)}>
      {tabs.map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)} className={cx('flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-all', value === t.id ? 'bg-white text-ink-900 shadow-sm dark:bg-ink-800 dark:text-white' : 'text-ink-500 hover:text-ink-800 dark:hover:text-ink-200')}>
          {t.icon && <t.icon className="h-4 w-4" />}{t.label}
          {t.count !== undefined && <span className="rounded bg-ink-200 px-1.5 text-[10px] dark:bg-ink-700">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, icon: Icon }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-center gap-3">
        {Icon && <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-md"><Icon className="h-5 w-5" /></div>}
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink-900 dark:text-white sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Dropdown({ trigger, children, align = 'right', className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);
  return (
    <div className={cx('relative', className)} ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && (
        <div className={cx('absolute z-40 mt-1 min-w-[200px] animate-fadeIn rounded-xl border border-ink-200 bg-white p-1 shadow-pop dark:border-ink-700 dark:bg-ink-850', align === 'right' ? 'right-0' : 'left-0')} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, children, onClick, danger }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors', danger ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40' : 'text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-800')}>
      {Icon && <Icon className="h-4 w-4 opacity-70" />}{children}
    </button>
  );
}

export function Progress({ value }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800">
      <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all duration-300" style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Confirm({ open, title, text, confirmLabel = 'Delete', onConfirm, onClose, danger = true }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button></>}>
      <p className="text-sm text-ink-600 dark:text-ink-300">{text}</p>
    </Modal>
  );
}
