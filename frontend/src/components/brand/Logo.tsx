import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * InterviewX mark: one solid diagonal (the decision) crossed by an equaliser of
 * voice bars (the conversation). Original geometry.
 */
export function LogoMark({ className, animated = false, tile = true }: { className?: string; animated?: boolean; tile?: boolean }) {
  const id = useId().replace(/:/g, '')
  const bars = [
    { x1: 20.03, y1: 10.27, x2: 21.73, y2: 11.97, d: '0s' },
    { x1: 16.21, y1: 12.11, x2: 19.89, y2: 15.79, d: '.15s' },
    { x1: 12.11, y1: 16.21, x2: 15.79, y2: 19.89, d: '.3s' },
    { x1: 10.27, y1: 20.03, x2: 11.97, y2: 21.73, d: '.45s' },
  ]
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} role="img" aria-label="InterviewX">
      <defs>
        <linearGradient id={`g${id}`} x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <radialGradient id={`r${id}`} cx="16" cy="16" r="16" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1B2236" />
          <stop offset="1" stopColor="#0C101B" />
        </radialGradient>
      </defs>
      {tile && <rect width="32" height="32" rx="9" fill={`url(#r${id})`} />}
      {tile && <rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="rgba(167,139,250,.28)" />}
      <path d="M9.2 9.2 22.8 22.8" stroke={`url(#g${id})`} strokeWidth="3.4" strokeLinecap="round" />
      {bars.map((b, i) => (
        <line key={i} x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2} stroke={`url(#g${id})`} strokeWidth="2.4" strokeLinecap="round"
          style={animated ? { transformOrigin: `${(b.x1 + b.x2) / 2}px ${(b.y1 + b.y2) / 2}px`, animation: `ix-bar 1.1s ${b.d} ease-in-out infinite` } : undefined} />
      ))}
      <style>{`@keyframes ix-bar{0%,100%{transform:scale(1)}50%{transform:scale(1.55)}}@media (prefers-reduced-motion:reduce){line{animation:none!important}}`}</style>
    </svg>
  )
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="size-8" />
      {!compact && (
        <span className="font-display text-[17px] font-semibold tracking-tight">
          Interview<span className="bg-[linear-gradient(120deg,#A78BFA,#22D3EE)] bg-clip-text text-transparent">X</span>
        </span>
      )}
    </span>
  )
}

export function FullScreenLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-bg" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <LogoMark animated className="size-14" />
        <span className="text-sm text-fg-3">{label}…</span>
      </div>
    </div>
  )
}
