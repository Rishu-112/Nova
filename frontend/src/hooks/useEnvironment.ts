import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { tone, type MicMonitor } from '@/lib/audio'
import { analyzeFrame, issuesFromFrame, loadFaceDetector, type EnvIssue, type FrameAnalysis } from '@/lib/vision'

// How long a condition must persist before we surface it (avoids flicker from momentary detection errors).
const PERSIST: Record<EnvIssue, number> = {
  no_face: 2500, multiple_faces: 1500, partial_face: 3000, too_close: 3500, too_far: 4000,
  too_dark: 4000, too_bright: 4000, noise: 6000, camera_lost: 300, mic_lost: 300,
}
const RESOLVE_MS = 1200
const COOLDOWN_MS = 15000
const DISMISS_COOLDOWN_MS = 45000

interface Opts {
  video: RefObject<HTMLVideoElement | null>
  stream: MediaStream | null
  mic: MicMonitor | null
  cameraEnabled: boolean
  enabled: boolean
  sounds?: boolean
}

export function useEnvironment({ video, stream, mic, cameraEnabled, enabled, sounds = true }: Opts) {
  const [active, setActive] = useState<EnvIssue[]>([])
  const [frame, setFrame] = useState<FrameAnalysis>({ faces: 0, luminance: -1, detector: 'loading' })
  const counts = useRef<Record<string, number>>({})
  const since = useRef<Partial<Record<EnvIssue, number>>>({})
  const clearSince = useRef<Partial<Record<EnvIssue, number>>>({})
  const cooldown = useRef<Partial<Record<EnvIssue, number>>>({})
  const shown = useRef<Set<EnvIssue>>(new Set())
  const dbWindow = useRef<number[]>([])
  const lost = useRef<{ camera: boolean; mic: boolean }>({ camera: false, mic: false })

  // Device disconnect detection.
  useEffect(() => {
    if (!stream) return
    const handlers: [MediaStreamTrack, () => void][] = []
    stream.getTracks().forEach((t) => {
      const h = () => { lost.current[t.kind === 'video' ? 'camera' : 'mic'] = true }
      t.addEventListener('ended', h)
      handlers.push([t, h])
    })
    lost.current = { camera: false, mic: false }
    return () => handlers.forEach(([t, h]) => t.removeEventListener('ended', h))
  }, [stream])

  useEffect(() => {
    if (!enabled) { setActive([]); shown.current.clear(); return }
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    let detector: Awaited<ReturnType<typeof loadFaceDetector>> = null
    if (cameraEnabled) void loadFaceDetector().then((d) => { detector = d })

    const step = async () => {
      if (stopped) return
      const now = performance.now()
      const raw = new Set<EnvIssue>()
      if (cameraEnabled && video.current) {
        try {
          const a = await analyzeFrame(video.current, detector, now)
          if (detector === null && a.detector === 'unavailable') a.detector = 'loading'
          setFrame(a)
          issuesFromFrame(a).forEach((i) => raw.add(i))
        } catch { /* transient detector error: ignore this frame */ }
      }
      if (mic) {
        dbWindow.current.push(mic.db)
        if (dbWindow.current.length > 32) dbWindow.current.shift() // ~8s at 250ms
        const sorted = [...dbWindow.current].sort((x, y) => x - y)
        const p10 = sorted[Math.floor(sorted.length * 0.1)] ?? -90
        if (sorted.length >= 16 && p10 > Math.max(-40, mic.noiseFloorDb + 14)) raw.add('noise')
      }
      if (lost.current.camera && cameraEnabled) raw.add('camera_lost')
      if (lost.current.mic) raw.add('mic_lost')

      let changed = false
      const all = Object.keys(PERSIST) as EnvIssue[]
      for (const issue of all) {
        if (raw.has(issue)) {
          clearSince.current[issue] = undefined
          since.current[issue] ??= now
          const ready = now - (since.current[issue] ?? now) >= PERSIST[issue]
          const cooling = (cooldown.current[issue] ?? 0) > now
          if (ready && !cooling && !shown.current.has(issue)) {
            shown.current.add(issue)
            counts.current[issue] = (counts.current[issue] ?? 0) + 1
            if (sounds) tone(issue.endsWith('lost') ? 440 : 620, 140, 0.035)
            changed = true
          }
        } else {
          since.current[issue] = undefined
          if (shown.current.has(issue)) {
            clearSince.current[issue] ??= now
            if (now - (clearSince.current[issue] ?? now) >= RESOLVE_MS) {
              shown.current.delete(issue)
              cooldown.current[issue] = now + COOLDOWN_MS
              changed = true
            }
          }
        }
      }
      if (changed) setActive([...shown.current])
      timer = setTimeout(step, 250)
    }
    timer = setTimeout(step, 400)
    return () => { stopped = true; clearTimeout(timer) }
  }, [enabled, cameraEnabled, mic, video, sounds])

  const dismiss = useCallback((issue: EnvIssue) => {
    shown.current.delete(issue)
    cooldown.current[issue] = performance.now() + DISMISS_COOLDOWN_MS
    setActive([...shown.current])
  }, [])

  return { active, frame, counts: counts.current, dismiss }
}
