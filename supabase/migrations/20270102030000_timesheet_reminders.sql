-- Reminders for jobs in the calendar that have no Timesheet entry, and a daily report for the admin.
-- Nothing is sent until an admin turns it on in the app.

-- Phones that may be sent notifications. A phone belongs to whoever signed in on it last.
create table public.push_devices (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[^\]]+\]$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices (user_id);

create table public.reminder_settings (
  id boolean primary key default true check (id), -- one row only
  enabled boolean not null default false,
  start_date date, -- jobs before this day are never reminded
  run_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') -- lets the schedule in, and nobody else
);
insert into public.reminder_settings default values;

-- Reminders that were really sent.
create table public.timesheet_reminders (
  event_key text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  times integer not null default 1,
  last_at timestamptz not null default now(),
  reported_at timestamptz, -- when the admin was told that it was filled in after all
  primary key (event_key, user_id, date)
);
create table public.reminder_runs (
  day date primary key, -- so that a day is never done twice
  started_at timestamptz not null default now(),
  result jsonb
);
create table public.push_tickets (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now()
);

alter table public.push_devices enable row level security;
alter table public.reminder_settings enable row level security;
alter table public.timesheet_reminders enable row level security;
alter table public.reminder_runs enable row level security;
alter table public.push_tickets enable row level security;
revoke all on public.push_devices, public.reminder_settings, public.timesheet_reminders, public.reminder_runs, public.push_tickets from anon, authenticated;
-- The token itself and the run key are never readable from an app.
grant select (user_id, platform, updated_at) on public.push_devices to authenticated;
grant select (id, enabled, start_date) on public.reminder_settings to authenticated;
grant select on public.timesheet_reminders to authenticated;

create policy "See own phones, admins see all" on public.push_devices for select to authenticated
  using (user_id = auth.uid() or public.get_auth_user_role() in ('admin', 'manager'));
create policy "Admins see the reminder setting" on public.reminder_settings for select to authenticated
  using (public.get_auth_user_role() in ('admin', 'manager'));
create policy "Admins see reminders" on public.timesheet_reminders for select to authenticated
  using (public.get_auth_user_role() in ('admin', 'manager'));

create function public.register_push_device(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  insert into public.push_devices (token, user_id, platform) values (p_token, auth.uid(), left(p_platform, 20))
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create function public.unregister_push_device(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_devices where token = p_token and user_id = auth.uid();
$$;

-- Turning it on starts from that day, so old jobs do not all ring at once.
create function public.set_timesheet_reminders(p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.get_auth_user_role() is distinct from 'admin' then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;
  update public.reminder_settings
    set start_date = case when p_on and not enabled then (now() at time zone 'Asia/Hong_Kong')::date else start_date end, enabled = p_on
    where id;
end $$;

revoke execute on function public.register_push_device(text, text), public.unregister_push_device(text), public.set_timesheet_reminders(boolean) from public, anon;
grant execute on function public.register_push_device(text, text), public.unregister_push_device(text), public.set_timesheet_reminders(boolean) to authenticated;
