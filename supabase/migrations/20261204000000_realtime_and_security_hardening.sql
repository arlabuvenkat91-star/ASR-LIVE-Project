begin;

-- 1. Ensure Supabase Realtime publication includes businesses, registration_requests, business_status, notifications, and directory_changes
alter table public.businesses replica identity full;
alter table public.registration_requests replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['businesses', 'registration_requests', 'business_status', 'notifications', 'directory_changes'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;

-- 2. Prevent duplicate shop records for the same user in app_private.create_owner_registration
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
  v_existing_id uuid;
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

  -- Reuse existing matching shop record for this same user to prevent duplicates
  select id into v_existing_id
  from public.businesses
  where owner_id = p_user_id
    and lower(trim(name)) = lower(v_shop_name)
    and lower(trim(village)) = lower(v_village)
  order by created_at desc
  limit 1;

  insert into public.profiles(id, display_name, mobile, role, account_status, rejection_reason)
  values (p_user_id, left(trim(p_owner_name), 100), v_mobile, 'SHOP_OWNER', 'PENDING', null)
  on conflict (id) do update set
    display_name = excluded.display_name,
    mobile = excluded.mobile,
    role = case when public.profiles.role = 'ADMIN' then 'ADMIN' else 'SHOP_OWNER' end,
    account_status = case when public.profiles.account_status = 'APPROVED' then 'APPROVED' else 'PENDING' end,
    rejection_reason = null;

  if v_existing_id is not null then
    insert into public.registration_requests(
      user_id, shop_id, owner_name, mobile, email, shop_name, category_id,
      shop_address, village, district, google_maps_url, status
    )
    values (
      p_user_id, v_existing_id, left(trim(p_owner_name), 100), v_mobile,
      coalesce(nullif(trim(p_email), ''), ''), left(v_shop_name, 120), v_category_id,
      left(v_address, 260), left(v_village, 100), left(v_district, 100), v_maps_url, 'pending'
    )
    on conflict (shop_id) do nothing;
    return v_existing_id;
  end if;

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
  )
  on conflict (shop_id) do nothing;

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

-- 3. Re-verify RLS & strict privilege separation (owners cannot mutate approval_status or moderation)
alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.businesses enable row level security;
alter table public.registration_requests enable row level security;
alter table public.business_hours enable row level security;
alter table public.business_status enable row level security;
alter table public.business_photos enable row level security;
alter table public.shop_status_history enable row level security;
alter table public.notifications enable row level security;

revoke update on public.profiles from authenticated;
grant update(display_name) on public.profiles to authenticated;
revoke insert, update on public.businesses, public.registration_requests from authenticated;

drop policy if exists businesses_manage_read on public.businesses;
create policy businesses_manage_read on public.businesses for select to authenticated
  using (owner_id = (select auth.uid()) or (select app_private.is_admin()));

drop policy if exists registration_requests_read on public.registration_requests;
create policy registration_requests_read on public.registration_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_admin()));

commit;
