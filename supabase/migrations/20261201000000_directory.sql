begin;

create schema app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to anon, authenticated;

create type public.moderation_state as enum ('pending', 'approved', 'rejected');
create type public.availability_code as enum ('open', 'closed', 'temporary', 'break', 'holiday', 'emergency');
create type public.schedule_mode as enum ('hours', 'holiday', 'always');
create type public.report_state as enum ('open', 'resolved', 'dismissed');
create type public.report_reason as enum ('wrongHours', 'wrongContact', 'duplicate', 'other');
create type public.enquiry_state as enum ('new', 'read');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  created_at timestamptz not null default now()
);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.business_categories (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,47}$'),
  name text not null check (char_length(trim(name)) between 1 and 80),
  name_te text not null check (char_length(trim(name_te)) between 1 and 100),
  icon text not null default 'other' check (icon in ('medical','clinics','restaurants','hotels','grocery','supermarkets','clothing','electronics','mobile','bakeries','coffee','produce','salons','hardware','auto','repair','other')),
  tone text not null default 'mint' check (tone in ('mint','rose','peach','lilac','lime','aqua','lavender','blue')),
  position int not null default 100 check (position between 0 and 10000),
  active boolean not null default true
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null references public.business_categories(id),
  name text not null check (char_length(trim(name)) between 1 and 120),
  name_te text check (char_length(name_te) <= 140),
  description text check (char_length(description) <= 2000),
  description_te text check (char_length(description_te) <= 2400),
  address text not null check (char_length(trim(address)) between 1 and 260),
  address_te text check (char_length(address_te) <= 300),
  mandal text not null check (char_length(trim(mandal)) between 1 and 100),
  mandal_te text check (char_length(mandal_te) <= 120),
  village text not null check (char_length(trim(village)) between 1 and 100),
  village_te text check (char_length(village_te) <= 120),
  phone text not null check (phone ~ '^\+?[0-9][0-9 ()-]{6,24}$' and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 7 and 15),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  dine_in boolean not null default false,
  takeaway boolean not null default false,
  moderation public.moderation_state not null default 'pending',
  verified_at timestamptz,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  check (moderation = 'approved' or (verified_at is null and not featured))
);

create table public.business_hours (
  business_id uuid references public.businesses(id) on delete cascade,
  day smallint check (day between 0 and 6),
  mode public.schedule_mode not null default 'hours',
  opens_at time,
  closes_at time,
  primary key (business_id, day),
  check (
    (mode = 'hours' and opens_at is not null and closes_at is not null and opens_at <> closes_at
      and opens_at < time '24:00' and closes_at < time '24:00')
    or (mode <> 'hours' and opens_at is null and closes_at is null)
  )
);

create table public.business_status (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  code public.availability_code not null,
  reported_at timestamptz not null default now()
);

create table public.business_photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  storage_path text not null unique,
  position int not null default 0 check (position between 0 and 1000000),
  check (storage_path ~ ('^' || business_id::text || '/photos/[a-f0-9-]{36}\.(jpg|png|webp)$'))
);

create table public.restaurant_menus (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  name_te text check (char_length(name_te) <= 130),
  description text check (char_length(description) <= 500),
  description_te text check (char_length(description_te) <= 600),
  price numeric(9,2) not null check (price between 0 and 100000),
  storage_path text unique,
  available boolean not null default true,
  position int not null default 0 check (position between 0 and 1000000),
  check (storage_path is null or storage_path ~ ('^' || business_id::text || '/menu/[a-f0-9-]{36}\.(jpg|png|webp)$'))
);

create table public.customer_favourites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create table public.customer_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  business_id uuid not null references public.businesses(id) on delete cascade,
  reason public.report_reason not null,
  message text check (char_length(message) <= 1000),
  status public.report_state not null default 'open',
  created_at timestamptz not null default now()
);
create unique index one_open_report_per_user on public.customer_reports(user_id, business_id) where status = 'open';

create table public.customer_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  reply_email text not null check (char_length(reply_email) <= 254 and reply_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  message text not null check (char_length(trim(message)) between 1 and 1500),
  status public.enquiry_state not null default 'new',
  created_at timestamptz not null default now()
);

create table public.business_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (user_id, business_id)
);

create table public.directory_changes (
  id boolean primary key default true check (id),
  changed_at timestamptz not null default now()
);
insert into public.directory_changes default values;

