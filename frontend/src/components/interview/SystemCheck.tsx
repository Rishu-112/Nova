import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Camera, CheckCircle2, Cpu, Globe, Headphones, Loader2, Mic, Server, ShieldCheck, Sun, Users, Volume2, Waves, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { VoiceWave } from '@/components/nova/VoiceWave'
import { Button } from '@/components/ui/button'
import { Badge, Card, Checkbox } from '@/components/ui/primitives'
import { api } from '@/lib/api'
import { MicMonitor, stopStream, tone } from '@/lib/audio'
import { sttSupported, ttsSupported } from '@/lib/speech'
import type { Interaction } from '@/lib/types'
import { cn } from '@/lib/utils'
import { analyzeFrame, loadFaceDetector } from '@/lib/vision'
import { useSession } from '@/store/session'

type Status = 'pending' | 'running' | 'pass' | 'warn' | 'fail' | 'skip'
interface Check { id: string; label: string; icon: ReactNode; status: Status; detail?: string }

const ICON = 'size-4'

export function ConsentCard({ interaction, onAccept }: { interaction: Interaction; onAccept: () => void }) {
  const [ok, setOk] = useState(false)
  return (
    <Card className="mx-auto max-w-2xl p-6 md:p-8">
      <div className="mb-4 grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"><ShieldCheck className="size-5" /></div>
      <h2 className="text-xl font-semibold">Before we turn anything on</h2>
      <p className="mt-2 text-sm text-fg-2">InterviewX needs your permission to use your {interaction === 'camera' ? 'camera and microphone' : 'microphone'}. Here is exactly what happens:</p>
      <ul className="mt-5 space-y-3 text-sm">
        {[
          interaction === 'camera' && 'Your camera checks face visibility, framing and lighting entirely on this device. Frames are never recorded, stored or uploaded.',
          'Your microphone level and background noise are analysed locally to help you sound clear. Audio is not recorded by InterviewX.',
          'Speech-to-text uses your browser’s built-in recognition. In some browsers (e.g. Chrome) this is processed by the browser vendor.',
          'Environment warnings never affect your score, and no facial recognition or emotion analysis is performed.',
          'Camera and microphone are released as soon as the interview ends. You can turn either off at any time.',
        ].filter(Boolean).map((t) => <li key={t as string} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /><span className="text-fg-2">{t}</span></li>)}
      </ul>
      <div className="mt-6 rounded-xl border border-line bg-card-2 p-4"><Checkbox checked={ok} onCheckedChange={setOk} id="consent" label="I understand and allow InterviewX to use these devices for this session." /></div>
      <div className="mt-5 flex justify-end"><Button onClick={onAccept} disabled={!ok}>Allow & run system check</Button></div>
    </Card>
  )
}

