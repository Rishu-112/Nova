/**
 * Voice I/O built on the Web Speech API.
 *  - Speech synthesis (NOVA's voice) with sentence chunking (avoids Chrome's long-utterance cut-off).
 *  - Speech recognition (candidate answers) with auto-restart. Recognition is paused while NOVA speaks
 *    so NOVA never transcribes its own voice.
 * Browser speech recognition may send audio to the browser vendor's service (e.g. Google in Chrome);
 * this is disclosed in the privacy notice.
 */

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

type SR = {
  continuous: boolean; interimResults: boolean; lang: string; maxAlternatives: number
  start(): void; stop(): void; abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}
const SRCtor = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
export const sttSupported = () => typeof window !== 'undefined' && !!SRCtor()

let voicesCache: SpeechSynthesisVoice[] = []
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!ttsSupported()) return Promise.resolve([])
  return new Promise((resolve) => {
    const got = speechSynthesis.getVoices()
    if (got.length) { voicesCache = got; return resolve(got) }
    const t = setTimeout(() => resolve(speechSynthesis.getVoices()), 1500)
    speechSynthesis.onvoiceschanged = () => { clearTimeout(t); voicesCache = speechSynthesis.getVoices(); resolve(voicesCache) }
  })
}

export function pickVoice(lang: string, uri?: string) {
  const vs = voicesCache.length ? voicesCache : speechSynthesis.getVoices()
  if (uri) { const v = vs.find((x) => x.voiceURI === uri); if (v) return v }
  const pref = vs.filter((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
  const quality = (v: SpeechSynthesisVoice) => (/(natural|neural|online|google|premium|enhanced)/i.test(v.name) ? 2 : 0) + (/female|samantha|aria|jenny|zira|libby/i.test(v.name) ? 1 : 0)
  return pref.sort((a, b) => quality(b) - quality(a))[0] ?? vs[0]
}

function chunk(text: string) {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [text]
  const out: string[] = []
  for (const p of parts) {
    const s = p.trim()
    if (!s) continue
    if (out.length && (out[out.length - 1] + ' ' + s).length < 180) out[out.length - 1] += ' ' + s
    else out.push(s)
  }
  return out
}

export interface SpeakOptions {
  voiceURI?: string; rate?: number; lang?: string
  onStart?: () => void; onEnd?: () => void; onWord?: (charIndex: number, chunkOffset: number) => void
}

let speakToken = 0
/** Speak text; resolves when finished or cancelled. levelRef receives a smooth speaking envelope for visuals. */
export function speak(text: string, opts: SpeakOptions = {}, levelRef?: { current: number }): Promise<void> {
  if (!ttsSupported() || !text.trim()) { opts.onStart?.(); opts.onEnd?.(); return Promise.resolve() }
  const token = ++speakToken
  speechSynthesis.cancel()
  const chunks = chunk(text)
  let offset = 0
  let envTimer: ReturnType<typeof setInterval> | null = null
  const startEnvelope = () => {
    if (!levelRef || envTimer) return
    let phase = 0
    envTimer = setInterval(() => { phase += 0.35; levelRef.current = 0.35 + 0.3 * Math.abs(Math.sin(phase)) + Math.random() * 0.25 }, 70)
  }
  const stopEnvelope = () => { if (envTimer) clearInterval(envTimer); envTimer = null; if (levelRef) levelRef.current = 0 }
  return new Promise((resolve) => {
    let started = false
    const next = (i: number) => {
      if (token !== speakToken) { stopEnvelope(); return resolve() }
      if (i >= chunks.length) { stopEnvelope(); opts.onEnd?.(); return resolve() }
      const u = new SpeechSynthesisUtterance(chunks[i])
      const v = pickVoice(opts.lang ?? 'en-US', opts.voiceURI)
      if (v) u.voice = v
      u.lang = v?.lang ?? opts.lang ?? 'en-US'
      u.rate = opts.rate ?? 1
      u.pitch = 1
      const base = offset
      u.onstart = () => { if (!started) { started = true; opts.onStart?.() } startEnvelope() }
      u.onboundary = (e) => opts.onWord?.(base + e.charIndex, base)
      u.onend = () => { offset += chunks[i].length + 1; next(i + 1) }
      u.onerror = () => { offset += chunks[i].length + 1; next(i + 1) }
      speechSynthesis.speak(u)
    }
    next(0)
  })
}

export function cancelSpeech() {
  speakToken++
  if (ttsSupported()) speechSynthesis.cancel()
}

export const isSpeaking = () => ttsSupported() && speechSynthesis.speaking

/* ------------------------------------------------------------------ recognition */
export interface RecognizerHandlers {
  onInterim?: (text: string) => void
  onFinal?: (text: string) => void
  onError?: (err: string) => void
  onState?: (listening: boolean) => void
}

export class Recognizer {
  private rec: SR | null = null
  private wanted = false
  private paused = false
  private restartTimer: ReturnType<typeof setTimeout> | null = null
  constructor(private lang: string, private h: RecognizerHandlers) {}

  start() {
    const C = SRCtor()
    if (!C) { this.h.onError?.('unsupported'); return }
    this.wanted = true
    this.paused = false
    this.spawn(C)
  }

  private spawn(C: new () => SR) {
    if (this.rec) return
    const r = new C()
    r.continuous = true
    r.interimResults = true
    r.lang = this.lang
    r.maxAlternatives = 1
    r.onstart = () => this.h.onState?.(true)
    r.onresult = (e) => {
      if (this.paused) return
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) this.h.onFinal?.(res[0].transcript.trim())
        else interim += res[0].transcript
      }
      this.h.onInterim?.(interim.trim())
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      this.h.onError?.(e.error)
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') this.wanted = false
    }
    r.onend = () => {
      this.rec = null
      this.h.onState?.(false)
      if (this.wanted && !this.paused) this.restartTimer = setTimeout(() => this.spawn(C), 250)
    }
    this.rec = r
    try { r.start() } catch { this.rec = null }
  }

  /** Pause while NOVA speaks (prevents self-transcription). */
  pause() {
    this.paused = true
    if (this.restartTimer) clearTimeout(this.restartTimer)
    try { this.rec?.abort() } catch { /* noop */ }
    this.rec = null
  }

  resume() {
    if (!this.wanted) return
    this.paused = false
    const C = SRCtor()
    if (C) this.spawn(C)
  }

  stop() {
    this.wanted = false
    this.paused = false
    if (this.restartTimer) clearTimeout(this.restartTimer)
    try { this.rec?.stop() } catch { /* noop */ }
    this.rec = null
  }
}
