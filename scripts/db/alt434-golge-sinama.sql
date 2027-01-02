-- ALT-434 · M1 gölge sınaması (reddeden + geçiren çift). YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
--
-- KOŞUM (yerel PG17 kümesi, Docker YOK): gölge = supabase/baselines/00_golge_onsoz.sql + baselines/2026-12-24_public_schema.sql + baz sonrası migration'lar
--   (M0b dahil) + 20261224233000_katalog_isle_atlama_m1.sql; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt434-golge-sinama.sql
-- Plan §2.3 kaynak kuralı test tablosunun gölge karşılığı. Bu bir YETKİ/KURAL DAVRANIŞI sınamasıdır; canlı Auth ve PostgREST ayrıca ölçülmez.
-- Çıkış: herhangi bir satır FAIL ise en sonda hata.

\set ON_ERROR_STOP on
set client_min_messages = warning;

do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı (ad golge içermeli): %', current_database(); end if;
end $$;

create or replace function auth.uid() returns uuid language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', ''))::uuid $$;
create or replace function auth.role() returns text language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')) $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;

-- Sınama yardımcıları (gölgeye özel, sonda silinir): tek model satırı JSON'u ve etiketli doğrudan yazım.
create or replace function public.zz_m1_satir(p_sku text, p_ad text, p_kaynak text default null, p_ek jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'aile_id', 'e2000000-0000-0000-0000-00000000000a', 'sku', p_sku, 'model_kodu', 'MD-' || p_sku, 'ad_tr', p_ad, 'ad_en', p_ad || ' EN',
    'slug_tr', lower(p_sku) || '-tr', 'slug_en', lower(p_sku) || '-en', 'teknik', '{}'::jsonb, 'durum', 'taslak', 'kaynak', p_kaynak)) || p_ek
$$;
create or replace function public.zz_m1_etiketli(p_etiket text, p_sql text) returns text language plpgsql as $$
declare v int;
begin
  perform set_config('katalog.cagiran', p_etiket, true);
  execute p_sql;
  get diagnostics v = row_count;
  perform set_config('katalog.cagiran', '', true);
  return v::text;
end $$;

-- ─── Kurulum (superuser; tetikler kapalı) ────────────────────────────────────
begin;
set local session_replication_role = replica;
delete from public.katalog_model_gorsel where model_id in ('f2000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000003');
delete from public.katalog_model where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001' and sku like 'M1-%';
delete from public.katalog_aile where id = 'e2000000-0000-0000-0000-00000000000a';
delete from public.katalog_kategori where id = 'd2000000-0000-0000-0000-00000000000a';
delete from public.katalog_marka where id = 'c2000000-0000-0000-0000-00000000000a';

