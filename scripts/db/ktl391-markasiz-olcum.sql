-- KTL-391 ölçümü: marka zorunluluğu firma ayarı (markasız seri). İKİ KOŞU:
--   ÖNCE  (20261229170000 uygulanmış, 20261229180000 YOK):  psql ... -d <once-kumesi> -f scripts/db/ktl391-markasiz-olcum.sql
--   SONRA (20261229180000 uygulanmış):                      psql ... -d <sonra-kumesi> -v sonra=1 -f scripts/db/ktl391-markasiz-olcum.sql
-- "MARKALI:" ile başlayan satırlar iki koşuda BİREBİR aynı olmalı (markalı ürünün fiyat, sipariş ve ağaç sonucu değişmedi).
-- Ortam: prod şema tabanı (supabase/baselines) yüklenmiş PG17; auth.uid()/role() JWT claim saplamasıdır. Sonunda rollback: hiçbir veri kalmaz.
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.tenants (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'olcum-A'), ('00000000-0000-0000-0000-0000000000a2', 'olcum-B'), ('d3b07384-d113-495f-a558-8c38634e0000', 'olcum-varsayilan') on conflict do nothing;  -- son satır: denetim tetiğinin tablo-kiracısız yazımlarda kullandığı varsayılan damga
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1'), ('00000000-0000-0000-0000-0000000000e2') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values ('00000000-0000-0000-0000-0000000000e1', 'admin', '00000000-0000-0000-0000-0000000000a1') on conflict (id) do update set role = 'admin', tenant_id = excluded.tenant_id;
-- satis_kipi_oku saplaması (site_settings yazımı gölgede vault tetiğine takılır; DDL işlemle birlikte geri alınır)
create or replace function public.satis_kipi_oku() returns jsonb language sql stable as $f$ select '{"acik": true}'::jsonb $f$;

select set_config('katalog.cagiran', 'katalog_betigi', true);
-- Kiracı A: markalı seri, model, fiyat, stok. Kiracı B: yalnız kategori (ayarı yok).
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'mk', 'Mk Marka', 'mk', 'yayinda');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 1, 'olcum-yaprak', 'Olcum Yaprak', 'Olcum Leaf', 'olcum-yaprak', 'olcum-leaf', 'yayinda'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a2', 1, 'olcum-yaprak', 'Olcum Yaprak', 'Olcum Leaf', 'olcum-yaprak', 'olcum-leaf', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum, kaynak) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'markali-seri', 'Markali Seri', 'Branded Series', 'markali-seri', 'branded-series', 'yayinda', 'katalog_betigi');
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, teklif_modu, durum, kaynak) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1', 'MK-1', 'MK1', 'Markali Model', 'Branded Model', 'markali-model', 'branded-model', '{}'::jsonb, false, 'taslak', 'katalog_betigi');
insert into public.katalog_fiyat_listesi (id, tenant_id, kod, para_birimi, aktif, durum, kaynak) values ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000a1', 'standart', 'TRY', true, 'yayinda', 'katalog_betigi');
insert into public.katalog_model_fiyat (tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas, durum, kaynak)
  values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a9', 'TRY', 100, 20, now() - interval '1 day', 'yayinda', 'katalog_betigi');
insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 10);
insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu, durum, kaynak) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'https://medya.venthub.com.tr/olcum/f1.webp', 'model', 'taslak', 'katalog_betigi');
update public.katalog_model set durum = 'yayinda' where id = '00000000-0000-0000-0000-0000000000f1';
select set_config('katalog.cagiran', '', true);

\echo '== MARKALI ÖLÇÜM (iki koşuda aynı olmalı)'
select 'MARKALI: fiyat ' || coalesce(jsonb_agg(to_jsonb(t) - 'liste_id')::text, '[]') from public.vitrin_fiyat_kiraci('00000000-0000-0000-0000-0000000000a1', array['00000000-0000-0000-0000-0000000000f1'::uuid]) t;
insert into public.misafir_sepet (id, tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, kalemler, ara_toplam_net_kurus, kdv_kurus, genel_toplam_kurus, teslim_yontemi)
values ('00000000-0000-0000-0000-0000000000e9', '00000000-0000-0000-0000-0000000000a1', repeat('a',64), 1, '00000000-0000-0000-0000-0000000000a8', repeat('b',64), now() + interval '55 minutes',
  '[{"katalog_model_id":"00000000-0000-0000-0000-0000000000f1","sku":"MK-1","model_kodu":"MK1","ad":"Markali Model","adet":2,"birim_brut_kurus":12000,"birim_net_kurus":10000,"kdv_orani":20,"fiyat_listesi_id":"00000000-0000-0000-0000-0000000000a9"}]'::jsonb,
  20000, 4000, 24000, 'kargo');
