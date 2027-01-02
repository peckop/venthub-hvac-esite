-- KTL-402 PR-B gölge sınaması: katalog_isle "panel serisi altına paket modeli" kuralı ve katalog_sahiplik_devret.
-- YALNIZ gölge veritabanında koşar (ad "golge" içermeli). KOŞUM (yerel PG17 kümesi, Docker YOK; KTL-392 kalıbı):
--   gölge = supabase/baselines/00_golge_onsoz.sql + en yeni TAM taban + 20270101160000 (KTL-392)
--   ESKİ motor (KTL-392 gövdesi): psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/ktl402-golge-sinama.sql  → D1 ve devir satırlarında FAIL beklenir
--   YENİ motor: önce supabase/migrations/20270102140000_katalog_sahiplik_devri_panel_seri_modeli.sql, sonra aynı sınama → hepsi PASS
--   GERİ ALMA turu: scripts/db/geri-alma/20270102140000_*.geri-al.sql sonrası aynı FAIL kümesi; yeniden ileri → PASS (idempotent).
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

-- ─── Kurulum (superuser; tetikler kapalı) ────────────────────────────────────
begin;
set local session_replication_role = replica;
delete from public.katalog_model where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_kategori where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.admin_audit_log where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';

insert into public.tenants (id, name) values ('aaaaaaaa-0000-0000-0000-000000000402', 'KTL-402 Kiracı') on conflict do nothing;
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum, kaynak) values
  ('c4020000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000402', 'k402-m', 'Marka 402', 'k402-m', 'yayinda', 'design-marka-bilgi'),
  ('c4020000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000402', 'k402-pm', 'Panel Markası 402', 'k402-pm', 'yayinda', 'panel');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d4020000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000402', 1, 'k402-kt', 'K402 Kategori', 'K402 Category', 'k402-kt', 'k402-kt', 'yayinda');
-- U: paket serisi, P: panel serisi, P2: ikinci panel serisi (devir sınaması için)
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum, kaynak) values
  ('e4020000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000402', 'c4020000-0000-0000-0000-0000000000a1', 'd4020000-0000-0000-0000-0000000000a1', 's402-u', 'Paket Serisi', 'Package Series', 's402-u', 's402-u-en', 'taslak', 'design-katalog'),
  ('e4020000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000402', 'c4020000-0000-0000-0000-0000000000a1', 'd4020000-0000-0000-0000-0000000000a1', 's402-p', 'Panel Serisi', 'Panel Series', 's402-p', 's402-p-en', 'taslak', 'panel'),
  ('e4020000-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-000000000402', 'c4020000-0000-0000-0000-0000000000a1', 'd4020000-0000-0000-0000-0000000000a1', 's402-p2', 'Panel Serisi 2', 'Panel Series 2', 's402-p2', 's402-p2-en', 'taslak', 'panel');
commit;

create temp table sonuc (sira serial, ad text, beklenen text, gercek text, durum text);
create or replace function pg_temp.dene(p_ad text, p_sorgu text, p_beklenen text, p_rol text default 'service_role')
returns void language plpgsql as $f$
declare v_gercek text;
begin
  execute format('set local role %I', p_rol);
  perform set_config('request.jwt.claims', format('{"role":"%s"}', p_rol), true);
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

create or replace function public.zz_ktl402_model(p_aile uuid, p_sku text, p_yaz boolean) returns jsonb language sql as $$
  select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000402', 'katalog_model', jsonb_build_array(jsonb_build_object(
    'aile_id', p_aile, 'sku', p_sku, 'model_kodu', 'MD-' || p_sku, 'ad_tr', 'Model ' || p_sku, 'ad_en', 'Model ' || p_sku || ' EN',
    'slug_tr', lower(p_sku), 'slug_en', lower(p_sku) || '-en', 'teknik', '{}'::jsonb, 'kaynak', 'unopim')), 'unopim_paketi', not p_yaz)