insert into public.tenants (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Kiracı A') on conflict do nothing;
insert into auth.users (id) values ('a1000000-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values ('a1000000-0000-0000-0000-000000000001', 'admin', 'aaaaaaaa-0000-0000-0000-000000000001')
  on conflict (id) do update set role = excluded.role, tenant_id = excluded.tenant_id;

insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('c2000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'm1-mk', 'M1 Marka', 'm1-marka', 'yayinda');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d2000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 'm1-kt', 'M1 Kategori', 'M1 Category', 'm1-kt', 'm1-kt', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('e2000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-00000000000a', 'd2000000-0000-0000-0000-00000000000a', 'm1-seri', 'M1 Seri', 'M1 Series', 'm1-seri', 'm1-series', 'yayinda');

-- U: unopim kaynaklı, P: panel kaynaklı, N: kaynak NULL (hepsi taslak)
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, teklif_modu, kdv_orani, durum, kaynak) values
  ('f2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-00000000000a', 'M1-U', 'MD-M1-U', 'Unopim Adı', 'Unopim Name', 'm1-u-tr', 'm1-u-en', '{}', true, 20, 'taslak', 'unopim'),
  ('f2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-00000000000a', 'M1-P', 'MD-M1-P', 'Panel Adı', 'Panel Name', 'm1-p-tr', 'm1-p-en', '{}', true, 20, 'taslak', 'panel'),
  ('f2000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-00000000000a', 'M1-N', 'MD-M1-N', 'Null Adı', 'Null Name', 'm1-n-tr', 'm1-n-en', '{}', true, 20, 'taslak', null);
commit;

create temp table sonuc (sira serial, ad text, beklenen text, gercek text, durum text);
create or replace function pg_temp.dene(p_ad text, p_rol text, p_sub text, p_claims jsonb, p_sorgu text, p_beklenen text)
returns void language plpgsql as $f$
declare v_gercek text;
begin
  execute format('set local role %I', p_rol);
  perform set_config('request.jwt.claims', coalesce(p_claims, '{}'::jsonb)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_sub, ''), true);
  perform set_config('request.jwt.claim.role', p_rol, true);
  begin
    execute p_sorgu into v_gercek;
  exception when others then
    v_gercek := 'ERR:' || sqlstate;
  end;
  reset role;
  insert into pg_temp.sonuc (ad, beklenen, gercek, durum) values (p_ad, p_beklenen, v_gercek, case when v_gercek is not distinct from p_beklenen then 'PASS' else 'FAIL' end);
end
$f$;

\set adminA '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'
\set servis '{"role":"service_role"}'
\set T '\'aaaaaaaa-0000-0000-0000-000000000001\''

-- ═══ PAKET (service_role, unopim_paketi / katalog_betigi) ═══════════════════
-- R: panel satırı atlanır, hiçbir alanı değişmez
select pg_temp.dene('T1 paket → panel satırı: atlandi=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-P', 'Paketin Adı', 'unopim')), 'unopim_paketi', false)) -> 'ozet' ->> 'atlandi'$$, '1');
select pg_temp.dene('T2 paket → panel satırı: ad ve slug DEĞİŞMEDİ', 'postgres', null, '{}'::jsonb,
  $$select ad_tr || '|' || slug_tr || '|' || kaynak from public.katalog_model where sku = 'M1-P'$$, 'Panel Adı|m1-p-tr|panel');
