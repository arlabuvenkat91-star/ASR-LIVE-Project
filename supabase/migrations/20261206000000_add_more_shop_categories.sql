begin;

insert into public.business_categories (id, name, name_te, icon, tone, position, active)
values
  ('slippers', 'Slippers Shop', 'చెప్పుల దుకాణం', 'clothing', 'blue', 170, true),
  ('xerox', 'Xerox & Printing', 'జిరాక్స్ షాప్', 'electronics', 'aqua', 180, true),
  ('beauty-parlour', 'Beauty Parlour', 'బ్యూటీ పార్లర్', 'salons', 'rose', 190, true),
  ('enterprises', 'Enterprises', 'ఎంటర్‌ప్రైజెస్ షాప్', 'other', 'lavender', 200, true),
  ('tailor', 'Tailor Shop', 'టైలర్ షాప్', 'clothing', 'lilac', 210, true),
  ('kirana', 'Kirana Shop', 'కిరాణా షాప్', 'grocery', 'lime', 220, true),
  ('pan-shop', 'Pan Shop', 'పాన్ షాప్', 'coffee', 'mint', 230, true),
  ('mechanic', 'Mechanic Shop', 'మెకానిక్ షాప్', 'repair', 'blue', 240, true),
  ('watches', 'Watches Shop', 'గడియారాల షాప్', 'other', 'aqua', 250, true),
  ('chicken-mutton', 'Chicken & Mutton', 'చికెన్ & మటన్ షాప్', 'restaurants', 'peach', 260, true),
  ('jewellery', 'Jewellery Shop', 'నగల దుకాణం', 'other', 'lilac', 270, true),
  ('agriculture', 'Agriculture Shop', 'వ్యవసాయ దుకాణం', 'produce', 'mint', 280, true),
  ('fast-food', 'Fast Food Center', 'ఫాస్ట్ ఫుడ్ సెంటర్', 'restaurants', 'peach', 290, true),
  ('wholesale', 'Wholesale Stalls', 'హోల్‌సేల్ స్టాల్స్', 'supermarkets', 'lavender', 300, true)
on conflict (id) do update set
  name = excluded.name,
  name_te = excluded.name_te,
  icon = excluded.icon,
  tone = excluded.tone,
  position = excluded.position,
  active = true;

update public.business_categories set position = 990 where id = 'other';

commit;
