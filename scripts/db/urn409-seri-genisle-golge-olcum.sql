-- URN-409 eki ölçümü: katalog_seri_ekle genişlemesi (yeni marka, açıklama, kapak) + panel markasının paket sahipliği.
-- Ortam: prod şema tabanı (supabase/baselines/2026-12-27_public_schema.sql) yüklenmiş PG17 kümesi + 20261229120500 ve 20261229170000 migration'ları uygulanmış.
-- auth.uid()/role() JWT claim saplamasıdır. Depo kökünden:
--   psql -h 127.0.0.1 -p <port> -U postgres -d <taban-kumesi> -v ON_ERROR_STOP=1 -f scripts/db/urn409-seri-genisle-golge-olcum.sql
-- Beklenen çıktı en altta. İşlem sonunda rollback: hiçbir ölçüm verisi kalmaz.
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.tenants (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'olcum-A'), ('00000000-0000-0000-0000-0000000000a2', 'olcum-B') on conflict do nothing;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values ('00000000-0000-0000-0000-0000000000e1', 'admin', '00000000-0000-0000-0000-0000000000a1') on conflict (id) do update set role = 'admin', tenant_id = excluded.tenant_id;
select set_config('katalog.cagiran', 'katalog_betigi', true);
insert into public.katalog_marka (id, tenant_id, kod, ad, slug) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'olcum', 'Olcum', 'olcum'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', 'baska', 'Baska', 'baska');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, slug_tr, slug_en) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 1, 'olcum-grup', 'Olcum Grup', 'olcum-grup', 'olcum-group');
select set_config('katalog.cagiran', '', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);

\echo '== 1) mevcut marka + açıklama + kapak (marka_islem=secili, islem=ekle)'
select r->>'islem' islem, r->>'marka_islem' marka_islem from (select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1',
  'Seri Bir', 'Series One', null, null, 'Aciklama TR', 'Description EN', 'https://medya.venthub.com.tr/olcum/kapak.webp') r) s;
\echo '== 2) yeni marka adıyla (marka_islem=ekle)'
select r->>'islem' islem, r->>'marka_islem' marka_islem from (select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1', null,'00000000-0000-0000-0000-0000000000c1',
  'Seri Iki', null, null, null, null, null, null, 'Café Élan') r) s;
\echo '== 3) aynı yeni marka adı (boşluk/büyük-küçük farkı yok sayılır; aksan farkı yok SAYILMAZ, 4f): marka açılmaz (marka_islem=var), yeni seri açılır'
select r->>'islem' islem, r->>'marka_islem' marka_islem from (select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1', null,'00000000-0000-0000-0000-0000000000c1',
  'Seri Uc', null, null, null, null, null, null, 'café élan') r) s;
\echo '== 4) hata kolları (kod, mesaj başı)'
do $t$
declare m text;
begin
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','S4a',null,null,null,null,null,null,'Baska Ad');
  exception when others then get stacked diagnostics m = message_text; raise notice '4a marka_id + marka_ad birlikte: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1',null,'00000000-0000-0000-0000-0000000000c1','S4b');
  exception when others then get stacked diagnostics m = message_text; raise notice '4b marka yok: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','S4c',null,null,null,null,null,'https://baska.example/kapak.webp');
  exception when others then get stacked diagnostics m = message_text; raise notice '4c kapak adresi: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c1','S4d');
  exception when others then get stacked diagnostics m = message_text; raise notice '4d baska kiracinin markasi: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1',null,'00000000-0000-0000-0000-0000000000c1','S4e',null,null,null,null,null,null,'***');
  exception when others then get stacked diagnostics m = message_text; raise notice '4e marka adi harfsiz: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1',null,'00000000-0000-0000-0000-0000000000c1','S4f',null,null,null,null,null,null,'CAFE ELAN');
  exception when others then get stacked diagnostics m = message_text; raise notice '4f aksansiz esdeger marka adi (kod cakismasi): % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1',null,'00000000-0000-0000-0000-0000000000c1','S4g',null,null,null,null,null,null,U&'Dai\200Bkin');
  exception when others then get stacked diagnostics m = message_text; raise notice '4g gorunmez karakter: % %', sqlstate, m; end;
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','S4h',null,null,null,null,null,'https://medya.venthub.com.tr/'||repeat('a',1100));
  exception when others then get stacked diagnostics m = message_text; raise notice '4h kapak cok uzun: % %', sqlstate, m; end;
end
$t$;

reset role;
\echo '== SONUÇ: yazılan marka ve seri satırları'
select k.kod, k.ad, k.durum, k.kaynak from public.katalog_marka k where k.tenant_id = '00000000-0000-0000-0000-0000000000a1' and k.kaynak = 'panel' order by 1;
select a.kod, a.durum, a.kaynak, a.aciklama_tr, a.aciklama_en, a.kapak_gorsel_yol, (select m.kod from public.katalog_marka m where m.id = a.marka_id) marka
  from public.katalog_aile a where a.tenant_id = '00000000-0000-0000-0000-0000000000a1' order by 1;
\echo '== SONUÇ: günlük (marka 1 INSERT, aile 3 INSERT; hepsi kiracı A, panel, actor dolu)'
select l.table_name, l.action, l.tenant_id, l.cagiran_kaynak, count(*) satir, count(l.actor) actor_dolu
  from public.admin_audit_log l where l.table_name in ('katalog_marka', 'katalog_aile') group by 1, 2, 3, 4 order by 1, 2;
\echo '== SONUÇ: paket etiketiyle panel markasını güncelle → 42501; panel etiketiyle güncelle → geçer'
do $t$
declare m text;
begin
  perform set_config('katalog.cagiran', 'katalog_betigi', true);
  begin update public.katalog_marka set merkez = 'X' where kod = 'cafe-elan'; raise notice 'paket guncelledi: HATA'; exception when others then get stacked diagnostics m = message_text; raise notice 'paket: % %', sqlstate, m; end;
  perform set_config('katalog.cagiran', 'panel', true);
  update public.katalog_marka set sira = 3 where kod = 'cafe-elan'; raise notice 'panel guncelledi: ok';
  perform set_config('katalog.cagiran', '', true);
end
$t$;
rollback;
-- Beklenen: 1) ekle/secili 2) ekle/ekle 3) ekle/var; 4a 22023, 4b 22004, 4c 22023, 4d P0002, 4e 22023; marka tablosunda tek satır cafe-elan (ad "Café Élan");
-- aile 3 satır (seri-bir açıklamalı ve kapaklı, seri-iki/uc kapaksız, ikisi cafe-elan); günlük marka INSERT 1 + aile INSERT 3; paket 42501, panel ok.
