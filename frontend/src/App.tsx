import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { FullScreenLoader } from './components/brand/Logo'
import { AppShell } from './components/layout/AppShell'
import { useAuth } from './store/auth'

const Landing = lazy(() => import('./pages/Landing'))
const Auth = lazy(() => import('./pages/Auth'))
const Legal = lazy(() => import('./pages/Legal'))
const SharedReport = lazy(() => import('./pages/SharedReport'))
const Overview = lazy(() => import('./pages/Overview'))
const NewInterview = lazy(() => import('./pages/NewInterview'))
const Briefing = lazy(() => import('./pages/Briefing'))
const InterviewRoom = lazy(() => import('./pages/InterviewRoom'))
const Report = lazy(() => import('./pages/Report'))
const History = lazy(() => import('./pages/History'))
const Replay = lazy(() => import('./pages/Replay'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Twin = lazy(() => import('./pages/Twin'))
const Pressure = lazy(() => import('./pages/Pressure'))
const QuestionBank = lazy(() => import('./pages/QuestionBank'))
const Playground = lazy(() => import('./pages/Playground'))
const ResumeManager = lazy(() => import('./pages/ResumeManager'))
const StudyPlan = lazy(() => import('./pages/StudyPlan'))
const Achievements = lazy(() => import('./pages/Achievements'))
const Arena = lazy(() => import('./pages/Arena'))
const Settings = lazy(() => import('./pages/Settings'))
const NotFound = lazy(() => import('./pages/NotFound'))

function Protected({ children }: { children: ReactNode }) {
  const { ready, user, guest } = useAuth()
  const loc = useLocation()
  if (!ready) return <FullScreenLoader />
  if (!user && !guest) return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname)}`} replace />
  return <>{children}</>
}

export default function App() {
  const init = useAuth((s) => s.init)
  useEffect(() => { void init() }, [init])
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])

  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/signin" element={<Auth mode="signin" />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route path="/forgot" element={<Auth mode="forgot" />} />
        <Route path="/auth/reset" element={<Auth mode="reset" />} />
        <Route path="/auth/callback" element={<Auth mode="callback" />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/share/:token" element={<SharedReport />} />
        <Route path="/briefing" element={<Protected><Briefing /></Protected>} />
        <Route path="/interview" element={<Protected><InterviewRoom /></Protected>} />
        <Route path="/app" element={<Protected><AppShell /></Protected>}>
          <Route index element={<Overview />} />
          <Route path="new" element={<NewInterview />} />
          <Route path="report/:id" element={<Report />} />
          <Route path="history" element={<History />} />
          <Route path="replay" element={<Replay />} />
          <Route path="replay/:id" element={<Replay />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="twin" element={<Twin />} />
          <Route path="pressure" element={<Pressure />} />
          <Route path="questions" element={<QuestionBank />} />
          <Route path="playground" element={<Playground />} />
          <Route path="resume" element={<ResumeManager />} />
          <Route path="plan" element={<StudyPlan />} />
          <Route path="achievements" element={<Achievements />} />
          <Route path="arena" element={<Arena />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
