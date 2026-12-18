begin;

-- 1. Extend Users (public.profiles) with role, approval status, mobile, and rejection reason
alter table public.profiles
  add column if not exists mobile text,
  add column if not exists role text not null default 'PUBLIC_USER',
  add column if not exists account_status text not null default 'APPROVED',
  add column if not exists rejection_reason text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check') then
    alter table public.profiles add constraint profiles_role_check
      check (role in ('ADMIN', 'SHOP_OWNER', 'PUBLIC_USER'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_account_status_check') then
    alter table public.profiles add constraint profiles_account_status_check
      check (account_status in ('PENDING', 'APPROVED', 'REJECTED'));
  end if;
end $$;

-- Preserve existing administrators and approved shop owners
update public.profiles p
set role = 'ADMIN', account_status = 'APPROVED'
where exists (select 1 from public.admin_users a where a.user_id = p.id);

update public.profiles p
set role = 'SHOP_OWNER',
    account_status = case
      when exists (select 1 from public.businesses b where b.owner_id = p.id and b.moderation = 'approved') then 'APPROVED'
      when exists (select 1 from public.businesses b where b.owner_id = p.id and b.moderation = 'rejected') then 'REJECTED'
      else 'PENDING'
    end
where role = 'PUBLIC_USER'
  and exists (select 1 from public.businesses b where b.owner_id = p.id);

-- 2. Extend Shops (public.businesses) with district and Google Maps URL
alter table public.businesses
  add column if not exists district text not null default 'Alluri Sitharama Raju',
  add column if not exists google_maps_url text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_google_maps_url_check') then
    alter table public.businesses add constraint businesses_google_maps_url_check
      check (google_maps_url is null or google_maps_url ~ '^https?://.+');
  end if;
end $$;

-- 3. Registration Requests table
create table if not exists public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  shop_id uuid not null unique references public.businesses(id) on delete cascade,
  owner_name text not null check (char_length(trim(owner_name)) between 1 and 100),
  mobile text not null check (mobile ~ '^\+?[0-9][0-9 ()-]{6,24}$' and char_length(regexp_replace(mobile, '[^0-9]', '', 'g')) between 7 and 15),
  email text not null check (char_length(email) <= 254),
  shop_name text not null check (char_length(trim(shop_name)) between 1 and 120),
  category_id text not null references public.business_categories(id),
  shop_address text not null check (char_length(trim(shop_address)) between 1 and 260),
  village text not null check (char_length(trim(village)) between 1 and 100),
  district text not null check (char_length(trim(district)) between 1 and 100),
  google_maps_url text check (google_maps_url is null or google_maps_url ~ '^https?://.+'),
  status public.moderation_state not null default 'pending',
  rejection_reason text check (char_length(rejection_reason) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reg_requests_user_idx on public.registration_requests(user_id);
create index if not exists reg_requests_status_idx on public.registration_requests(status, created_at desc);

-- 4. Shop Status History table
create table if not exists public.shop_status_history (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  status public.availability_code not null,
  changed_at timestamptz not null default now()
);

create index if not exists status_history_shop_idx on public.shop_status_history(shop_id, changed_at desc);

-- 5. Notifications table (Admin new registration + Owner approval/rejection/status updates)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references auth.users(id) on delete cascade,
  recipient_role text not null check (recipient_role in ('ADMIN', 'SHOP_OWNER')),
  shop_id uuid references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('new_registration', 'registration_approved', 'registration_rejected', 'status_updated')),
  title text not null check (char_length(trim(title)) between 1 and 140),
  message text not null check (char_length(trim(message)) between 1 and 600),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_role_idx on public.notifications(recipient_role, created_at desc);

-- Row-Level Security for new tables and admin profile visibility
alter table public.registration_requests enable row level security;
alter table public.shop_status_history enable row level security;
alter table public.notifications enable row level security;

revoke all on public.registration_requests, public.shop_status_history, public.notifications from public, anon, authenticated;
grant select on public.registration_requests, public.shop_status_history, public.notifications to authenticated;
grant update(read) on public.notifications to authenticated;

drop policy if exists profile_self on public.profiles;
create policy profile_self on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select app_private.is_admin()));

drop policy if exists registration_requests_read on public.registration_requests;
create policy registration_requests_read on public.registration_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_admin()));

drop policy if exists status_history_read on public.shop_status_history;
create policy status_history_read on public.shop_status_history for select to authenticated
  using ((select app_private.is_admin()) or app_private.owns_business(shop_id));

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()) or (recipient_role = 'ADMIN' and (select app_private.is_admin())));

