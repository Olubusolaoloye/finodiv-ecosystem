import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert, X, ArrowLeft } from 'lucide-react';
import { cx } from '../../lib/site';
import { initialsOf } from '../../lib/format';

/* ── Buttons ──────────────────────────────────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'inverse' | 'on-accent';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonLookProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
}

const buttonClass = (variant: string, size: string, block?: boolean, extra?: string) =>
  cx('ui-btn', `ui-btn--${variant}`, size !== 'md' && `ui-btn--${size}`, block && 'ui-btn--block', extra);

const ButtonContent: React.FC<ButtonLookProps & { children?: React.ReactNode }> = ({ icon: Icon, iconRight: IconRight, loading, children }) => (
  <>
    {loading ? <Loader2 className="ui-spin" aria-hidden /> : Icon ? <Icon aria-hidden /> : null}
    {children}
    {IconRight && !loading ? <IconRight aria-hidden /> : null}
  </>
);

export const Button: React.FC<ButtonLookProps & React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  variant = 'primary', size = 'md', block, icon, iconRight, loading, className, children, type = 'button', disabled, ...rest
}) => (
  <button
    type={type}
    className={buttonClass(variant, size, block, className)}
    disabled={disabled || loading}
    aria-busy={loading || undefined}
    {...rest}
  >
    <ButtonContent icon={icon} iconRight={iconRight} loading={loading}>{children}</ButtonContent>
  </button>
);

export const ButtonLink: React.FC<ButtonLookProps & { to: string; className?: string; children?: React.ReactNode; onClick?: () => void; state?: unknown }> = ({
  to, variant = 'primary', size = 'md', block, icon, iconRight, className, children, onClick, state,
}) => (
  <Link to={to} state={state} onClick={onClick} className={buttonClass(variant, size, block, className)}>
    <ButtonContent icon={icon} iconRight={iconRight}>{children}</ButtonContent>
  </Link>
);

export const ButtonAnchor: React.FC<ButtonLookProps & React.AnchorHTMLAttributes<HTMLAnchorElement>> = ({
  variant = 'primary', size = 'md', block, icon, iconRight, className, children, ...rest
}) => (
  <a className={buttonClass(variant, size, block, className)} {...rest}>
    <ButtonContent icon={icon} iconRight={iconRight}>{children}</ButtonContent>
  </a>
);

export const IconButton: React.FC<{ icon: LucideIcon; label: string; outline?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  icon: Icon, label, outline, className, type = 'button', ...rest
}) => (
  <button type={type} aria-label={label} title={label} className={cx('ui-iconbtn', outline && 'ui-iconbtn--outline', className)} {...rest}>
    <Icon aria-hidden />
  </button>
);

/* ── Surfaces ─────────────────────────────────────────────────────── */

export const Card: React.FC<{ interactive?: boolean } & React.HTMLAttributes<HTMLDivElement>> = ({ interactive, className, ...rest }) => (
  <div className={cx('ui-card', interactive && 'ui-card--interactive', className)} {...rest} />
);

export const Container: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...rest }) => (
  <div className={cx('ui-container', className)} {...rest} />
);

/* ── Badges ───────────────────────────────────────────────────────── */

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export const Badge: React.FC<{ tone?: Tone; icon?: LucideIcon; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral', icon: Icon, className, children,
}) => (
  <span className={cx('ui-badge', tone !== 'neutral' && `ui-badge--${tone}`, className)}>
    {Icon && <Icon aria-hidden />}
    {children}
  </span>
);

/* ── Avatar ───────────────────────────────────────────────────────── */

export const Avatar: React.FC<{ name?: string | null; src?: string | null; size?: number; className?: string; square?: boolean }> = ({
  name, src, size = 36, className, square,
}) => (
  <span
    className={cx('ui-avatar', className)}
    style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)), borderRadius: square ? Math.round(size * 0.28) : 999 }}
    aria-hidden={!src}
  >
    {src ? <img src={src} alt={name ?? ''} /> : initialsOf(name)}
  </span>
);

/* ── Page structure ───────────────────────────────────────────────── */