export function SystemCheck({ interaction, onReady, onSwitchMode }: { interaction: Interaction; onReady: () => void; onSwitchMode: (m: Interaction) => void }) {
  const wantCam = interaction === 'camera'
  const wantMic = interaction !== 'text'
  const video = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const micRef = useRef<MicMonitor | null>(null)
  const level = useRef(0)
  const [checks, setChecks] = useState<Check[]>([])
  const [speakerHeard, setSpeakerHeard] = useState<boolean | null>(null)
  const [heardVoice, setHeardVoice] = useState(false)
  const [running, setRunning] = useState(false)
  const setSession = useSession((s) => s.set)

  const upd = useCallback((id: string, p: Partial<Check>) => setChecks((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c))), [])

  const run = useCallback(async () => {
    setRunning(true)
    setSpeakerHeard(null)
    const list: Check[] = [
      { id: 'internet', label: 'Internet connection', icon: <Globe className={ICON} />, status: 'pending' },
      { id: 'backend', label: 'InterviewX server', icon: <Server className={ICON} />, status: 'pending' },
      { id: 'ai', label: 'AI service', icon: <Cpu className={ICON} />, status: 'pending' },
      ...(wantMic ? [
        { id: 'mic', label: 'Microphone access', icon: <Mic className={ICON} />, status: 'pending' as Status },
        { id: 'noise', label: 'Background noise', icon: <Waves className={ICON} />, status: 'pending' as Status },
        { id: 'stt', label: 'Speech recognition', icon: <Mic className={ICON} />, status: 'pending' as Status },
      ] : []),
      { id: 'speaker', label: 'Speaker / headphones', icon: <Headphones className={ICON} />, status: 'pending' },
      ...(wantCam ? [
        { id: 'camera', label: 'Camera access', icon: <Camera className={ICON} />, status: 'pending' as Status },
        { id: 'face', label: 'Face visible', icon: <Users className={ICON} />, status: 'pending' as Status },
        { id: 'lighting', label: 'Lighting', icon: <Sun className={ICON} />, status: 'pending' as Status },
      ] : []),
    ]
    setChecks(list)

    // Connectivity
    upd('internet', { status: 'running' })
    const t0 = performance.now()
    let backendOk = false
    try {
      upd('backend', { status: 'running', detail: 'Waking the server (free tier can take up to a minute)…' })
      await api.health()
      backendOk = true
      const ms = Math.round(performance.now() - t0)
      upd('internet', { status: navigator.onLine ? 'pass' : 'warn', detail: navigator.onLine ? 'Online' : 'Browser reports offline' })
      upd('backend', { status: 'pass', detail: `Reachable (${ms} ms)` })
    } catch {
      try { await api.status(); backendOk = true; upd('backend', { status: 'pass', detail: 'Reachable' }) }
      catch { upd('backend', { status: 'warn', detail: 'Unreachable. Interview will run in offline demo mode.' }) }
      upd('internet', { status: navigator.onLine ? 'pass' : 'fail', detail: navigator.onLine ? 'Online' : 'No connection' })
    }
    upd('ai', { status: 'running' })
    if (backendOk) {
      try {
        const st = await api.status()
        setSession({ demo: st.demo, provider: st.provider })
        if (st.demo) upd('ai', { status: 'warn', detail: 'No AI key configured: demo mode (rule-based scoring, clearly labelled).' })
        else {
          const ai = await api.aiCheck().catch(() => null)
          upd('ai', ai?.ok ? { status: 'pass', detail: `${st.provider} connected · ${st.usage.remaining} AI requests left today` } : { status: 'warn', detail: 'AI provider not responding: demo fallback will be used if needed.' })
        }
      } catch { upd('ai', { status: 'warn', detail: 'Could not verify. Demo fallback available.' }); setSession({ demo: true }) }
    } else { upd('ai', { status: 'warn', detail: 'Offline demo mode' }); setSession({ demo: true, provider: 'demo' }) }

    // Devices
    if (wantMic || wantCam) {
      if (wantMic) upd('mic', { status: 'running' })
      if (wantCam) upd('camera', { status: 'running' })
      try {
        stopStream(streamRef.current)
        const s = await navigator.mediaDevices.getUserMedia({
          audio: wantMic ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
          video: wantCam ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
        })
        streamRef.current = s
        if (wantCam && video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined) }
        if (wantMic) {
          micRef.current?.close()
          const m = new MicMonitor(s)
          micRef.current = m
          const label = s.getAudioTracks()[0]?.label
          upd('mic', { status: 'pass', detail: label ? label.slice(0, 48) : 'Connected' })
          upd('noise', { status: 'running', detail: 'Stay quiet for a moment…' })
          const floor = await m.calibrate(1800)
          setSession({ envBaseline: { noiseFloorDb: floor } })
          upd('noise', floor > -38 ? { status: 'warn', detail: 'Background noise is high. A quieter spot or headphones will help recognition.' } : { status: 'pass', detail: floor > -50 ? 'Acceptable' : 'Quiet' })
        }
        if (wantCam) {
          const label = s.getVideoTracks()[0]?.label
          upd('camera', { status: 'pass', detail: label ? label.slice(0, 48) : 'Connected' })
          upd('face', { status: 'running', detail: 'Loading on-device face detector…' })
          upd('lighting', { status: 'running' })
          const det = await loadFaceDetector()
          const samples: { faces: number; lum: number }[] = []
          for (let i = 0; i < 12; i++) {
            await new Promise((r) => setTimeout(r, 150))
            if (video.current) { const a = await analyzeFrame(video.current, det, performance.now()); samples.push({ faces: a.faces, lum: a.luminance }) }
          }
          const lum = samples.reduce((a, s2) => a + s2.lum, 0) / Math.max(1, samples.length)
          upd('lighting', lum < 55 ? { status: 'warn', detail: 'Too dark: add light in front of you.' } : lum > 218 ? { status: 'warn', detail: 'Overexposed: reduce bright light.' } : { status: 'pass', detail: 'Good' })
          if (!det) upd('face', { status: 'warn', detail: 'Face detector unavailable on this device. Camera checks will be limited.' })
          else {
            const faces = samples.map((s2) => s2.faces).sort()[Math.floor(samples.length / 2)] ?? 0
            upd('face', faces === 1 ? { status: 'pass', detail: 'One face, centred' } : faces > 1 ? { status: 'warn', detail: 'Multiple faces detected.' } : { status: 'warn', detail: 'No face detected. Centre yourself in the frame.' })
          }
        }
      } catch (e) {
        const name = (e as DOMException).name
        const msg = name === 'NotAllowedError' ? 'Permission denied. Allow access in your browser’s site settings.' : name === 'NotFoundError' ? 'No device found.' : name === 'NotReadableError' ? 'Device is in use by another application.' : 'Could not start the device.'
        if (wantMic) { upd('mic', { status: 'fail', detail: msg }); upd('noise', { status: 'skip' }) }
        if (wantCam) { upd('camera', { status: 'fail', detail: msg }); upd('face', { status: 'skip' }); upd('lighting', { status: 'skip' }) }
      }
      if (wantMic) upd('stt', sttSupported() ? { status: 'pass', detail: 'Supported in this browser' } : { status: 'fail', detail: 'Not supported here. Use Chrome or Edge, or switch to text mode.' })
    }
    upd('speaker', { status: ttsSupported() ? 'running' : 'warn', detail: ttsSupported() ? 'Play the test sound and confirm.' : 'Speech synthesis unsupported: NOVA’s questions will appear as text.' })
    setRunning(false)
  }, [wantCam, wantMic, upd, setSession])

  useEffect(() => {
    void run()
    return () => { micRef.current?.close(); micRef.current = null; stopStream(streamRef.current); streamRef.current = null }
  }, [run])

  // Mic level meter + voice heard detection
  useEffect(() => {
    let raf = 0
    const tick = () => { const m = micRef.current; if (m) { level.current = m.level; if (m.voiceActive) setHeardVoice(true) } raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const testSpeaker = () => {
    tone(523, 180, 0.08); setTimeout(() => tone(659, 180, 0.08), 200); setTimeout(() => tone(784, 260, 0.08), 400)
    if (ttsSupported()) { const u = new SpeechSynthesisUtterance('This is NOVA. Can you hear me clearly?'); u.rate = 1; setTimeout(() => speechSynthesis.speak(u), 750) }
  }
  const confirmSpeaker = (heard: boolean) => { setSpeakerHeard(heard); upd('speaker', heard ? { status: 'pass', detail: 'Confirmed' } : { status: 'warn', detail: 'Check volume or output device. Captions will be shown either way.' }) }

  const get = (id: string) => checks.find((c) => c.id === id)
  const blocking = (wantMic && get('mic')?.status === 'fail') || (wantCam && get('camera')?.status === 'fail') || (wantMic && get('stt')?.status === 'fail')
  const allDone = !running && checks.length > 0 && checks.every((c) => c.status !== 'running' && c.status !== 'pending' || c.id === 'speaker')
  const finish = () => {
    micRef.current?.close(); micRef.current = null
    stopStream(streamRef.current); streamRef.current = null
    setSession({ checked: true })
    onReady()
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <Card className="overflow-hidden p-0">
        {wantCam ? (
          <div className="relative aspect-video bg-black">
            <video ref={video} muted playsInline className="size-full -scale-x-100 object-cover" aria-label="Your camera preview" />
            <div className="pointer-events-none absolute inset-[12%_28%] rounded-[40%] border-2 border-dashed border-white/25" />
            <Badge className="absolute left-3 top-3 border-white/10 bg-black/50 text-white"><span className="size-1.5 rounded-full bg-success" />Local preview, not recorded</Badge>
          </div>
        ) : (
          <div className="grid aspect-video place-items-center bg-bg-2 text-center text-sm text-fg-3">
            <div>{interaction === 'voice' ? <Mic className="mx-auto mb-2 size-8 text-primary" /> : <Volume2 className="mx-auto mb-2 size-8 text-primary" />}{interaction === 'voice' ? 'Voice-only interview: camera stays off.' : 'Text-only interview: no camera or microphone needed.'}</div>
          </div>
        )}
        <div className="space-y-4 p-5">
          {wantMic && (
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm"><span className="font-medium">Microphone level</span><span className={cn('text-xs', heardVoice ? 'text-success' : 'text-fg-3')}>{heardVoice ? 'We can hear you' : 'Say something to test'}</span></div>
              <VoiceWave levelRef={level} active color="var(--cyan)" bars={40} className="h-9" />
            </div>
          )}
          <div className="rounded-xl border border-line bg-card-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm"><div className="font-medium">Speaker test</div><div className="text-xs text-fg-3">Play a short sound and NOVA’s voice.</div></div>
              <Button size="sm" variant="secondary" onClick={testSpeaker}><Volume2 />Play test</Button>
            </div>
            {speakerHeard === null && <div className="mt-3 flex gap-2"><Button size="sm" variant="outline" onClick={() => confirmSpeaker(true)}>I heard it</Button><Button size="sm" variant="ghost" onClick={() => confirmSpeaker(false)}>I didn’t hear anything</Button></div>}
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        <Card className="p-2">
          <ul className="divide-y divide-line" aria-live="polite">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-3 py-3">
                <span className="mt-0.5 text-fg-3">{c.icon}</span>
                <div className="min-w-0 flex-1"><div className="text-sm font-medium">{c.label}</div>{c.detail && <div className="mt-0.5 text-xs text-fg-2">{c.detail}</div>}</div>
                <StatusIcon s={c.status} />
              </li>
            ))}
          </ul>
        </Card>
        <AnimatePresence>
          {blocking && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
              <div className="flex items-center gap-2 font-medium text-warning"><AlertTriangle className="size-4" />A required device isn’t available</div>
              <p className="mt-1 text-fg-2">Fix the issue and re-run, or continue in a different mode.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {wantCam && get('mic')?.status !== 'fail' && <Button size="sm" variant="secondary" onClick={() => onSwitchMode('voice')}>Switch to voice-only</Button>}
                <Button size="sm" variant="secondary" onClick={() => onSwitchMode('text')}>Switch to text-only</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-auto flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => void run()} disabled={running}>Run checks again</Button>
          <Button variant="gradient" onClick={finish} disabled={!allDone || blocking} loading={running}>Continue to briefing</Button>
        </div>
      </div>
    </div>
  )
}

function StatusIcon({ s }: { s: Status }) {
  if (s === 'running') return <Loader2 className="size-4 animate-spin text-primary" />
  if (s === 'pass') return <CheckCircle2 className="size-4 text-success" />
  if (s === 'warn') return <AlertTriangle className="size-4 text-warning" />
  if (s === 'fail') return <XCircle className="size-4 text-danger" />
  if (s === 'skip') return <span className="text-xs text-fg-3">—</span>
  return <span className="size-4 rounded-full border border-line" />
}
