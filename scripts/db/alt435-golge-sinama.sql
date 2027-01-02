-- ALT-435 · M2 gölge sınaması (reddeden + geçiren çift). YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
--
-- KOŞUM (yerel PG17 kümesi, Docker YOK): gölge = supabase/baselines/00_golge_onsoz.sql + baselines/2026-12-24_public_schema.sql + baz sonrası migration'lar
--   (M0b, M1 dahil) + 20261224234000_katalog_urun_yaz_m2.sql; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt435-golge-sinama.sql
-- Plan §2.2-§2.3 + OPS hükmü (teknik anahtar bazında birleştirme, gönderilmeyen alan değişmez). Yetki/kural DAVRANIŞI sınamasıdır; canlı Auth ve PostgREST ayrıca ölçülmez.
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

-- Sınama yardımcıları (gölgeye özel, sonda silinir).
create or replace function public.zz_m2_dm(p_sku text) returns text language sql security definer set search_path = '' as
$$ select updated_at::text from public.katalog_model where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000001' and sku = p_sku $$;
grant execute on function public.zz_m2_dm(text) to anon, authenticated, service_role;
create or replace function public.zz_m2_satir(p_sku text, p_ad text, p_ek jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object('aile_id', 'e3000000-0000-0000-0000-00000000000a', 'sku', p_sku, 'model_kodu', 'MD-' || p_sku, 'ad_tr', p_ad, 'ad_en', p_ad || ' EN',
    'slug_tr', lower(p_sku) || '-tr', 'slug_en', lower(p_sku) || '-en', 'teknik', '{}'::jsonb, 'durum', 'taslak') || p_ek
$$;

-- ─── Kurulum (superuser; tetikler kapalı) ────────────────────────────────────
begin;
set local session_replication_role = replica;
delete from public.katalog_model where sku like 'M2-%';
delete from public.katalog_ozellik where anahtar in ('m2-a', 'm2-b', 'm2-c');
delete from public.katalog_aile where id = 'e3000000-0000-0000-0000-00000000000a';
delete from public.katalog_kategori where id = 'd3000000-0000-0000-0000-00000000000a';
delete from public.katalog_marka where id = 'c3000000-0000-0000-0000-00000000000a';

insert into public.tenants (id, name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Kiracı A'), ('bbbbbbbb-0000-0000-0000-000000000002', 'Kiracı B') on conflict do nothing;
insert into auth.users (id) values ('a1000000-0000-0000-0000-000000000001'), ('a1000000-0000-0000-0000-000000000002') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values
  ('a1000000-0000-0000-0000-000000000001', 'admin', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000002', 'admin', 'bbbbbbbb-0000-0000-0000-000000000002')
  on conflict (id) do update set role = excluded.role, tenant_id = excluded.tenant_id;

insert into public.katalog_ozellik (tenant_id, anahtar, etiket_tr, grup) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'm2-a', 'M2 A', 'm2'), ('aaaaaaaa-0000-0000-0000-000000000001', 'm2-b', 'M2 B', 'm2'), ('aaaaaaaa-0000-0000-0000-000000000001', 'm2-c', 'M2 C', 'm2');
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('c3000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'm2-mk', 'M2 Marka', 'm2-marka', 'yayinda');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d3000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 'm2-kt', 'M2 Kategori', 'M2 Category', 'm2-kt', 'm2-kt', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('e3000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-00000000000a', 'd3000000-0000-0000-0000-00000000000a', 'm2-seri', 'M2 Seri', 'M2 Series', 'm2-seri', 'm2-series', 'yayinda');

-- U: unopim kaynaklı, P: panel kaynaklı (teknik iki anahtar, kısa açıklama dolu)
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, kisa_aciklama_tr, teknik, teklif_modu, kdv_orani, durum, kaynak) values
  ('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-00000000000a', 'M2-U', 'MD-M2-U', 'Unopim Adı', 'Unopim Name', 'm2-u-tr', 'm2-u-en', null, '{"m2-a": 1}', true, 20, 'taslak', 'unopim'),
  ('f3000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-00000000000a', 'M2-P', 'MD-M2-P', 'Panel Adı', 'Panel Name', 'm2-p-tr', 'm2-p-en', 'Açıklama', '{"m2-a": 1, "m2-b": 2}', true, 20, 'taslak', 'panel');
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
\set adminB '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"bbbbbbbb-0000-0000-0000-000000000002"}}'
\set servis '{"role":"service_role"}'
\set anon '{"role":"anon"}'
\set SA '\'a1000000-0000-0000-0000-000000000001\''
\set SB '\'a1000000-0000-0000-0000-000000000002\''

-- ═══ EKLE ═══════════════════════════════════════════════════════════════════
select pg_temp.dene('E1 yönetici yeni SKU ekler: islem=ekle', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-YENI', 'Yeni Ürün')) ->> 'islem'$$, 'ekle');
select pg_temp.dene('E2 eklenen satır kaynak=panel ve alanlar yazıldı', 'postgres', null, '{}'::jsonb,
  $$select kaynak || '|' || ad_tr from public.katalog_model where sku = 'M2-YENI'$$, 'panel|Yeni Ürün');
select pg_temp.dene('E3 aynı SKU tekrar eklenemez (23505)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-YENI', 'Başka'))::text$$, 'ERR:23505');
select pg_temp.dene('E4 var olan unopim SKU ile ekleme de 23505', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-U', 'Çakışma'))::text$$, 'ERR:23505');
select pg_temp.dene('E5 kaynak anahtarı gönderilemez (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-K', 'K', '{"kaynak":"unopim"}'))::text$$, 'ERR:22023');
select pg_temp.dene('E6 tenant_id anahtarı gönderilemez (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-K', 'K', '{"tenant_id":"bbbbbbbb-0000-0000-0000-000000000002"}'))::text$$, 'ERR:22023');
select pg_temp.dene('E7 id anahtarı gönderilemez (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-K', 'K', '{"id":"f3000000-0000-0000-0000-0000000000ff"}'))::text$$, 'ERR:22023');
select pg_temp.dene('E8 bilinmeyen alan (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-K', 'K', '{"yok_boyle_kolon":1}'))::text$$, 'ERR:22023');
select pg_temp.dene('E9 boş satır (22004)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', '{}'::jsonb)::text$$, 'ERR:22004');
select pg_temp.dene('E10 sku yok (22004)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', '{"ad_tr":"X"}'::jsonb)::text$$, 'ERR:22004');
select pg_temp.dene('E11 doğrulama reddi (geçersiz sku biçimi) katalog_yukle 23514 olarak geçer', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('m2 kucuk', 'K'))::text$$, 'ERR:23514');
select pg_temp.dene('E12 service_role panel çağıramaz (42501)', 'service_role', null, :'servis'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-S', 'S'))::text$$, 'ERR:42501');
select pg_temp.dene('E13 başka kiracı için çağrı (claim A, parametre B) 42501', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('bbbbbbbb-0000-0000-0000-000000000002', public.zz_m2_satir('M2-X', 'X'))::text$$, 'ERR:42501');
select pg_temp.dene('E14 anon çağıramaz (yetki hatası)', 'anon', null, :'anon'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-A', 'A'))::text$$, 'ERR:42501');
select pg_temp.dene('E15 reddedilen satırlardan hiçbiri yazılmadı', 'postgres', null, '{}'::jsonb,
  $$select count(*)::text from public.katalog_model where sku in ('M2-K', 'M2-S', 'M2-X', 'M2-A')$$, '0');

-- ═══ GÜNCELLE ═══════════════════════════════════════════════════════════════
select pg_temp.dene('G1 panel satırında ad değişir: islem=guncelle', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"Yeni Panel Adı"}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem'$$, 'guncelle');
select pg_temp.dene('G2 ad yazıldı, gönderilmeyen alanlar DEĞİŞMEDİ (öncül sınaması: NULL lanmaz)', 'postgres', null, '{}'::jsonb,
  $$select ad_tr || '|' || ad_en || '|' || slug_tr || '|' || kisa_aciklama_tr || '|' || kaynak from public.katalog_model where sku = 'M2-P'$$, 'Yeni Panel Adı|Panel Name|m2-p-tr|Açıklama|panel');
select pg_temp.dene('G3 eski damga ile yazım VH409', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"Eski Damga"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:VH409');
select pg_temp.dene('G4 VH409 hiçbir şey yazmadı', 'postgres', null, '{}'::jsonb,
  $$select ad_tr from public.katalog_model where sku = 'M2-P'$$, 'Yeni Panel Adı');
select pg_temp.dene('G5 ikinci yazan güncel damgayla geçer', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"İkinci Yazan"}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem'$$, 'guncelle');
select pg_temp.dene('G6 dönen updated_at ham metin ve sonraki çağrıda geçerli damga', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_en":"Second Writer"}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'updated_at') = public.zz_m2_dm('M2-P')$$, 'true');
-- kaynak kuralı (M1 satır-bağımlı kural, M2 üstünden)
select pg_temp.dene('G7 unopim satırında ad değişemez (42501)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '{"ad_tr":"Panel Ezmesi"}'::jsonb, public.zz_m2_dm('M2-U'))::text$$, 'ERR:42501');
select pg_temp.dene('G8 unopim satırında teknik değişemez (42501)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '{"teknik":{"m2-a":9}}'::jsonb, public.zz_m2_dm('M2-U'))::text$$, 'ERR:42501');
select pg_temp.dene('G9 unopim satırında durum değişir (y kolonu): guncelle', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '{"teklif_modu":false}'::jsonb, public.zz_m2_dm('M2-U')) ->> 'islem'$$, 'guncelle');
select pg_temp.dene('G10 unopim satırı kaynağı ve adı bozulmadı', 'postgres', null, '{}'::jsonb,
  $$select kaynak || '|' || ad_tr || '|' || teklif_modu::text from public.katalog_model where sku = 'M2-U'$$, 'unopim|Unopim Adı|false');
-- alan listesi
select pg_temp.dene('G11 kaynak anahtarı (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"kaynak":"unopim"}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G12 tenant_id anahtarı (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"tenant_id":"bbbbbbbb-0000-0000-0000-000000000002"}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G13 id anahtarı (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"id":"f3000000-0000-0000-0000-0000000000ff"}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G14 bilinmeyen alan (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"yok_boyle_kolon":1}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G15 sku değişemez (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"sku":"M2-BASKA"}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G16 aynı sku gönderilebilir (geçer)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"sku":"M2-P","kisa_aciklama_tr":"Yeni Açıklama"}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem'$$, 'guncelle');
select pg_temp.dene('G17 boş p_alanlar (22004)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22004');
select pg_temp.dene('G18 boş damga (22004)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"X"}'::jsonb, '')::text$$, 'ERR:22004');
select pg_temp.dene('G19 geçersiz damga biçimi (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"X"}'::jsonb, 'dün')::text$$, 'ERR:22023');
-- teknik: anahtar bazında birleştirme
select pg_temp.dene('G20 teknik: bir anahtar değişir, ötekiler durur', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"teknik":{"m2-a":5}}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G21 teknik sonucu {"m2-a":5,"m2-b":2}', 'postgres', null, '{}'::jsonb,
  $$select teknik::text from public.katalog_model where sku = 'M2-P'$$, '{"m2-a": 5, "m2-b": 2}');
select pg_temp.dene('G22 teknik: açık null anahtarı siler', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"teknik":{"m2-b":null}}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G23 teknik sonucu {"m2-a":5}', 'postgres', null, '{}'::jsonb,
  $$select teknik::text from public.katalog_model where sku = 'M2-P'$$, '{"m2-a": 5}');
select pg_temp.dene('G24 teknik: sözlükte olmayan anahtar reddedilir (23514)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"teknik":{"m2-yok":1}}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:23514');
select pg_temp.dene('G25 teknik sonucu reddedilen yazımdan etkilenmedi', 'postgres', null, '{}'::jsonb,
  $$select teknik::text from public.katalog_model where sku = 'M2-P'$$, '{"m2-a": 5}');
select pg_temp.dene('G26 teknik nesne değil (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"teknik":[1]}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:22023');
select pg_temp.dene('G27 teknik: yeni anahtar eklenir', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"teknik":{"m2-c":"x"}}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G27b teknik sonucu: yeni anahtar var, mevcut durur', 'postgres', null, '{}'::jsonb,
  $$select teknik::text from public.katalog_model where sku = 'M2-P'$$, '{"m2-a": 5, "m2-c": "x"}');
