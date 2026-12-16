import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useUI } from '@/store/ui'
import { cn, prefersReducedMotion } from '@/lib/utils'

export type NovaState = 'idle' | 'speaking' | 'listening' | 'thinking' | 'connecting' | 'completed' | 'error'

const PALETTE: Record<NovaState, [string, string, number]> = {
  // colorA, colorB, motion speed
  idle: ['#8B5CF6', '#6D28D9', 0.35],
  speaking: ['#60A5FA', '#8B5CF6', 0.9],
  listening: ['#22D3EE', '#0EA5E9', 0.6],
  thinking: ['#A78BFA', '#22D3EE', 1.4],
  connecting: ['#6D5BD0', '#334155', 0.5],
  completed: ['#10B981', '#34D399', 0.3],
  error: ['#F59E0B', '#B45309', 0.3],
}

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`

const vertex = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform float uSwirl; uniform float uBreath; uniform float uPixel;
attribute float aSeed; varying float vGlow; varying float vSeed;
${NOISE}
void main(){
  vec3 p = position;
  float n = snoise(p * 1.4 + vec3(uTime * 0.25));
  float n2 = snoise(p * 3.2 - vec3(uTime * 0.6));
  float r = 1.0 + 0.10 * n + uLevel * (0.28 * n2 + 0.12) + uBreath;
  // inner particles drift more (organic internal movement)
  r *= mix(1.0, 0.55 + 0.4 * aSeed, step(0.72, aSeed));
  p *= r;
  float ang = uSwirl * (uTime * (0.6 + aSeed) + length(p.xz) * 2.0);
  float c = cos(ang), s = sin(ang);
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixel * (1.4 + 2.6 * aSeed + uLevel * 3.0) * (3.2 / -mv.z);
  vGlow = 0.5 + 0.5 * n; vSeed = aSeed;
}`

const fragment = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform float uAlpha;
varying float vGlow; varying float vSeed;
void main(){
  vec2 c = gl_PointCoord - 0.5; float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  vec3 col = mix(uB, uA, vGlow) + 0.15 * vec3(vSeed);
  gl_FragColor = vec4(col, a * uAlpha * (0.35 + 0.65 * vGlow));
}`

function Particles({ state, levelRef, count }: { state: NovaState; levelRef: MutableRefObject<number>; count: number }) {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const pts = useRef<THREE.Points>(null)
  const smooth = useRef({ level: 0, swirl: 0, a: new THREE.Color(PALETTE.idle[0]), b: new THREE.Color(PALETTE.idle[1]) })

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2
      const rad = Math.sqrt(1 - y * y)
      const t = golden * i
      const jitter = 0.92 + Math.random() * 0.16
      pos.set([Math.cos(t) * rad * jitter, y * jitter, Math.sin(t) * rad * jitter], i * 3)
      seed[i] = Math.random()
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [count])

  const uniforms = useMemo(() => ({
    uTime: { value: 0 }, uLevel: { value: 0 }, uSwirl: { value: 0 }, uBreath: { value: 0 }, uAlpha: { value: 0.9 },
    uPixel: { value: Math.min(window.devicePixelRatio, 1.5) * 2.2 },
    uA: { value: new THREE.Color(PALETTE.idle[0]) }, uB: { value: new THREE.Color(PALETTE.idle[1]) },
  }), [])

  useFrame((_, dt) => {
    const m = mat.current
    if (!m) return
    const [ca, cb, speed] = PALETTE[state]
    const s = smooth.current
    const target = state === 'speaking' || state === 'listening' ? levelRef.current : state === 'thinking' ? 0.25 : 0
    s.level += (target - s.level) * Math.min(1, dt * 8)
    s.swirl += ((state === 'thinking' ? 0.9 : state === 'connecting' ? 0.4 : 0.05) - s.swirl) * Math.min(1, dt * 2)
    s.a.lerp(new THREE.Color(ca), Math.min(1, dt * 3))
    s.b.lerp(new THREE.Color(cb), Math.min(1, dt * 3))
    const t = (m.uniforms.uTime.value += dt * speed)
    m.uniforms.uLevel.value = s.level
    m.uniforms.uSwirl.value = s.swirl
    m.uniforms.uBreath.value = Math.sin(t * 1.6) * (state === 'idle' || state === 'completed' ? 0.04 : 0.015)
    m.uniforms.uA.value.copy(s.a)
    m.uniforms.uB.value.copy(s.b)
    m.uniforms.uAlpha.value = state === 'connecting' ? 0.55 : 0.92
    if (pts.current) pts.current.rotation.y += dt * 0.08 * speed
  })

  return (
    <points ref={pts} geometry={geo}>
      <shaderMaterial ref={mat} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}

export function NovaOrb({ state, levelRef, className, size = 'lg' }: { state: NovaState; levelRef?: MutableRefObject<number>; className?: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const reduce = useUI((s) => s.reduceEffects)
  const fallbackRef = useRef(0)
  const lv = levelRef ?? fallbackRef
  const [gl] = useState(() => webglAvailable())
  const [visible, setVisible] = useState(true)
  const glow = useRef<HTMLDivElement>(null)
  const useGL = gl && !reduce && !prefersReducedMotion()
  const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4
  const dims = { sm: 'size-28', md: 'size-48', lg: 'size-72', xl: 'size-[22rem] md:size-[26rem]' }[size]
  const [ca, cb] = PALETTE[state]

  useEffect(() => {
    const onVis = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Glow reacts to audio without React re-renders.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      if (glow.current) {
        const l = state === 'speaking' || state === 'listening' ? lv.current : 0
        glow.current.style.transform = `scale(${1 + l * 0.25})`
        glow.current.style.opacity = String(0.55 + l * 0.45)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state, lv])

  return (
    <div className={cn('relative grid place-items-center', dims, className)} aria-label={`NOVA is ${state}`} role="img">
      <div ref={glow} className="pointer-events-none absolute inset-[8%] rounded-full blur-3xl transition-[background] duration-700"
        style={{ background: `radial-gradient(circle, ${ca}66 0%, ${cb}33 45%, transparent 70%)` }} />
      {state === 'connecting' && (
        <svg className="absolute inset-[6%] animate-[spin-slow_1.6s_linear_infinite]" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="48" fill="none" stroke={ca} strokeOpacity=".7" strokeWidth=".8" strokeDasharray="40 260" strokeLinecap="round" />
        </svg>
      )}
      {useGL ? (
        <Canvas className="!absolute inset-0" dpr={[1, lowEnd ? 1 : 1.5]} camera={{ position: [0, 0, 3.2], fov: 45 }}
          frameloop={visible ? 'always' : 'never'} gl={{ antialias: false, alpha: true, powerPreference: 'low-power' }}>
          <Particles state={state} levelRef={lv} count={lowEnd ? 1400 : 2600} />
        </Canvas>
      ) : (
        <FallbackOrb state={state} />
      )}
    </div>
  )
}

function FallbackOrb({ state }: { state: NovaState }) {
  const [ca, cb] = PALETTE[state]
  return (
    <div className="relative size-[62%]">
      <div className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #ffffffcc 0%, ${ca} 22%, ${cb} 62%, #0b1020 100%)`, boxShadow: `0 0 60px ${ca}88, inset 0 0 40px ${cb}` }} />
      <div className="absolute inset-[-10%] rounded-full border animate-pulse-soft" style={{ borderColor: `${ca}55` }} />
    </div>
  )
}
