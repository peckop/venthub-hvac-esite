-- ALT-442 B1/B2 · katalog_model_iliski ve birim_sozlugu gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM: gölge (taban + migration'lar) + 20261225130000_katalog_model_iliski.sql + 20261225131000_birim_sozlugu.sql uygulanmış; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt442c-golge-sinama.sql
-- Her şey begin…rollback içinde.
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
  ('e4440000-0000-0000-0000-000000000001', 'sinama-a'), ('e4440000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;
insert into auth.users (id) values ('c4440000-0000-0000-0000-0000000000a1'), ('c4440000-0000-0000-0000-0000000000a2'), ('c4440000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4440000-0000-0000-0000-0000000000a1', 'e4440000-0000-0000-0000-000000000001', 'admin'),
  ('c4440000-0000-0000-0000-0000000000a2', 'e4440000-0000-0000-0000-000000000001', 'user'),
  ('c4440000-0000-0000-0000-0000000000b1', 'e4440000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;
insert into public.katalog_kategori (id, tenant_id, ust_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d4440000-0000-0000-0000-000000000001', 'e4440000-0000-0000-0000-000000000001', null, 1, 'g1', 'Grup', 'Group', 'g1-tr', 'g1-en', 'taslak'),
  ('d4440000-0000-0000-0000-000000000002', 'e4440000-0000-0000-0000-000000000002', null, 1, 'g1', 'Grup', 'Group', 'g1-tr', 'g1-en', 'taslak');
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('a4440000-0000-0000-0000-000000000001', 'e4440000-0000-0000-0000-000000000001', 'alpha', 'Alpha', 'alpha', 'taslak'),
  ('a4440000-0000-0000-0000-000000000002', 'e4440000-0000-0000-0000-000000000002', 'beta', 'Beta', 'beta', 'taslak');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, durum) values
  ('b4440000-0000-0000-0000-000000000001', 'e4440000-0000-0000-0000-000000000001', 'a4440000-0000-0000-0000-000000000001', 'd4440000-0000-0000-0000-000000000001', 'a1', 'Seri A', 'seri-a', 'taslak'),
  ('b4440000-0000-0000-0000-000000000002', 'e4440000-0000-0000-0000-000000000002', 'a4440000-0000-0000-0000-000000000002', 'd4440000-0000-0000-0000-000000000002', 'b1', 'Seri B', 'seri-b', 'taslak');
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, slug_tr, durum) values
  ('f4440000-0000-0000-0000-000000000001', 'e4440000-0000-0000-0000-000000000001', 'b4440000-0000-0000-0000-000000000001', 'VRT-1', 'M1', 'Model 1', 'm1', 'taslak'),
  ('f4440000-0000-0000-0000-000000000002', 'e4440000-0000-0000-0000-000000000001', 'b4440000-0000-0000-0000-000000000001', 'VRT-2', 'M2', 'Model 2', 'm2', 'taslak'),
  ('f4440000-0000-0000-0000-000000000003', 'e4440000-0000-0000-0000-000000000002', 'b4440000-0000-0000-0000-000000000002', 'VRT-3', 'M3', 'Model 3', 'm3', 'taslak'),
  ('f4440000-0000-0000-0000-000000000004', 'e4440000-0000-0000-0000-000000000002', 'b4440000-0000-0000-0000-000000000002', 'VRT-4', 'M4', 'Model 4', 'm4', 'taslak');
set local session_replication_role = origin;

-- B1 YAPISAL (sahip rolü: kısıtlar ve tetikler)
insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur, sira, ekleyen) values
  ('e4440000-0000-0000-0000-000000000001', 'f4440000-0000-0000-0000-000000000001', 'f4440000-0000-0000-0000-000000000002', 'aksesuar', 1, 'c4440000-0000-0000-0000-0000000000a1');
insert into sonuc select 'I1 gecerli iliski eklenir; id otomatik, denetim satiri aynı islemde yazildi (INSERT)',
  (select count(*) = 1 from public.katalog_model_iliski where id is not null)
  and (select count(*) = 1 from public.admin_audit_log where table_name = 'katalog_model_iliski' and action = 'INSERT' and tenant_id = 'e4440000-0000-0000-0000-000000000001');
insert into sonuc select 'I2 ayni cift farkli turde olur, ayni turde tekrar 23505',
  public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000002'', ''alternatif'')') = 'ok'
  and public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000002'', ''aksesuar'')') = '23505';
