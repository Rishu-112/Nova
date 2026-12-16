// Public, non-secret configuration. AI keys and service-role keys never live in the frontend.
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000'
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || ''
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || ''
export const SUPABASE_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin

export const GUEST_INTERVIEW_LIMIT = 3

/** Creator credit shown across the site. */
export const AUTHOR = 'Rishu Gupta'

/** sessionStorage key: job description handed from Resume Manager to interview setup. */
export const JD_PREFILL_KEY = 'ix:jd-prefill'

export const ROLES = [
  'Data Analyst', 'Business Analyst', 'Product Analyst', 'Data Scientist',
  'Machine Learning Engineer', 'AI Engineer', 'Generative AI Engineer', 'Data Engineer',
] as const

export const EXPERIENCE = ['College student', 'Fresher', '0–2 years', '2–5 years', 'Experienced professional'] as const

export const DURATIONS = [10, 15, 30, 45, 60]

export interface ModeDef { id: string; label: string; desc: string; group: 'core' | 'specialised' | 'signature' }
export const MODES: ModeDef[] = [
  { id: 'technical', label: 'Technical Interview', desc: 'Role-specific concepts with adaptive follow-ups', group: 'core' },
  { id: 'hr', label: 'HR Interview', desc: 'Behavioural questions scored on STAR structure', group: 'core' },
  { id: 'complete', label: 'Complete Mock Interview', desc: 'Technical, coding and behavioural rounds', group: 'core' },
  { id: 'resume', label: 'Resume-Based Interview', desc: 'Questions grounded in your uploaded resume', group: 'specialised' },
  { id: 'project', label: 'Project-Based Interview', desc: 'Deep dive into your project decisions', group: 'specialised' },
  { id: 'sql', label: 'SQL Interview', desc: 'SQL concepts plus live query exercises', group: 'specialised' },
  { id: 'python', label: 'Python Coding Interview', desc: 'Python concepts plus live coding', group: 'specialised' },
  { id: 'ml', label: 'Machine Learning Interview', desc: 'ML and deep learning depth', group: 'specialised' },
  { id: 'case', label: 'Case Study Interview', desc: 'Structured business problem solving', group: 'specialised' },
  { id: 'guesstimate', label: 'Guesstimate Interview', desc: 'Market sizing and estimation', group: 'specialised' },
  { id: 'rapid', label: 'Rapid Fire Interview', desc: 'Short questions, no follow-ups', group: 'specialised' },
  { id: 'company', label: 'Company-Style Interview', desc: 'Unofficial simulations inspired by top employers', group: 'specialised' },
  { id: 'jd', label: 'Job Description Interview', desc: 'Built from a pasted job description', group: 'specialised' },
  { id: 'pressure', label: 'Pressure Mode', desc: 'Timed answers and deep counter-questions', group: 'signature' },
  { id: 'custom', label: 'Custom Interview', desc: 'Pick your own topics', group: 'specialised' },
]

export const PERSONALITIES = [
  { id: 'mentor', label: 'Friendly Mentor', desc: 'Warm, encouraging, patient' },
  { id: 'professional', label: 'Professional Interviewer', desc: 'Calm, neutral, concise' },
  { id: 'senior', label: 'Senior Technical Interviewer', desc: 'Probes depth and trade-offs' },
  { id: 'strict', label: 'Strict Interviewer', desc: 'Precise, minimal acknowledgement' },
  { id: 'pressure', label: 'Pressure Interviewer', desc: 'Fast-paced counter-questions' },
] as const

export const COMPANIES = [
  'Google', 'Amazon', 'Microsoft', 'JPMorgan Chase', 'Deloitte', 'EY', 'KPMG', 'Accenture', 'Flipkart', 'Myntra',
  'Swiggy', 'Zomato', 'TCS', 'Infosys', 'Fractal Analytics', 'Mu Sigma', 'Walmart', 'American Express',
]

