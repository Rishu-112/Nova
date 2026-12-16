import * as CheckboxPr from '@radix-ui/react-checkbox'
import * as ProgressPr from '@radix-ui/react-progress'
import * as SliderPr from '@radix-ui/react-slider'
import * as SwitchPr from '@radix-ui/react-switch'
import * as TabsPr from '@radix-ui/react-tabs'
import * as TooltipPr from '@radix-ui/react-tooltip'
import { animate, useInView } from 'framer-motion'
import { Check } from 'lucide-react'
import { forwardRef, useEffect, useRef, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { cn, prefersReducedMotion } from '@/lib/utils'

/* ---------------- Card ---------------- */
export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { interactive?: boolean }>(
  ({ className, interactive, ...p }, ref) => (
    <div ref={ref} className={cn('card-surface rounded-2xl', interactive && 'transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong', className)} {...p} />
  ),
)
Card.displayName = 'Card'

export function CardHeader({ title, subtitle, action, icon, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 pt-5', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary [&_svg]:size-4">{icon}</div>}
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-fg-2">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

/* ---------------- Inputs ---------------- */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-10 w-full rounded-xl border border-line bg-card-2 px-3.5 text-sm text-fg placeholder:text-fg-3 transition focus:border-primary/60 focus:outline-none focus:ring-4 focus:ring-primary/15 disabled:opacity-60', className)} {...p} />
))
Input.displayName = 'Input'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn('w-full rounded-xl border border-line bg-card-2 px-3.5 py-3 text-sm leading-relaxed text-fg placeholder:text-fg-3 transition focus:border-primary/60 focus:outline-none focus:ring-4 focus:ring-primary/15', className)} {...p} />
))
Textarea.displayName = 'Textarea'

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-fg-2">
      <span>{children}</span>
      {hint && <span className="text-xs font-normal text-fg-3">{hint}</span>}
    </label>
  )
}

