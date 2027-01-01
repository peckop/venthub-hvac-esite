-- KTL-392 gölge sınaması: katalog_isle panel kaynaklı marka ve seri (katalog_marka, katalog_aile) atlaması; kuru koşu ile gerçek yazım AYNI sonucu vermeli.
-- YALNIZ gölge veritabanında koşar (ad "golge" içermeli). KOŞUM (yerel PG17 kümesi, Docker YOK):
--   gölge = supabase/baselines/00_golge_onsoz.sql + en yeni TAM taban (supabase/baselines/2026-12-31_public_schema.sql; pg_cron/pgroonga/vault vb. 11 beklenen ortam hatası)
--   ESKİ motor (ALT-434 M1 gövdesi, tabanda): psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/ktl392-golge-sinama.sql   → marka/seri satırlarında FAIL beklenir
--   YENİ motor: önce supabase/migrations/20270101160000_katalog_isle_marka_aile_atlama.sql, sonra aynı sınama → hepsi PASS
--   GERİ ALMA turu: scripts/db/geri-alma/20270101160000_katalog_isle_marka_aile_atlama.geri-al.sql sonrası aynı FAIL kümesi; yeniden ileri → PASS (idempotent).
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
delete from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';
delete from public.katalog_kategori where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';
delete from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';

insert into public.tenants (id, name) values ('aaaaaaaa-0000-0000-0000-000000000392', 'KTL-392 Kiracı') on conflict do nothing;

-- U: paket kaynaklı, P: panel kaynaklı
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum, kaynak) values
  ('c3920000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000392', 'k392-u', 'Paket Markası', 'k392-u', 'yayinda', 'design-marka-bilgi'),
  ('c3920000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000392', 'k392-p', 'Panel Markası', 'k392-p', 'yayinda', 'panel'),
  ('c3920000-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-000000000392', 'k392-n', 'Kaynaksız Marka', 'k392-n', 'yayinda', null);
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d3920000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000392', 1, 'k392-kt', 'K392 Kategori', 'K392 Category', 'k392-kt', 'k392-kt', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum, kaynak) values
  ('e3920000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000392', 'c3920000-0000-0000-0000-0000000000a1', 'd3920000-0000-0000-0000-0000000000a1', 's392-u', 'Paket Serisi', 'Package Series', 's392-u', 's392-u-en', 'yayinda', 'design-katalog'),
  ('e3920000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000392', 'c3920000-0000-0000-0000-0000000000a1', 'd3920000-0000-0000-0000-0000000000a1', 's392-p', 'Panel Serisi', 'Panel Series', 's392-p', 's392-p-en', 'yayinda', 'panel');
commit;

create temp table sonuc (sira serial, ad text, beklenen text, gercek text, durum text);
create or replace function pg_temp.dene(p_ad text, p_sorgu text, p_beklenen text)
returns void language plpgsql as $f$
declare v_gercek text;
begin
  set local role service_role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  begin
    execute p_sorgu into v_gercek;
  exception when others then
    v_gercek := 'ERR:' || sqlstate;
  end;
  reset role;
  insert into pg_temp.sonuc (ad, beklenen, gercek, durum) values (p_ad, p_beklenen, v_gercek, case when v_gercek is not distinct from p_beklenen then 'PASS' else 'FAIL' end);
end
$f$;

-- Yardımcı: paketi kuru koşu (false) ya da gerçek yazımla (true) yükler. Gerçek yazım, işlem geri alınmadan sonuç tabloda kalır (sınama sonunda kurulum silinir).
create or replace function public.zz_ktl392_yukle(p_tablo text, p_satir jsonb, p_yaz boolean) returns jsonb language sql as $$
  select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000392', p_tablo, jsonb_build_array(p_satir), 'unopim_paketi', not p_yaz)
$$;
create or replace function public.zz_ktl392_dogrudan() returns text language plpgsql security definer as $$
begin
  perform set_config('katalog.cagiran', 'katalog_betigi', true);
  update public.katalog_marka set ad = 'Doğrudan' where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392' and kod = 'k392-p';
  return 'guncellendi';
end $$;
grant execute on function public.zz_ktl392_yukle(text, jsonb, boolean), public.zz_ktl392_dogrudan() to service_role;

