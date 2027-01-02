-- ALT-430 · M0b gölge sınaması (reddeden + geçiren çift). YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
--
-- KOŞUM (yerel PG17 kümesi, port 54399; Docker YOK):
--   createdb golge_alt430; psql -f supabase/baselines/00_golge_onsoz.sql; psql -f supabase/baselines/2026-12-24_public_schema.sql;
--   baz tarihinden sonraki migration'lar; sonra 20261224220000_panel_okuma_yetkisi.sql; sonra bu dosya:
--   psql -v ON_ERROR_STOP=1 -d golge_alt430 -f scripts/db/alt430-golge-sinama.sql
-- SINIR: gölgede auth.uid()/auth.role() saplamadır (NULL döner); bu dosya SAPLAMAYI GÖLGEDE istek claim'lerinden okuyacak biçimde değiştirir
-- (canlıdaki gerçek gövdeyle aynı kaynak: request.jwt.claims). Bu bir YETKİ DAVRANIŞI sınamasıdır; canlı Auth ve PostgREST ayrıca ölçülmez.
-- Çıkış: herhangi bir satır FAIL ise en sonda hata (ON_ERROR_STOP ile süreç kodu ≠ 0).

\set ON_ERROR_STOP on
set client_min_messages = warning;

do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı (ad golge içermeli): %', current_database(); end if;
end $$;

-- ─── auth saplaması (yalnız gölge) ───────────────────────────────────────────
create or replace function auth.uid() returns uuid language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', ''))::uuid $$;
create or replace function auth.role() returns text language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')) $$;

-- Supabase'de anon/authenticated/service_role auth şemasını kullanabilir; gölge önsözünde yok (is_admin_user() auth.role() çağırır).
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;

-- ─── Kurulum (superuser; tetikler kapalı) ────────────────────────────────────
begin;
set local session_replication_role = replica;

-- Yeniden koşulabilir: önceki fikstür temizlenir (yalnız bu dosyanın sabit kimlikleri).
delete from public.katalog_model_gorsel where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_model_fiyat where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_fiyat_listesi where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_model_stok where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_model where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_aile where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_kategori where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.katalog_marka where tenant_id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
delete from public.user_profiles where id in ('a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001');

insert into public.tenants (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Kiracı A'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Kiracı B')
on conflict do nothing;

insert into auth.users (id) values
  ('a1000000-0000-0000-0000-000000000001'), ('a1000000-0000-0000-0000-000000000002'), ('a1000000-0000-0000-0000-000000000003'), ('b1000000-0000-0000-0000-000000000001')
on conflict do nothing;

