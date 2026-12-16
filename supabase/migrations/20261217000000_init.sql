-- InterviewX initial schema
-- Every user-owned table has Row Level Security: users can only read/write their own rows.
-- Run in the Supabase SQL editor or with `supabase db push`.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  avatar_url text check (char_length(avatar_url) <= 500),
  organization text check (char_length(organization) <= 160),
  degree text check (char_length(degree) <= 120),
  graduation_year int check (graduation_year between 1950 and 2100),
  target_role text check (char_length(target_role) <= 80),
  experience_level text check (char_length(experience_level) <= 60),
  skills text[] not null default '{}',
  preferred_language text default 'en-US',
  goals text check (char_length(goals) <= 2000),
  weekly_goal int default 3 check (weekly_goal between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- Create a profile automatically on sign-up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- question bank (public read)
create table if not exists public.question_bank (
  id text primary key,
  category text not null,
  topic text not null,
  difficulty text not null check (difficulty in ('beginner','intermediate','advanced','expert')),
  roles text[] not null default '{}',
  question text not null unique,
  expected_answer text not null,
  key_concepts text[] not null default '{}',
  common_mistakes text[] not null default '{}',
  follow_ups text[] not null default '{}',
  rubric jsonb not null default '[]',
  time_sec int not null default 120,
  created_at timestamptz not null default now()
);
create index if not exists question_bank_category_idx on public.question_bank (category, difficulty);

-- ---------------------------------------------------------------- interviews
create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  role text not null,
  mode text not null,
  difficulty text not null,
  pressure_level smallint not null default 0 check (pressure_level between 0 and 3),
  duration_s int not null default 0 check (duration_s >= 0),
  overall numeric(5,2) not null default 0 check (overall between 0 and 100),
  scores jsonb not null default '{}',
  config jsonb not null,
  prefs jsonb not null default '{}',
  history jsonb not null default '[]',
  evaluations jsonb not null default '[]',
  report jsonb,
  env_summary jsonb not null default '{}',
  demo boolean not null default false,
  bookmarks text[] not null default '{}',
  shared_token text unique
);
create index if not exists interviews_user_created_idx on public.interviews (user_id, created_at desc);
create index if not exists interviews_user_role_idx on public.interviews (user_id, role, mode);

create table if not exists public.interview_questions (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null,
  question_id text not null,
  text text not null,
  topic text not null,
  difficulty text not null,
  kind text not null check (kind in ('main','followup','coding')),
  parent_id text,
  asked_at_ms int,
  unique (interview_id, position)
);
create index if not exists iq_user_question_idx on public.interview_questions (user_id, question_id);

create table if not exists public.candidate_answers (
  id uuid primary key default gen_random_uuid(),
  interview_question_id uuid not null unique references public.interview_questions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer text not null default '' check (char_length(answer) <= 20000),
  skipped boolean not null default false,
  timed_out boolean not null default false,
  response_seconds numeric(8,2) not null default 0
);

create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  interview_question_id uuid not null unique references public.interview_questions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score numeric(4,2) not null check (score between 0 and 10),
  payload jsonb not null,
  source text not null check (source in ('ai','demo')),
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists evaluations_user_idx on public.evaluations (user_id, created_at desc);

create table if not exists public.pressure_sessions (
  interview_id uuid primary key references public.interviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  level smallint not null check (level between 1 and 3),
  on_time int not null default 0,
  timed_out int not null default 0,
  avg_response_s numeric(8,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.environment_events (
  id bigint generated always as identity primary key,
  interview_id uuid not null references public.interviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (char_length(type) <= 40),
  count int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists env_events_interview_idx on public.environment_events (interview_id);

create table if not exists public.interview_comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_id uuid not null references public.interviews(id) on delete cascade,
  current_id uuid not null references public.interviews(id) on delete cascade,
  summary jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- resumes, plans, practice
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (char_length(file_name) <= 200),
  storage_path text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists resumes_user_idx on public.resumes (user_id, created_at desc);

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  days jsonb not null,
  demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.practice_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (char_length(kind) <= 40),
  count int not null default 1,
  correct int,
  practiced_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists practice_user_day_idx on public.practice_sessions (user_id, practiced_on);

create table if not exists public.user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  state jsonb not null,
  due_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists user_progress_due_idx on public.user_progress (user_id, due_at);

create table if not exists public.achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null check (char_length(code) <= 40),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, code)
);

create table if not exists public.shared_reports (
  token text primary key check (char_length(token) >= 24),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  revoked boolean not null default false,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prefs jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.api_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  requests int not null default 0,
  primary key (user_id, day)
);

-- ---------------------------------------------------------------- Row Level Security
alter table public.question_bank enable row level security;
create policy "question bank is public read" on public.question_bank for select using (true);

alter table public.profiles enable row level security;
create policy "own profile select" on public.profiles for select using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['interviews','interview_questions','candidate_answers','evaluations','pressure_sessions',
    'environment_events','interview_comparisons','resumes','study_plans','bookmarks','practice_sessions',
    'user_progress','achievements','shared_reports','user_settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows select" on public.%I for select using (auth.uid() = user_id)', t);
    execute format('create policy "own rows insert" on public.%I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows update" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows delete" on public.%I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

alter table public.api_usage enable row level security;
create policy "own usage select" on public.api_usage for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------- RPCs
-- Shared report: returns a sanitised report for a valid, unrevoked, unexpired token (no user id, no resume).
create or replace function public.get_shared_report(p_token text) returns jsonb
language sql security definer set search_path = public stable as $$
  select jsonb_build_object(
    'id', i.id, 'created_at', i.created_at, 'completed_at', i.completed_at,
    'config', (i.config - 'resume_context' - 'jd_context'), 'prefs', i.prefs, 'history', i.history,
    'evaluations', i.evaluations, 'report', i.report, 'duration_s', i.duration_s, 'overall', i.overall,
    'scores', i.scores, 'demo', i.demo, 'env_summary', '{}'::jsonb)
  from public.shared_reports s join public.interviews i on i.id = s.interview_id
  where s.token = p_token and not s.revoked and s.expires_at > now()
$$;
grant execute on function public.get_shared_report(text) to anon, authenticated;

-- Usage counter called by the API with the user's own token.
create or replace function public.increment_api_usage() returns void
language sql security definer set search_path = public as $$
  insert into public.api_usage (user_id, day, requests) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set requests = public.api_usage.requests + 1
$$;
grant execute on function public.increment_api_usage() to authenticated;

-- Permanent account deletion (cascades to every table above).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;
grant execute on function public.delete_my_account() to authenticated;

-- Data retention: purge expired share links (schedule with pg_cron if desired).
create or replace function public.purge_expired_shares() returns void language sql security definer set search_path = public as $$
  delete from public.shared_reports where expires_at < now() - interval '7 days';
$$;

-- ---------------------------------------------------------------- Storage (private resumes bucket)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880,
        array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create policy "own resume files read" on storage.objects for select
  using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "own resume files insert" on storage.objects for insert
  with check (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "own resume files update" on storage.objects for update
  using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "own resume files delete" on storage.objects for delete
  using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