$$;
create or replace function public.zz_ktl402_devir(p_tablo text, p_kod text, p_yon text, p_kaynak text, p_gerekce text) returns jsonb language plpgsql as $$
begin
  return public.katalog_sahiplik_devret('aaaaaaaa-0000-0000-0000-000000000402'::uuid, p_tablo, p_kod, p_yon, p_kaynak, p_gerekce);
end $$;
create or replace function public.zz_ktl402_dogrudan() returns text language plpgsql security definer as $$
begin
  update public.katalog_aile set ad_tr = 'Doğrudan' where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402' and kod = 's402-p';
  return 'guncellendi';
end $$;
create or replace function public.zz_ktl402_dogrudan_model(p_tur text) returns text language plpgsql security definer as $$
begin
  perform set_config('katalog.cagiran', 'katalog_betigi', true);
  if p_tur = 'insert' or p_tur = 'serbest' then
    insert into public.katalog_model (tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, durum, kaynak)
    values ('aaaaaaaa-0000-0000-0000-000000000402', case p_tur when 'insert' then 'e4020000-0000-0000-0000-0000000000a2'::uuid else 'e4020000-0000-0000-0000-0000000000a1'::uuid end,
            'K402-DIR-' || upper(p_tur), 'MD-DIR-' || p_tur, 'Doğrudan', 'Direct', 'k402-dir-' || p_tur, 'k402-dir-' || p_tur || '-en', '{}', 'taslak', 'unopim');
    return 'eklendi';
  end if;
  update public.katalog_model set aile_id = 'e4020000-0000-0000-0000-0000000000a2' where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402' and sku = 'K402-T';
  return 'tasindi';
end $$;
-- Bulgu 4: devir ve ardından doğrudan UPDATE AYNI işlemde (etiket sızarsa doğrudan UPDATE geçerdi)
create or replace function public.zz_ktl402_devir_sonra_dogrudan() returns text language plpgsql security definer as $$
begin
  perform public.katalog_sahiplik_devret('aaaaaaaa-0000-0000-0000-000000000402'::uuid, 'katalog_aile', 's402-p2', 'pakete', 'design-katalog', 'KTL-402 sınama: etiket sızıntısı denemesi');
  begin
    update public.katalog_aile set ad_tr = 'Sızıntı' where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402' and kod = 's402-p2';
    return 'guncellendi';
  exception when others then
    return 'ERR:' || sqlstate;
  end;
end $$;
grant execute on function public.zz_ktl402_model(uuid, text, boolean), public.zz_ktl402_devir(text, text, text, text, text), public.zz_ktl402_dogrudan(), public.zz_ktl402_dogrudan_model(text), public.zz_ktl402_devir_sonra_dogrudan() to service_role, anon, authenticated;