-- ═══ MARKA ═══════════════════════════════════════════════════════════════════
-- Panel markası: paket değiştirilmiş ad gönderir (kaynak paketin kendi değeri)
select pg_temp.dene('M1 kuru koşu: panel markası atlanır (atlandi=1, hata=0)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','Paketin Adı','slug','k392-p','kaynak','design-marka-bilgi'), false) r) s$$, '1|0');
select pg_temp.dene('M2 GERÇEK yazım: panel markası atlanır, parti düşmez (atlandi=1, hata=0, yazildi=true)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') || '|' || (r ->> 'yazildi') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','Paketin Adı','slug','k392-p','kaynak','design-marka-bilgi'), true) r) s$$, '1|0|true');
select pg_temp.dene('M3 panel markasının alanları DEĞİŞMEDİ',
  $$select ad || '|' || slug || '|' || kaynak from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392' and kod = 'k392-p'$$, 'Panel Markası|k392-p|panel');
select pg_temp.dene('M4 kuru koşu ile gerçek yazım AYNI özeti verir (satır işlemleri dahil)',
  $$select ((a -> 'ozet') = (b -> 'ozet') and (a -> 'satirlar' -> 0 ->> 'islem') = (b -> 'satirlar' -> 0 ->> 'islem'))::text
      from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','Başka Ad','slug','k392-p','kaynak','design-marka-bilgi'), false) a,
                   public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','Başka Ad','slug','k392-p','kaynak','design-marka-bilgi'), true) b) s$$, 'true');
select pg_temp.dene('M5 atlanan satır raporda: işlem atlandi, atlanan listesinde kod',
  $$select (r -> 'satirlar' -> 0 ->> 'islem') || '|' || (r -> 'atlanan' -> 0 -> 'anahtar' ->> 'kod') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','X','slug','k392-p','kaynak','design-marka-bilgi'), false) r) s$$, 'atlandi|k392-p');
select pg_temp.dene('M6 fark olmasa da panel markası atlanır (aynı değerler gelse de sahiplik paketin değil)',
  $$select (r -> 'ozet' ->> 'atlandi') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-p','ad','Panel Markası','slug','k392-p','kaynak','panel'), false) r) s$$, '1');
-- Paket kaynaklı marka normal güncellenir
select pg_temp.dene('M7 paket kaynaklı marka GÜNCELLENİR (guncelle=1, hata=0), kuru koşu = gerçek yazım özeti',
  $$select ((a -> 'ozet') = (b -> 'ozet'))::text || '|' || (b -> 'ozet' ->> 'guncelle') || '|' || (b -> 'ozet' ->> 'hata')
      from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-u','ad','Paket Yeni Ad','slug','k392-u','kaynak','design-marka-bilgi'), false) a,
                   public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-u','ad','Paket Yeni Ad','slug','k392-u','kaynak','design-marka-bilgi'), true) b) s$$, 'true|1|0');
select pg_temp.dene('M8 paket kaynaklı markanın adı gerçekten yazıldı',
  $$select ad from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392' and kod = 'k392-u'$$, 'Paket Yeni Ad');
-- Paket yeni markayı kaynak=panel ile açamaz; kuru koşu da bunu bilir
select pg_temp.dene('M9 paket yeni marka kaynak=panel: satır hatası (kuru koşu)',
  $$select (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-yeni','ad','Yeni','slug','k392-yeni','kaynak','panel'), false) r) s$$, '1');
-- Karma parti: panel satırı + paket satırı, gerçek yazımda parti düşmez
select pg_temp.dene('M10 karma parti (panel + paket markası): gerçek yazımda düşmez, paket satırı yazılır, panel atlanır',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'guncelle') || '|' || (r -> 'ozet' ->> 'hata')
      from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000392', 'katalog_marka',
        jsonb_build_array(jsonb_build_object('kod','k392-p','ad','P2','slug','k392-p','kaynak','design-marka-bilgi'), jsonb_build_object('kod','k392-u','ad','Paket Ad 3','slug','k392-u','kaynak','design-marka-bilgi')),
        'unopim_paketi', false) r) s$$, '1|1|0');

-- ═══ SERİ (katalog_aile) ═════════════════════════════════════════════════════
select pg_temp.dene('A1 kuru koşu: panel serisi atlanır (atlandi=1, hata=0)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-p','ad_tr','Paketin Serisi','ad_en','Pkg','slug_tr','s392-p','slug_en','s392-p-en','kaynak','design-katalog'), false) r) s$$, '1|0');
select pg_temp.dene('A2 GERÇEK yazım: panel serisi atlanır, parti düşmez',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') || '|' || (r ->> 'yazildi') from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-p','ad_tr','Paketin Serisi','ad_en','Pkg','slug_tr','s392-p','slug_en','s392-p-en','kaynak','design-katalog'), true) r) s$$, '1|0|true');
select pg_temp.dene('A3 panel serisinin alanları DEĞİŞMEDİ',
  $$select ad_tr || '|' || slug_tr || '|' || kaynak from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392' and kod = 's392-p'$$, 'Panel Serisi|s392-p|panel');
select pg_temp.dene('A4 kuru koşu ile gerçek yazım AYNI özeti verir',
  $$select ((a -> 'ozet') = (b -> 'ozet') and (a -> 'satirlar' -> 0 ->> 'islem') = (b -> 'satirlar' -> 0 ->> 'islem'))::text
      from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-p','ad_tr','Başka','ad_en','Pkg','slug_tr','s392-p','slug_en','s392-p-en','kaynak','design-katalog'), false) a,
                   public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-p','ad_tr','Başka','ad_en','Pkg','slug_tr','s392-p','slug_en','s392-p-en','kaynak','design-katalog'), true) b) s$$, 'true');
select pg_temp.dene('A5 paket kaynaklı seri GÜNCELLENİR, kuru koşu = gerçek yazım özeti',
  $$select ((a -> 'ozet') = (b -> 'ozet'))::text || '|' || (b -> 'ozet' ->> 'guncelle') || '|' || (b -> 'ozet' ->> 'hata')
      from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-u','ad_tr','Paket Yeni Seri','ad_en','Package Series','slug_tr','s392-u','slug_en','s392-u-en','kaynak','design-katalog'), false) a,
                   public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-u','ad_tr','Paket Yeni Seri','ad_en','Package Series','slug_tr','s392-u','slug_en','s392-u-en','kaynak','design-katalog'), true) b) s$$, 'true|1|0');
select pg_temp.dene('A6 paket yeni seriyi kaynak=panel ile açamaz (satır hatası)',
  $$select (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-yeni','ad_tr','Y','ad_en','Y','slug_tr','s392-yeni','slug_en','s392-yeni-en','kaynak','panel'), false) r) s$$, '1');

select pg_temp.dene('M11 paket VAR OLAN paket markasını kaynak=panel yapamaz (satır hatası, kuru koşu)',
  $$select (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-u','ad','Paket Yeni Ad','slug','k392-u','kaynak','panel'), false) r) s$$, '1');
select pg_temp.dene('M12 aynı satır GERÇEK yazımda da reddedilir ve kaynak paket sahipli KALIR',
  $$select coalesce((select 'yazildi' from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-u','ad','Paket Yeni Ad','slug','k392-u','kaynak','panel'), true)) z), '') $$, 'ERR:23514');
select pg_temp.dene('A7 paket VAR OLAN paket serisini kaynak=panel yapamaz (satır hatası, kuru koşu)',
  $$select (r -> 'ozet' ->> 'hata') from (select public.zz_ktl392_yukle('katalog_aile', jsonb_build_object('marka_id','c3920000-0000-0000-0000-0000000000a1','kategori_id','d3920000-0000-0000-0000-0000000000a1','kod','s392-u','ad_tr','Paket Yeni Seri','ad_en','Package Series','slug_tr','s392-u','slug_en','s392-u-en','kaynak','panel'), false) r) s$$, '1');

select pg_temp.dene('M13 kaynağı NULL olan marka paket sahipli sayılır: atlanmaz, güncellenir (M1 ile aynı kural, sabitlendi)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'guncelle') from (select public.zz_ktl392_yukle('katalog_marka', jsonb_build_object('kod','k392-n','ad','Kaynaksız Yeni','slug','k392-n','kaynak','design-marka-bilgi'), false) r) s$$, '0|1');
select pg_temp.dene('A8 aynı partide panel anahtarı iki kez: ikisi de atlanır, parti düşmez (davranış sabitlendi)',
  $$select (r -> 'ozet' ->> 'atlandi') || '|' || (r -> 'ozet' ->> 'hata') from (select public.katalog_yukle('aaaaaaaa-0000-0000-0000-000000000392', 'katalog_marka', jsonb_build_array(jsonb_build_object('kod','k392-p','ad','A','slug','k392-p','kaynak','design-marka-bilgi'), jsonb_build_object('kod','k392-p','ad','B','slug','k392-p','kaynak','design-marka-bilgi')), 'unopim_paketi', true) r) s$$, '2|0');

-- Tetik savunması kalıcıdır (doğrudan yazıma karşı): paket etiketiyle panel markasını elle güncellemek hâlâ 42501
select pg_temp.dene('T1 tetik savunması yerinde: katalog_betigi etiketiyle panel markasına doğrudan UPDATE → 42501',
  $$select public.zz_ktl392_dogrudan()$$, 'ERR:42501');

-- ═══ Temizlik ve sonuç ═══════════════════════════════════════════════════════
begin;
set local session_replication_role = replica;
delete from public.katalog_aile where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';
delete from public.katalog_kategori where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';
delete from public.katalog_marka where tenant_id = 'aaaaaaaa-0000-0000-0000-000000000392';
delete from public.tenants where id = 'aaaaaaaa-0000-0000-0000-000000000392';
commit;
drop function public.zz_ktl392_yukle(text, jsonb, boolean);
drop function public.zz_ktl392_dogrudan();

select sira, durum, ad, 'beklenen=' || coalesce(beklenen, 'NULL') || ' gercek=' || coalesce(gercek, 'NULL') as ayrinti from pg_temp.sonuc order by sira;
select count(*) filter (where durum = 'PASS') as gecen, count(*) filter (where durum = 'FAIL') as kalan from pg_temp.sonuc;
do $$ declare v int; begin select count(*) into v from pg_temp.sonuc where durum = 'FAIL'; if v > 0 then raise exception 'KTL-392 gölge sınaması: % FAIL', v; end if; end $$;