-- diğer jsonb: bütün değişir
select pg_temp.dene('G28 ekstra (dizi) bütün değişir', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ekstra":["a","b"]}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G28b ekstra sonucu', 'postgres', null, '{}'::jsonb,
  $$select ekstra::text from public.katalog_model where sku = 'M2-P'$$, '["a", "b"]');
select pg_temp.dene('G28c ekstra KISMİ gönderim eski elemanı SESSİZCE siler (panel sözleşmesi: bütün ya da hiç)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ekstra":["a"]}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G28d ekstra kısmi gönderim sonucu: ["a"] (b kayboldu, işlev uyarmaz)', 'postgres', null, '{}'::jsonb,
  $$select ekstra::text from public.katalog_model where sku = 'M2-P'$$, '["a"]');
select pg_temp.dene('G29 ekstra açık null kolonu boşaltır', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ekstra":null}'::jsonb, public.zz_m2_dm('M2-P')) ->> 'islem')$$, 'guncelle');
select pg_temp.dene('G29b ekstra NULL oldu', 'postgres', null, '{}'::jsonb,
  $$select coalesce(ekstra::text, 'NULL') from public.katalog_model where sku = 'M2-P'$$, 'NULL');
-- değişmeyen güncelleme
select pg_temp.dene('G30 aynı değer gönderince islem=degismez ve damga aynı', 'authenticated', :SA, :'adminA'::jsonb,
  $$select (r ->> 'islem') || '|' || ((r ->> 'updated_at') = public.zz_m2_dm('M2-P'))::text from (select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"İkinci Yazan"}'::jsonb, public.zz_m2_dm('M2-P')) r) s$$, 'degismez|true');
-- kiracı / yetki
select pg_temp.dene('G31 olmayan ürün (P0002)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-0000000000ff', '{"ad_tr":"X"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:P0002');
select pg_temp.dene('G32 B yöneticisi A kiracısının ürününü göremez/yazamaz (B parametresi, A id): P0002', 'authenticated', :SB, :'adminB'::jsonb,
  $$select public.katalog_urun_guncelle('bbbbbbbb-0000-0000-0000-000000000002', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"Sızıntı"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:P0002');
select pg_temp.dene('G33 A kiracısı ürünü B parametresiyle yazılamaz (claim A, parametre B): 42501', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('bbbbbbbb-0000-0000-0000-000000000002', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"Sızıntı"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:42501');
select pg_temp.dene('G34 service_role panel olarak yazamaz (42501)', 'service_role', null, :'servis'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"S"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:42501');
select pg_temp.dene('G35 anon yazamaz', 'anon', null, :'anon'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"A"}'::jsonb, '2000-01-01 00:00:00+00')::text$$, 'ERR:42501');
select pg_temp.dene('G36 başka kiracıya sızıntı olmadı: ad hâlâ İkinci Yazan', 'postgres', null, '{}'::jsonb,
  $$select ad_tr from public.katalog_model where sku = 'M2-P'$$, 'İkinci Yazan');
-- paket entegrasyonu: M2'nin eklediği ürün paket tarafından ezilmez
select pg_temp.dene('P1 panelden eklenen ürüne paket dokunamaz: atlandi=1', 'service_role', null, :'servis'::jsonb,
  $$select (public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000001', 'katalog_model', jsonb_build_array(public.zz_m2_satir('M2-YENI', 'Paketin Adı') || '{"kaynak":"unopim"}'), 'unopim_paketi', false)) -> 'ozet' ->> 'atlandi'$$, '1');
select pg_temp.dene('P2 panelden eklenen ürünün adı değişmedi', 'postgres', null, '{}'::jsonb,
  $$select ad_tr from public.katalog_model where sku = 'M2-YENI'$$, 'Yeni Ürün');
-- ACL
select pg_temp.dene('A1 ACL: anon ekle çağıramaz', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('anon', 'public.katalog_urun_ekle(uuid,jsonb)', 'execute')::text$$, 'false');
select pg_temp.dene('A2 ACL: anon güncelle çağıramaz', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('anon', 'public.katalog_urun_guncelle(uuid,uuid,jsonb,text)', 'execute')::text$$, 'false');
select pg_temp.dene('A3b ACL: service_role ikisini çağıramaz (grant yok)', 'postgres', null, '{}'::jsonb,
  $$select (has_function_privilege('service_role', 'public.katalog_urun_ekle(uuid,jsonb)', 'execute') or has_function_privilege('service_role', 'public.katalog_urun_guncelle(uuid,uuid,jsonb,text)', 'execute'))::text$$, 'false');
select pg_temp.dene('A3 ACL: authenticated ikisini çağırabilir', 'postgres', null, '{}'::jsonb,
  $$select (has_function_privilege('authenticated', 'public.katalog_urun_ekle(uuid,jsonb)', 'execute') and has_function_privilege('authenticated', 'public.katalog_urun_guncelle(uuid,uuid,jsonb,text)', 'execute'))::text$$, 'true');
select pg_temp.dene('A4 iki işlev SECURITY DEFINER ve search_path boş', 'postgres', null, '{}'::jsonb,
  $$select string_agg(prosecdef::text || ':' || coalesce(array_to_string(proconfig, ','), ''), '|' order by proname) from pg_proc where proname in ('katalog_urun_ekle', 'katalog_urun_guncelle') and pronamespace = 'public'::regnamespace$$, 'true:search_path=""|true:search_path=""');


-- ═══ K5 (security-reviewer) ek ret kolları ═══════════════════════════════════
\set modA '{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","user_role":"moderator","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'
\set tokensuz '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","user_role":"admin","app_metadata":{}}'
\set SM '\'a1000000-0000-0000-0000-000000000003\''
insert into auth.users (id) values ('a1000000-0000-0000-0000-000000000003') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values ('a1000000-0000-0000-0000-000000000003', 'moderator', 'aaaaaaaa-0000-0000-0000-000000000001')
  on conflict (id) do update set role = excluded.role, tenant_id = excluded.tenant_id;
select pg_temp.dene('K5a moderator ekleyemez (42501)', 'authenticated', :SM, :'modA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-MOD', 'Mod'))::text$$, 'ERR:42501');
select pg_temp.dene('K5b token admin ama profil moderator (bayat jeton): güncelleyemez (42501)', 'authenticated', :SM, ('{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}')::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"Bayat"}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:42501');
select pg_temp.dene('K5c claim tenant_id yok: yazamaz (42501)', 'authenticated', :SA, :'tokensuz'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-TOK', 'Tok'))::text$$, 'ERR:42501');
select pg_temp.dene('K5d ad_tr null reddedilir (23514)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":null}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:23514');
select pg_temp.dene('K5e durum null reddedilir (23514)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"durum":null}'::jsonb, public.zz_m2_dm('M2-P'))::text$$, 'ERR:23514');
select pg_temp.dene('K5f unopim satırında sira yazılamaz (42501)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '{"sira":5}'::jsonb, public.zz_m2_dm('M2-U'))::text$$, 'ERR:42501');
select pg_temp.dene('K5g başka kiracının aile_id'' si ile ekleme reddedilir', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_ekle('aaaaaaaa-0000-0000-0000-000000000001', public.zz_m2_satir('M2-AILE', 'Aile', '{"aile_id":"e3000000-0000-0000-0000-0000000000ee"}'))::text$$, 'ERR:23514');
select pg_temp.dene('K3a damga ofsetsiz metin reddedilir (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"X"}'::jsonb, '2026-12-24 10:00:00')::text$$, 'ERR:22023');
select pg_temp.dene('K3b damga now reddedilir (22023)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', '{"ad_tr":"X"}'::jsonb, 'now')::text$$, 'ERR:22023');
select pg_temp.dene('K1a 256 KB üstü gövde kilitten önce reddedilir (54000)', 'authenticated', :SA, :'adminA'::jsonb,
  $$select public.katalog_urun_guncelle('aaaaaaaa-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000002', jsonb_build_object('kisa_aciklama_tr', repeat('x', 300000)), public.zz_m2_dm('M2-P'))::text$$, 'ERR:54000');

-- ─── Özet ve temizlik ────────────────────────────────────────────────────────
select sira, durum, ad, beklenen, gercek from pg_temp.sonuc order by sira;
select count(*) filter (where durum = 'PASS') as gecen, count(*) filter (where durum = 'FAIL') as kalan from pg_temp.sonuc;
drop function public.zz_m2_satir(text, text, jsonb);
drop function public.zz_m2_dm(text);
do $$ begin
  if exists (select 1 from pg_temp.sonuc where durum = 'FAIL') then raise exception 'ALT-435 gölge sınaması KIRMIZI'; end if;
end $$;