insert into sonuc select 'I3 kendine iliski 23514; gecersiz tur 23514; negatif sira 23514',
  public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''yedek'')') = '23514'
  and public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000002'', ''bilinmeyen'')') = '23514'
  and public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur, sira) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000002'', ''zorunlu'', -1)') = '23514';
insert into sonuc select 'I4 baska kiracinin modeline baglanmak yapisal olarak imkansiz (23503): hedef B kiracisinda, satir A kiracisinda',
  public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000003'', ''yedek'')') = '23503'
  and public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000002'', ''f4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000003'', ''yedek'')') = '23503';
update public.katalog_model_iliski set sira = 5 where tur = 'aksesuar';
insert into sonuc select 'I5 guncelleme denetime UPDATE olarak yazilir (yalniz degisen alan sira), updated_at tetigi calisir',
  (select count(*) = 1 from public.admin_audit_log where table_name = 'katalog_model_iliski' and action = 'UPDATE' and after ? 'sira' and not (after ? 'tur'))
  and (select updated_at >= created_at from public.katalog_model_iliski where tur = 'aksesuar');
-- B kiracısına bir iliski (ayri model ciftiyle) ekle
insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values
  ('e4440000-0000-0000-0000-000000000002', 'f4440000-0000-0000-0000-000000000003', 'f4440000-0000-0000-0000-000000000004', 'zorunlu');

-- B2 YAPISAL
insert into public.birim_sozlugu (tenant_id, kod, ad_tr, ad_en, tam_sayi) values
  ('e4440000-0000-0000-0000-000000000001', 'adet', 'Adet', 'Piece', true),
  ('e4440000-0000-0000-0000-000000000001', 'm2', 'Metrekare', null, false),
  ('e4440000-0000-0000-0000-000000000002', 'adet', 'Adet', 'Piece', true);
insert into sonuc select 'U1 ayni kod iki kiracida olur; ayni kiracida tekrar 23505; denetim INSERT yazildi',
  public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''adet'', ''Adet 2'')') = '23505'
  and (select count(*) = 3 from public.admin_audit_log where table_name = 'birim_sozlugu' and action = 'INSERT');
insert into sonuc select 'U2 kod bicimi: buyuk harf, bosluk, rakamla baslama, 17 karakter 23514; bos ad 23514',
  public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''Adet'', ''x'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''a b'', ''x'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''2m'', ''x'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''abcdefghijklmnopq'', ''x'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', ''  '')') = '23514';

-- OKUMA / YETKİ (authenticated)
select public.zz_claims('c4440000-0000-0000-0000-0000000000a1', 'e4440000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;
insert into sonuc select 'R1 A yoneticisi yalniz kendi kiracisinin iliskilerini ve birimlerini gorur (2 iliski, 2 birim, sayac 2 satir)',
  (select count(*) = 2 from public.katalog_model_iliski)
  and (select count(*) = 2 from public.birim_sozlugu)
  and (select count(*) = 2 from public.birim_sozlugu_kullanim)
  and (select bool_and(kullanim_sayisi = 0) from public.birim_sozlugu_kullanim)
  and (select count(*) = 0 from public.katalog_model_iliski where tenant_id = 'e4440000-0000-0000-0000-000000000002');
insert into sonuc select 'W1 yonetici bile dogrudan yazamaz: insert/update/delete 42501 (iki tablo)',
  public.zz_do_hata('insert into public.katalog_model_iliski (tenant_id, kaynak_model_id, hedef_model_id, tur) values (''e4440000-0000-0000-0000-000000000001'', ''f4440000-0000-0000-0000-000000000002'', ''f4440000-0000-0000-0000-000000000001'', ''yedek'')') = '42501'
  and public.zz_do_hata('update public.katalog_model_iliski set sira = 9') = '42501'
  and public.zz_do_hata('delete from public.katalog_model_iliski') = '42501'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', ''Kilogram'')') = '42501'
  and public.zz_do_hata('update public.birim_sozlugu set ad_tr = ''x''') = '42501'
  and public.zz_do_hata('delete from public.birim_sozlugu') = '42501';
