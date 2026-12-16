import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/Logo'
import { AUTHOR } from '@/lib/config'

const UPDATED = 'December 17, 2026'

const PRIVACY: [string, string[]][] = [
  ['What InterviewX is', ['InterviewX is a practice tool for mock interviews. Scores and feedback are practice signals, not hiring assessments, and are never shared with employers.']],
  ['Data we store', [
    'Guest sessions: interviews, settings and progress are stored only in this browser’s local storage. Clearing site data deletes them.',
    'Accounts: your profile, interview records (questions, your answers, scores, feedback), study plans, bookmarks, practice progress and uploaded resumes are stored in our database with row-level security, so only you can read them.',
    'Resume and job-description text used to tailor an interview are kept for that session only and are not saved with the interview record.',
  ]],
  ['Camera and microphone', [
    'Camera frames are analysed on your device for face presence, framing and lighting only. No facial recognition, identity or emotion analysis is performed. Frames are never recorded, stored or uploaded.',
    'Microphone audio is analysed on your device for level and background noise. InterviewX does not record audio.',
    'Speech-to-text uses your browser’s built-in speech recognition. In some browsers (for example Chrome) audio is processed by the browser vendor under their own privacy policy. You can always answer by typing instead.',
    'Environment warnings never affect your score.',
  ]],
  ['AI processing', [
    'To evaluate answers and write reports, your answers and the question context are sent to our backend and to the configured AI model provider. They are not used by InterviewX to train models.',
    'When the AI provider is unavailable, a rule-based evaluator runs instead and results are labelled “demo”.',
  ]],
  ['Sharing', ['Reports are private by default. If you create a share link, anyone with the link can view a read-only copy until you revoke it. Resume and job-description text are never included.']],
  ['Your controls', ['You can delete individual interviews, resumes and study plans at any time, export reports as PDF, and permanently delete your account and all associated data from Settings.']],
  ['Contact', ['For privacy questions or data requests, use the contact address listed by the operator of this deployment.']],
]

const TERMS: [string, string[]][] = [
  ['Using InterviewX', ['InterviewX provides AI-assisted mock interviews for practice. You must be old enough to form a binding agreement in your country, or have a guardian’s permission.']],
  ['Practice, not assessment', ['Scores, readiness levels and feedback are generated automatically and may be inaccurate. They are not a prediction of hiring outcomes and should not be relied on as professional advice.']],
  ['Company-style interviews', ['Company-style modes are unofficial simulations inspired by publicly known interview styles. InterviewX is not affiliated with or endorsed by any company named, and questions are not real past interview questions.']],
  ['Your content', ['You keep ownership of the answers, resumes and other content you provide. You give InterviewX permission to process it only to provide the service to you.']],
  ['Acceptable use', ['Do not misuse the service: no attempts to break security, overload the system, scrape the question bank in bulk, or use it to harass others. Guest usage may be rate-limited.']],
  ['Availability', ['The service is provided “as is”, without warranties. Features may change, and the service may be interrupted. To the extent permitted by law, InterviewX is not liable for indirect or consequential losses.']],
  ['Ending', ['You can stop using InterviewX and delete your account at any time. Access may be suspended for violations of these terms.']],
]

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const sections = kind === 'privacy' ? PRIVACY : TERMS
  return (
    <div className="min-h-screen bg-bg">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/" aria-label="InterviewX home"><Logo /></Link>
          <Link to="/" className="flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" />Back</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">{kind === 'privacy' ? 'Privacy notice' : 'Terms of use'}</h1>
        <p className="mt-2 text-sm text-fg-3">Last updated {UPDATED}</p>
        <div className="mt-10 space-y-8">
          {sections.map(([h, ps]) => (
            <section key={h}>
              <h2 className="text-lg font-semibold">{h}</h2>
              <div className="mt-2 space-y-2.5">{ps.map((p) => <p key={p} className="text-[15px] leading-relaxed text-fg-2">{p}</p>)}</div>
            </section>
          ))}
        </div>
        <div className="mt-12 flex gap-4 border-t border-line pt-6 text-sm">
          <Link to="/privacy" className="text-primary hover:underline">Privacy</Link>
          <Link to="/terms" className="text-primary hover:underline">Terms</Link>
          <span className="ml-auto text-fg-3">Built by {AUTHOR}</span>
        </div>
      </main>
    </div>
  )
}
