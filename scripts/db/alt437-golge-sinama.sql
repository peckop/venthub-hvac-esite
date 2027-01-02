-- ALT-437 · güvenlik paketi migration'ı gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
--
-- KOŞUM (yerel PG17 kümesi, Docker YOK): gölge = taban + sonraki migration'lar; sonra
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt437-golge-sinama.sql
-- Betik migration dosyasını KENDİ içinde uygular ve sonda ROLLBACK eder: gölge değişmeden kalır.
-- Çıkış: herhangi bir satır FAIL ise en sonda hata.

\set ON_ERROR_STOP on
set client_min_messages = warning;

do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı (ad golge içermeli): %', current_database(); end if;
end $$;

begin;

create temp table sonuc (kod text, tur text, ok boolean, ayrinti text);
grant all on sonuc to public;
create temp table once (tablo text, rol text, yetki text, var boolean);

-- Önceki durum: 25 tablo × (anon, authenticated) × (INSERT, UPDATE, DELETE, SELECT)
insert into once
select t, r, y, has_table_privilege(r, 'public.' || t, y)
from unnest(array['admin_audit_log','cart_items','categories','coupons','error_groups','goods_receipts','inventory_settings','order_invoices','order_notes','pricing_policy','pricing_rule','product_families','product_images','product_prices','products','project_items','purchase_order_items','purchase_orders','shopping_carts','site_settings','suppliers','user_addresses','user_invoice_profiles','user_profiles','user_projects']) t,
     unnest(array['anon','authenticated']) r,
     unnest(array['INSERT','UPDATE','DELETE','SELECT']) y;

-- Migration'ı uygula
\i supabase/migrations/20261225090000_guvenlik_paketi_anon_yazma_kayit_tenant.sql

-- G1: anon'da yazma yetkisi kalmadı
insert into sonuc select 'G1', 'anon yazma kalmadı', not exists (
  select 1 from once o where o.rol = 'anon' and o.yetki in ('INSERT','UPDATE','DELETE')
    and has_table_privilege('anon', 'public.' || o.tablo, o.yetki)), 'kalan anon yazma yetkisi yok';

-- G2: anon SELECT ve authenticated hiçbir yetkisi değişmedi
insert into sonuc select 'G2', 'diğer yetkiler aynı', not exists (
  select 1 from once o where not (o.rol = 'anon' and o.yetki in ('INSERT','UPDATE','DELETE'))
    and has_table_privilege(o.rol, 'public.' || o.tablo, o.yetki) is distinct from o.var), 'anon SELECT + authenticated değişmedi';

-- G3: önceki durumda anon yazma yetkisi olan tablo sayısı 25 (sabotaj: liste eksikse yakalanır)
insert into sonuc select 'G3', 'evren 25 tablo', (select count(distinct tablo) from once where rol = 'anon' and yetki in ('INSERT','UPDATE','DELETE') and var) = 25,
  (select count(distinct tablo)::text from once where rol = 'anon' and yetki in ('INSERT','UPDATE','DELETE') and var);

-- Kayıt tetiği sınaması: geçici tetik
create trigger zz_alt437 before insert on auth.users for each row execute function public.handle_new_user_metadata();

-- K1: ayrıcalıksız (claim yok) + istemci tenant_id ve role=admin gönderir → varsayılan tenant, rol user
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000001', '{"tenant_id":"bbbbbbbb-0000-0000-0000-000000000002","role":"admin"}');
insert into sonuc select 'K1', 'istemci tenant_id yok sayıldı', raw_app_meta_data ->> 'tenant_id' = 'd3b07384-d113-495f-a558-8c38634e0000' and raw_app_meta_data ->> 'user_role' = 'user', raw_app_meta_data::text
  from auth.users where id = 'c0000000-0000-0000-0000-000000000001';