insert into public.user_profiles (id, role, tenant_id) values
  ('a1000000-0000-0000-0000-000000000001', 'admin', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000002', 'user',  'aaaaaaaa-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000003', 'moderator', 'aaaaaaaa-0000-0000-0000-000000000001'), -- rolü düşürülmüş yönetici: jetonda hâlâ admin
  ('b1000000-0000-0000-0000-000000000001', 'admin', 'bbbbbbbb-0000-0000-0000-000000000002')
on conflict (id) do update set role = excluded.role, tenant_id = excluded.tenant_id;

insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('c1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'mk-a', 'Marka A', 'marka-a', 'yayinda'),
  ('c1000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'mk-b', 'Marka B', 'marka-b', 'yayinda');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 'kt-a', 'Kategori A', 'Category A', 'kt-a', 'kt-a', 'yayinda'),
  ('d1000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 1, 'kt-b', 'Kategori B', 'Category B', 'kt-b', 'kt-b', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('e1000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'd1000000-0000-0000-0000-00000000000a', 'seri-a', 'Seri A', 'Series A', 'seri-a', 'series-a', 'yayinda'),
  ('e1000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-00000000000b', 'd1000000-0000-0000-0000-00000000000b', 'seri-b', 'Seri B', 'Series B', 'seri-b', 'series-b', 'yayinda');

-- A kiracısı: m1 yayında/unopim, m2 taslak/unopim, m3 arşiv/panel. B kiracısı: mb taslak.
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, teklif_modu, kdv_orani, durum, kaynak) values
  ('f1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a', 'SKU-1', 'MD-1', 'Model Bir', 'Model One', 'model-bir', 'model-one', '{}', true, 20, 'yayinda', 'unopim'),
  ('f1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a', 'SKU-2', 'MD-2', 'Model Iki', 'Model Two', 'model-iki', 'model-two', '{}', true, 20, 'taslak', 'unopim'),
  ('f1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-00000000000a', 'SKU-3', 'MD-3', 'Model Uc', 'Model Three', 'model-uc', 'model-three', '{}', true, 20, 'arsiv', 'panel'),
  ('f1000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-00000000000b', 'SKU-B', 'MD-B', 'Model B', 'Model B', 'model-b', 'model-b', '{}', true, 20, 'taslak', 'unopim');

insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi) values
  ('f1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 7),
  ('f1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 3),
  ('f1000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000002', 99);
insert into public.katalog_fiyat_listesi (id, tenant_id, kod, para_birimi) values
  ('71000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000001', 'standart', 'TRY'),
  ('71000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000002', 'standart', 'TRY');
insert into public.katalog_model_fiyat (id, tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas) values
  ('81000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-00000000000a', 'TRY', 100, 20, now() - interval '1 day'),
  ('81000000-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-0000000000b1', '71000000-0000-0000-0000-00000000000b', 'TRY', 500, 20, now() - interval '1 day');
insert into public.katalog_model_gorsel (id, tenant_id, model_id, yol, foto_turu) values
  ('91000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'https://medya.venthub.com.tr/a/1.webp', 'model');
commit;

-- ─── Deneyici ────────────────────────────────────────────────────────────────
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

-- Claim kalıpları
\set adminA '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'
\set musteriA '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated","user_role":"user","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'
\set adminSiz '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","user_role":"admin"}'

-- ═══ POLİTİKA: satır kapısı ══════════════════════════════════════════════════
-- G: yönetici kendi kiracısının taslak/arşiv dahil 3 modelini görür
select pg_temp.dene('G1 yönetici A: 3 model (taslak+arşiv dahil)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select count(*)::text from public.katalog_model', '3');
-- R: yönetici B kiracısının satırını göremez
select pg_temp.dene('R1 yönetici A: B kiracısı 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select count(*)::text from public.katalog_model where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
-- R: yönetici olmayan oturum yalnız yayındaki modeli görür (mevcut vitrin politikası bozulmadı)
select pg_temp.dene('R2 müşteri A: yalnız yayındaki 1 model', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  'select count(*)::text from public.katalog_model', '1');
-- G/R: fiyat ve stok: yönetici görür, müşteri 0 satır (tablo yetkisi var ama satır politikası yok)
select pg_temp.dene('G2 yönetici A: fiyat 1 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select count(*)::text from public.katalog_model_fiyat', '1');
select pg_temp.dene('G3 yönetici A: stok 2 satır (B kiracısının 1 satırı HARİÇ)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select count(*)::text from public.katalog_model_stok', '2');
select pg_temp.dene('G14 yönetici A: fiyat listesi 1 satır (B hariç)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select count(*)::text from public.katalog_fiyat_listesi', '1');
select pg_temp.dene('R23a yönetici A: B kiracısı fiyat 0', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select count(*)::text from public.katalog_model_fiyat where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select pg_temp.dene('R23b yönetici A: B kiracısı stok 0', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select count(*)::text from public.katalog_model_stok where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select pg_temp.dene('R23c yönetici A: B kiracısı fiyat listesi 0', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select count(*)::text from public.katalog_fiyat_listesi where tenant_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, '0');
select pg_temp.dene('R23d fiyat tablosunda kaynak kolonu kapalı (42501)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select kaynak from public.katalog_model_fiyat limit 1', 'ERR:42501');
select pg_temp.dene('R3 müşteri A: fiyat 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  'select count(*)::text from public.katalog_model_fiyat', '0');
select pg_temp.dene('R4 müşteri A: stok 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  'select count(*)::text from public.katalog_model_stok', '0');
select pg_temp.dene('R5 müşteri A: fiyat listesi 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  'select count(*)::text from public.katalog_fiyat_listesi', '0');
-- R: anon fiyat tablosunu okuyamaz (yetki yok: 42501)
select pg_temp.dene('R6 anon: fiyat tablosu 42501', 'anon', null, '{}'::jsonb,
  'select count(*)::text from public.katalog_model_fiyat', 'ERR:42501');
-- R: gizli kolon kapısı korunur: müşteri kaynak kolonunu okuyamaz
select pg_temp.dene('R7 müşteri A: kaynak kolonu 42501', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  'select kaynak from public.katalog_model limit 1', 'ERR:42501');
select pg_temp.dene('R8 yönetici A: tablodan doğrudan kaynak kolonu 42501 (yalnız RPC açar)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select kaynak from public.katalog_model limit 1', 'ERR:42501');
-- R: yazma yetkisi AÇILMADI
select pg_temp.dene('R9 yönetici A: INSERT reddedilir', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$insert into public.katalog_model_fiyat (tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas) values ('aaaaaaaa-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001','71000000-0000-0000-0000-00000000000a','TRY',1,20,now())$$, 'ERR:42501');

-- ═══ RPC: liste ══════════════════════════════════════════════════════════════
\set L 'select (public.katalog_panel_model_liste'
select pg_temp.dene('G4 liste: toplam 3', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001'))->>'toplam'$$, '3');
select pg_temp.dene('G5 liste: taslak süzgeci 1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_durum => 'taslak'))->>'toplam'$$, '1');
select pg_temp.dene('G6 liste: kaynak=panel süzgeci 1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_kaynak => 'panel'))->>'toplam'$$, '1');
select pg_temp.dene('G7 liste: arama MD-2 → 1', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_ara => 'md-2'))->>'toplam'$$, '1');
select pg_temp.dene('R10 liste: arama "%" joker DEĞİL (0 sonuç)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_ara => '%'))->>'toplam'$$, '0');
select pg_temp.dene('R11 liste: arama "_" joker DEĞİL (0 sonuç)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_ara => '_'))->>'toplam'$$, '0');
select pg_temp.dene('G8 liste: fotoğrafsız süzgeci 2', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_fotosuz => true))->>'toplam'$$, '2');
select pg_temp.dene('G9 liste: sayfa boyutu 1 → 1 satır, toplam 3', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select jsonb_array_length(public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_boyut => 1)->'satirlar')::text$$, '1');
select pg_temp.dene('G10 liste: satırda kaynak alanı var', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_ara => 'md-1')->'satirlar'->0)->>'kaynak'$$, 'unopim');
select pg_temp.dene('G11 liste: stok ve fiyat birleşir', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_ara => 'md-1')->'satirlar'->0)->>'stok_adedi'$$, '7');
select pg_temp.dene('R12 liste: başka kiracı 42501', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_liste('bbbbbbbb-0000-0000-0000-000000000002')::text$$, 'ERR:42501');
select pg_temp.dene('R13 liste: müşteri 42501', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001')::text$$, 'ERR:42501');
select pg_temp.dene('R14 liste: kiracı claim yok → 42501 (fail-open DEĞİL)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminSiz'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001')::text$$, 'ERR:42501');
select pg_temp.dene('R15 liste: anon çalıştıramaz (42501)', 'anon', null, '{}'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001')::text$$, 'ERR:42501');
select pg_temp.dene('R16 liste: service_role "panel" kapısından geçemez (42501)', 'service_role', null, '{"role":"service_role"}'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001')::text$$, 'ERR:42501');
select pg_temp.dene('R17 liste: boyut 500 → 22023', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_boyut => 500)::text$$, 'ERR:22023');
select pg_temp.dene('R18 liste: sıralama enjeksiyonu → 22023', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_sirala => 'ad; drop table public.katalog_model')::text$$, 'ERR:22023');
select pg_temp.dene('G sıralama '||k||' '||y, 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  format($$select (public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_sirala => %L, p_yon => %L))->>'toplam'$$, k, y), '3')
  from unnest(array['ad', 'sku', 'model_kodu', 'durum', 'guncelleme', 'stok']) k cross join unnest(array['asc', 'desc']) y;
select pg_temp.dene('R24 liste: rolü düşürülmüş yönetici (jeton admin, profil moderator) 42501', 'authenticated', 'a1000000-0000-0000-0000-000000000003',
  '{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001')::text$$, 'ERR:42501');
select pg_temp.dene('R25 liste: sayfa 100001 → 22023', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_sayfa => 100001)::text$$, 'ERR:22023');
select pg_temp.dene('R19 liste: geçersiz durum → 22023', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_liste('aaaaaaaa-0000-0000-0000-000000000001', p_durum => 'silindi')::text$$, 'ERR:22023');

-- ═══ RPC: tek model (gizli kolonlar) ═════════════════════════════════════════
select pg_temp.dene('G12 oku: kaynak kolonu dönüyor', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select public.katalog_panel_model_oku('aaaaaaaa-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000003')->>'kaynak'$$, 'panel');
select pg_temp.dene('R20 oku: B kiracısının modeli A ile okunamaz (NULL)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  $$select coalesce(public.katalog_panel_model_oku('aaaaaaaa-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-0000000000b1')::text, 'NULL')$$, 'NULL');
select pg_temp.dene('R21 oku: müşteri 42501', 'authenticated', 'a1000000-0000-0000-0000-000000000002', :'musteriA'::jsonb,
  $$select public.katalog_panel_model_oku('aaaaaaaa-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001')::text$$, 'ERR:42501');

-- ═══ Bayat rol: politika yolu (jeton admin, profil moderator) ═════════════════
\set modA '{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","user_role":"admin","app_metadata":{"tenant_id":"aaaaaaaa-0000-0000-0000-000000000001"}}'
select pg_temp.dene('R26 politika: rolü düşürülmüş yönetici stok 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000003', :'modA'::jsonb,
  'select count(*)::text from public.katalog_model_stok', '0');
select pg_temp.dene('R27 politika: rolü düşürülmüş yönetici fiyat 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000003', :'modA'::jsonb,
  'select count(*)::text from public.katalog_model_fiyat', '0');
select pg_temp.dene('R28 politika: rolü düşürülmüş yönetici fiyat listesi 0 satır', 'authenticated', 'a1000000-0000-0000-0000-000000000003', :'modA'::jsonb,
  'select count(*)::text from public.katalog_fiyat_listesi', '0');
select pg_temp.dene('R29 politika: rolü düşürülmüş yönetici taslak model göremez', 'authenticated', 'a1000000-0000-0000-0000-000000000003', :'modA'::jsonb,
  $$select count(*)::text from public.katalog_model where durum = 'taslak'$$, '0');
select pg_temp.dene('G15 politika: yönetici A hâlâ stok görür (2, B hariç)', 'authenticated', 'a1000000-0000-0000-0000-000000000001', :'adminA'::jsonb,
  'select count(*)::text from public.katalog_model_stok', '2');

-- ═══ ACL ═════════════════════════════════════════════════════════════════════
select pg_temp.dene('R30 ACL: anon panel_yonetici_kiracisi EXECUTE yok', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('anon', 'public.panel_yonetici_kiracisi()', 'execute')::text$$, 'false');
select pg_temp.dene('R22 ACL: anon liste için EXECUTE yok', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('anon', 'public.katalog_panel_model_liste(uuid,text,text,text,uuid,boolean,boolean,text,text,integer,integer)', 'execute')::text$$, 'false');
select pg_temp.dene('G13 ACL: authenticated EXECUTE var', 'postgres', null, '{}'::jsonb,
  $$select has_function_privilege('authenticated', 'public.katalog_panel_model_oku(uuid,uuid)', 'execute')::text$$, 'true');

-- ─── Özet ────────────────────────────────────────────────────────────────────
select sira, durum, ad, beklenen, gercek from pg_temp.sonuc order by sira;
select count(*) filter (where durum = 'PASS') as gecen, count(*) filter (where durum = 'FAIL') as kalan from pg_temp.sonuc;
do $$ begin
  if exists (select 1 from pg_temp.sonuc where durum = 'FAIL') then raise exception 'ALT-430 gölge sınaması KIRMIZI'; end if;
end $$;