select 'MARKALI: siparis-donus ' || (to_jsonb(r) - 'siparis_id' - 'siparis_no' - 'id' - 'order_id' - 'order_number')::text
  from (select public.misafir_siparis_olustur('00000000-0000-0000-0000-0000000000e9', '00000000-0000-0000-0000-0000000000a1', repeat('a',64), '00000000-0000-0000-0000-0000000000e1', 'Olcum Musteri', null, null,
        '{"ad":"x"}'::jsonb, null, null, 'bireysel') as r) s;
select 'MARKALI: kalem ' || jsonb_build_object('marka', i.product_brand, 'snap_marka', i.product_snapshot -> 'marka', 'adet', i.quantity, 'toplam', i.total_price, 'sku', i.product_sku)::text
  from public.venthub_order_items i where i.katalog_model_id = '00000000-0000-0000-0000-0000000000f1';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
select 'MARKALI: agac ' || (public.katalog_panel_kategori_agaci('00000000-0000-0000-0000-0000000000a1'))::text;
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

\if :{?sonra}
\echo '== MARKASIZ ÖLÇÜM (yalnız SONRA kümesi)'
-- Ayar: A kiracısı magaza.seri_marka_zorunlu = false. B kiracısının firma_ayar satırı YOK (ortak katalog/ayarsız kiracı).
insert into public.firma_ayar (tenant_id, alan, deger) values ('00000000-0000-0000-0000-0000000000a1', 'magaza', '{"seri_marka_zorunlu": false}'::jsonb);
select 'MARKASIZ: yardimci A=' || public.katalog_seri_marka_zorunlu('00000000-0000-0000-0000-0000000000a1') || ' B=' || public.katalog_seri_marka_zorunlu('00000000-0000-0000-0000-0000000000a2') || ' null=' || public.katalog_seri_marka_zorunlu(null);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
\echo '-- 1) ayar kapalı: seri_ekle markasız açar (marka_islem=yok)'
select 'MARKASIZ: seri_ekle ' || (r->>'islem') || ' marka_islem=' || (r->>'marka_islem') || ' marka_id=' || coalesce(r->>'marka_id', 'NULL') as sonuc
  from (select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1', null, '00000000-0000-0000-0000-0000000000c1', 'Markasiz Seri', 'Brandless Series') r) s;
reset role;

\echo '-- 2) markasız serinin altına model, fiyat, stok; seri yayına alınır'
select set_config('katalog.cagiran', 'panel', true);
update public.katalog_aile set durum = 'yayinda' where tenant_id = '00000000-0000-0000-0000-0000000000a1' and kod = 'markasiz-seri';
select set_config('katalog.cagiran', 'katalog_betigi', true);
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teknik, teklif_modu, durum, kaynak) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1', (select id from public.katalog_aile where kod = 'markasiz-seri' and tenant_id = '00000000-0000-0000-0000-0000000000a1'),
   'MS-1', 'MS1', 'Markasiz Model', 'Brandless Model', 'markasiz-model', 'brandless-model', '{}'::jsonb, false, 'taslak', 'katalog_betigi');
insert into public.katalog_model_fiyat (tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas, durum, kaynak)
  values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a9', 'TRY', 50, 20, now() - interval '1 day', 'yayinda', 'katalog_betigi');
insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi) values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1', 5);
insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu, durum, kaynak) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f2', 'https://medya.venthub.com.tr/olcum/f2.webp', 'model', 'taslak', 'katalog_betigi');
update public.katalog_model set durum = 'yayinda' where id = '00000000-0000-0000-0000-0000000000f2';
select set_config('katalog.cagiran', '', true);
select 'MARKASIZ: fiyat ' || coalesce(jsonb_agg(to_jsonb(t) - 'liste_id')::text, '[]') from public.vitrin_fiyat_kiraci('00000000-0000-0000-0000-0000000000a1', array['00000000-0000-0000-0000-0000000000f2'::uuid]) t;
insert into public.misafir_sepet (id, tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, kalemler, ara_toplam_net_kurus, kdv_kurus, genel_toplam_kurus, teslim_yontemi)
values ('00000000-0000-0000-0000-0000000000e8', '00000000-0000-0000-0000-0000000000a1', repeat('c',64), 1, '00000000-0000-0000-0000-0000000000a7', repeat('d',64), now() + interval '55 minutes',
  '[{"katalog_model_id":"00000000-0000-0000-0000-0000000000f2","sku":"MS-1","model_kodu":"MS1","ad":"Markasiz Model","adet":1,"birim_brut_kurus":6000,"birim_net_kurus":5000,"kdv_orani":20,"fiyat_listesi_id":"00000000-0000-0000-0000-0000000000a9"}]'::jsonb,
  5000, 1000, 6000, 'kargo');
select 'MARKASIZ: siparis kalem_sayisi=' || coalesce(r->>'kalem_sayisi', 'yok') from (select to_jsonb(public.misafir_siparis_olustur('00000000-0000-0000-0000-0000000000e8', '00000000-0000-0000-0000-0000000000a1', repeat('c',64), '00000000-0000-0000-0000-0000000000e1', 'Olcum Musteri', null, null,
        '{"ad":"x"}'::jsonb, null, null, 'bireysel')) as r) s;
