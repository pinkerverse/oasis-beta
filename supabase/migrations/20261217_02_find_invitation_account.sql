begin;

create or replace function public.find_invitation_account(invited_email text)
returns table (account_id uuid, has_school_access boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select account.id, exists (
    select 1 from public.school_memberships as membership
    where membership.user_id = account.id
  )
  from auth.users as account
  where lower(account.email) = lower(trim(invited_email))
  limit 1;
$$;

revoke all on function public.find_invitation_account(text) from public, anon, authenticated;
grant execute on function public.find_invitation_account(text) to service_role;

commit;
