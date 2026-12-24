begin;

-- Allow 'status_reminder' in public.notifications
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind = any (array[
    'new_registration',
    'registration_approved',
    'registration_rejected',
    'status_updated',
    'status_reminder'
  ]));

-- Smart daily 10-minute-before reminder settings per shop owner
create table if not exists public.owner_status_reminders (
  shop_id uuid primary key references public.businesses(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  usual_open_time time,
  usual_close_time time,
  lead_minutes integer not null default 10 check (lead_minutes between 1 and 60),
  last_notified_open_date date,
  last_notified_close_date date,
  updated_at timestamptz not null default now()
);

create index if not exists owner_status_reminders_owner_idx
  on public.owner_status_reminders (owner_id);

alter table public.owner_status_reminders enable row level security;

drop policy if exists owner_reminders_select on public.owner_status_reminders;
create policy owner_reminders_select
  on public.owner_status_reminders
  for select
  to authenticated
  using (owner_id = (select auth.uid()) or (select app_private.is_admin()));

drop policy if exists owner_reminders_insert on public.owner_status_reminders;
create policy owner_reminders_insert
  on public.owner_status_reminders
  for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and app_private.owns_business(shop_id)
  );

drop policy if exists owner_reminders_update on public.owner_status_reminders;
create policy owner_reminders_update
  on public.owner_status_reminders
  for update
  to authenticated
  using (owner_id = (select auth.uid()) or (select app_private.is_admin()))
  with check (owner_id = (select auth.uid()) or (select app_private.is_admin()));

drop policy if exists owner_reminders_delete on public.owner_status_reminders;
create policy owner_reminders_delete
  on public.owner_status_reminders
  for delete
  to authenticated
  using (owner_id = (select auth.uid()) or (select app_private.is_admin()));

grant select, insert, update, delete on public.owner_status_reminders to authenticated;

commit;