select pg_temp.dene('T3 paket → panel satırı: rapor işlemi atlandi ve atlanan listesinde', 'service_role', null, :'servis'::jsonb,
  $$select (r -> 'satirlar' -> 0 ->> 'islem') || '|' || (r -> 'atlanan' -> 0 -> 'anahtar' ->> 'sku') || '|' || (r -> 'ozet' ->> 'hata') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-P', 'Paketin Adı', 'unopim', '{"sira": 7}')), 'unopim_paketi', false) r) s$$, 'atlandi|M1-P|0');
select pg_temp.dene('T4 katalog_betigi etiketi de atlar (etiket farkı davranışı değiştirmez)', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-P', 'Betiğin Adı', 'unopim')), 'katalog_betigi', false)) -> 'ozet' ->> 'atlandi'$$, '1');
-- G: unopim satırı bugünkü gibi güncellenir
select pg_temp.dene('T5 paket → unopim satırı: güncelle=1, atlandi=0', 'service_role', null, :'servis'::jsonb,
  $$select (r -> 'ozet' ->> 'guncelle') || '|' || (r -> 'ozet' ->> 'atlandi') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-U', 'Yeni Unopim Adı', 'unopim')), 'unopim_paketi', false) r) s$$, '1|0');
select pg_temp.dene('T6 unopim satırı gerçekten yazıldı', 'postgres', null, '{}'::jsonb,
  $$select ad_tr from public.katalog_model where sku = 'M1-U'$$, 'Yeni Unopim Adı');
-- G: karışık parti: panel atlanır, unopim yazılır, parti bloklanmaz
select pg_temp.dene('T7 karışık parti: atlandi=1 guncelle=1 hata=0', 'service_role', null, :'servis'::jsonb,
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'guncelle') || '|' || (r -> 'ozet' ->> 'hata') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-P', 'X', 'unopim'), public.zz_m1_satir('M1-U', 'Karışık Parti Adı', 'unopim')), 'unopim_paketi', false) r) s$$, '1|1|0');
-- G: kuru koşu atlamayı sayar, yazmaz
select pg_temp.dene('T8 kuru koşu: atlandi=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-P', 'Kuru', 'unopim')), 'unopim_paketi', true)) -> 'ozet' ->> 'atlandi'$$, '1');
-- G: yeni SKU eklenir
select pg_temp.dene('T9 paket yeni SKU: ekle=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-YENI', 'Yeni', 'unopim')), 'unopim_paketi', false)) -> 'ozet' ->> 'ekle'$$, '1');
-- G: NULL kaynaklı satır paket sahipli: paket yazar
select pg_temp.dene('T10 NULL kaynaklı satır: paket günceller (atlanmaz)', 'service_role', null, :'servis'::jsonb,
  $$select (r -> 'ozet' ->> 'guncelle') || '|' || (r -> 'ozet' ->> 'atlandi') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-N', 'Null Güncel', 'unopim')), 'unopim_paketi', false) r) s$$, '1|0');
-- R: paket kaynak sahipliğini çeviremez
select pg_temp.dene('T11 paket unopim satırını kaynak=panel yapamaz (23514)', 'service_role', null, :'servis'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-U', 'Sahiplen', 'panel')), 'unopim_paketi', false)::text$$, 'ERR:23514');
select pg_temp.dene('T12 paket yeni satırı kaynak=panel ile ekleyemez (satır hatası → 23514)', 'service_role', null, :'servis'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-SAHTE', 'Sahte', 'panel')), 'unopim_paketi', false)::text$$, 'ERR:23514');
select pg_temp.dene('T12b tetik savunması: paket etiketiyle doğrudan INSERT kaynak=panel (42501)', 'postgres', null, '{}'::jsonb,
  $$select public.zz_m1_etiketli('unopim_paketi', $q$insert into public.katalog_model (tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, durum, kaynak) values ('aaaaaaaa-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-00000000000a', 'M1-DOGRUDAN', 'MD-D', 'D', 'D', 'm1-dogrudan-tr', 'm1-dogrudan-en', '{}', 'taslak', 'panel')$q$)$$, 'ERR:42501');

-- ═══ PANEL (oturumlu yönetici, panel) ═══════════════════════════════════════
-- G: yeni satır kaynak=panel ile eklenir
select pg_temp.dene('T13 panel yeni SKU kaynak=panel: ekle=1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-PN', 'Panel Yeni', 'panel')), 'panel', false)) -> 'ozet' ->> 'ekle'$$, '1');
select pg_temp.dene('T14 panelin eklediği satırda kaynak=panel', 'postgres', null, '{}'::jsonb,
  $$select kaynak from public.katalog_model where sku = 'M1-PN'$$, 'panel');
-- R: kaynaksız ya da yanlış kaynaklı yeni satır
select pg_temp.dene('T15 panel yeni SKU kaynaksız (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-PX', 'Kaynaksız')), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T16 panel yeni SKU kaynak=unopim (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-PY', 'Yanlış', 'unopim')), 'panel', false)::text$$, 'ERR:23514');
-- G: panel kendi satırının ad/slug gibi paket kolonlarını yazar
select pg_temp.dene('T17 panel kendi satırında ad değiştirir: guncelle=1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-P', 'ad_tr', 'Panel Yeni Ad')), 'panel', false)) -> 'ozet' ->> 'guncelle'$$, '1');
select pg_temp.dene('T18 panelin yazdığı ad kalıcı', 'postgres', null, '{}'::jsonb,
  $$select ad_tr from public.katalog_model where sku = 'M1-P'$$, 'Panel Yeni Ad');