-- K2: service_role + geçerli aktif tenant → o tenant
-- ⚠ Bu, claim'i elle kurarak yapılan bir taklittir; GoTrue admin API'sinin (createUser) auth.users'a kendi
-- bağlantısıyla yazarken claim kurup kurmadığını KANITLAMAZ (ölçülmedi). Bugün tek tenant, etki yok.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into auth.users (id, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000002', '{"tenant_id":"bbbbbbbb-0000-0000-0000-000000000002"}');
insert into sonuc select 'K2', 'service_role tenant seçebilir', raw_app_meta_data ->> 'tenant_id' = 'bbbbbbbb-0000-0000-0000-000000000002', raw_app_meta_data::text
  from auth.users where id = 'c0000000-0000-0000-0000-000000000002';

-- K3: service_role + bozuk uuid → varsayılan
insert into auth.users (id, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000003', '{"tenant_id":"bozuk"}');
insert into sonuc select 'K3', 'bozuk tenant_id varsayılana düşer', raw_app_meta_data ->> 'tenant_id' = 'd3b07384-d113-495f-a558-8c38634e0000', raw_app_meta_data::text
  from auth.users where id = 'c0000000-0000-0000-0000-000000000003';

-- K4: tenant_id hiç yok, ayrıcalıksız → varsayılan; metadata'ya da yazılır
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, raw_user_meta_data) values ('c0000000-0000-0000-0000-000000000004', '{}');
insert into sonuc select 'K4', 'tenant yoksa varsayılan, metadata eşit', raw_app_meta_data ->> 'tenant_id' = raw_user_meta_data ->> 'tenant_id' and raw_app_meta_data ->> 'tenant_id' = 'd3b07384-d113-495f-a558-8c38634e0000', raw_user_meta_data::text
  from auth.users where id = 'c0000000-0000-0000-0000-000000000004';

-- K5: işlev ACL: istemci rolleri çağıramaz
insert into sonuc select 'K5', 'işlev anon/authenticated çağıramaz', not has_function_privilege('anon', 'public.handle_new_user_metadata()', 'execute')
  and not has_function_privilege('authenticated', 'public.handle_new_user_metadata()', 'execute'), 'revoke all from public, anon, authenticated';

-- K6: search_path boş
insert into sonuc select 'K6', 'search_path boş', coalesce((select 'search_path=""' = any(proconfig) or 'search_path=' = any(proconfig) from pg_proc where oid = 'public.handle_new_user_metadata()'::regprocedure), false),
  (select proconfig::text from pg_proc where oid = 'public.handle_new_user_metadata()'::regprocedure);

drop trigger zz_alt437 on auth.users;

-- D1: yeni tablo anon yazma grant'iyle doğmaz (varsayılan ayrıcalık)
create table public.zz_alt437_yeni (id int);
insert into sonuc select 'D1', 'yeni tablo anon yazmasız doğar', not has_table_privilege('anon', 'public.zz_alt437_yeni', 'INSERT')
  and not has_table_privilege('anon', 'public.zz_alt437_yeni', 'UPDATE') and not has_table_privilege('anon', 'public.zz_alt437_yeni', 'DELETE')
  and has_table_privilege('anon', 'public.zz_alt437_yeni', 'SELECT'), 'anon yalnız SELECT';
drop table public.zz_alt437_yeni;

-- P2: politika davranışı değişmedi: sahibi kendi projesini ekler/günceller, başkası yapamaz
insert into auth.users (id) values ('c0000000-0000-0000-0000-0000000000a1'), ('c0000000-0000-0000-0000-0000000000a2');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"c0000000-0000-0000-0000-0000000000a1"}', true);
insert into public.user_projects (user_id, name) values ('c0000000-0000-0000-0000-0000000000a1', 'p1');
do $$ declare n int; begin
  begin
    insert into public.user_projects (user_id, name) values ('c0000000-0000-0000-0000-0000000000a2', 'baskasi');
    insert into pg_temp.sonuc values ('P2a', 'başkası adına ekleme reddedilmeli', false, 'eklendi');
  exception when insufficient_privilege then
    insert into pg_temp.sonuc values ('P2a', 'başkası adına ekleme reddedilmeli', true, 'RLS reddetti');
  end;
  update public.user_projects set description = 'x' where name = 'p1';
  get diagnostics n = row_count;
  insert into pg_temp.sonuc values ('P2b', 'sahibi güncelleyebilir', n = 1, n::text);
end $$;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"c0000000-0000-0000-0000-0000000000a2"}', true);
do $$ declare n int; begin
  update public.user_projects set description = 'ele geçirdim' where name = 'p1';
  get diagnostics n = row_count;
  insert into pg_temp.sonuc values ('P2c', 'başkası güncelleyemez', n = 0, n::text);
  delete from public.user_projects where name = 'p1';
  get diagnostics n = row_count;
  insert into pg_temp.sonuc values ('P2d', 'başkası silemez', n = 0, n::text);
end $$;
reset role;

-- A1: anon yazma denemesi artık izin hatası (RLS değil yetki)
set local role anon;
do $$ begin
  begin
    insert into public.coupons (code, discount_type, discount_value, tenant_id) values ('ZZ', 'fixed_amount', 1, 'aaaaaaaa-0000-0000-0000-000000000001');
    insert into pg_temp.sonuc values ('A1', 'anon coupons yazamaz', false, 'eklendi');
  exception when insufficient_privilege then
    insert into pg_temp.sonuc values ('A1', 'anon coupons yazamaz', true, 'yetki reddi');
  end;
end $$;
reset role;

select kod, tur, case when ok then 'PASS' else 'FAIL' end as sonuc, ayrinti from sonuc order by kod;
do $$ begin
  if exists (select 1 from pg_temp.sonuc where not ok) then raise exception 'ALT-437 sınaması: FAIL satırı var'; end if;
end $$;

rollback;
