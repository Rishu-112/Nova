/**
 * Local camera environment analysis.
 *  - Face presence/count/position with MediaPipe Face Detector (detection only: no recognition,
 *    no identity, no emotion inference).
 *  - Lighting from mean pixel luminance on a downscaled frame.
 * Frames never leave the device.
 */
import type { FaceDetector } from '@mediapipe/tasks-vision'

export interface FrameAnalysis {
  faces: number
  box?: { x: number; y: number; w: number; h: number } // normalised 0..1
  luminance: number // 0..255
  detector: 'ready' | 'loading' | 'unavailable'
}

let detectorPromise: Promise<FaceDetector | null> | null = null

export function loadFaceDetector(): Promise<FaceDetector | null> {
  detectorPromise ??= (async () => {
    try {
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const fileset = await FilesetResolver.forVisionTasks('/mediapipe')
      const make = (delegate: 'GPU' | 'CPU') => FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/models/blaze_face_short_range.tflite', delegate },
        runningMode: 'VIDEO', minDetectionConfidence: 0.55,
      })
      try { return await make('GPU') } catch { return await make('CPU') }
    } catch (e) {
      console.warn('Face detector unavailable', e)
      return null
    }
  })()
  return detectorPromise
}

const lumCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null

export function frameLuminance(video: HTMLVideoElement): number {
  if (!lumCanvas || video.readyState < 2) return -1
  lumCanvas.width = 64
  lumCanvas.height = 48
  const ctx = lumCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return -1
  ctx.drawImage(video, 0, 0, 64, 48)
  const d = ctx.getImageData(0, 0, 64, 48).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
  return sum / (d.length / 4)
}

export async function analyzeFrame(video: HTMLVideoElement, detector: FaceDetector | null, ts: number): Promise<FrameAnalysis> {
  const luminance = frameLuminance(video)
  if (!detector || video.readyState < 2 || !video.videoWidth) return { faces: 0, luminance, detector: detector ? 'loading' : 'unavailable' }
  const res = detector.detectForVideo(video, ts)
  const dets = res.detections ?? []
  const first = dets[0]?.boundingBox
  return {
    faces: dets.length,
    luminance,
    detector: 'ready',
    box: first ? { x: first.originX / video.videoWidth, y: first.originY / video.videoHeight, w: first.width / video.videoWidth, h: first.height / video.videoHeight } : undefined,
  }
}

export type EnvIssue = 'no_face' | 'multiple_faces' | 'partial_face' | 'too_close' | 'too_far' | 'too_dark' | 'too_bright' | 'noise' | 'camera_lost' | 'mic_lost'

export function issuesFromFrame(a: FrameAnalysis): EnvIssue[] {
  const out: EnvIssue[] = []
  if (a.luminance >= 0 && a.luminance < 55) out.push('too_dark')
  if (a.luminance > 218) out.push('too_bright')
  if (a.detector !== 'ready') return out
  if (a.faces === 0) { if (!out.includes('too_dark')) out.push('no_face'); return out }
  if (a.faces > 1) out.push('multiple_faces')
  const b = a.box
  if (b) {
    const m = 0.02
    if (b.x < m || b.y < m || b.x + b.w > 1 - m || b.y + b.h > 1 - m) out.push('partial_face')
    if (b.w > 0.62) out.push('too_close')
    else if (b.w < 0.14) out.push('too_far')
  }
  return out
}

export const ISSUE_COPY: Record<EnvIssue, { text: string; severity: 'warning' | 'danger' }> = {
  no_face: { text: 'Your face is outside the camera frame.', severity: 'warning' },
  multiple_faces: { text: 'Multiple faces detected.', severity: 'warning' },
  partial_face: { text: 'Your face is partly outside the frame. Try centring yourself.', severity: 'warning' },
  too_close: { text: 'You’re quite close to the camera. Try moving back slightly.', severity: 'warning' },
  too_far: { text: 'Please move slightly closer to the camera.', severity: 'warning' },
  too_dark: { text: 'Your environment appears too dark.', severity: 'warning' },
  too_bright: { text: 'The image looks overexposed. Reduce bright light behind or in front of you.', severity: 'warning' },
  noise: { text: 'Background noise is high.', severity: 'warning' },
  camera_lost: { text: 'Your camera appears to be disconnected.', severity: 'danger' },
  mic_lost: { text: 'Your microphone appears to be disconnected.', severity: 'danger' },
}
