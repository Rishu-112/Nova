/**
 * Microphone analysis with the Web Audio API: input level, background-noise calibration and
 * voice-activity detection. Audio is analysed locally and never recorded or uploaded.
 */
export class MicMonitor {
  private ctx: AudioContext
  private analyser: AnalyserNode
  private src: MediaStreamAudioSourceNode
  private buf: Float32Array<ArrayBuffer>
  noiseFloorDb = -60
  private lastVoiceAt = 0
  private raf = 0
  level = 0 // smoothed 0..1 for visuals
  db = -100

  constructor(stream: MediaStream) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    this.ctx = new AC()
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.analyser.smoothingTimeConstant = 0.6
    this.src = this.ctx.createMediaStreamSource(stream)
    this.src.connect(this.analyser)
    this.buf = new Float32Array(this.analyser.fftSize)
    const loop = () => { this.sample(); this.raf = requestAnimationFrame(loop) }
    this.raf = requestAnimationFrame(loop)
  }

  async resume() { if (this.ctx.state === 'suspended') await this.ctx.resume() }

  private sample() {
    this.analyser.getFloatTimeDomainData(this.buf)
    let sum = 0
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i]
    const rms = Math.sqrt(sum / this.buf.length)
    this.db = 20 * Math.log10(rms + 1e-8)
    // Map roughly -65dB..-15dB to 0..1
    const target = Math.max(0, Math.min(1, (this.db + 65) / 50))
    this.level += (target - this.level) * 0.3
    if (this.db > this.noiseFloorDb + 12) this.lastVoiceAt = performance.now()
  }

  /** Average ambient level over `ms` (the candidate should stay quiet). */
  async calibrate(ms = 1500): Promise<number> {
    await this.resume()
    const samples: number[] = []
    const start = performance.now()
    await new Promise<void>((res) => {
      const tick = () => { samples.push(this.db); if (performance.now() - start < ms) setTimeout(tick, 50); else res() }
      tick()
    })
    const sorted = samples.filter(Number.isFinite).sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)] ?? -60
    this.noiseFloorDb = Math.max(-80, Math.min(-25, median))
    return this.noiseFloorDb
  }

  /** True when the input is clearly above the calibrated noise floor. */
  get voiceActive() { return this.db > this.noiseFloorDb + 12 }
  /** Milliseconds since voice was last detected. */
  get silenceMs() { return this.lastVoiceAt ? performance.now() - this.lastVoiceAt : Infinity }
  markVoice() { this.lastVoiceAt = performance.now() }

  close() {
    cancelAnimationFrame(this.raf)
    try { this.src.disconnect() } catch { /* noop */ }
    void this.ctx.close().catch(() => undefined)
  }
}

/** Short, quiet UI tones (warnings, countdown). */
let toneCtx: AudioContext | null = null
export function tone(freq = 660, ms = 120, volume = 0.05) {
  try {
    toneCtx ??= new AudioContext()
    const o = toneCtx.createOscillator()
    const g = toneCtx.createGain()
    o.type = 'sine'
    o.frequency.value = freq
    g.gain.setValueAtTime(volume, toneCtx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, toneCtx.currentTime + ms / 1000)
    o.connect(g).connect(toneCtx.destination)
    o.start()
    o.stop(toneCtx.currentTime + ms / 1000 + 0.02)
  } catch { /* audio unavailable */ }
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop())
}