-- ═══ PANEL SERİSİ ALTINA PAKET MODELİ ════════════════════════════════════════
select pg_temp.dene('D1 kuru koşu: panel serisi altına paket modeli → hata=1, ekle=0',
  $$select (r -> 'ozet' ->> 'hata') || '|' || (r -> 'ozet' ->> 'ekle') from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a2', 'K402-D1', false) r) s$$, '1|0');
select pg_temp.dene('D2 GERÇEK yazım aynı sonucu verir: ERR 23514 (parti düşer), hiçbir model yazılmaz',
  $$select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a2', 'K402-D1', true)::text$$, 'ERR:23514');
select pg_temp.dene('D3 paket serisi altına paket modeli SERBEST (ekle=1, hata=0)',
  $$select (r -> 'ozet' ->> 'ekle') || '|' || (r -> 'ozet' ->> 'hata') from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a1', 'K402-D3', false) r) s$$, '1|0');
select pg_temp.dene('D4 hata iletisi devri gösterir',
  $$select (r -> 'satirlar' -> 0 -> 'hatalar' ->> 0) like '%katalog_sahiplik_devret%' from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a2', 'K402-D1', false) r) s$$, 'true');

-- Güvenlik incelemesi bulgu 1: var olan paket modelinin panel serisine TAŞINMASI da engellenir (aile_id değişimi)
select pg_temp.dene('D5 paket modeli gerçek yazılır (paket serisi altında, ekle=1)',
  $$select (r -> 'ozet' ->> 'ekle') || '|' || (r -> 'ozet' ->> 'hata') from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a1', 'K402-T', true) r) s$$, '1|0');
select pg_temp.dene('D6 var olan paket modelini panel serisine taşımak → hata=1, guncelle=0',
  $$select (r -> 'ozet' ->> 'hata') || '|' || (r -> 'ozet' ->> 'guncelle') from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a2', 'K402-T', false) r) s$$, '1|0');
-- Bulgu 2: tetik karşılığı (motoru atlayan doğrudan yol ve yarış): paket etiketiyle panel serisi altına INSERT / taşıma UPDATE'i 42501
select pg_temp.dene('D7 tetik: paket etiketiyle panel serisi altına doğrudan INSERT → 42501',
  $$select public.zz_ktl402_dogrudan_model('insert')$$, 'ERR:42501');
select pg_temp.dene('D8 tetik: paket etiketiyle var olan modeli panel serisine doğrudan UPDATE → 42501',
  $$select public.zz_ktl402_dogrudan_model('tasi')$$, 'ERR:42501');
select pg_temp.dene('D9 tetik paket serisi altında engel değil: doğrudan INSERT başarılı',
  $$select public.zz_ktl402_dogrudan_model('serbest')$$, 'eklendi');

-- ═══ DEVİR: kapılar ══════════════════════════════════════════════════════════
select pg_temp.dene('V1 anon çağıramaz', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:42501', 'anon');
select pg_temp.dene('V2 authenticated çağıramaz', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:42501', 'authenticated');
select pg_temp.dene('V3 kısa gerekçe → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'design-katalog', 'kisa')::text$$, 'ERR:22023');
select pg_temp.dene('V4 katalog_model devredilmez → 22023', $$select public.zz_ktl402_devir('katalog_model', 'x', 'pakete', 'unopim', 'gerekce yeterince uzun')::text$$, 'ERR:22023');
select pg_temp.dene('V5 pakete devirde yeni kaynak panel olamaz → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'panel', 'gerekce yeterince uzun')::text$$, 'ERR:22023');
select pg_temp.dene('V6 olmayan kod → P0002', $$select public.zz_ktl402_devir('katalog_aile', 'yok-seri', 'pakete', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:P0002');
select pg_temp.dene('V7 paket satırı pakete devredilemez (zaten panel değil) → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-u', 'pakete', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:22023');
select pg_temp.dene('V8 bilinmeyen yön → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'yana', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:22023');

-- ═══ DEVİR: davranış ═════════════════════════════════════════════════════════
select pg_temp.dene('V9 panel serisi pakete devri: eski panel, yeni design-katalog',
  $$select (r ->> 'eski_kaynak') || '>' || (r ->> 'yeni_kaynak') from (select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'design-katalog', 'KTL-402 sınama: panel serisi pakete') r) s$$, 'panel>design-katalog');
select pg_temp.dene('V10 devirden sonra kayıttaki kaynak gerçekten değişti (yalnız kaynak)',
  $$select kaynak || '|' || ad_tr from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402' and kod = 's402-p'$$, 'design-katalog|Panel Serisi');
select pg_temp.dene('V11 devirden sonra paket serisi altına paket modeli serbest (ekle=1, hata=0)',
  $$select (r -> 'ozet' ->> 'ekle') || '|' || (r -> 'ozet' ->> 'hata') from (select public.zz_ktl402_model('e4020000-0000-0000-0000-0000000000a2', 'K402-V11', false) r) s$$, '1|0');
select pg_temp.dene('V12 devir sonrası paket artık seriyi günceller (atlandi=0, guncelle=1)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'guncelle') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000402', 'katalog_aile', jsonb_build_array(jsonb_build_object('kod','s402-p','marka_id','c4020000-0000-0000-0000-0000000000a1','kategori_id','d4020000-0000-0000-0000-0000000000a1','seri_kodu','s402-p','ad_tr','Yeni Ad','ad_en','New Name','slug_tr','s402-p','slug_en','s402-p-en','kaynak','design-katalog')), 'unopim_paketi', true) r) s$$, '0|1');
select pg_temp.dene('V13 ters devir (panele): paket serisi panele geçer',
  $$select (r ->> 'eski_kaynak') || '>' || (r ->> 'yeni_kaynak') from (select public.zz_ktl402_devir('katalog_aile', 's402-u', 'panele', null, 'KTL-402 sınama: paket serisi panele') r) s$$, 'design-katalog>panel');
select pg_temp.dene('V14 panele geçen seri paketle ezilmez (KTL-392 atlaması: atlandi=1)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000402', 'katalog_aile', jsonb_build_array(jsonb_build_object('kod','s402-u','marka_id','c4020000-0000-0000-0000-0000000000a1','kategori_id','d4020000-0000-0000-0000-0000000000a1','seri_kodu','s402-u','ad_tr','Ezme','ad_en','Overwrite','slug_tr','s402-u','slug_en','s402-u-en','kaynak','design-katalog')), 'unopim_paketi', true) r) s$$, '1|0');
select pg_temp.dene('V15 marka devri: panel markası pakete',
  $$select (r ->> 'eski_kaynak') || '>' || (r ->> 'yeni_kaynak') from (select public.zz_ktl402_devir('katalog_marka', 'k402-pm', 'pakete', 'design-marka-bilgi', 'KTL-402 sınama: marka pakete') r) s$$, 'panel>design-marka-bilgi');
select pg_temp.dene('V16 denetim satırları: 3 devir, gerekçe ve önce/sonra kaynak yazılı',
  $$select count(*)::text from public.admin_audit_log where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402' and action = 'sahiplik_devri' and comment like 'KTL-402: %' and before ? 'kaynak' and after ? 'kaynak' and comment like '%çağıran: service_role%'$$, '3');
select pg_temp.dene('V17 devir sonrası etiket sızmadı: AYNI işlemde doğrudan UPDATE (etiketsiz) reddedilir (42501)',
  $$select public.zz_ktl402_devir_sonra_dogrudan()$$, 'ERR:42501');
select pg_temp.dene('V18 panele devirde p_yeni_kaynak dolu olamaz → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'panele', 'design-katalog', 'gerekce yeterince uzun')::text$$, 'ERR:22023');
select pg_temp.dene('V19 kapalı listede olmayan kaynak (yazım hatası) → 22023', $$select public.zz_ktl402_devir('katalog_aile', 's402-p', 'pakete', 'design-katalogg', 'gerekce yeterince uzun')::text$$, 'ERR:22023');

-- ═══ Temizlik ve sonuç ═══════════════════════════════════════════════════════
begin;
set local session_replication_role = replica;
delete from public.katalog_model where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_kategori where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.admin_audit_log where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000402';
delete from public.tenants where id = 'aaaaaaaa-0000-0000-0000-000000000402';
commit;
drop function public.zz_ktl402_model(uuid, text, boolean);
drop function public.zz_ktl402_devir(text, text, text, text, text);
drop function public.zz_ktl402_dogrudan();
drop function public.zz_ktl402_dogrudan_model(text);
drop function public.zz_ktl402_devir_sonra_dogrudan();

select sira, durum, ad, 'beklenen=' || coalesce(beklenen, 'NULL') || ' gercek=' || coalesce(gercek, 'NULL') as ayrinti from pg_temp.sonuc order by sira;
select count(*) filter (where durum = 'PASS') as gecen, count(*) filter (where durum = 'FAIL') as kalan from pg_temp.sonuc;
do $$ declare v int; begin select count(*) into v from pg_temp.sonuc where durum = 'FAIL'; if v > 0 then raise exception 'KTL-402 gölge sınaması: % FAIL', v; end if; end $$;
