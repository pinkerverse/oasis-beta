begin;

create table public.observation_analysis_jobs (
  observation_id uuid primary key references public.observations(id) on delete cascade,
  available_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  lease_id uuid
);

alter table public.observation_analysis_jobs enable row level security;
revoke all on public.observation_analysis_jobs from public, anon, authenticated;
grant select, insert, update, delete on public.observation_analysis_jobs to service_role;
create index observation_analysis_jobs_available_idx on public.observation_analysis_jobs (available_at, observation_id);

create function public.sync_observation_analysis_job()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.processing_status <> 'processing' or new.review_status <> 'needs_review'
     or new.workspace_id is null or new.created_by is null then
    if tg_op = 'UPDATE' then
      delete from public.observation_analysis_jobs where observation_id = new.id;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    insert into public.observation_analysis_jobs (observation_id) values (new.id);
  elsif old.processing_status is distinct from new.processing_status
    or old.review_status is distinct from new.review_status
    or old.observation is distinct from new.observation
    or old.observation_date is distinct from new.observation_date
    or old.learner_ids is distinct from new.learner_ids
    or old.framework_key is distinct from new.framework_key
    or old.school_id is distinct from new.school_id
    or old.workspace_id is distinct from new.workspace_id
    or old.created_by is distinct from new.created_by then
    insert into public.observation_analysis_jobs (observation_id) values (new.id)
    on conflict (observation_id) do update set available_at = now(), attempts = 0, lease_id = null;
  else
    insert into public.observation_analysis_jobs (observation_id) values (new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke execute on function public.sync_observation_analysis_job() from public, anon, authenticated;
create trigger sync_observation_analysis_job after insert or update
  on public.observations for each row execute function public.sync_observation_analysis_job();

create function public.claim_observation_analysis_jobs(p_observation_ids uuid[] default null, p_limit integer default 3)
returns table (observation_id uuid, lease_id uuid, attempts integer)
language sql set search_path = ''
as $$
  with due as (
    select j.observation_id from public.observation_analysis_jobs j
    where j.available_at <= now()
      and (p_observation_ids is null or j.observation_id = any(p_observation_ids))
    order by j.available_at, j.observation_id
    limit greatest(1, least(coalesce(p_limit, 3), 6))
    for update skip locked
  )
  update public.observation_analysis_jobs j
  set lease_id = gen_random_uuid(), available_at = now() + interval '2 minutes', attempts = j.attempts + 1
  from due where j.observation_id = due.observation_id
  returning j.observation_id, j.lease_id, j.attempts;
$$;

create function public.finish_observation_analysis_job(
  p_observation_id uuid, p_lease_id uuid, p_outcome text,
  p_matches jsonb default '[]'::jsonb, p_next_steps text[] default '{}'::text[],
  p_assessment_context jsonb default null, p_ai_level text default null
)
returns boolean
language plpgsql set search_path = ''
as $$
declare
  job_attempts integer;
begin
  -- Lock in the same order as capture edits and review. A late result loses its lease
  -- when the source changes, or its job when the teacher confirms or deletes it.
  perform 1 from public.observations where id = p_observation_id
    and processing_status = 'processing' and review_status = 'needs_review' for update;
  if not found then return false; end if;
  select attempts into job_attempts from public.observation_analysis_jobs
    where observation_id = p_observation_id and lease_id = p_lease_id for update;
  if not found then return false; end if;

  if p_outcome = 'complete' and not exists (
    select 1 from public.observations observation
    join public.teacher_workspace_memberships membership
      on membership.school_id = observation.school_id
      and membership.workspace_id = observation.workspace_id
      and membership.user_id = observation.created_by
    join public.school_memberships school_member
      on school_member.school_id = observation.school_id
      and school_member.user_id = observation.created_by
    where observation.id = p_observation_id
      and cardinality(observation.learner_ids) > 0
      and not exists (
        select 1 from unnest(observation.learner_ids) as linked(learner_id)
        where not exists (
          select 1 from public.learners learner
          where learner.id::text = linked.learner_id
            and learner.active and learner.school_id = observation.school_id
            and (learner.workspace_id = observation.workspace_id
              or (learner.workspace_id is null and school_member.role in ('admin', 'school_admin')))
        )
      )
  ) then
    p_outcome := 'fail';
  end if;

  if p_outcome = 'retry' and job_attempts < 3 then
    update public.observation_analysis_jobs set
      available_at = now() + case when job_attempts = 1 then interval '15 seconds' else interval '1 minute' end,
      lease_id = null
    where observation_id = p_observation_id;
  elsif p_outcome = 'complete' then
    update public.observations set processing_status = 'completed', updated_at = now(),
      framework_matches = p_matches, next_steps = p_next_steps, assessment_context = p_assessment_context,
      ai_level = p_ai_level, teacher_level = 'Pending teacher review'
    where id = p_observation_id;
  elsif p_outcome in ('retry', 'fail') then
    update public.observations set processing_status = 'failed', updated_at = now()
    where id = p_observation_id;
  else
    return false;
  end if;
  return true;
end;
$$;

revoke execute on function public.claim_observation_analysis_jobs(uuid[], integer) from public, anon, authenticated;
revoke execute on function public.finish_observation_analysis_job(uuid, uuid, text, jsonb, text[], jsonb, text) from public, anon, authenticated;
grant execute on function public.claim_observation_analysis_jobs(uuid[], integer) to service_role;
grant execute on function public.finish_observation_analysis_job(uuid, uuid, text, jsonb, text[], jsonb, text) to service_role;

insert into public.observation_analysis_jobs (observation_id)
select id from public.observations
where review_status = 'needs_review' and processing_status = 'processing'
  and workspace_id is not null and created_by is not null and created_at >= now() - interval '7 days'
on conflict do nothing;

commit;