select 'MARKASIZ: kalem ' || jsonb_build_object('marka', i.product_brand, 'snap_marka', i.product_snapshot -> 'marka', 'adet', i.quantity)::text from public.venthub_order_items i where i.katalog_model_id = '00000000-0000-0000-0000-0000000000f2';

\echo '-- 3) vitrin görünürlüğü (RLS): kiracı A görür, kiracı B görmez; oturumsuz kullanıcı (profilsiz)'
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
select 'MARKASIZ: rls A-claim ' || count(*) from public.katalog_aile where kod = 'markasiz-seri';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a2"}}', true);
select 'MARKASIZ: rls B-claim ' || count(*) from public.katalog_aile where kod = 'markasiz-seri';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
\echo '-- 4) panel ağacı: markasız modeller toplamda, markalar listesinde sahte satır yok'
select 'MARKASIZ: agac ' || (public.katalog_panel_kategori_agaci('00000000-0000-0000-0000-0000000000a1'))::text;
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

\echo '-- 5) kiracı B (ayarsız): sunucu kapısı her zaman ZORUNLU'
do $t$
declare m text;
begin
  perform set_config('katalog.cagiran', 'katalog_betigi', true);
  begin
    insert into public.katalog_aile (tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, kaynak) values ('00000000-0000-0000-0000-0000000000a2', null, '00000000-0000-0000-0000-0000000000c2', 'b-markasiz', 'B Markasiz', 'b-markasiz', 'katalog_betigi');
    raise notice 'MARKASIZ: B dogrudan yazim HATA (gecti)';
  exception when others then get stacked diagnostics m = message_text; raise notice 'MARKASIZ: B dogrudan yazim % %', sqlstate, m; end;
  perform set_config('katalog.cagiran', '', true);
end
$t$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
do $t$
declare m text;
begin
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a2', null, '00000000-0000-0000-0000-0000000000c2', 'B Seri');
  exception when others then get stacked diagnostics m = message_text; raise notice 'MARKASIZ: B seri_ekle (yetkisiz kiracı) % %', sqlstate, m; end;
end
$t$;
reset role;

\echo '-- 6) ayar geri kapatılır (zorunlu): yeni markasız kayıt reddedilir, eski markasız kayıt aynen kalır'
update public.firma_ayar set deger = '{"seri_marka_zorunlu": true}'::jsonb where tenant_id = '00000000-0000-0000-0000-0000000000a1' and alan = 'magaza';
do $t$
declare m text;
begin
  perform set_config('katalog.cagiran', 'panel', true);
  begin
    insert into public.katalog_aile (tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, kaynak) values ('00000000-0000-0000-0000-0000000000a1', null, '00000000-0000-0000-0000-0000000000c1', 'a-yeni-markasiz', 'A Yeni Markasiz', 'a-yeni-markasiz', 'panel');
    raise notice 'MARKASIZ: ayar zorunlu, yeni markasiz INSERT HATA (gecti)';
  exception when others then get stacked diagnostics m = message_text; raise notice 'MARKASIZ: ayar zorunlu, yeni markasiz INSERT % %', sqlstate, m; end;
  begin
    update public.katalog_aile set marka_id = null where tenant_id = '00000000-0000-0000-0000-0000000000a1' and kod = 'markali-seri';
    raise notice 'MARKASIZ: ayar zorunlu, markayi bosaltma HATA (gecti)';
  exception when others then get stacked diagnostics m = message_text; raise notice 'MARKASIZ: ayar zorunlu, markayi bosaltan UPDATE % %', sqlstate, m; end;
  -- eski markasız satır: başka alan güncellenir ve marka_id NULL olarak yeniden yazılır (no-op) → geçmeli
  update public.katalog_aile set sira = 7, marka_id = null where tenant_id = '00000000-0000-0000-0000-0000000000a1' and kod = 'markasiz-seri';
  raise notice 'MARKASIZ: eski markasiz kayit guncellemesi gecti (sira=%)', (select sira from public.katalog_aile where tenant_id = '00000000-0000-0000-0000-0000000000a1' and kod = 'markasiz-seri');
  perform set_config('katalog.cagiran', '', true);
end
$t$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);
do $t$
declare m text;
begin
  begin perform public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1', null, '00000000-0000-0000-0000-0000000000c1', 'Yeni Markasiz Deneme');
  exception when others then get stacked diagnostics m = message_text; raise notice 'MARKASIZ: ayar zorunlu, seri_ekle % %', sqlstate, m; end;
end
$t$;
reset role;
select 'MARKASIZ: eski kayit hala yayinda gorunur ' || count(*) from public.katalog_aile where tenant_id = '00000000-0000-0000-0000-0000000000a1' and kod = 'markasiz-seri' and durum = 'yayinda';
\endif
rollback;
