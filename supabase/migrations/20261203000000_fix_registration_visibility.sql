begin;

-- 1. Ensure whitespace normalization in create_owner_registration (helps mobile keyboard autofill)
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
  v_mobile text := regexp_replace(trim(coalesce(p_mobile, '')), '[[:space:]]+', ' ', 'g');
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
  values (p_user_id, left(trim(p_owner_name), 100), v_mobile, 'SHOP_OWNER', 'PENDING', null)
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
    v_mobile, v_maps_url, v_lat, v_lng, 'pending', null, false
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
    p_user_id, v_shop_id, left(trim(p_owner_name), 100), v_mobile,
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

-- 2. Sync new shops created via save_directory_business (+ Add a shop modal) into registration_requests & Admin notifications
create or replace function public.save_directory_business(p_id uuid, p_business jsonb, p_hours jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  administrator boolean := app_private.is_admin();
  old public.businesses;
  item public.businesses;
  identity_changed boolean;
  is_new boolean := (p_id is null);
  v_owner_name text;
  v_owner_email text;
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
  item.phone := regexp_replace(trim(coalesce(p_business ->> 'phone', '')), '[[:space:]]+', ' ', 'g');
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

    if not administrator then
      select coalesce(nullif(trim(p.display_name), ''), u.email, 'Shop Owner'), coalesce(u.email, '')
        into v_owner_name, v_owner_email
      from auth.users u
      left join public.profiles p on p.id = u.id
      where u.id = actor;

      update public.profiles
      set role = case when role = 'ADMIN' then 'ADMIN' else 'SHOP_OWNER' end,
          mobile = coalesce(nullif(mobile, ''), item.phone),
          account_status = case when account_status = 'APPROVED' then 'APPROVED' else 'PENDING' end
      where id = actor;

      insert into public.registration_requests(
        user_id, shop_id, owner_name, mobile, email, shop_name, category_id,
        shop_address, village, district, google_maps_url, status
      )
      values (
        actor, p_id, left(coalesce(v_owner_name, 'Shop Owner'), 100), item.phone,
        coalesce(v_owner_email, ''), left(item.name, 120), item.category_id,
        left(item.address, 260), left(item.village, 100), left(item.district, 100),
        item.google_maps_url, 'pending'
      )
      on conflict (shop_id) do nothing;

      insert into public.notifications(recipient_role, shop_id, kind, title, message)
      values (
        'ADMIN',
        p_id,
        'new_registration',
        'New shop registration request',
        left(coalesce(v_owner_name, 'Shop Owner') || ' submitted ' || item.name || ' (' || item.village || ') for approval.', 600)
      );
    end if;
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

    if not administrator and (identity_changed or old.moderation = 'rejected') then
      update public.registration_requests
      set status = 'pending', rejection_reason = null, updated_at = clock_timestamp(),
          shop_name = left(item.name, 120), category_id = item.category_id,
          shop_address = left(item.address, 260), village = left(item.village, 100),
          district = left(item.district, 100), google_maps_url = item.google_maps_url,
          mobile = item.phone
      where shop_id = p_id;
    end if;
  end if;

  delete from public.business_hours where business_id = p_id;
  insert into public.business_hours(business_id, day, mode, opens_at, closes_at)
  select p_id, entry.day, entry.mode, entry.opens_at, entry.closes_at
  from jsonb_to_recordset(p_hours) as entry(day smallint, mode public.schedule_mode, opens_at time, closes_at time);
  return p_id;
end;
$$;

-- Ensure signup trigger is attached to auth.users
drop trigger if exists create_directory_profile on auth.users;
create trigger create_directory_profile after insert on auth.users
for each row execute function app_private.user_profile();

-- 3. Backfill any existing businesses without registration_requests (e.g., pending shops created before migration)
insert into public.registration_requests(
  user_id, shop_id, owner_name, mobile, email, shop_name, category_id,
  shop_address, village, district, google_maps_url, status, created_at, updated_at
)
select
  b.owner_id,
  b.id,
  left(coalesce(nullif(trim(p.display_name), ''), u.email, 'Shop Owner'), 100),
  b.phone,
  coalesce(u.email, ''),
  left(b.name, 120),
  b.category_id,
  left(b.address, 260),
  left(b.village, 100),
  left(coalesce(nullif(trim(b.district), ''), 'Alluri Sitharama Raju'), 100),
  b.google_maps_url,
  b.moderation,
  b.created_at,
  b.updated_at
from public.businesses b
join auth.users u on u.id = b.owner_id
left join public.profiles p on p.id = b.owner_id
where not exists (select 1 from public.registration_requests r where r.shop_id = b.id)
on conflict (shop_id) do nothing;

-- Promote owners of pending/approved businesses if still marked PUBLIC_USER
update public.profiles p
set role = 'SHOP_OWNER',
    account_status = case
      when exists (select 1 from public.businesses b where b.owner_id = p.id and b.moderation = 'approved') then 'APPROVED'
      when exists (select 1 from public.businesses b where b.owner_id = p.id and b.moderation = 'rejected') then 'REJECTED'
      else 'PENDING'
    end
where p.role = 'PUBLIC_USER'
  and exists (select 1 from public.businesses b where b.owner_id = p.id);

-- Backfill unread ADMIN notifications for any pending shops lacking one
insert into public.notifications(recipient_role, shop_id, kind, title, message, created_at)
select
  'ADMIN',
  r.shop_id,
  'new_registration',
  'New shop registration request',
  left(r.owner_name || ' requested approval for ' || r.shop_name || ' (' || r.village || ').', 600),
  r.created_at
from public.registration_requests r
where r.status = 'pending'
  and not exists (
    select 1 from public.notifications n
    where n.shop_id = r.shop_id and n.kind = 'new_registration'
  );

commit;
