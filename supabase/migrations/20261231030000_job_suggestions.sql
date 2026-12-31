-- Days a colleague was down to work in the studio calendars, so they only have to confirm them.
-- A suggestion is never pay: it becomes an entry only when the person saves one.

create table public.calendar_sources (
  calendar_id text primary key,
  kind text not null check (kind in ('jobs', 'studio', 'own')),
  user_id uuid references public.profiles (id),
  starts_with text[],
  check (kind <> 'own' or (user_id is not null and cardinality(starts_with) > 0))
);
create table public.calendar_phrases (
  phrase text primary key check (btrim(phrase) = phrase and phrase <> ''),
  user_id uuid references public.profiles (id) -- empty: looks like a colleague's name but is not
);
create table public.job_suggestions (
  event_key text not null,
  user_id uuid not null references public.profiles (id),
  date date not null,
  title text not null,
  note text,
  dismissed_at timestamptz,
  primary key (event_key, user_id)
);
create table public.calendar_unknowns (
  event_key text not null,
  word text not null, -- empty when the calendar names nobody
  date date not null,
  title text not null,
  primary key (event_key, word)
);
create index job_suggestions_user_date on public.job_suggestions (user_id, date);

alter table public.calendar_sources enable row level security;
alter table public.calendar_phrases enable row level security;
alter table public.job_suggestions enable row level security;
alter table public.calendar_unknowns enable row level security;
revoke all on public.calendar_sources, public.calendar_phrases, public.job_suggestions, public.calendar_unknowns from anon, authenticated;
grant select, insert, update, delete on public.calendar_phrases to authenticated;
grant select on public.job_suggestions, public.calendar_unknowns to authenticated;
grant update (dismissed_at) on public.job_suggestions to authenticated;

create policy "Admins can manage calendar names" on public.calendar_phrases for all to authenticated
  using (public.get_auth_user_role() = 'admin') with check (public.get_auth_user_role() = 'admin');
create policy "Admins see names not recognised" on public.calendar_unknowns for select to authenticated
  using (public.get_auth_user_role() = 'admin');
create policy "People see their own suggestions" on public.job_suggestions for select to authenticated
  using (user_id = auth.uid() or public.get_auth_user_role() in ('admin', 'manager'));
create policy "People can put away their own suggestions" on public.job_suggestions for update to authenticated
  using (user_id = auth.uid() or public.get_auth_user_role() in ('admin', 'manager'))
  with check (user_id = auth.uid() or public.get_auth_user_role() in ('admin', 'manager'));

-- The calendar reader sends everything it found for a stretch of days. What is no longer in the calendar goes.
create function public.save_job_suggestions(p_from date, p_to date, p_rows jsonb, p_unknown jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare saved integer;
begin
  create temporary table incoming on commit drop as
    select r.event_key, r.user_id, r.date, r.title, r.note
    from jsonb_to_recordset(p_rows) as r (event_key text, user_id uuid, date date, title text, note text)
    where r.date between p_from and p_to;
  insert into public.job_suggestions as s (event_key, user_id, date, title, note)
    select i.event_key, i.user_id, i.date, i.title, i.note from pg_temp.incoming i
    on conflict (event_key, user_id) do update
      set date = excluded.date, title = excluded.title, note = excluded.note,
          dismissed_at = case when s.date = excluded.date then s.dismissed_at end;
  get diagnostics saved = row_count;
  delete from public.job_suggestions s
    where s.date between p_from and p_to
      and not exists (select 1 from pg_temp.incoming i where i.event_key = s.event_key and i.user_id = s.user_id);
  drop table pg_temp.incoming;

  delete from public.calendar_unknowns where date between p_from and p_to;
  insert into public.calendar_unknowns (event_key, word, date, title)
    select u.event_key, u.word, u.date, u.title
    from jsonb_to_recordset(p_unknown) as u (event_key text, word text, date date, title text)
    where u.date between p_from and p_to
    on conflict (event_key, word) do update set date = excluded.date, title = excluded.title;
  return saved;
end $$;
revoke execute on function public.save_job_suggestions(date, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_job_suggestions(date, date, jsonb, jsonb) to service_role;