export const PageHeader: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { to: string; label: string };
  className?: string;
}> = ({ title, description, actions, back, className }) => (
  <header className={cx('mb-8', className)}>
    {back && (
      <Link to={back.to} className="ui-link mb-4 inline-flex items-center gap-1.5 t-small" style={{ color: 'var(--color-text-muted)' }}>
        <ArrowLeft size={16} aria-hidden /> {back.label}
      </Link>
    )}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0" style={{ maxWidth: '64ch' }}>
        <h1 className="t-title">{title}</h1>
        {description && <p className="mt-2 t-secondary" style={{ fontSize: 15.5, lineHeight: 1.55 }}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  </header>
);

export const SectionHeader: React.FC<{ title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string; as?: 'h2' | 'h3' }> = ({
  title, description, action, className, as: Tag = 'h2',
}) => (
  <div className={cx('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
    <div className="min-w-0">
      <Tag style={{ fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.3, color: 'var(--color-text-primary)' }}>{title}</Tag>
      {description && <p className="mt-1 t-caption">{description}</p>}
    </div>
    {action}
  </div>
);

export const EmptyState: React.FC<{ icon?: LucideIcon; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({
  icon: Icon, title, description, action, className,
}) => (
  <div
    className={cx('flex flex-col items-center px-6 py-12 text-center', className)}
    style={{ border: '1px dashed var(--color-border-strong)', borderRadius: 'var(--radius-lg)', background: 'var(--color-bg-card)' }}
  >
    {Icon && (
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center" style={{ borderRadius: 999, background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
        <Icon size={22} aria-hidden />
      </span>
    )}
    <p style={{ fontSize: 16.5, fontWeight: 600, color: 'var(--color-text-primary)' }}>{title}</p>
    {description && <p className="mt-1.5 t-muted" style={{ fontSize: 14.5, maxWidth: '46ch' }}>{description}</p>}
    {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>
);

/* ── Notices ──────────────────────────────────────────────────────── */

const NOTICE_ICON: Record<Exclude<Tone, 'neutral' | 'accent'>, LucideIcon> = {
  info: Info, success: CheckCircle2, warning: TriangleAlert, danger: AlertCircle,
};

export const Notice: React.FC<{ tone?: 'info' | 'success' | 'warning' | 'danger'; title?: string; children?: React.ReactNode; className?: string; action?: React.ReactNode }> = ({
  tone = 'info', title, children, className, action,
}) => {
  const Icon = NOTICE_ICON[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 px-4 py-3', className)}
      style={{ borderRadius: 'var(--radius-md)', background: `var(--color-${tone}-soft)`, color: 'var(--color-text-primary)' }}
    >
      <Icon size={18} aria-hidden style={{ color: `var(--color-${tone})`, marginTop: 2 }} />
      <div className="min-w-0 flex-1 t-small">
        {title && <p style={{ fontWeight: 600 }}>{title}</p>}
        {children && <div className="t-secondary">{children}</div>}
      </div>
      {action}
    </div>
  );
};

/* ── Forms ────────────────────────────────────────────────────────── */

export const Field: React.FC<{ label: string; htmlFor?: string; hint?: React.ReactNode; error?: string | null; optional?: boolean; className?: string; children: React.ReactNode }> = ({
  label, htmlFor, hint, error, optional, className, children,
}) => (
  <div className={className}>
    <label htmlFor={htmlFor} className="ui-label">
      {label}
      {optional && <span className="t-muted" style={{ fontWeight: 400 }}> (optional)</span>}
    </label>
    {children}
    {error ? <p className="ui-error">{error}</p> : hint ? <p className="ui-hint">{hint}</p> : null}
  </div>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { icon?: LucideIcon }> = ({ icon: Icon, className, ...rest }) =>
  Icon ? (
    <div className="ui-input-wrap">
      <Icon aria-hidden />
      <input className={cx('ui-input', className)} {...rest} />
    </div>
  ) : (
    <input className={cx('ui-input', className)} {...rest} />
  );

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className, ...rest }) => (
  <textarea className={cx('ui-textarea', className)} {...rest} />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className, ...rest }) => (
  <select className={cx('ui-select', className)} {...rest} />
);

/* ── Navigation controls ──────────────────────────────────────────── */

export interface TabItem<T extends string> { value: T; label: string; count?: number }

export function Tabs<T extends string>({ items, value, onChange, label, className }: {
  items: TabItem<T>[]; value: T; onChange: (value: T) => void; label: string; className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    onChange(items[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cx('ui-tabs', className)}>
      {items.map((item, i) => (
        <button
          key={item.value}
          ref={el => { refs.current[i] = el; }}
          role="tab"
          type="button"
          aria-selected={item.value === value}
          tabIndex={item.value === value ? 0 : -1}
          className="ui-tab"
          onClick={() => onChange(item.value)}
          onKeyDown={e => onKey(e, i)}
        >
          {item.label}
          {typeof item.count === 'number' && <span className="ui-tab-count">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label, className }: {
  options: Array<{ value: T; label: string; icon?: LucideIcon }>; value: T; onChange: (value: T) => void; label: string; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx('ui-segment', className)}>
      {options.map(({ value: v, label: l, icon: Icon }) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {Icon && <Icon aria-hidden />}
          {l}
        </button>
      ))}
    </div>
  );
}

/* ── Data display ─────────────────────────────────────────────────── */

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: LucideIcon; className?: string }> = ({
  label, value, hint, icon: Icon, className,
}) => (
  <Card className={cx('p-5', className)}>
    <div className="flex items-center justify-between gap-3">
      <p className="t-small t-muted">{label}</p>
      {Icon && <Icon size={18} aria-hidden style={{ color: 'var(--color-text-muted)' }} />}
    </div>
    <p className="num mt-2" style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{value}</p>
    {hint && <p className="mt-1.5 t-caption">{hint}</p>}
  </Card>
);

export const Progress: React.FC<{ value: number; label: string; className?: string; height?: number }> = ({ value, label, className, height }) => {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} className={cx('ui-progress', className)} style={height ? { height } : undefined}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
};

export const Skeleton: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <div aria-hidden className={cx('ui-skeleton', className)} style={style} />
);

export const Spinner: React.FC<{ size?: number; label?: string }> = ({ size = 20, label = 'Loading' }) => (
  <Loader2 className="ui-spin" size={size} role="status" aria-label={label} style={{ color: 'var(--color-text-muted)' }} />
);

export const PageLoader: React.FC<{ label?: string }> = ({ label = 'Loading' }) => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <Spinner size={24} label={label} />
  </div>
);

/* ── Dialog ───────────────────────────────────────────────────────── */

export const Dialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: number;
}> = ({ open, onClose, title, description, children, footer, maxWidth = 520 }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-dialog-close]), a[href]');
    (first ?? panelRef.current)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="ui-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="ui-dialog" style={{ maxWidth }}>
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div className="min-w-0">
            <h2 id={titleId} style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{title}</h2>
            {description && <p className="mt-1.5 t-small t-muted">{description}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} data-dialog-close className="-mr-2 -mt-1" />
        </div>
        {children && <div className="px-6 pt-5">{children}</div>}
        {footer ? <div className="flex flex-wrap justify-end gap-2 px-6 pb-6 pt-6">{footer}</div> : <div className="pb-6" />}
      </div>
    </div>,
    document.body,
  );
};
