begin;

create or replace function public.accept_current_school_invitation()
returns table (
  school_id uuid,
  school_name text,
  workspace_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
-- The RPC exposes school_id and workspace_id as output variables. In SQL
-- statements below, matching names (including conflict targets) are columns.
declare
  invitation public.school_invitations%rowtype;
  current_user_id uuid := auth.uid();
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  accepted_workspace_id uuid;
  previous_owner_id uuid;
begin
  if current_user_id is null or current_email = '' then
    raise exception 'Not authenticated.';
  end if;

  select candidate.*
  into invitation
  from public.school_invitations as candidate
  where lower(candidate.email) = current_email
    and candidate.status = 'pending'
    and candidate.expires_at > now()
    and (candidate.auth_user_id is null or candidate.auth_user_id = current_user_id)
  order by candidate.created_at desc
  limit 1
  for update;

  if invitation.id is null then
    raise exception 'This school invitation is invalid or has expired.';
  end if;

  if exists (
    select 1
    from public.school_memberships as existing_membership
    where existing_membership.user_id = current_user_id
      and existing_membership.school_id <> invitation.school_id
  ) then
    raise exception 'This account is already linked to another school.';
  end if;

  insert into public.school_memberships (
    school_id,
    user_id,
    role,
    account_mode,
    is_temporary_owner
  )
  values (
    invitation.school_id,
    current_user_id,
    invitation.role,
    case
      when invitation.role in ('admin', 'school_admin') and invitation.teaching_access then 'both'
      when invitation.role in ('admin', 'school_admin') then 'school_admin'
      else 'teacher'
    end,
    false
  )
  on conflict (school_id, user_id) do update
  set
    role = case
      when public.school_memberships.role in ('admin', 'school_admin')
        then public.school_memberships.role
      else excluded.role
    end,
    account_mode = case
      when public.school_memberships.role in ('admin', 'school_admin')
        and invitation.teaching_access then 'both'
      when public.school_memberships.role in ('admin', 'school_admin')
        then 'school_admin'
      else excluded.account_mode
    end;

  if invitation.teaching_access then
    if invitation.workspace_id is not null then
      accepted_workspace_id := invitation.workspace_id;

      insert into public.teacher_workspace_memberships (
        school_id,
        workspace_id,
        user_id,
        role,
        invited_by
      )
      values (
        invitation.school_id,
        invitation.workspace_id,
        current_user_id,
        'educator',
        invitation.invited_by
      )
      on conflict (workspace_id, user_id) do nothing;
    else
      insert into public.teacher_workspaces (school_id, owner_user_id)
      values (invitation.school_id, current_user_id)
      on conflict (school_id, owner_user_id)
      do update set updated_at = now()
      returning id into accepted_workspace_id;
    end if;

    update public.school_memberships
    set current_workspace_id = accepted_workspace_id
    where school_id = invitation.school_id
      and user_id = current_user_id;
  end if;

  if invitation.transfer_ownership then
    if not exists (
      select 1
      from public.schools as current_school
      where current_school.id = invitation.school_id
        and current_school.owner_user_id = invitation.invited_by
    ) then
      raise exception 'This ownership invitation is no longer valid.';
    end if;

    select school.owner_user_id
    into previous_owner_id
    from public.schools as school
    where school.id = invitation.school_id
    for update;

    update public.schools
    set
      owner_user_id = current_user_id,
      updated_at = now()
    where id = invitation.school_id;

    update public.school_memberships
    set is_temporary_owner = false
    where school_id = invitation.school_id
      and user_id = current_user_id;

    update public.school_memberships
    set
      role = 'teacher',
      account_mode = 'teacher',
      is_temporary_owner = false
    where school_id = invitation.school_id
      and user_id = previous_owner_id
      and is_temporary_owner = true;
  end if;

  update public.school_invitations
  set
    auth_user_id = current_user_id,
    status = 'accepted',
    accepted_at = now(),
    updated_at = now()
  where id = invitation.id;

  return query
  select school.id, school.name, accepted_workspace_id
  from public.schools as school
  where school.id = invitation.school_id;
end;
$$;

revoke all on function public.accept_current_school_invitation() from public, anon;
grant execute on function public.accept_current_school_invitation() to authenticated;

commit;
