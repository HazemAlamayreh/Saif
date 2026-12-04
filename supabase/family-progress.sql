begin;

create table public.family_lms_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile text not null unique check (profile in ('saif', 'sanad', 'parent'))
);

create table public.family_lms_progress (
  id uuid primary key,
  learner text not null check (learner in ('saif', 'sanad')),
  kind text not null check (kind in ('lesson', 'assignment')),
  subject text not null check (subject in ('science', 'science-language', 'math')),
  activity text not null check (length(activity) between 1 and 100),
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 100),
  completed boolean not null,
  happened_at timestamptz not null
);

create index family_lms_progress_learner_date
  on public.family_lms_progress (learner, happened_at, id);

alter table public.family_lms_access enable row level security;
alter table public.family_lms_progress enable row level security;

revoke all on public.family_lms_access, public.family_lms_progress from anon, authenticated;
grant select on public.family_lms_access to authenticated;
grant select, insert on public.family_lms_progress to authenticated;

create policy "Read own role" on public.family_lms_access
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners read their own progress and Parent reads both" on public.family_lms_progress
  for select to authenticated using (
    (select profile from public.family_lms_access where user_id = (select auth.uid()))
    in (learner, 'parent')
  );

create policy "Learners submit their own progress" on public.family_lms_progress
  for insert to authenticated with check (
    learner = (select profile from public.family_lms_access where user_id = (select auth.uid()))
  );

commit;
