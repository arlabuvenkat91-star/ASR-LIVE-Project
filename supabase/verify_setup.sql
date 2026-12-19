-- ASR LIVE: Supabase Setup Verification & Diagnostics Script
-- Run this in Supabase Dashboard -> SQL Editor AFTER running all 5 migrations in supabase/migrations/

-- 1. Check required tables exist
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'admin_users',
    'profiles',
    'businesses',
    'business_hours',
    'business_status',
    'business_photos',
    'registration_requests',
    'shop_status_history',
    'notifications',
    'directory_changes'
  )
order by table_name;

-- 2. Check Supabase Realtime publication includes required tables
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
order by tablename;

-- 3. Check signup trigger is attached to auth.users
select trigger_name, event_manipulation, action_timing
from information_schema.triggers
where event_object_schema = 'auth'
  and event_object_table = 'users'
  and trigger_name = 'create_directory_profile';

-- 4. Check configured Admin users
select a.user_id, u.email, p.role, p.account_status
from public.admin_users a
join auth.users u on u.id = a.user_id
left join public.profiles p on p.id = a.user_id;

-- 5. Inspect latest accounts, shops, and registration requests
select
  u.email,
  u.email_confirmed_at,
  p.role,
  p.account_status,
  b.id as shop_id,
  b.name as shop_name,
  b.moderation,
  r.id as request_id,
  r.status as request_status,
  u.created_at
from auth.users u
left join public.profiles p on p.id = u.id
left join public.businesses b on b.owner_id = u.id
left join public.registration_requests r on r.shop_id = b.id
order by u.created_at desc
limit 20;

-- 6. To grant Admin access to your email, uncomment and replace the email below:
/*
insert into public.admin_users (user_id)
select id from auth.users where email = 'your-admin-email@example.com'
on conflict (user_id) do nothing;

update public.profiles
set role = 'ADMIN', account_status = 'APPROVED'
where id in (select id from auth.users where email = 'your-admin-email@example.com');
*/