export function NativeSelect({ value, onChange, options, className, id, ariaLabel }: { value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; className?: string; id?: string; ariaLabel?: string }) {
  return (
    <select id={id} aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)}
      className={cn('h-10 w-full appearance-none rounded-xl border border-line bg-card-2 bg-[length:16px] bg-[right_12px_center] bg-no-repeat px-3.5 pr-9 text-sm text-fg focus:border-primary/60 focus:outline-none focus:ring-4 focus:ring-primary/15', className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2394A3B8' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
      {options.map((o) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

/* ---------------- Badge ---------------- */
const tones = {
  default: 'bg-card-2 text-fg-2 border-line',
  primary: 'bg-primary-soft text-primary border-primary/20',
  cyan: 'bg-cyan/10 text-cyan border-cyan/20',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/10 text-warning border-warning/25',
  danger: 'bg-danger/10 text-danger border-danger/20',
}
export function Badge({ children, tone = 'default', className, dot }: { children: ReactNode; tone?: keyof typeof tones; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium [&_svg]:size-3', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

/* ---------------- Tooltip ---------------- */
export function Tip({ content, children, side = 'top' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <TooltipPr.Root delayDuration={250}>
      <TooltipPr.Trigger asChild>{children}</TooltipPr.Trigger>
      <TooltipPr.Portal>
        <TooltipPr.Content side={side} sideOffset={8} className="z-[100] rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-fg shadow-card animate-in fade-in">
          {content}
        </TooltipPr.Content>
      </TooltipPr.Portal>
    </TooltipPr.Root>
  )
}
export const TooltipProvider = TooltipPr.Provider

/* ---------------- Switch / Slider / Checkbox ---------------- */
export function Switch({ checked, onCheckedChange, id, label }: { checked: boolean; onCheckedChange: (v: boolean) => void; id?: string; label?: string }) {
  return (
    <SwitchPr.Root id={id} aria-label={label} checked={checked} onCheckedChange={onCheckedChange}
      className="relative h-6 w-11 shrink-0 rounded-full border border-line bg-card-2 transition data-[state=checked]:border-primary data-[state=checked]:bg-primary">
      <SwitchPr.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[20px]" />
    </SwitchPr.Root>
  )
}

export function Slider({ value, onValueChange, min, max, step = 1, label }: { value: number; onValueChange: (v: number) => void; min: number; max: number; step?: number; label: string }) {
  return (
    <SliderPr.Root value={[value]} onValueChange={(v) => onValueChange(v[0])} min={min} max={max} step={step} className="relative flex h-5 w-full touch-none items-center" aria-label={label}>
      <SliderPr.Track className="relative h-1.5 grow rounded-full bg-card-2 border border-line"><SliderPr.Range className="absolute h-full rounded-full bg-primary" /></SliderPr.Track>
      <SliderPr.Thumb className="block size-4 rounded-full border-2 border-primary bg-white shadow focus:outline-none focus:ring-4 focus:ring-primary/25" aria-label={label} />
    </SliderPr.Root>
  )
}

/** Slider with its label shown above it (Slider's own label is only the accessible name). */
export function LabeledSlider(props: Parameters<typeof Slider>[0]) {
  return (
    <div>
      <div className="mb-2.5 text-[13px] font-medium text-fg-2">{props.label}</div>
      <Slider {...props} />
    </div>
  )
}

export function Checkbox({ checked, onCheckedChange, id, label }: { checked: boolean; onCheckedChange: (v: boolean) => void; id?: string; label?: string }) {
  return (
    <CheckboxPr.Root id={id} aria-label={label} checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)}
      className="grid size-5 shrink-0 place-items-center rounded-md border border-line-strong bg-card-2 transition data-[state=checked]:border-primary data-[state=checked]:bg-primary">
      <CheckboxPr.Indicator><Check className="size-3.5 text-white" strokeWidth={3} /></CheckboxPr.Indicator>
    </CheckboxPr.Root>
  )
}

/* ---------------- Tabs ---------------- */
export const Tabs = TabsPr.Root
export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  return <TabsPr.List className={cn('inline-flex items-center gap-1 rounded-xl border border-line bg-card-2 p-1', className)}>{children}</TabsPr.List>
}
export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  return (
    <TabsPr.Trigger value={value} className="rounded-lg px-3 py-1.5 text-sm font-medium text-fg-2 transition hover:text-fg data-[state=active]:bg-card data-[state=active]:text-fg data-[state=active]:shadow-card">
      {children}
    </TabsPr.Trigger>
  )
}
export const TabsContent = TabsPr.Content

/* ---------------- Progress ---------------- */
export function Progress({ value, className, tone = 'primary' }: { value: number; className?: string; tone?: 'primary' | 'success' | 'warning' | 'danger' | 'cyan' }) {
  const color = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', cyan: 'bg-cyan' }[tone]
  return (
    <ProgressPr.Root value={value} className={cn('relative h-2 w-full overflow-hidden rounded-full bg-card-2', className)}>
      <ProgressPr.Indicator className={cn('h-full rounded-full transition-[width] duration-700 ease-out', color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </ProgressPr.Root>
  )
}

/* ---------------- Segmented ---------------- */
export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="radiogroup" className={cn('inline-flex rounded-xl border border-line bg-card-2 p-1', className)}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('rounded-lg px-3 py-1.5 text-sm font-medium transition', value === o.value ? 'bg-card text-fg shadow-card' : 'text-fg-2 hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- Skeleton / Empty ---------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden />
}

export function EmptyState({ icon, title, description, action, className }: { icon: ReactNode; title: string; description: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center', className)}>
      <div className="grid-fade pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative mb-4 grid size-12 place-items-center rounded-2xl border border-line bg-card text-primary shadow-card [&_svg]:size-5">{icon}</div>
      <h3 className="relative text-base font-semibold">{title}</h3>
      <p className="relative mt-1.5 max-w-sm text-sm text-fg-2">{description}</p>
      {action && <div className="relative mt-5">{action}</div>}
    </div>
  )
}

/* ---------------- Animated counter ---------------- */
export function Counter({ value, decimals = 0, suffix = '', className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  useEffect(() => {
    if (!ref.current) return
    if (!inView) return
    if (prefersReducedMotion()) { ref.current.textContent = value.toFixed(decimals) + suffix; return }
    const c = animate(0, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = v.toFixed(decimals) + suffix } })
    return () => c.stop()
  }, [value, inView, decimals, suffix])
  return <span ref={ref} className={cn('tabular-nums', className)}>{(0).toFixed(decimals)}{suffix}</span>
}

/* ---------------- Kbd ---------------- */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line bg-card-2 px-1.5 py-0.5 font-mono text-[11px] text-fg-2">{children}</kbd>
}