drop policy if exists notifications_mark_read on public.notifications;
create policy notifications_mark_read on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()) or (recipient_role = 'ADMIN' and (select app_private.is_admin())))
  with check (recipient_id = (select auth.uid()) or (recipient_role = 'ADMIN' and (select app_private.is_admin())));

-- Helper to create a pending owner shop + registration request + admin alert atomically
create or replace function app_private.create_owner_registration(
  p_user_id uuid,
  p_email text,
  p_owner_name text,
  p_mobile text,
  p_shop jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_category_id text := trim(coalesce(p_shop ->> 'category_id', ''));
  v_shop_name text := trim(coalesce(p_shop ->> 'name', ''));
  v_address text := trim(coalesce(p_shop ->> 'address', ''));
  v_village text := trim(coalesce(p_shop ->> 'village', ''));
  v_district text := coalesce(nullif(trim(coalesce(p_shop ->> 'district', '')), ''), 'Alluri Sitharama Raju');
  v_maps_url text := nullif(trim(coalesce(p_shop ->> 'google_maps_url', '')), '');
  v_lat double precision := nullif(trim(coalesce(p_shop ->> 'latitude', '')), '')::double precision;
  v_lng double precision := nullif(trim(coalesce(p_shop ->> 'longitude', '')), '')::double precision;
  v_opens time := coalesce(nullif(trim(coalesce(p_shop ->> 'opens_at', '')), '')::time, time '09:00');
  v_closes time := coalesce(nullif(trim(coalesce(p_shop ->> 'closes_at', '')), '')::time, time '20:00');
  v_day int;
begin
  if char_length(trim(coalesce(p_owner_name, ''))) < 1 then
    raise exception 'Owner full name is required' using errcode = '23514';
  end if;
  if not exists (select 1 from public.business_categories where id = v_category_id and active) then
    raise exception 'Select an active shop category' using errcode = '23514';
  end if;
  if v_opens = v_closes then
    v_opens := time '09:00';
    v_closes := time '20:00';
  end if;

  insert into public.profiles(id, display_name, mobile, role, account_status, rejection_reason)
  values (p_user_id, left(trim(p_owner_name), 100), trim(p_mobile), 'SHOP_OWNER', 'PENDING', null)
  on conflict (id) do update set
    display_name = excluded.display_name,
    mobile = excluded.mobile,
    role = case when public.profiles.role = 'ADMIN' then 'ADMIN' else 'SHOP_OWNER' end,
    account_status = case when public.profiles.account_status = 'APPROVED' then 'APPROVED' else 'PENDING' end,
    rejection_reason = null;

  insert into public.businesses(
    owner_id, category_id, name, address, mandal, village, district, phone,
    google_maps_url, latitude, longitude, moderation, verified_at, featured
  )
  values (
    p_user_id, v_category_id, left(v_shop_name, 120), left(v_address, 260),
    left(v_village, 100), left(v_village, 100), left(v_district, 100),
    trim(p_mobile), v_maps_url, v_lat, v_lng, 'pending', null, false
  )
  returning id into v_shop_id;

  for v_day in 0..6 loop
    insert into public.business_hours(business_id, day, mode, opens_at, closes_at)
    values (v_shop_id, v_day, 'hours', v_opens, v_closes);
  end loop;

  insert into public.registration_requests(
    user_id, shop_id, owner_name, mobile, email, shop_name, category_id,
    shop_address, village, district, google_maps_url, status
  )
  values (
    p_user_id, v_shop_id, left(trim(p_owner_name), 100), trim(p_mobile),
    coalesce(nullif(trim(p_email), ''), ''), left(v_shop_name, 120), v_category_id,
    left(v_address, 260), left(v_village, 100), left(v_district, 100), v_maps_url, 'pending'
  );

  insert into public.notifications(recipient_role, shop_id, kind, title, message)
  values (
    'ADMIN',
    v_shop_id,
    'new_registration',
    'New shop registration request',
    left(trim(p_owner_name) || ' requested approval for ' || v_shop_name || ' (' || v_village || ').', 600)
  );

  return v_shop_id;
end;
$$;

-- Automatically handle profile & pending shop registration on Supabase Auth sign-up
create or replace function app_private.user_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := coalesce(new.raw_user_meta_data ->> 'role', 'PUBLIC_USER');
  v_display text := left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100);
  v_mobile text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'mobile', '')), '');
  v_shop jsonb := new.raw_user_meta_data -> 'pending_shop';
