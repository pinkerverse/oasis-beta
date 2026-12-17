begin;

-- Existing class members keep their access. New members confirm their roster
-- once, independently of the class owner's setup.
alter table public.teacher_workspace_memberships
  add column if not exists roster_confirmed_at timestamptz default now();

alter table public.teacher_workspace_memberships
  alter column roster_confirmed_at drop default;

commit;
