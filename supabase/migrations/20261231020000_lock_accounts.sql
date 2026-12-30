-- Only an admin can change a role or add an account.

-- 1. A role can only be changed by an admin (or by the server).
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  if public.get_auth_user_role() = 'admin' then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'Only an admin can add a profile' using errcode = '42501';
  end if;
  if new.role is distinct from old.role or new.id is distinct from old.id then
    raise exception 'Only an admin can change a role' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.guard_profile_role() from public, anon, authenticated;

drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role before insert or update on public.profiles
  for each row execute function public.guard_profile_role();

drop policy if exists "Enable system level inserts" on public.profiles;
create policy "Admins can add profiles" on public.profiles for insert to authenticated
  with check (public.get_auth_user_role() = 'admin');

-- 2. A new account needs an invite made by an admin a few minutes before.
create table public.account_invites (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  full_name text,
  role public.user_role not null default 'staff',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.account_invites enable row level security;
revoke all on public.account_invites from anon;
create policy "Admins can manage account invites" on public.account_invites for all to authenticated
  using (public.get_auth_user_role() = 'admin') with check (public.get_auth_user_role() = 'admin');

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare invite public.account_invites;
begin
  delete from public.account_invites
    where email = lower(new.email) and created_at > now() - interval '15 minutes'
    returning * into invite;
  if invite.email is null then
    raise exception 'Accounts are added by an admin in the Timesheet app';
  end if;
  insert into public.profiles (id, email, full_name, role) values (new.id, new.email, invite.full_name, invite.role);
  return new;
end $$;
