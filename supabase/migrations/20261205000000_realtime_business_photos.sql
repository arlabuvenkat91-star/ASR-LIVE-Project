begin;

-- Ensure public.business_photos emits Realtime events so Admin Dashboard
-- receives newly uploaded shop images immediately after registration.
alter table public.business_photos replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.business_photos;
exception
  when duplicate_object then null;
end $$;

commit;
