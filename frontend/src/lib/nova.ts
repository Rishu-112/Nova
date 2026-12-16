/** NOVA's conversational lines that don't come from the question engine (opening, readiness). */
import { MODES, PRESSURE_LEVELS } from './config'
import type { InterviewConfig } from './types'
import { firstName } from './utils'

const MODE_PHRASE: Record<string, string> = {
  technical: 'a technical interview', hr: 'a behavioural interview', complete: 'a full mock interview with technical, coding and behavioural parts',
  resume: 'an interview based on your resume', project: 'a deep dive into your projects', sql: 'a SQL interview, including a hands-on query exercise',
  python: 'a Python interview, including some live coding', ml: 'a machine learning interview', case: 'a case study interview',
  guesstimate: 'a guesstimate interview', rapid: 'a rapid-fire round', company: 'a company-style interview', jd: 'an interview based on the job description you shared',
  pressure: 'a Pressure Mode interview', custom: 'an interview on the topics you picked',
}

/** Opening monologue, in NOVA's chosen personality. Returned as separate paragraphs. */
export function novaOpening(cfg: InterviewConfig): string[] {
  // Guests without a name get a natural greeting instead of "Hello Candidate".
  const raw = (cfg.candidate_name || '').trim()
  const name = raw && raw.toLowerCase() !== 'candidate' ? firstName(raw) : ''
  const hi = name ? ` ${name}` : ''
  const what = MODE_PHRASE[cfg.mode] ?? (MODES.find((m) => m.id === cfg.mode)?.label.toLowerCase() ?? 'a mock interview')
  const forRole = `for the ${cfg.role} role`
  const pressure = PRESSURE_LEVELS.find((p) => p.level === cfg.pressure_level)
  const company = cfg.mode === 'company' && cfg.company ? ` It's styled on how ${cfg.company} is known to interview, unofficially of course.` : ''
  const timer = pressure ? ` Each answer has a ${pressure.seconds}-second timer, and I'll push back with follow-ups, so keep your answers tight.` : ''

  switch (cfg.personality) {
    case 'mentor':
      return [
        `Hi${hi}, it's lovely to meet you. I'm NOVA, and I'll be your interviewer today.`,
        `This is ${what} ${forRole}, and it'll take about ${cfg.duration_min} minutes.${company}${timer}`,
        `There's no rush. Think out loud if it helps, and if a question isn't clear, just ask me to repeat or clarify it. If you get stuck, it's completely fine to skip and move on.`,
        `Whenever you're ready, we'll start with the first question.`,
      ]
    case 'senior':
      return [
        `Hello${hi}, I'm NOVA. I'll be running your interview today.`,
        `This is ${what} ${forRole}, around ${cfg.duration_min} minutes.${company}${timer}`,
        `I'm interested in how you reason, not just the final answer, so talk me through trade-offs and assumptions. I'll ask follow-ups to go deeper. You can ask me to repeat or clarify anything.`,
        `Let me know when you're ready to begin.`,
      ]
    case 'strict':
      return [
        `Good day${name ? `, ${name}` : ''}. I'm NOVA, your interviewer.`,
        `This is ${what} ${forRole}. We have ${cfg.duration_min} minutes.${company}${timer}`,
        `Answer precisely. You may ask for a question to be repeated or clarified, or skip it.`,
        `Tell me when you're ready.`,
      ]
    case 'pressure':
      return [
        name ? `${name}, I'm NOVA. Let's not waste time.` : `I'm NOVA. Let's not waste time.`,
        `This is ${what} ${forRole}, ${cfg.duration_min} minutes.${company}${timer || ' Expect fast follow-ups.'}`,
        `If you need a question repeated, ask. If you're stuck, skip and keep moving.`,
        `Ready?`,
      ]
    default:
      return [
        `Hello${hi}, thanks for joining. I'm NOVA, and I'll be your interviewer today.`,
        `This is ${what} ${forRole}, and it'll run for about ${cfg.duration_min} minutes.${company}${timer}`,
        `Take a moment to think before you answer. You can ask me to repeat or clarify a question at any point, or skip one if you need to.`,
        `Let me know when you're ready, and we'll get started.`,
      ]
  }
}

/** Short spoken "yes, I'm ready" replies the recogniser should treat as a go-ahead. */
export const isReadyReply = (t: string) =>
  /\b(yes|yeah|yep|ready|sure|okay|ok|let'?s (go|start|begin)|start|go ahead|i am|i'm ready|begin)\b/i.test(t)
