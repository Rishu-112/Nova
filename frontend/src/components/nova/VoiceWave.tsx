import { useEffect, useRef, type MutableRefObject } from 'react'
import { cn, prefersReducedMotion } from '@/lib/utils'

/** Reactive waveform bars driven by a level ref (0..1). Canvas-based; no React re-renders. */
export function VoiceWave({ levelRef, active, color = 'var(--primary)', bars = 32, className }: { levelRef: MutableRefObject<number>; active: boolean; color?: string; bars?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    let raf = 0
    const heights = new Array(bars).fill(0.08)
    const resolved = getComputedStyle(c).color
    const draw = (t: number) => {
      const dpr = Math.min(window.devicePixelRatio, 2)
      const w = c.clientWidth, h = c.clientHeight
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const level = active ? levelRef.current : 0
      const gap = 3, bw = (w - gap * (bars - 1)) / bars
      for (let i = 0; i < bars; i++) {
        const center = 1 - Math.abs(i - bars / 2) / (bars / 2)
        const wobble = prefersReducedMotion() ? 0.5 : 0.5 + 0.5 * Math.sin(t / 180 + i * 0.7)
        const target = 0.08 + level * (0.35 + 0.65 * center) * (0.55 + 0.45 * wobble)
        heights[i] += (target - heights[i]) * 0.25
        const bh = Math.max(3, heights[i] * h)
        ctx.fillStyle = resolved
        ctx.globalAlpha = 0.35 + 0.65 * center
        const x = i * (bw + gap), y = (h - bh) / 2
        ctx.beginPath()
        ctx.roundRect(x, y, bw, bh, bw / 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [levelRef, active, bars])
  return <canvas ref={canvas} className={cn('h-10 w-full', className)} style={{ color }} aria-hidden />
}
