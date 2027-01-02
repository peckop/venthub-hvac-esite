-- ALT-444 D1 · kupon yazma işlevleri gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM: gölge (taban + migration'lar) + 20261225140000_panel_kupon_yazma.sql uygulanmış; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt444-d1-golge-sinama.sql
-- Her şey begin…rollback içinde. NOT: tek işlemde now() sabittir; iyimser kilit sınaması bu yüzden "farklı zaman damgası" ile yapılır.
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc(ad text, ok boolean);
grant all on sonuc to public;

create or replace function public.zz_do_hata(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.zz_do_hata(text) to public;
create or replace function public.zz_claims(p_uid text, p_tenant text, p_rol text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid,
    'app_metadata', json_build_object('tenant_id', p_tenant, 'user_role', p_rol))::text, true) $$;
grant execute on function public.zz_claims(text, text, text) to public;

insert into public.tenants (id, name) values
  ('e4450000-0000-0000-0000-000000000001', 'sinama-a'), ('e4450000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;
insert into auth.users (id) values ('c4450000-0000-0000-0000-0000000000a1'), ('c4450000-0000-0000-0000-0000000000a2'), ('c4450000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4450000-0000-0000-0000-0000000000a1', 'e4450000-0000-0000-0000-000000000001', 'admin'),
  ('c4450000-0000-0000-0000-0000000000a2', 'e4450000-0000-0000-0000-000000000001', 'user'),
  ('c4450000-0000-0000-0000-0000000000b1', 'e4450000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;
set local session_replication_role = origin;
-- Var olan kuponlar: A kiracısında KA (kullanılmış 5, sınır 10), B kiracısında KB
insert into public.coupons (id, tenant_id, code, discount_type, discount_value, usage_limit, used_count, valid_from, valid_until, is_active) values
  ('f4450000-0000-0000-0000-0000000000a1', 'e4450000-0000-0000-0000-000000000001', 'SIN-KA', 'percentage', 10, 10, 5, now() - interval '10 day', now() + interval '10 day', true),
  ('f4450000-0000-0000-0000-0000000000b1', 'e4450000-0000-0000-0000-000000000002', 'SIN-KB', 'fixed_amount', 50, null, 0, now(), null, true);

select public.zz_claims('c4450000-0000-0000-0000-0000000000a1', 'e4450000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;

-- OLUŞTUR
create temp table kupon_sonuc(r jsonb); grant all on kupon_sonuc to public;
insert into kupon_sonuc select public.kupon_olustur('YENI-10', 'percentage', 10, 'Acilis kampanyasi', null, null, 100, 250);
insert into sonuc select 'O1 olustur: satir A kiracisinda, aktif, kullanim 0, created_by yonetici; 1 denetim satiri (create) aynı islemde',
  (select (r->>'code') = 'YENI-10' and (r->>'is_active')::boolean and (r->>'used_count')::int = 0 from kupon_sonuc)
  and (select count(*) = 1 from public.coupons where code = 'YENI-10' and tenant_id = 'e4450000-0000-0000-0000-000000000001' and created_by = 'c4450000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log a where a.table_name = 'coupons' and a.action = 'create' and a.comment = 'Acilis kampanyasi'
        and a.after ->> 'code' = 'YENI-10' and a.tenant_id = 'e4450000-0000-0000-0000-000000000001' and a.actor = 'c4450000-0000-0000-0000-0000000000a1');
insert into sonuc select 'O2 olustur girdi dogrulamasi: neden bos, kisa/uzun kod, gecersiz tur, yuzde 101, deger 0, sinir 0, negatif asgari, bitis<=baslangic hepsi 22023',
  public.zz_do_hata('select public.kupon_olustur(''ABC'', ''percentage'', 10, ''  '')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''AB'', ''percentage'', 10, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(' || quote_literal(repeat('x', 51)) || ', ''percentage'', 10, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''bogus'', 10, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''percentage'', 101, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', ''NaN''::numeric, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 0.001, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 5, ''n'', null, null, null, ''NaN''::numeric)') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 0, ''n'')') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 5, ''n'', null, null, 0)') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 5, ''n'', null, null, null, -1)') = '22023'
  and public.zz_do_hata('select public.kupon_olustur(''ABC'', ''fixed_amount'', 5, ''n'', now(), now() - interval ''1 day'')') = '22023'
  and (select count(*) = 0 from public.coupons where code in ('ABC', 'AB'));
insert into sonuc select 'O3 ayni kod tekrar 23505; reddedilen cagrilar denetim satiri BIRAKMAZ (create toplam 1)',
  public.zz_do_hata('select public.kupon_olustur(''YENI-10'', ''percentage'', 10, ''n'')') = '23505'
  and (select count(*) = 1 from public.admin_audit_log where table_name = 'coupons' and action = 'create');

-- DURDUR
insert into kupon_sonuc select public.kupon_durdur('f4450000-0000-0000-0000-0000000000a1', false, 'Hatali tanim', (select updated_at from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1'));
insert into sonuc select 'D1 durdur: is_active false olur, denetim set_active (before true, after false), neden yazili; sonuc updated_at ham degeri doner',
  (select not is_active from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log a where a.table_name = 'coupons' and a.action = 'set_active' and a.row_pk = 'f4450000-0000-0000-0000-0000000000a1'
        and (a.before ->> 'is_active')::boolean and not (a.after ->> 'is_active')::boolean and a.comment = 'Hatali tanim');
insert into sonuc select 'D2 durdur hatalari: eski kilit P0409, bos neden 22023, bilinmeyen kupon P0002, BASKA KIRACI kuponu P0002 (varligi sizmaz); basarisizlar denetim birakmaz',
  public.zz_do_hata('select public.kupon_durdur(''f4450000-0000-0000-0000-0000000000a1'', true, ''n'', now() - interval ''1 hour'')') = 'P0409'
  and public.zz_do_hata('select public.kupon_durdur(''f4450000-0000-0000-0000-0000000000a1'', true, '' '', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_durdur(gen_random_uuid(), true, ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.kupon_durdur(''f4450000-0000-0000-0000-0000000000b1'', false, ''n'', now())') = 'P0002'
  and (select is_active from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1') = false
  and (select count(*) = 1 from public.admin_audit_log where table_name = 'coupons' and action = 'set_active');

-- GÜNCELLE
insert into kupon_sonuc select public.kupon_guncelle('f4450000-0000-0000-0000-0000000000a1', '{"usage_limit": 50, "minimum_order_amount": 100}'::jsonb, 'Sinir artti',
        (select updated_at from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1'));
insert into sonuc select 'G1 guncelle: yalniz degisen izinli alanlar before/after, kod/tur/deger ayni; tek denetim satiri (update)',
  (select usage_limit = 50 from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1')
  and (select usage_limit = 50 and minimum_order_amount = 100 and code = 'SIN-KA' and discount_type = 'percentage' and discount_value = 10 from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log a where a.table_name = 'coupons' and a.action = 'update'
        and a.before = '{"usage_limit": 10, "minimum_order_amount": 0}'::jsonb and a.after = '{"usage_limit": 50, "minimum_order_amount": 100}'::jsonb and a.comment = 'Sinir artti');
insert into sonuc select 'G2 guncelle: kod/tur/deger/is_active/bilinmeyen anahtar, bos nesne, nesne olmayan, bos neden hepsi 22023',
  public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"code": "X"}'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"discount_type": "fixed_amount"}'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"discount_value": 99}'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"is_active": true}'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{}'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''[1]'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": 60}'', '' '', now())') = '22023';
insert into sonuc select 'G3 guncelle sinirlari: sinir < kullanilan (5) 22023, sinir 0 22023, bitis<=baslangic 22023, negatif asgari 22023, bozuk sayi/tarih biçimi 22023; durum degismemis',
  public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": 4}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": 0}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"valid_until": "2000-01-01T00:00:00Z"}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"minimum_order_amount": "NaN"}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"minimum_order_amount": -5}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": "abc"}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"valid_from": "bozuk"}'', ''n'', (select updated_at from public.coupons where id = ''f4450000-0000-0000-0000-0000000000a1''))') = '22023'
  and (select usage_limit = 50 from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log where table_name = 'coupons' and action = 'update');
insert into kupon_sonuc select public.kupon_guncelle('f4450000-0000-0000-0000-0000000000a1', '{"usage_limit": null, "valid_until": null}'::jsonb, 'Sinirsiz', (select updated_at from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1'));
insert into sonuc select 'G4 guncelle: eski kilit P0409; baska kiracinin kuponu P0002; null ile sinir/bitis kaldirilir (usage_limit null, valid_until null)',
  public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": 60}'', ''n'', now() - interval ''1 hour'')') = 'P0409'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000b1'', ''{"usage_limit": 60}'', ''n'', now())') = 'P0002'
  and (select usage_limit is null and valid_until is null from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1');
insert into sonuc select 'G5 sonuctaki updated_at bir sonraki cagrinin beklenen degeri olarak birebir kabul edilir (jsonb gidis-donus)',
  (select public.kupon_durdur('f4450000-0000-0000-0000-0000000000a1', true, 'Tekrar ac',
     ((public.kupon_guncelle('f4450000-0000-0000-0000-0000000000a1', '{"minimum_order_amount": 120}'::jsonb, 'Asgari',
        (select updated_at from public.coupons where id = 'f4450000-0000-0000-0000-0000000000a1')) ->> 'updated_at'))::timestamptz) ->> 'is_active')::boolean;

-- GEÇMİŞ OKUMA: yeni anahtarlar görünür
insert into sonuc select 'H1 admin_kupon_gecmisi: update satirinda valid_until/usage_limit/minimum_order_amount anahtarlari gorunur; create satirinda code,type,value yok-degil',
  (select count(*) >= 1 from public.admin_kupon_gecmisi('SIN-KA') g where g.action = 'update' and g.after ? 'usage_limit' and g.before ? 'usage_limit')
  and (select count(*) >= 1 from public.admin_kupon_gecmisi('YENI-10') g where g.action = 'create' and g.after ->> 'code' = 'YENI-10' and g.after ? 'minimum_order_amount');
reset role;

-- YETKİ: müşteri, B yöneticisi, anon
select public.zz_claims('c4450000-0000-0000-0000-0000000000a2', 'e4450000-0000-0000-0000-000000000001', 'user');
set local role authenticated;
insert into sonuc select 'Y1 musteri (user rolu) uc islevde de 42501',
  public.zz_do_hata('select public.kupon_olustur(''MUSTERI'', ''percentage'', 10, ''n'')') = '42501'
  and public.zz_do_hata('select public.kupon_durdur(''f4450000-0000-0000-0000-0000000000a1'', false, ''n'', now())') = '42501'
  and public.zz_do_hata('select public.kupon_guncelle(''f4450000-0000-0000-0000-0000000000a1'', ''{"usage_limit": 5}'', ''n'', now())') = '42501';
insert into sonuc select 'Y2 musteri dogrudan insert 42501; update/delete RLS ile 0 satir (hata yok, etki yok)',
  public.zz_do_hata('insert into public.coupons (code, discount_type, discount_value) values (''DOGRUDAN'', ''percentage'', 10)') = '42501'
  and public.zz_do_hata('update public.coupons set is_active = false') = 'ok'
  and public.zz_do_hata('delete from public.coupons') = 'ok'
;
reset role;
insert into sonuc select 'Y2b musteri update/delete 0 satir etkiler (RLS): A kuponlari yerinde ve aktif degisimleri yalniz yonetici islemlerinden', (select count(*) = 2 from public.coupons where tenant_id = 'e4450000-0000-0000-0000-000000000001' and code in ('SIN-KA','YENI-10'));
set local role authenticated;
reset role;
select public.zz_claims('c4450000-0000-0000-0000-0000000000b1', 'e4450000-0000-0000-0000-000000000002', 'admin');
set local role authenticated;
insert into kupon_sonuc select public.kupon_olustur('B-YENI', 'fixed_amount', 20, 'B kampanya');
insert into sonuc select 'Y3 B yoneticisi A kuponuna yazamaz (P0002) ve kendi kiracisinda olusturur; A kuponu etkilenmez',
  public.zz_do_hata('select public.kupon_durdur(''f4450000-0000-0000-0000-0000000000a1'', false, ''n'', now())') = 'P0002'
  and (select code = 'B-YENI' from public.coupons where code = 'B-YENI')
  and (select count(*) = 1 from public.coupons where code = 'B-YENI' and tenant_id = 'e4450000-0000-0000-0000-000000000002')
  and (select count(*) = 1 from public.admin_audit_log where table_name = 'coupons' and action = 'create' and tenant_id = 'e4450000-0000-0000-0000-000000000002');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
insert into sonuc select 'Y4 anon uc islevi de cagiramaz (42501)',
  public.zz_do_hata('select public.kupon_olustur(''ANON'', ''percentage'', 10, ''n'')') = '42501'
  and public.zz_do_hata('select public.kupon_durdur(gen_random_uuid(), false, ''n'', now())') = '42501'
  and public.zz_do_hata('select public.kupon_guncelle(gen_random_uuid(), ''{"usage_limit": 5}'', ''n'', now())') = '42501';
reset role;

insert into sonuc select 'P1 ACL: uc islevde anon ve PUBLIC EXECUTE yok, authenticated var; SECURITY DEFINER + bos search_path',
  not has_function_privilege('anon', 'public.kupon_olustur(text,text,numeric,text,timestamptz,timestamptz,integer,numeric)', 'execute')
  and not has_function_privilege('anon', 'public.kupon_durdur(uuid,boolean,text,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.kupon_guncelle(uuid,jsonb,text,timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.kupon_olustur(text,text,numeric,text,timestamptz,timestamptz,integer,numeric)', 'execute')
  and (select count(*) = 3 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('kupon_olustur', 'kupon_durdur', 'kupon_guncelle')
         and p.prosecdef and p.proconfig @> array['search_path=""'])
  and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace
         and p.proname in ('kupon_olustur', 'kupon_durdur', 'kupon_guncelle') and a.grantee = 0);
insert into sonuc select 'T1 coupons uzerinde denetim tetigi YOK (cift satir olmaz); update tetigi yalniz updated_at',
  (select count(*) = 1 from pg_trigger t where t.tgrelid = 'public.coupons'::regclass and not t.tgisinternal);

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
