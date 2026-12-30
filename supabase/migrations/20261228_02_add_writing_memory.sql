begin;

create table public.school_writing_settings (
  school_id uuid primary key references public.schools(id) on delete cascade,
  english_variant text not null check (english_variant in ('automatic', 'american', 'british'))
);

alter table public.school_writing_settings enable row level security;
create policy school_writing_read on public.school_writing_settings
  for select to authenticated using (public.is_current_school_member(school_id));
create policy school_writing_add on public.school_writing_settings
  for insert to authenticated with check (public.is_current_school_admin(school_id));
create policy school_writing_update on public.school_writing_settings
  for update to authenticated using (public.is_current_school_admin(school_id))
  with check (public.is_current_school_admin(school_id));
grant select, insert, update on public.school_writing_settings to authenticated;

create table public.teacher_writing_profiles (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  learning_enabled boolean not null default true,
  learning_since timestamptz,
  primary key (school_id, teacher_id)
);

alter table public.teacher_writing_profiles enable row level security;
create policy teacher_writing_profiles_read on public.teacher_writing_profiles
  for select to authenticated using (teacher_id = auth.uid() and public.is_current_school_member(school_id));
create policy teacher_writing_profiles_write on public.teacher_writing_profiles
  for insert to authenticated with check (teacher_id = auth.uid() and public.is_current_school_member(school_id));
create policy teacher_writing_profiles_update on public.teacher_writing_profiles
  for update to authenticated using (teacher_id = auth.uid() and public.is_current_school_member(school_id))
  with check (teacher_id = auth.uid() and public.is_current_school_member(school_id));
grant select, insert, update on public.teacher_writing_profiles to authenticated;

create table public.teacher_writing_signals (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  draft_root uuid not null,
  dimension text not null,
  preference text not null,
  observed_at timestamptz not null default now(),
  primary key (school_id, teacher_id, draft_root, dimension),
  check ((dimension = 'spelling' and preference in ('british', 'american')) or
    (dimension = 'tone' and preference in ('warm', 'formal')) or
    (dimension = 'length' and preference in ('concise', 'detailed')) or
    (dimension = 'sentences' and preference = 'short') or
    (dimension = 'opening' and preference = 'direct'))
);

alter table public.teacher_writing_signals enable row level security;
create policy teacher_writing_signals_own on public.teacher_writing_signals
  for all to authenticated using (teacher_id = auth.uid() and public.is_current_school_member(school_id))
  with check (teacher_id = auth.uid() and public.is_current_school_member(school_id)
    and not exists (
      select 1 from public.teacher_writing_profiles profile
      where profile.school_id = teacher_writing_signals.school_id
        and profile.teacher_id = teacher_writing_signals.teacher_id
        and not profile.learning_enabled
    ));

create index teacher_writing_signals_recent_idx
  on public.teacher_writing_signals (school_id, teacher_id, observed_at desc);

grant select, insert, update, delete on public.teacher_writing_signals to authenticated;

commit;
