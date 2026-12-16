import { ArrowLeft, Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LogoMark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { useIsAuthed } from '@/store/auth'

export default function NotFound() {
  const authed = useIsAuthed()
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-bg px-4">
      <div className="aurora pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative text-center">
        <LogoMark className="mx-auto size-12" />
        <div className="mt-6 font-display text-7xl font-semibold tracking-tight text-gradient">404</div>
        <h1 className="mt-2 text-xl font-semibold">This page isn’t part of the interview</h1>
        <p className="mt-2 text-sm text-fg-2">The link may be broken, or the page was moved.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild variant="secondary"><Link to="/"><ArrowLeft />Home</Link></Button>
          <Button asChild><Link to={authed ? '/app' : '/signin'}><Compass />{authed ? 'Dashboard' : 'Sign in'}</Link></Button>
        </div>
      </div>
    </div>
  )
}