create index businesses_owner_idx on public.businesses(owner_id);
create index businesses_category_idx on public.businesses(category_id);
create index businesses_public_idx on public.businesses(id) where moderation = 'approved';
create index photos_business_idx on public.business_photos(business_id);
create index menus_business_idx on public.restaurant_menus(business_id);
create index favourites_business_idx on public.customer_favourites(business_id);
create index reports_business_idx on public.customer_reports(business_id);
create index reports_user_idx on public.customer_reports(user_id);
create index enquiries_user_idx on public.customer_enquiries(user_id);
create index enquiries_business_idx on public.customer_enquiries(business_id);
create index reviews_business_idx on public.business_reviews(business_id, created_at desc);

create function app_private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.admin_users where user_id = auth.uid()) $$;

create function app_private.owns_business(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.businesses where id = target and owner_id = auth.uid()) $$;

create function app_private.is_published(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.businesses where id = target and moderation = 'approved') $$;

create function app_private.user_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger create_directory_profile after insert on auth.users
for each row execute function app_private.user_profile();

insert into public.profiles(id, display_name)
select id, left(trim(coalesce(raw_user_meta_data ->> 'display_name', '')), 100) from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.business_categories enable row level security;
alter table public.businesses enable row level security;
alter table public.business_hours enable row level security;
alter table public.business_status enable row level security;
alter table public.business_photos enable row level security;
alter table public.restaurant_menus enable row level security;
alter table public.customer_favourites enable row level security;
alter table public.customer_reports enable row level security;
alter table public.customer_enquiries enable row level security;
alter table public.business_reviews enable row level security;
alter table public.directory_changes enable row level security;

revoke all on public.profiles, public.admin_users, public.business_categories, public.businesses,
  public.business_hours, public.business_status, public.business_photos, public.restaurant_menus,
  public.customer_favourites, public.customer_reports, public.customer_enquiries, public.business_reviews,
  public.directory_changes from public, anon, authenticated;

grant select on public.business_categories, public.directory_changes to anon, authenticated;
grant select on public.profiles, public.businesses, public.business_hours, public.business_status,
  public.business_photos, public.restaurant_menus, public.customer_favourites, public.customer_reports,
  public.customer_enquiries, public.business_reviews to authenticated;
grant update(display_name) on public.profiles to authenticated;
grant insert(id, name, name_te, icon, tone, position, active), update(name, name_te, icon, tone, position, active)
  on public.business_categories to authenticated;
grant delete on public.businesses to authenticated;
grant insert(business_id, storage_path, position), delete on public.business_photos to authenticated;
grant insert(business_id, name, name_te, description, description_te, price, storage_path, available, position),
  update(name, name_te, description, description_te, price, storage_path, available, position), delete
  on public.restaurant_menus to authenticated;
grant insert(business_id), delete on public.customer_favourites to authenticated;
grant insert(business_id, reason, message), update(status) on public.customer_reports to authenticated;
grant insert(business_id, reply_email, message), update(status) on public.customer_enquiries to authenticated;

create policy profile_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profile_edit_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy categories_read on public.business_categories for select to anon, authenticated using (true);
create policy categories_manage on public.business_categories for all to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));

create policy businesses_manage_read on public.businesses for select to authenticated
  using (owner_id = (select auth.uid()) or (select app_private.is_admin()));
create policy businesses_admin_delete on public.businesses for delete to authenticated using ((select app_private.is_admin()));

create policy hours_manage_read on public.business_hours for select to authenticated
  using ((select app_private.is_admin()) or app_private.owns_business(business_id));
create policy statuses_manage_read on public.business_status for select to authenticated
  using ((select app_private.is_admin()) or app_private.owns_business(business_id));

create policy photos_manage on public.business_photos for all to authenticated
  using ((select app_private.is_admin()) or app_private.owns_business(business_id))
  with check ((select app_private.is_admin()) or app_private.owns_business(business_id));
create policy menus_manage on public.restaurant_menus for all to authenticated
  using ((select app_private.is_admin()) or app_private.owns_business(business_id))
  with check ((select app_private.is_admin()) or app_private.owns_business(business_id));

create policy favourites_read on public.customer_favourites for select to authenticated using (user_id = (select auth.uid()));
create policy favourites_save on public.customer_favourites for insert to authenticated
  with check (user_id = (select auth.uid()) and app_private.is_published(business_id));
create policy favourites_remove on public.customer_favourites for delete to authenticated using (user_id = (select auth.uid()));

create policy reports_read on public.customer_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_admin()));
create policy reports_submit on public.customer_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and app_private.is_published(business_id));
create policy reports_moderate on public.customer_reports for update to authenticated
  using ((select app_private.is_admin())) with check ((select app_private.is_admin()));

create policy enquiries_read on public.customer_enquiries for select to authenticated
  using (user_id = (select auth.uid()) or app_private.owns_business(business_id));
