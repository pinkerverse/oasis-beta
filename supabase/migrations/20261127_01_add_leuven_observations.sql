begin;

-- Optional observations, deliberately separate from attainment and AI evidence.
create table public.learner_leuven_observations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  workspace_id uuid not null,
  learner_id uuid not null references public.learners(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  observed_at timestamptz not null,
  duration_minutes smallint not null check (duration_minutes between 1 and 120),
  wellbeing smallint check (wellbeing between 1 and 5),
  involvement smallint check (involvement between 1 and 5),
  context text not null check (char_length(btrim(context)) between 1 and 200),
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  next_step text not null default '' check (char_length(next_step) <= 1000),
  created_at timestamptz not null default now(),
  check (wellbeing is not null or involvement is not null),
  foreign key (school_id, workspace_id) references public.teacher_workspaces(school_id, id) on delete cascade
);

create index learner_leuven_history_idx on public.learner_leuven_observations(workspace_id, learner_id, observed_at desc);
alter table public.learner_leuven_observations enable row level security;

create policy "Class members can read Leuven observations"
  on public.learner_leuven_observations for select to authenticated
  using (public.is_current_workspace_member(school_id, workspace_id)
    and public.observation_learners_belong_to_workspace(school_id, workspace_id, array[learner_id::text]));
create policy "Class members can record Leuven observations"
  on public.learner_leuven_observations for insert to authenticated
  with check (created_by = auth.uid()
    and public.is_current_workspace_member(school_id, workspace_id)
    and public.observation_learners_belong_to_workspace(school_id, workspace_id, array[learner_id::text]));
create policy "Authors and school admins can delete Leuven observations"
  on public.learner_leuven_observations for delete to authenticated
  using (public.is_current_workspace_member(school_id, workspace_id)
    and (created_by = auth.uid() or public.is_current_school_admin(school_id)));
grant select, insert, delete on public.learner_leuven_observations to authenticated;
commit;