begin
  if v_role = 'SHOP_OWNER' and jsonb_typeof(v_shop) = 'object' then
    perform app_private.create_owner_registration(new.id, new.email, v_display, coalesce(v_mobile, ''), v_shop);
  else
    insert into public.profiles(id, display_name, mobile, role, account_status)
    values (
      new.id,
      v_display,
      v_mobile,
      case when v_role = 'SHOP_OWNER' then 'SHOP_OWNER' else 'PUBLIC_USER' end,
      case when v_role = 'SHOP_OWNER' then 'PENDING' else 'APPROVED' end
    )
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

-- Signed-in owner registration RPC (when user already holds a session)
create or replace function public.register_shop_owner(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_shop_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select email into v_email from auth.users where id = v_uid;
  v_shop_id := app_private.create_owner_registration(
    v_uid,
    v_email,
    p_payload ->> 'owner_name',
    p_payload ->> 'mobile',
    p_payload -> 'shop'
  );
  return jsonb_build_object('shop_id', v_shop_id, 'status', 'PENDING');
end;
$$;

-- Admin approve/reject registration request RPC
create or replace function public.review_registration_request(
  p_request_id uuid,
  p_action text,
  p_reason text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_req public.registration_requests;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not app_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into v_req from public.registration_requests where id = p_request_id for update;
  if not found then
    raise exception 'Registration request not found' using errcode = 'P0002';
  end if;

  if p_action = 'approved' then
    update public.registration_requests
      set status = 'approved', rejection_reason = null, reviewed_by = auth.uid(),
          reviewed_at = clock_timestamp(), updated_at = clock_timestamp()
      where id = p_request_id;
    update public.profiles
      set account_status = 'APPROVED',
          role = case when role = 'ADMIN' then 'ADMIN' else 'SHOP_OWNER' end,
          rejection_reason = null
      where id = v_req.user_id;
    update public.businesses
      set moderation = 'approved',
          verified_at = coalesce(verified_at, clock_timestamp()),
          updated_at = clock_timestamp()
      where id = v_req.shop_id;
    insert into public.notifications(recipient_id, recipient_role, shop_id, kind, title, message)
    values (
      v_req.user_id, 'SHOP_OWNER', v_req.shop_id, 'registration_approved',
      'Registration approved',
      left('Your shop "' || v_req.shop_name || '" has been approved by Admin. You can now update OPEN/CLOSED status.', 600)
    );
  elsif p_action = 'rejected' then
    update public.registration_requests
      set status = 'rejected', rejection_reason = v_reason, reviewed_by = auth.uid(),
          reviewed_at = clock_timestamp(), updated_at = clock_timestamp()
      where id = p_request_id;
    update public.profiles
      set account_status = 'REJECTED', rejection_reason = v_reason
      where id = v_req.user_id
        and not exists (select 1 from public.businesses b where b.owner_id = v_req.user_id and b.moderation = 'approved');
    update public.businesses
      set moderation = 'rejected', verified_at = null, featured = false, updated_at = clock_timestamp()
      where id = v_req.shop_id;
    insert into public.notifications(recipient_id, recipient_role, shop_id, kind, title, message)
    values (
      v_req.user_id, 'SHOP_OWNER', v_req.shop_id, 'registration_rejected',
      'Registration rejected',
      left('Your registration for "' || v_req.shop_name || '" was rejected.' ||
        case when v_reason is not null then ' Reason: ' || v_reason else '' end, 600)
    );
  else
    raise exception 'Invalid review action' using errcode = '22023';
  end if;
end;
$$;

-- Keep moderate_directory_business synced with registration_requests & profiles
create or replace function public.moderate_directory_business(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_req_id uuid;
  v_owner_id uuid;
  v_shop_name text;
begin
  if not app_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select id into v_req_id from public.registration_requests where shop_id = p_id;
  if v_req_id is not null and p_action in ('approved', 'rejected') then
    perform public.review_registration_request(v_req_id, p_action, null);
    return;
  end if;

  select owner_id, name into v_owner_id, v_shop_name from public.businesses where id = p_id;
  case p_action
    when 'approved' then
      update public.businesses set moderation = 'approved', updated_at = clock_timestamp() where id = p_id;
      update public.profiles set account_status = 'APPROVED',
        role = case when role = 'ADMIN' then 'ADMIN' else 'SHOP_OWNER' end where id = v_owner_id;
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

-- Enforce approved owner & approved shop on status updates + record Shop Status History & Notification
create or replace function public.report_business_status(p_id uuid, p_code public.availability_code) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_shop public.businesses;
  v_account_status text;
begin
  select * into v_shop from public.businesses where id = p_id and owner_id = auth.uid() for update;
  if not found then
    raise exception 'Only the listing owner can report availability' using errcode = '42501';
  end if;
  select account_status into v_account_status from public.profiles where id = auth.uid();
  if v_shop.moderation <> 'approved' or coalesce(v_account_status, 'PENDING') <> 'APPROVED' then
    raise exception 'Admin approval required before updating shop status' using errcode = '42501';
  end if;

  insert into public.business_status(business_id, code, reported_at)
  values (p_id, p_code, clock_timestamp())
  on conflict (business_id) do update set code = excluded.code, reported_at = excluded.reported_at;

  insert into public.shop_status_history(shop_id, user_id, status, changed_at)
  values (p_id, auth.uid(), p_code, clock_timestamp());

  insert into public.notifications(recipient_id, recipient_role, shop_id, kind, title, message)
  values (
    auth.uid(), 'SHOP_OWNER', p_id, 'status_updated',
    'Shop status updated',
    left(v_shop.name || ' is now marked ' || upper(p_code::text) || '.', 600)
  );
end;
$$;

-- Extend save_directory_business to handle district and google_maps_url
create or replace function public.save_directory_business(p_id uuid, p_business jsonb, p_hours jsonb) returns uuid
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
  item.district := coalesce(nullif(trim(coalesce(p_business ->> 'district', '')), ''), 'Alluri Sitharama Raju');
  item.google_maps_url := nullif(trim(coalesce(p_business ->> 'google_maps_url', '')), '');
  item.phone := trim(p_business ->> 'phone');
  item.latitude := (p_business ->> 'latitude')::double precision;
  item.longitude := (p_business ->> 'longitude')::double precision;
  item.dine_in := coalesce((p_business ->> 'dine_in')::boolean, false);
  item.takeaway := coalesce((p_business ->> 'takeaway')::boolean, false);

  if p_id is null then
    insert into public.businesses(owner_id, category_id, name, name_te, description, description_te,
      address, address_te, mandal, mandal_te, village, village_te, district, google_maps_url,
      phone, latitude, longitude, dine_in, takeaway)
    values (actor, item.category_id, item.name, item.name_te, item.description, item.description_te,
      item.address, item.address_te, item.mandal, item.mandal_te, item.village, item.village_te,
      item.district, item.google_maps_url, item.phone, item.latitude, item.longitude, item.dine_in, item.takeaway)
    returning id into p_id;
  else
    identity_changed := row(old.category_id, old.name, old.name_te, old.address, old.address_te, old.mandal,
      old.mandal_te, old.village, old.village_te, old.district, old.google_maps_url, old.phone, old.latitude, old.longitude) is distinct from
      row(item.category_id, item.name, item.name_te, item.address, item.address_te, item.mandal,
      item.mandal_te, item.village, item.village_te, item.district, item.google_maps_url, item.phone, item.latitude, item.longitude);

    update public.businesses set category_id = item.category_id, name = item.name, name_te = item.name_te,
      description = item.description, description_te = item.description_te, address = item.address, address_te = item.address_te,
      mandal = item.mandal, mandal_te = item.mandal_te, village = item.village, village_te = item.village_te,
      district = item.district, google_maps_url = item.google_maps_url,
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

-- Include district & google_maps_url in public directory catalog
create or replace function app_private.listing_document(b public.businesses) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'category_id', b.category_id, 'name', b.name, 'name_te', b.name_te,
    'description', b.description, 'description_te', b.description_te,
    'address', b.address, 'address_te', b.address_te, 'mandal', b.mandal, 'mandal_te', b.mandal_te,
    'village', b.village, 'village_te', b.village_te, 'district', b.district, 'google_maps_url', b.google_maps_url,
    'phone', b.phone, 'latitude', b.latitude, 'longitude', b.longitude, 'dine_in', b.dine_in, 'takeaway', b.takeaway,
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

-- Trigger Realtime notification updates when requests or notifications change
drop trigger if exists directory_reg_request_change on public.registration_requests;
create trigger directory_reg_request_change after insert or update or delete on public.registration_requests
for each statement execute function app_private.notify_directory_change();

drop trigger if exists directory_notification_change on public.notifications;
create trigger directory_notification_change after insert or update on public.notifications
for each statement execute function app_private.notify_directory_change();

-- Grant execution rights on new functions
revoke all on function app_private.create_owner_registration(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.register_shop_owner(jsonb), public.review_registration_request(uuid, text, text) from public, anon, authenticated;
grant execute on function public.register_shop_owner(jsonb), public.review_registration_request(uuid, text, text) to authenticated;

commit;