create policy enquiries_submit on public.customer_enquiries for insert to authenticated
  with check (user_id = (select auth.uid()) and app_private.is_published(business_id));
create policy enquiries_mark_read on public.customer_enquiries for update to authenticated
  using (app_private.owns_business(business_id)) with check (app_private.owns_business(business_id));

create policy reviews_read_self on public.business_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_admin()));

create policy directory_event_read on public.directory_changes for select to anon, authenticated using (true);

create function public.directory_is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select app_private.is_admin() $$;

create function public.save_directory_business(p_id uuid, p_business jsonb, p_hours jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  administrator boolean := app_private.is_admin();
  old public.businesses;
  item public.businesses;
  identity_changed boolean;
begin
  if actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_id is not null then
    select * into old from public.businesses where id = p_id and (owner_id = actor or administrator) for update;
    if not found then
      raise exception 'Listing access denied' using errcode = '42501';
    end if;
  end if;

  item.category_id := p_business ->> 'category_id';
  if not exists (select 1 from public.business_categories where id = item.category_id
    and (active or id = old.category_id)) then
    raise exception 'Select an active category' using errcode = '23514';
  end if;

  if jsonb_typeof(p_hours) is distinct from 'array' then
    raise exception 'An array of weekly hours is required' using errcode = '23514';
  end if;
  if jsonb_array_length(p_hours) <> 7 then
    raise exception 'Seven days of business hours are required' using errcode = '23514';
  end if;

  item.name := trim(p_business ->> 'name');
  item.name_te := nullif(trim(p_business ->> 'name_te'), '');
  item.description := nullif(trim(p_business ->> 'description'), '');
  item.description_te := nullif(trim(p_business ->> 'description_te'), '');
  item.address := trim(p_business ->> 'address');
  item.address_te := nullif(trim(p_business ->> 'address_te'), '');
  item.mandal := trim(p_business ->> 'mandal');
  item.mandal_te := nullif(trim(p_business ->> 'mandal_te'), '');
  item.village := trim(p_business ->> 'village');
  item.village_te := nullif(trim(p_business ->> 'village_te'), '');
  item.phone := trim(p_business ->> 'phone');
  item.latitude := (p_business ->> 'latitude')::double precision;
  item.longitude := (p_business ->> 'longitude')::double precision;
  item.dine_in := coalesce((p_business ->> 'dine_in')::boolean, false);
  item.takeaway := coalesce((p_business ->> 'takeaway')::boolean, false);

  if p_id is null then
    insert into public.businesses(owner_id, category_id, name, name_te, description, description_te,
      address, address_te, mandal, mandal_te, village, village_te, phone, latitude, longitude, dine_in, takeaway)
    values (actor, item.category_id, item.name, item.name_te, item.description, item.description_te,
      item.address, item.address_te, item.mandal, item.mandal_te, item.village, item.village_te, item.phone,
      item.latitude, item.longitude, item.dine_in, item.takeaway)
    returning id into p_id;
  else
    identity_changed := row(old.category_id, old.name, old.name_te, old.address, old.address_te, old.mandal,
      old.mandal_te, old.village, old.village_te, old.phone, old.latitude, old.longitude) is distinct from
      row(item.category_id, item.name, item.name_te, item.address, item.address_te, item.mandal,
      item.mandal_te, item.village, item.village_te, item.phone, item.latitude, item.longitude);

    update public.businesses set category_id = item.category_id, name = item.name, name_te = item.name_te,
      description = item.description, description_te = item.description_te, address = item.address, address_te = item.address_te,
      mandal = item.mandal, mandal_te = item.mandal_te, village = item.village, village_te = item.village_te,
      phone = item.phone, latitude = item.latitude, longitude = item.longitude,
      dine_in = item.dine_in, takeaway = item.takeaway, updated_at = statement_timestamp(),
      moderation = case when not administrator and (identity_changed or old.moderation = 'rejected')
        then 'pending'::public.moderation_state else old.moderation end,
      verified_at = case when identity_changed then null else old.verified_at end,
      featured = case when identity_changed then false else old.featured end
    where id = p_id;
  end if;

  delete from public.business_hours where business_id = p_id;
  insert into public.business_hours(business_id, day, mode, opens_at, closes_at)
  select p_id, entry.day, entry.mode, entry.opens_at, entry.closes_at
  from jsonb_to_recordset(p_hours) as entry(day smallint, mode public.schedule_mode, opens_at time, closes_at time);
  return p_id;
end;
$$;

create function public.report_business_status(p_id uuid, p_code public.availability_code) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.businesses where id = p_id and owner_id = auth.uid() for update;
  if not found then
    raise exception 'Only the listing owner can report availability' using errcode = '42501';
  end if;
  insert into public.business_status(business_id, code, reported_at)
  values (p_id, p_code, clock_timestamp())
  on conflict (business_id) do update set code = excluded.code, reported_at = excluded.reported_at;
end;
$$;

create function public.moderate_directory_business(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  case p_action
    when 'approved' then
      update public.businesses set moderation = 'approved', updated_at = clock_timestamp() where id = p_id;
    when 'rejected' then
      update public.businesses set moderation = 'rejected', verified_at = null, featured = false,
        updated_at = clock_timestamp() where id = p_id;
    when 'verify' then
      update public.businesses set verified_at = coalesce(verified_at, clock_timestamp()),
        updated_at = clock_timestamp() where id = p_id and moderation = 'approved';
    when 'unverify' then
      update public.businesses set verified_at = null, updated_at = clock_timestamp() where id = p_id;
    when 'feature' then
      update public.businesses set featured = true, updated_at = clock_timestamp()
      where id = p_id and moderation = 'approved';
    when 'unfeature' then
      update public.businesses set featured = false, updated_at = clock_timestamp() where id = p_id;
    else raise exception 'Invalid moderation action' using errcode = '22023';
  end case;
  if not found then raise exception 'Listing is unavailable for that action' using errcode = 'P0002'; end if;
end;
$$;

create function public.save_directory_review(p_id uuid, p_rating smallint, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not app_private.is_published(p_id) then
    raise exception 'Review access denied' using errcode = '42501';
  end if;
  insert into public.business_reviews(user_id, business_id, rating, body)
  values (auth.uid(), p_id, p_rating, trim(p_body))
  on conflict (user_id, business_id) do update set rating = excluded.rating, body = excluded.body, created_at = now();
end;
$$;

create function app_private.listing_document(b public.businesses) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'category_id', b.category_id, 'name', b.name, 'name_te', b.name_te,
    'description', b.description, 'description_te', b.description_te,
    'address', b.address, 'address_te', b.address_te, 'mandal', b.mandal, 'mandal_te', b.mandal_te,
    'village', b.village, 'village_te', b.village_te, 'phone', b.phone,
    'latitude', b.latitude, 'longitude', b.longitude, 'dine_in', b.dine_in, 'takeaway', b.takeaway,
    'verified_at', b.verified_at, 'featured', b.featured, 'updated_at', b.updated_at,
    'status', (select jsonb_build_object(
      'code', case when s.reported_at >= b.verified_at and s.reported_at <= statement_timestamp()
        and s.reported_at + interval '4 hours' > statement_timestamp() then s.code::text else 'unconfirmed' end,
      'reported_at', s.reported_at,
      'expires_at', s.reported_at + interval '4 hours'
    ) from public.business_status s where s.business_id = b.id),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('day', h.day, 'mode', h.mode, 'opens_at', h.opens_at,
      'closes_at', h.closes_at) order by h.day) from public.business_hours h where h.business_id = b.id), '[]'::jsonb),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'storage_path', p.storage_path, 'position', p.position)
      order by p.position, p.id) from public.business_photos p where p.business_id = b.id), '[]'::jsonb),
    'menu', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'name_te', m.name_te,
      'description', m.description, 'description_te', m.description_te, 'price', m.price, 'storage_path', m.storage_path,
      'available', m.available, 'position', m.position) order by m.position, m.id)
      from public.restaurant_menus m where m.business_id = b.id), '[]'::jsonb)
  )