-- R: panel unopim satırında paket kolonu yazamaz
select pg_temp.dene('T19 panel unopim satırında ad değiştiremez (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-U', 'ad_tr', 'İzinsiz')), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T20 panel unopim satırında kdv_orani değiştirebilir (y kümesi)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-U', 'kdv_orani', 18)), 'panel', false)) -> 'ozet' ->> 'guncelle'$$, '1');
-- R: kaynak ve sistem anahtarları panelden hiç yazılamaz
select pg_temp.dene('T21 panel unopim satırına kaynak=panel yazamaz (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-U', 'kaynak', 'panel')), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T22 panel kendi satırında kaynak anahtarı gönderemez (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-P', 'kaynak', 'panel')), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T23 panel id anahtarı gönderemez (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-P', 'id', gen_random_uuid())), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T24 panel tenant_id anahtarı gönderemez (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-P', 'tenant_id', 'aaaaaaaa-0000-0000-0000-000000000001')), 'panel', false)::text$$, 'ERR:23514');

-- ═══ TETİK (doğrudan yazım savunması) ═══════════════════════════════════════
select pg_temp.dene('T25 paket etiketiyle panel satırına doğrudan UPDATE (42501)', 'postgres', null, '{}'::jsonb,
  $$select public.zz_m1_etiketli('unopim_paketi', $q$update public.katalog_model set ad_tr = 'doğrudan' where sku = 'M1-P'$q$)$$, 'ERR:42501');
select pg_temp.dene('T26 paket etiketiyle unopim satırına doğrudan UPDATE geçer', 'postgres', null, '{}'::jsonb,
  $$select public.zz_m1_etiketli('unopim_paketi', $q$update public.katalog_model set ad_tr = 'doğrudan' where sku = 'M1-U'$q$)$$, '1');
select pg_temp.dene('T27 panel etiketiyle panel satırına doğrudan UPDATE geçer', 'postgres', null, '{}'::jsonb,
  $$select public.zz_m1_etiketli('panel', $q$update public.katalog_model set ad_tr = 'panel doğrudan' where sku = 'M1-P'$q$)$$, '1');

-- ═══ DÜZELTMELER (güvenlik okuması: K1, Ö2, NULL kaynak) ═══════════════════════
-- K1: paket var olmayan SKU'yu kaynak=panel ile ekleyemez; kuru koşu ile yazım AYRIŞMAZ (ikisi de satır hatası)
select pg_temp.dene('T36 K1 kuru koşu: paket yeni SKU kaynak=panel → hata=1 (yazım kapısıyla aynı)', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m1_satir('M1-SAHTE2', 'Sahte', 'panel')), 'unopim_paketi', true)) -> 'ozet' ->> 'hata'$$, '1');
-- NULL kaynaklı satırda panel yazımı bugünkü kümeyle birebir (yalnız y)
select pg_temp.dene('T37 panel NULL kaynaklı satırda ad değiştiremez (23514)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-N', 'ad_tr', 'İzinsiz')), 'panel', false)::text$$, 'ERR:23514');
select pg_temp.dene('T38 panel NULL kaynaklı satırda kdv_orani değiştirir: guncelle=1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(jsonb_build_object('sku', 'M1-N', 'kdv_orani', 18)), 'panel', false)) -> 'ozet' ->> 'guncelle'$$, '1');
-- Ö2: alt satırlar (görsel) sahibini izler
select pg_temp.dene('T39 Ö2 paket panel modelinin görselini yazamaz: atlandi=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model_gorsel', jsonb_build_array(jsonb_build_object('model_id', 'f2000000-0000-0000-0000-000000000002', 'yol', 'https://medya.venthub.com.tr/m1/p.webp', 'foto_turu', 'model', 'kaynak', 'unopim', 'durum', 'taslak')), 'unopim_paketi', false)) -> 'ozet' ->> 'atlandi'$$, '1');
select pg_temp.dene('T40 Ö2 panel modelinin görseli DB''ye yazılmadı', 'postgres', null, '{}'::jsonb,
  $$select count(*)::text from public.katalog_model_gorsel where model_id = 'f2000000-0000-0000-0000-000000000002'$$, '0');