reset role;
select public.zz_claims('c4440000-0000-0000-0000-0000000000b1', 'e4440000-0000-0000-0000-000000000002', 'admin');
set local role authenticated;
insert into sonuc select 'R2 B yoneticisi yalniz B kiracisini gorur (1 iliski, 1 birim); A verisi gorunmez',
  (select count(*) = 1 from public.katalog_model_iliski) and (select tenant_id = 'e4440000-0000-0000-0000-000000000002' from public.katalog_model_iliski)
  and (select count(*) = 1 from public.birim_sozlugu) and (select count(*) = 1 from public.birim_sozlugu_kullanim);
reset role;
select public.zz_claims('c4440000-0000-0000-0000-0000000000a2', 'e4440000-0000-0000-0000-000000000001', 'user');
set local role authenticated;
insert into sonuc select 'R3 musteri (user rolu) 0 satir gorur: iliski, birim, sayac',
  (select count(*) = 0 from public.katalog_model_iliski) and (select count(*) = 0 from public.birim_sozlugu) and (select count(*) = 0 from public.birim_sozlugu_kullanim);
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
insert into sonuc select 'R4 anon: iki tablo ve sayac 42501',
  public.zz_do_hata('select 1 from public.katalog_model_iliski') = '42501'
  and public.zz_do_hata('select 1 from public.birim_sozlugu') = '42501'
  and public.zz_do_hata('select 1 from public.birim_sozlugu_kullanim') = '42501';
reset role;

-- ACL: tablolarda anon/PUBLIC yok, authenticated yalniz select
insert into sonuc select 'P1 ACL: anon ve PUBLIC hicbir yetki yok; authenticated yalniz SELECT',
  not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public'
                 and g.table_name in ('katalog_model_iliski', 'birim_sozlugu', 'birim_sozlugu_kullanim') and g.grantee in ('anon', 'PUBLIC'))
  and not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public'
                 and g.table_name in ('katalog_model_iliski', 'birim_sozlugu', 'birim_sozlugu_kullanim') and g.grantee = 'authenticated' and g.privilege_type <> 'SELECT');
insert into sonuc select 'P2 RLS iki tabloda acik; yalniz yonetici SELECT politikasi',
  (select count(*) = 2 from pg_class where relname in ('katalog_model_iliski', 'birim_sozlugu') and relnamespace = 'public'::regnamespace and relrowsecurity)
  and (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename in ('katalog_model_iliski', 'birim_sozlugu') and cmd = 'SELECT')
  and (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename in ('katalog_model_iliski', 'birim_sozlugu'));

insert into sonuc select 'P3 service_role TRUNCATE yetkisi yok (denetimsiz bosaltma kapali); yazma yetkisi denetim tetigiyle korunur',
  not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public'
                 and g.table_name in ('katalog_model_iliski', 'birim_sozlugu') and g.grantee = 'service_role' and g.privilege_type = 'TRUNCATE');
insert into sonuc select 'U3 yalniz bosluk/sekme/satir sonu ad 23514; 81 karakter ad 23514; 80 karakter ad kabul',
  public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', E''\t'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', E''\n '')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', ' || quote_literal(repeat('a', 81)) || ')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr, ad_en) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', ''Kilogram'', E''\t'')') = '23514'
  and public.zz_do_hata('insert into public.birim_sozlugu (tenant_id, kod, ad_tr) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', ' || quote_literal(repeat('a', 80)) || ')') = 'ok';
delete from public.katalog_model_iliski where tur = 'zorunlu' and tenant_id = 'e4440000-0000-0000-0000-000000000002';
insert into sonuc select 'D1 silme denetime DELETE olarak yazilir (tam satir before)',
  (select count(*) = 1 from public.admin_audit_log where table_name = 'katalog_model_iliski' and action = 'DELETE' and before ->> 'tur' = 'zorunlu');
select public.zz_claims('c4440000-0000-0000-0000-0000000000a1', 'e4440000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;
insert into sonuc select 'V1 yonetici sayac gorunumu uzerinden de yazamaz (42501 yetki, 55000 ya da 0A000 guncellenemez gorunum/sutun)',
  public.zz_do_hata('insert into public.birim_sozlugu_kullanim (tenant_id, kod, kullanim_sayisi) values (''e4440000-0000-0000-0000-000000000001'', ''kg'', 1)') in ('42501', '55000', '0A000')
  and public.zz_do_hata('delete from public.birim_sozlugu_kullanim') in ('42501', '55000', '0A000');
reset role;

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