$$;

create function public.directory_catalog(p_after uuid default null, p_limit int default 100) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'server_time', statement_timestamp(),
    'businesses', coalesce(jsonb_agg(app_private.listing_document(page) order by page.id), '[]'::jsonb)
  )
  from (
    select b.* from public.businesses b
    where b.moderation = 'approved' and (p_after is null or b.id > p_after)
    order by b.id limit greatest(1, least(200, coalesce(p_limit, 100)))
  ) page
$$;

create function public.directory_reviews(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating,
    'body', r.body, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from (
    select id, rating, body, created_at from public.business_reviews
    where business_id = p_id and app_private.is_published(p_id)
    order by created_at desc limit 50
  ) r
$$;

create function app_private.notify_directory_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.directory_changes set changed_at = clock_timestamp() where id;
  return null;
end;
$$;

-- Keep the Realtime payload free of listing, account and moderation data.
create trigger directory_business_change after insert or update or delete on public.businesses
for each statement execute function app_private.notify_directory_change();
create trigger directory_category_change after insert or update or delete on public.business_categories
for each statement execute function app_private.notify_directory_change();
create trigger directory_status_change after insert or update or delete on public.business_status
for each statement execute function app_private.notify_directory_change();
create trigger directory_photo_change after insert or update or delete on public.business_photos
for each statement execute function app_private.notify_directory_change();
create trigger directory_menu_change after insert or update or delete on public.restaurant_menus
for each statement execute function app_private.notify_directory_change();

alter publication supabase_realtime add table public.directory_changes;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('directory-media', 'directory-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create function app_private.media_owned(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app_private.is_admin() or exists (
    select 1 from public.businesses
    where id = case when split_part(object_name, '/', 1) ~
      '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
      then split_part(object_name, '/', 1)::uuid else null end and owner_id = auth.uid()
  )
$$;

create function app_private.media_published(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.business_photos p join public.businesses b on b.id = p.business_id
    where p.storage_path = object_name and b.moderation = 'approved'
  ) or exists (
    select 1 from public.restaurant_menus m join public.businesses b on b.id = m.business_id
    where m.storage_path = object_name and b.moderation = 'approved'
  )
$$;

create policy directory_media_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'directory-media' and (app_private.media_owned(name) or app_private.media_published(name)));
create policy directory_media_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'directory-media' and name ~
    '^[a-f0-9-]{36}/(photos|menu)/[a-f0-9-]{36}\.(jpg|png|webp)$' and app_private.media_owned(name));
