import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type HTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { Loader2, X } from 'lucide-react';
import { create } from 'zustand';
import { useT } from '@/i18n';

/* ---------- Button ---------- */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink/90 border border-ink',
  accent: 'bg-accent text-white dark:text-on-ink hover:bg-accent/90 border border-accent',
  secondary: 'bg-card text-ink border border-line hover:border-mute/50 hover:bg-side/60',
  ghost: 'text-ink hover:bg-side border border-transparent',
  danger: 'bg-card text-bad border border-line hover:border-bad/50 hover:bg-bad/5',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-9 px-4 text-[14px] gap-2',
  lg: 'h-11 px-5 text-[15px] gap-2',
  icon: 'h-9 w-9 justify-center',
  'icon-sm': 'h-8 w-8 justify-center',
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        variants[variant], sizes[size], className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

/* ---------- Layout helpers ---------- */
export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('card', className)} {...p} />;
}
export function CardHeader({ title, action, sub }: { title: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="display text-[30px] leading-tight sm:text-[34px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[14.5px] text-mute">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'good' | 'warn' | 'bad' | 'outline'; className?: string }) {
  const t = {
    neutral: 'bg-side text-mute border-transparent',
    accent: 'bg-accent-soft text-accent border-transparent',
    good: 'bg-good/10 text-good border-transparent',
    warn: 'bg-warn/10 text-warn border-transparent',
    bad: 'bg-bad/10 text-bad border-transparent',
    outline: 'border-line text-mute',
  }[tone];
  return <span className={clsx('inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded border px-2 text-[11.5px] font-medium', t, className)}>{children}</span>;
}

export function Progress({ value, className, tone = 'accent', label }: { value: number; className?: string; tone?: 'accent' | 'ink' | 'warn' | 'bad'; label?: string }) {
  const c = { accent: 'bg-accent', ink: 'bg-ink', warn: 'bg-warn', bad: 'bg-bad' }[tone];
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-side', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      <div className={clsx('h-full rounded-full transition-[width] duration-500', c)} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-3 text-mute">{icon}</div>}
      <h3 className="display text-[20px]">{title}</h3>
      {children && <div className="mt-1.5 max-w-md text-[14px] text-mute">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] text-mute" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-card px-1 font-mono text-[11px] text-mute">{children}</kbd>;
}

/* ---------- Segmented control ---------- */
export function Segmented<T extends string | number>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; disabled?: boolean }[]; label?: string; size?: 'sm' | 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md border border-line bg-side p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={clsx(
            'whitespace-nowrap rounded-[5px] font-medium transition-colors disabled:opacity-40',
            size === 'sm' ? 'h-7 px-2.5 text-[12.5px]' : 'h-8 px-3 text-[13px]',
            value === o.value ? 'bg-card text-ink shadow-[0_0_0_1px_rgb(var(--line))]' : 'text-mute hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Form field ---------- */
export function Field({ label, error, hint, children, className }: { label: ReactNode; error?: string; hint?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {children(id)}
      {error ? <p className="mt-1 text-[12.5px] text-bad" role="alert">{error}</p> : hint ? <p className="mt-1 text-[12.5px] text-mute">{hint}</p> : null}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select, button:not([aria-label="Close"])');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey, true); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/30 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
        className={clsx('flex max-h-[92vh] w-full animate-fade-in flex-col rounded-t-xl border border-line bg-card shadow-pop sm:rounded-xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="display text-[21px]">{title}</h2>
          <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label={t('Close')}><X className="h-4 w-4" /></Button>
        </div>
        <div className="overflow-y-auto px-5 py-4 scroll-thin">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Confirm dialog (promise based) ---------- */
interface ConfirmReq { title: string; body?: string; confirm: string; danger?: boolean; resolve: (ok: boolean) => void }
const useConfirmStore = create<{ req: ConfirmReq | null; set: (r: ConfirmReq | null) => void }>((set) => ({ req: null, set: (req) => set({ req }) }));
export function confirmDialog(o: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useConfirmStore.getState().set({ ...o, resolve }));
}
export function ConfirmHost() {
  const { req, set } = useConfirmStore();
  const t = useT();
  const close = (ok: boolean) => { req?.resolve(ok); set(null); };
  return (
    <Modal open={!!req} onClose={() => close(false)} title={req?.title || ''}
      footer={<><Button onClick={() => close(false)}>{t('Cancel')}</Button><Button data-autofocus variant={req?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{req?.confirm}</Button></>}>
      {req?.body && <p className="text-[14px] text-mute">{req.body}</p>}
    </Modal>
  );
}

/* ---------- Toasts ---------- */
interface Toast { id: number; text: string; tone?: 'neutral' | 'error' }
const useToasts = create<{ list: Toast[]; push: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void }>((set) => ({
  list: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ list: [...s.list.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), 3600);
  },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
}));
export const toast = (text: string, tone: Toast['tone'] = 'neutral') => useToasts.getState().push({ text, tone });
export function ToastHost() {
  const { list, drop } = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex flex-col items-center gap-2 px-4" aria-live="polite" role="status">
      {list.map((t) => (
        <div key={t.id} className={clsx('pointer-events-auto flex max-w-md animate-fade-in items-center gap-3 rounded-md px-4 py-2.5 text-[13.5px] shadow-pop', t.tone === 'error' ? 'bg-bad text-white' : 'bg-ink text-on-ink')}>
          <span>{t.text}</span>
          <button onClick={() => drop(t.id)} className="opacity-70 hover:opacity-100" aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
    </div>
  );
}

/* ---------- Stat ---------- */
export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        {icon && <span className="text-mute">{icon}</span>}
      </div>
      <div className="num mt-2 font-serif text-[30px] leading-none tracking-tight">{value}</div>
      {sub && <div className="mt-1.5 text-[12.5px] text-mute">{sub}</div>}
    </Card>
  );
}