export const COMPANY_FOCUS: Record<string, string[]> = {
  Google: ['Machine Learning', 'Statistics & Probability', 'Python', 'Case Studies & Puzzles'],
  Amazon: ['SQL', 'HR & Behavioral', 'Machine Learning', 'Data Analytics'],
  Microsoft: ['Python', 'Machine Learning', 'Deep Learning', 'HR & Behavioral'],
  'JPMorgan Chase': ['SQL', 'Statistics & Probability', 'Python', 'HR & Behavioral'],
  Deloitte: ['Case Studies & Puzzles', 'Data Analytics', 'SQL', 'HR & Behavioral'],
  EY: ['Data Analytics', 'SQL', 'Case Studies & Puzzles', 'HR & Behavioral'],
  KPMG: ['Data Analytics', 'SQL', 'Case Studies & Puzzles', 'HR & Behavioral'],
  Accenture: ['Data Analytics', 'Python', 'SQL', 'HR & Behavioral'],
  Flipkart: ['SQL', 'Statistics & Probability', 'Data Analytics', 'Case Studies & Puzzles'],
  Myntra: ['Data Analytics', 'SQL', 'Machine Learning', 'Case Studies & Puzzles'],
  Swiggy: ['SQL', 'Statistics & Probability', 'Case Studies & Puzzles', 'Machine Learning'],
  Zomato: ['SQL', 'Data Analytics', 'Case Studies & Puzzles', 'Statistics & Probability'],
  TCS: ['Python', 'SQL', 'HR & Behavioral', 'Data Analytics'],
  Infosys: ['Python', 'SQL', 'HR & Behavioral', 'Data Engineering & MLOps'],
  'Fractal Analytics': ['Machine Learning', 'Statistics & Probability', 'SQL', 'Case Studies & Puzzles'],
  'Mu Sigma': ['Case Studies & Puzzles', 'Statistics & Probability', 'SQL', 'Data Analytics'],
  Walmart: ['SQL', 'Machine Learning', 'Data Engineering & MLOps', 'Statistics & Probability'],
  'American Express': ['Machine Learning', 'Statistics & Probability', 'SQL', 'Python'],
}

export const CATEGORIES = [
  'Python', 'SQL', 'Statistics & Probability', 'Machine Learning', 'Deep Learning', 'NLP', 'Generative AI',
  'Data Analytics', 'Data Engineering & MLOps', 'Case Studies & Puzzles', 'HR & Behavioral',
]

export const ROLE_CATEGORIES: Record<string, string[]> = {
  'Data Analyst': ['SQL', 'Data Analytics', 'Statistics & Probability', 'Python'],
  'Business Analyst': ['Data Analytics', 'SQL', 'Case Studies & Puzzles', 'Statistics & Probability'],
  'Product Analyst': ['Data Analytics', 'SQL', 'Statistics & Probability', 'Case Studies & Puzzles'],
  'Data Scientist': ['Machine Learning', 'Statistics & Probability', 'Python', 'SQL', 'Deep Learning'],
  'Machine Learning Engineer': ['Machine Learning', 'Deep Learning', 'Python', 'Data Engineering & MLOps'],
  'AI Engineer': ['Deep Learning', 'Generative AI', 'NLP', 'Machine Learning', 'Python'],
  'Generative AI Engineer': ['Generative AI', 'NLP', 'Deep Learning', 'Python'],
  'Data Engineer': ['Data Engineering & MLOps', 'SQL', 'Python'],
}

export const PRESSURE_LEVELS = [
  { level: 1, name: 'Moderate', seconds: 90, desc: 'Occasional follow-ups, moderate difficulty, limited hints' },
  { level: 2, name: 'High', seconds: 60, desc: 'Frequent follow-ups, counter-questions, rising difficulty, no hints' },
  { level: 3, name: 'Extreme', seconds: 30, desc: 'Rapid-fire, deep follow-up chains, strict limits' },
]
