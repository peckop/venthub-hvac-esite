-- ALT-442 A1 · panel iade ve kupon geçmişi okuma işlevleri gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM: gölge (taban + migration'lar) + 20261225110000_panel_iade_kupon_okuma.sql uygulanmış; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt442a-golge-sinama.sql
-- Her şey begin…rollback içinde. Çıkış: herhangi bir satır FAIL ise hata. Değerler sentetiktir.
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc(ad text, ok boolean);
grant all on sonuc to public;

-- gölgede auth.uid()/auth.role() jeton ayarından okunur (saplama)
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

insert into public.tenants (id, name) values
  ('e4420000-0000-0000-0000-000000000001', 'sinama-a'), ('e4420000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;

-- sınama yardımcısı (rollback ile gider): ifadeyi çalıştırır, SQLSTATE döner (hata yoksa 'ok')
create or replace function public.zz_do_hata(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.zz_do_hata(text) to public;

-- kullanıcılar: yönetici (A kiracısı), müşteri (A), yönetici (B)
insert into auth.users (id) values
  ('c4420000-0000-0000-0000-0000000000a1'), ('c4420000-0000-0000-0000-0000000000a2'), ('c4420000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4420000-0000-0000-0000-0000000000a1', 'e4420000-0000-0000-0000-000000000001', 'admin'),
  ('c4420000-0000-0000-0000-0000000000a2', 'e4420000-0000-0000-0000-000000000001', 'user'),
  ('c4420000-0000-0000-0000-0000000000b1', 'e4420000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;

set local session_replication_role = origin;
-- iki iade (A ve B kiracısı); sipariş bağı gerekirse sentetik sipariş
do $$
declare v_o1 uuid; v_o2 uuid;
begin
  insert into public.venthub_orders (user_id, tenant_id, shipping_address, billing_address) values ('c4420000-0000-0000-0000-0000000000a2', 'e4420000-0000-0000-0000-000000000001', '{}'::jsonb, '{}'::jsonb) returning id into v_o1;
  insert into public.venthub_orders (user_id, tenant_id, shipping_address, billing_address) values ('c4420000-0000-0000-0000-0000000000b1', 'e4420000-0000-0000-0000-000000000002', '{}'::jsonb, '{}'::jsonb) returning id into v_o2;
  insert into public.venthub_returns (id, user_id, order_id, status, reason, refund_amount, admin_notes, tenant_id) values
    ('f4420000-0000-0000-0000-000000000001', 'c4420000-0000-0000-0000-0000000000a2', v_o1, 'requested', 'sentetik', 123.45, 'ic-not-A', 'e4420000-0000-0000-0000-000000000001'),
    ('f4420000-0000-0000-0000-000000000002', 'c4420000-0000-0000-0000-0000000000b1', v_o2, 'approved', 'sentetik', 99.00, 'ic-not-B', 'e4420000-0000-0000-0000-000000000002');
end $$;

-- kupon denetim satırları (A ve B)
-- kuponlar ve panelin GERÇEKTE yazdığı üç denetim biçimi (CouponsTableBody): oluşturma {code,type,value} (row_pk null),
-- tekil aç/kapat (row_pk = kupon id, yalnız {is_active}), toplu aç/kapat (row_pk null, after {is_active, ids})
insert into public.coupons (id, code, discount_type, discount_value, tenant_id) values
  ('d4420000-0000-0000-0000-00000000000a', 'KUPON-A', 'percentage', 10, 'e4420000-0000-0000-0000-000000000001'),
  ('d4420000-0000-0000-0000-00000000000b', 'KUPON-B', 'percentage', 10, 'e4420000-0000-0000-0000-000000000002');
insert into public.admin_audit_log (table_name, row_pk, action, before, after, comment, tenant_id) values
  ('coupons', null, 'INSERT', null, '{"code":"KUPON-A","type":"percent","value":10,"created_by":"gizli","tenant_id":"gizli"}'::jsonb, 'ic-yorum', 'e4420000-0000-0000-0000-000000000001'),
  ('coupons', 'd4420000-0000-0000-0000-00000000000a', 'UPDATE', '{"is_active":true}'::jsonb, '{"is_active":false}'::jsonb, null, 'e4420000-0000-0000-0000-000000000001'),
  ('coupons', null, 'UPDATE', null, '{"is_active":true,"ids":["d4420000-0000-0000-0000-00000000000a"]}'::jsonb, null, 'e4420000-0000-0000-0000-000000000001'),
  ('products', 'P1', 'UPDATE', null, '{"x":1}'::jsonb, null, 'e4420000-0000-0000-0000-000000000001'),
  ('coupons', null, 'INSERT', null, '{"code":"KUPON-B"}'::jsonb, null, 'e4420000-0000-0000-0000-000000000002');

-- yönetici A
select set_config('request.jwt.claim.sub', 'c4420000-0000-0000-0000-0000000000a1', true);
set local role authenticated;
insert into sonuc select 'L1 yonetici kendi kiracisinin iadesini tutar ve notla gorur',
  (select count(*) = 1 and bool_and(refund_amount = 123.45 and admin_notes = 'ic-not-A') from public.admin_iade_listesi());
insert into sonuc select 'L2 baska kiracinin iadesi gorunmez, detay bos',
  (select count(*) = 0 from public.admin_iade_detay('f4420000-0000-0000-0000-000000000002'));
insert into sonuc select 'L3 detay kendi kiracisi: tutar ve not',
  (select count(*) = 1 and bool_and(refund_amount = 123.45 and admin_notes = 'ic-not-A') from public.admin_iade_detay('f4420000-0000-0000-0000-000000000001'));
insert into sonuc select 'L4 gecersiz durum 22023',
  (select (public.zz_do_hata('select * from public.admin_iade_listesi(''bogus'')') = '22023'));
insert into sonuc select 'K1 kupon gecmisi yalniz coupons ve kendi kiracisi (3 satir)',
  (select count(*) = 3 from public.admin_kupon_gecmisi());
insert into sonuc select 'K2 kod ile suzme: olusturma + tekil + toplu aç/kapat uc bicim de gelir',
  (select count(*) = 3 from public.admin_kupon_gecmisi('KUPON-A'));
insert into sonuc select 'K3 baska kiracinin kuponunun kodu bos doner',
  (select count(*) = 0 from public.admin_kupon_gecmisi('KUPON-B'));
insert into sonuc select 'K4 before/after yalniz izinli anahtarlar (created_by, tenant_id yok)',
  (select bool_and(not (coalesce(after, '{}'::jsonb) ? 'created_by') and not (coalesce(after, '{}'::jsonb) ? 'tenant_id')) from public.admin_kupon_gecmisi());
insert into sonuc select 'K5 toplam sayfa disinda da kendi kiracisiyla sinirli',
  (select coalesce(max(toplam), 0) = 3 from public.admin_kupon_gecmisi(null, 1, 0));
insert into sonuc select 'L5 limit ust sinirda kisilir, negatif offset 0 sayilir',
  (select count(*) = 1 from public.admin_iade_listesi(null, 100000, -5));
insert into sonuc select 'L6 select * ile de yalniz kendi kiraci',
  (select count(*) = 1 from public.admin_iade_listesi(null, 50, 0) where admin_notes = 'ic-not-A');
reset role;

-- yönetici B: simetrik, kendi kiracısı
select set_config('request.jwt.claim.sub', 'c4420000-0000-0000-0000-0000000000b1', true);
set local role authenticated;
insert into sonuc select 'B1 B yoneticisi yalniz kendi iadesini gorur, A iadesinin detayi bos',
  (select count(*) = 1 and bool_and(admin_notes = 'ic-not-B') from public.admin_iade_listesi())
  and (select count(*) = 0 from public.admin_iade_detay('f4420000-0000-0000-0000-000000000001'));
insert into sonuc select 'B2 B yoneticisi A kuponunu gormez',
  (select count(*) = 0 from public.admin_kupon_gecmisi('KUPON-A'));
reset role;

-- profilsiz oturum
select set_config('request.jwt.claim.sub', 'c4420000-0000-0000-0000-0000000000ff', true);
set local role authenticated;
insert into sonuc select 'P1 profilsiz oturum 42501', (select public.zz_do_hata('select * from public.admin_iade_listesi()') = '42501');
reset role;

-- müşteri (user rolü, A kiracısı): hiçbir işlev çalışmaz, kolon izni de açık değil
select set_config('request.jwt.claim.sub', 'c4420000-0000-0000-0000-0000000000a2', true);
set local role authenticated;
insert into sonuc select 'M1 musteri iade listesini okuyamaz (42501)', (select public.zz_do_hata('select * from public.admin_iade_listesi()') = '42501');
insert into sonuc select 'M2 musteri iade detayini okuyamaz (42501)', (select public.zz_do_hata('select * from public.admin_iade_detay(''f4420000-0000-0000-0000-000000000001'')') = '42501');
insert into sonuc select 'M3 musteri kupon gecmisini okuyamaz (42501)', (select public.zz_do_hata('select * from public.admin_kupon_gecmisi()') = '42501');
insert into sonuc select 'M4 musteri tutar kolonunu dogrudan okuyamaz (kolon izni acik degil)', (select public.zz_do_hata('select refund_amount from public.venthub_returns') = '42501');
reset role;

-- oturumsuz (anon): çağıramaz
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
insert into sonuc select 'N1 anon islevleri cagiramaz (42501 izin hatasi)', (select public.zz_do_hata('select * from public.admin_iade_listesi()') = '42501');
reset role;

-- ACL
insert into sonuc select 'E1 ACL: anon yok, authenticated var',
  not has_function_privilege('anon', 'public.admin_iade_listesi(text, integer, integer)', 'execute')
  and not has_function_privilege('anon', 'public.admin_iade_detay(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_kupon_gecmisi(text, integer, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_iade_listesi(text, integer, integer)', 'execute');

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not coalesce(ok, false)) then raise exception 'ALT-442 A1 gölge sınaması KIRMIZI'; end if;
end $$;
rollback;