create policy directory_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'directory-media' and app_private.media_owned(name));

revoke all on all functions in schema app_private from public, anon, authenticated;
grant execute on function app_private.is_admin(), app_private.owns_business(uuid), app_private.is_published(uuid) to authenticated;
grant execute on function app_private.media_owned(text), app_private.media_published(text) to anon, authenticated;

revoke all on function public.directory_is_admin(), public.save_directory_business(uuid,jsonb,jsonb),
  public.report_business_status(uuid,public.availability_code), public.moderate_directory_business(uuid,text),
  public.save_directory_review(uuid,smallint,text), public.directory_catalog(uuid,int),
  public.directory_reviews(uuid) from public, anon, authenticated;
grant execute on function public.directory_is_admin(), public.save_directory_business(uuid,jsonb,jsonb),
  public.report_business_status(uuid,public.availability_code), public.moderate_directory_business(uuid,text),
  public.save_directory_review(uuid,smallint,text) to authenticated;
grant execute on function public.directory_catalog(uuid,int), public.directory_reviews(uuid) to anon, authenticated;

insert into public.business_categories(id, name, name_te, icon, tone, position) values
  ('medical', 'Medical Stores', 'మందుల దుకాణాలు', 'medical', 'mint', 0),
  ('clinics', 'Hospitals & Clinics', 'ఆసుపత్రులు, క్లినిక్‌లు', 'clinics', 'rose', 10),
  ('restaurants', 'Restaurants', 'రెస్టారెంట్లు', 'restaurants', 'peach', 20),
  ('hotels', 'Hotels', 'హోటళ్లు', 'hotels', 'lilac', 30),
  ('grocery', 'Grocery Stores', 'కిరాణా దుకాణాలు', 'grocery', 'lime', 40),
  ('supermarkets', 'Supermarkets', 'సూపర్‌మార్కెట్లు', 'supermarkets', 'aqua', 50),
  ('clothing', 'Clothing Shops', 'బట్టల దుకాణాలు', 'clothing', 'lavender', 60),
  ('electronics', 'Electronics Shops', 'ఎలక్ట్రానిక్స్ దుకాణాలు', 'electronics', 'blue', 70),
  ('mobile', 'Mobile Shops', 'మొబైల్ దుకాణాలు', 'mobile', 'blue', 80),
  ('bakeries', 'Bakeries', 'బేకరీలు', 'bakeries', 'peach', 90),
  ('coffee', 'Tea & Coffee Shops', 'టీ, కాఫీ దుకాణాలు', 'coffee', 'peach', 100),
  ('produce', 'Fruits & Vegetables', 'పండ్లు, కూరగాయలు', 'produce', 'lime', 110),
  ('salons', 'Salons', 'సెలూన్లు', 'salons', 'lilac', 120),
  ('hardware', 'Hardware Shops', 'హార్డ్‌వేర్ దుకాణాలు', 'hardware', 'aqua', 130),
  ('auto', 'Automobile Services', 'వాహన సేవలు', 'auto', 'blue', 140),
  ('repair', 'Repair Centers', 'మరమ్మత్తు కేంద్రాలు', 'repair', 'mint', 150),
  ('other', 'Other Local Businesses', 'ఇతర స్థానిక వ్యాపారాలు', 'other', 'lavender', 160);

commit;
