import { motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, MailCheck, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo } from '@/components/brand/Logo'
import { NovaOrb } from '@/components/nova/NovaOrb'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/primitives'
import { AUTHOR, SUPABASE_ENABLED } from '@/lib/config'
import { useAuth } from '@/store/auth'

type Mode = 'signin' | 'signup' | 'forgot' | 'reset' | 'callback'

const COPY: Record<Mode, { title: string; sub: string }> = {
  signin: { title: 'Welcome back', sub: 'Sign in to continue your interview prep.' },
  signup: { title: 'Create your account', sub: 'Free. Your history syncs across devices.' },
  forgot: { title: 'Reset your password', sub: 'We’ll email you a secure reset link.' },
  reset: { title: 'Choose a new password', sub: 'At least 8 characters.' },
  callback: { title: 'Signing you in', sub: 'One moment…' },
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.4-1.6 4-5.4 4-3.3 0-5.9-2.7-5.9-6s2.6-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.6 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  )
}

export default function Auth({ mode }: { mode: Mode }) {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/app'
  const { ready, user, guest, signIn, signUp, signInWithGoogle, resetPassword, updatePassword, continueAsGuest } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<null | 'verify' | 'reset'>(null)

  // OAuth / email-link callback: Supabase parses the URL; wait for the session.
  useEffect(() => {
    if (mode !== 'callback' || !ready) return
    if (user) { nav(next, { replace: true }); return }
    const t = setTimeout(() => { setError('The sign-in link is invalid or has expired. Please try again.') }, 6000)
    return () => clearTimeout(t)
  }, [mode, ready, user, nav, next])

  if (ready && (user || guest) && (mode === 'signin' || mode === 'signup')) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if ((mode === 'signup' || mode === 'reset') && password.length < 8) return setError('Password must be at least 8 characters.')
    if (mode === 'signup' && name.trim().length < 2) return setError('Please enter your name.')
    setBusy(true)
    try {
      if (mode === 'signin') { await signIn(email.trim(), password); nav(next, { replace: true }) }
      else if (mode === 'signup') {
        const r = await signUp(email.trim(), password, name.trim())
        if (r.needsVerification) setSent('verify')
        else nav('/app', { replace: true })
      } else if (mode === 'forgot') { await resetPassword(email.trim()); setSent('reset') }
      else if (mode === 'reset') { await updatePassword(password); toast.success('Password updated.'); nav('/app', { replace: true }) }
    } catch (err) {
      const msg = (err as Error).message
      setError(/invalid login/i.test(msg) ? 'Incorrect email or password.' : /email not confirmed/i.test(msg) ? 'Please confirm your email first: check your inbox for the verification link.' : msg)
    }
    setBusy(false)
  }

  const google = async () => {
    setError(null)
    try { await signInWithGoogle() } catch (err) { setError((err as Error).message) }
  }

  const guestStart = async () => {
    setBusy(true)
    await continueAsGuest(name.trim() || undefined)
    nav(next, { replace: true })
  }

  const c = COPY[mode]

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-6 md:px-12">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="InterviewX home"><Logo /></Link>
          <Link to="/" className="flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" />Home</Link>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-success/10 text-success"><MailCheck className="size-6" /></div>
              <h1 className="mt-5 text-2xl font-semibold">Check your inbox</h1>
              <p className="mt-2 text-sm text-fg-2">{sent === 'verify' ? `We sent a verification link to ${email}. Open it to activate your account.` : `If an account exists for ${email}, a reset link is on its way.`}</p>
              <Button asChild variant="secondary" className="mt-6"><Link to="/signin">Back to sign in</Link></Button>
            </div>
          ) : mode === 'callback' ? (
            <div className="text-center">
              {error ? <><h1 className="text-xl font-semibold">Sign-in failed</h1><p className="mt-2 text-sm text-danger">{error}</p><Button asChild className="mt-6"><Link to="/signin">Try again</Link></Button></>
                : <><Loader2 className="mx-auto size-6 animate-spin text-primary" /><h1 className="mt-4 text-xl font-semibold">{c.title}</h1><p className="mt-1 text-sm text-fg-2">{c.sub}</p></>}
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
              <p className="mt-1.5 text-sm text-fg-2">{c.sub}</p>

              {!SUPABASE_ENABLED && (mode === 'signin' || mode === 'signup') && (
                <div className="mt-6 rounded-xl border border-cyan/25 bg-cyan/10 p-4 text-sm text-cyan">
                  Accounts aren’t configured on this deployment. Continue as a guest: everything is saved in this browser.
                </div>
              )}

              {(mode === 'signin' || mode === 'signup') && SUPABASE_ENABLED && (
                <>
                  <Button variant="secondary" className="mt-6 w-full" onClick={google} type="button"><GoogleIcon />Continue with Google</Button>
                  <div className="my-5 flex items-center gap-3 text-xs text-fg-3"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
                </>
              )}

              {(SUPABASE_ENABLED || mode === 'forgot' || mode === 'reset') && (
                <form onSubmit={submit} className="mt-2 space-y-4" noValidate>
                  {mode === 'signup' && <div><Label htmlFor="name">Full name</Label><Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></div>}
                  {mode !== 'reset' && <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>}
                  {mode !== 'forgot' && (
                    <div>
                      <Label htmlFor="pw" hint={mode === 'signin' ? <Link to="/forgot" className="text-primary hover:underline">Forgot?</Link> : undefined}>Password</Label>
                      <div className="relative">
                        <Input id="pw" type={show ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required className="pr-10" />
                        <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-fg-3 hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
                      </div>
                    </div>
                  )}
                  {error && <p className="text-sm text-danger" role="alert">{error}</p>}
                  <Button type="submit" className="w-full" loading={busy} disabled={!SUPABASE_ENABLED}>
                    {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Update password'}
                  </Button>
                </form>
              )}

              {(mode === 'signin' || mode === 'signup') && (
                <>
                  {!SUPABASE_ENABLED && <div className="mt-6"><Label htmlFor="gname" hint="optional">Your name</Label><Input id="gname" value={name} onChange={(e) => setName(e.target.value)} placeholder="So NOVA can greet you" /></div>}
                  <Button variant={SUPABASE_ENABLED ? 'ghost' : 'gradient'} className="mt-4 w-full" onClick={guestStart} disabled={busy} type="button"><UserRound />Continue as guest</Button>
                  <p className="mt-2 text-center text-xs text-fg-3">Guest data stays on this device{SUPABASE_ENABLED ? ' (3 free interviews)' : ''}.</p>
                </>
              )}

              <p className="mt-8 text-center text-sm text-fg-2">
                {mode === 'signin' && <>New to InterviewX? <Link to={`/signup${params.toString() ? `?${params}` : ''}`} className="font-medium text-primary hover:underline">Create an account</Link></>}
                {mode === 'signup' && <>Already have an account? <Link to="/signin" className="font-medium text-primary hover:underline">Sign in</Link></>}
                {(mode === 'forgot' || mode === 'reset') && <Link to="/signin" className="font-medium text-primary hover:underline">Back to sign in</Link>}
              </p>
              {mode === 'signup' && <p className="mt-3 text-center text-xs text-fg-3">By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy notice</Link>.</p>}
            </>
          )}
        </motion.div>
        <p className="text-center text-xs text-fg-3">Built by <span className="font-medium text-fg-2">{AUTHOR}</span></p>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line bg-bg-2 lg:block">
        <div className="aurora pointer-events-none absolute inset-0" />
        <div className="relative flex h-full flex-col items-center justify-center px-12 text-center">
          <NovaOrb state="idle" size="xl" />
          <blockquote className="mt-8 max-w-md text-xl font-medium leading-relaxed">“Tell me about a time a model you built didn’t behave the way you expected.”</blockquote>
          <p className="mt-3 text-sm text-fg-3">NOVA asks real follow-ups and shows you exactly what an ideal answer covers.</p>
          <ul className="mt-8 space-y-2 text-left text-sm text-fg-2">
            {['Voice, camera or text interviews', 'Live Python & SQL coding rounds', 'Readiness score built from your own results'].map((t) => <li key={t} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-success" />{t}</li>)}
          </ul>
        </div>
      </div>
    </div>
  )
}