select pg_temp.dene('T41 Ö2 paket unopim modelinin görselini yazar: ekle=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model_gorsel', jsonb_build_array(jsonb_build_object('model_id', 'f2000000-0000-0000-0000-000000000001', 'yol', 'https://medya.venthub.com.tr/m1/u.webp', 'foto_turu', 'model', 'kaynak', 'unopim', 'durum', 'taslak')), 'unopim_paketi', false)) -> 'ozet' ->> 'ekle'$$, '1');
select pg_temp.dene('T42 Ö2 tetik: paket etiketiyle panel modelinin görseline doğrudan INSERT (42501)', 'postgres', null, '{}'::jsonb,
  $$select public.zz_m1_etiketli('unopim_paketi', $q$insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu) values ('aaaaaaaa-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000002', 'https://medya.venthub.com.tr/m1/p2.webp', 'model')$q$)$$, 'ERR:42501');

-- ═══ KURAL İŞLEVİ VE ACL ═════════════════════════════════════════════════════
select pg_temp.dene('T28 tek parametreli kural: y = teklif_modu, kdv_orani, teslim_gun, durum (KTL-402: teslim_gun eklendi)', 'postgres', null, '{}'::jsonb,
  $$select (public.katalog_tablo_kurali('katalog_model') -> 'y')::text$$, '["teklif_modu", "kdv_orani", "teslim_gun", "durum"]');
select pg_temp.dene('T29 satır-bağımlı kural: panel satırında ad_tr yazılabilir', 'postgres', null, '{}'::jsonb,
  $$select ((public.katalog_tablo_kurali('katalog_model', '{"kaynak":"panel"}'::jsonb) -> 'y') ? 'ad_tr')::text$$, 'true');
select pg_temp.dene('T30 satır-bağımlı kural: panel satırında kaynak YAZILAMAZ', 'postgres', null, '{}'::jsonb,
  $$select ((public.katalog_tablo_kurali('katalog_model', '{"kaynak":"panel"}'::jsonb) -> 'y') ? 'kaynak')::text$$, 'false');
select pg_temp.dene('T31 satır-bağımlı kural: unopim satırında ad_tr yazılamaz', 'postgres', null, '{}'::jsonb,
  $$select ((public.katalog_tablo_kurali('katalog_model', '{"kaynak":"unopim"}'::jsonb) -> 'y') ? 'ad_tr')::text$$, 'false');
select pg_temp.dene('T32 satır-bağımlı kural: yeni satırda kaynak yazılabilir', 'postgres', null, '{}'::jsonb,
  $$select ((public.katalog_tablo_kurali('katalog_model', null) -> 'y') ? 'kaynak')::text$$, 'true');
select pg_temp.dene('T33 diğer tablolar etkilenmez (katalog_marka y aynı)', 'postgres', null, '{}'::jsonb,
  $$select (public.katalog_tablo_kurali('katalog_marka', null) = public.katalog_tablo_kurali('katalog_marka'))::text$$, 'true');
select pg_temp.dene('T34 ACL: authenticated kural aşırı yüklemesini çağıramaz', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('authenticated', 'public.katalog_tablo_kurali(text,jsonb)', 'execute')::text$$, 'false');
select pg_temp.dene('T35 ACL: anon katalog_yukle çağıramaz (M1 sonrası da)', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('anon', 'public.katalog_yukle(uuid,text,jsonb,text,boolean)', 'execute')::text$$, 'false');

-- ─── Özet ve temizlik ────────────────────────────────────────────────────────
select sira, durum, ad, beklenen, gercek from pg_temp.sonuc order by sira;
select count(*) filter (where durum = 'PASS') as gecen, count(*) filter (where durum = 'FAIL') as kalan from pg_temp.sonuc;
drop function public.zz_m1_satir(text, text, text, jsonb);
drop function public.zz_m1_etiketli(text, text);
do $$ begin
  if exists (select 1 from pg_temp.sonuc where durum = 'FAIL') then raise exception 'ALT-434 gölge sınaması KIRMIZI'; end if;
end $$;
