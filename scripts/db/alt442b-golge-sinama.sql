-- ALT-442 A2/A3 · panel liste RPC genişlemesi ve kategori ağacı gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM: gölge (taban + migration'lar) + 20261225120000_panel_liste_rpc_genisleme.sql uygulanmış; sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt442b-golge-sinama.sql
-- Her şey begin…rollback içinde. Sentetik 1.300 model (canlıya yakın büyüklük) üretilir; süre eşiği 300 ms (OPS kararı: üstündeyse özet tablo konuşulur).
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
  ('e4430000-0000-0000-0000-000000000001', 'sinama-a'), ('e4430000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;
insert into auth.users (id) values ('c4430000-0000-0000-0000-0000000000a1'), ('c4430000-0000-0000-0000-0000000000a2'), ('c4430000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4430000-0000-0000-0000-0000000000a1', 'e4430000-0000-0000-0000-000000000001', 'admin'),
  ('c4430000-0000-0000-0000-0000000000a2', 'e4430000-0000-0000-0000-000000000001', 'user'),
  ('c4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;

-- kategori ağacı: G1 (grup) > T1a, T1b (tür); G2 (grup, serileri doğrudan ona bağlı)
insert into public.katalog_kategori (id, tenant_id, ust_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d4430000-0000-0000-0000-000000000001', 'e4430000-0000-0000-0000-000000000001', null, 1, 'g1', 'Grup Bir', 'Group One', 'g1-tr', 'g1-en', 'taslak'),
  ('d4430000-0000-0000-0000-000000000002', 'e4430000-0000-0000-0000-000000000001', null, 1, 'g2', 'Grup İki', null, 'g2-tr', 'g2-en', 'taslak'),
  ('d4430000-0000-0000-0000-00000000000a', 'e4430000-0000-0000-0000-000000000001', 'd4430000-0000-0000-0000-000000000001', 2, 't1a', 'Tür A', 'Type A', 't1a-tr', 't1a-en', 'taslak'),
  ('d4430000-0000-0000-0000-00000000000b', 'e4430000-0000-0000-0000-000000000001', 'd4430000-0000-0000-0000-000000000001', 2, 't1b', 'Tür B', null, 't1b-tr', 't1b-en', 'taslak');
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('a4430000-0000-0000-0000-000000000001', 'e4430000-0000-0000-0000-000000000001', 'alpha', 'Alpha', 'alpha', 'taslak'),
  ('a4430000-0000-0000-0000-000000000002', 'e4430000-0000-0000-0000-000000000001', 'beta', 'Beta', 'beta', 'taslak');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, durum) values
  ('b4430000-0000-0000-0000-000000000001', 'e4430000-0000-0000-0000-000000000001', 'a4430000-0000-0000-0000-000000000001', 'd4430000-0000-0000-0000-00000000000a', 'a1', 'Seri Aksiyel', 'seri-aksiyel', 'taslak'),
  ('b4430000-0000-0000-0000-000000000002', 'e4430000-0000-0000-0000-000000000001', 'a4430000-0000-0000-0000-000000000002', 'd4430000-0000-0000-0000-00000000000b', 'a2', 'Seri Santrifüj', 'seri-santrifuj', 'taslak'),
  ('b4430000-0000-0000-0000-000000000003', 'e4430000-0000-0000-0000-000000000001', 'a4430000-0000-0000-0000-000000000001', 'd4430000-0000-0000-0000-000000000002', 'a3', 'Seri Doğrudan', 'seri-dogrudan', 'taslak');

-- 1.300 model: aile = i mod 3; sku VRT-(10000+i); i=1 ad "Şanzıman Fanı"
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, slug_tr, durum)
select gen_random_uuid(), 'e4430000-0000-0000-0000-000000000001',
       ('b4430000-0000-0000-0000-00000000000' || (1 + i % 3))::uuid, 'VRT-' || (10000 + i), 'MK' || i,
       case when i = 1 then 'Şanzıman Fanı' when i = 2 then 'Çatı Kutusu' when i = 3 then 'ÜNİTE Kutusu' when i = 4 then 'Öğütücü Ğ Pompa' else 'Fan ' || i end, 'fan-' || i, 'taslak'
  from generate_series(1, 1300) i;
-- stok: çift i için; i mod 5 adet (0 = yok); barkod bazı satırlara
insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi, barkod)
select m.id, m.tenant_id, (substring(m.sku from 5)::int % 5), case when substring(m.sku from 5)::int % 7 = 0 then 'BC' || substring(m.sku from 5) end
  from public.katalog_model m where m.tenant_id = 'e4430000-0000-0000-0000-000000000001' and substring(m.sku from 5)::int % 2 = 0;
-- görsel: her dördüncü modele model fotoğrafı (iki tane: sıra 2 ve 1; en küçük sıra seçilmeli)
insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu, sira, durum)
select m.tenant_id, m.id, 'https://medya.venthub.com.tr/urun/' || md5(m.sku || s) || '.webp', 'model', s, 'taslak'
  from public.katalog_model m, (values (2), (1)) v(s)
 where m.tenant_id = 'e4430000-0000-0000-0000-000000000001' and substring(m.sku from 5)::int % 4 = 0;

-- BAŞKA KİRACI (B): A'nın sorgularına SIZMAMALI. B'nin tek modeli sku VRT-90001.
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('a4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 'bmarka', 'Bmarka', 'bmarka', 'taslak');
insert into public.katalog_kategori (id, tenant_id, ust_id, kademe, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('d4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', null, 1, 'bgrup', 'B Grup', 'B Group', 'bgrup-tr', 'bgrup-en', 'taslak');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, durum) values
  ('b4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 'a4430000-0000-0000-0000-0000000000b1', 'd4430000-0000-0000-0000-0000000000b1', 'bseri', 'Bseri', 'bseri', 'taslak');
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, slug_tr, durum) values
  ('f4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 'b4430000-0000-0000-0000-0000000000b1', 'VRT-90001', 'BMK1', 'Sizinti Fani', 'sizinti-fani', 'taslak');
insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi, barkod) values
  ('f4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 5, 'BCB90001');
insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu, sira, durum) values
  ('e4430000-0000-0000-0000-000000000002', 'f4430000-0000-0000-0000-0000000000b1', 'https://medya.venthub.com.tr/urun/bbbb.webp', 'model', 1, 'taslak');

set local session_replication_role = origin;
select public.zz_claims('c4430000-0000-0000-0000-0000000000a1', 'e4430000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;

-- ARAMA
insert into sonuc select 'S6 turkce harf katlama tam tablo: cati, UNITE, unite, ogutucu g pompa, ÇATI',
  (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'cati') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'UNITE') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'ünite') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'ogutucu g pompa') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'ÇATI') r) s);
insert into sonuc select 'S7 yalniz simge/Latin disi arama sifir satir (tum katalog donmez): %%%, ---, Omega',
  (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', '%%%') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', '---') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'Ω') r) s);
insert into sonuc select 'S8 en cok 8 ayri sozcuk: 9 -> 22023; tekrarlar tek sayilir',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', ''a1 a2 a3 a4 a5 a6 a7 a8 a9'')') = '22023'
  and public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', ''fan fan fan fan fan fan fan fan fan fan'')') = 'ok';
insert into sonuc select 'K1 baska kiracinin verisi sizmaz: A toplam 1300; B sku/barkod/marka/seri A icinde 0; agac 2 grup',
  (select (r->>'toplam')::int = 1300 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'VRT-90001') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'bcb90001') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'bmarka') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_marka => 'a4430000-0000-0000-0000-0000000000b1') r) s)
  and (select jsonb_array_length(public.katalog_panel_kategori_agaci('e4430000-0000-0000-0000-000000000001')->'gruplar') = 2);
insert into sonuc select 'K2 beyaz liste: enjeksiyon bicimli p_sirala/p_yon, p_boyut 201, p_sayfa 0, 101 karakter arama hepsi 22023',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', p_sirala => ''m.id; select 1'')') = '22023'
  and public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', p_yon => ''asc, 1'')') = '22023'
  and public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', p_boyut => 201)') = '22023'
  and public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', p_sayfa => 0)') = '22023'
  and public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', ' || quote_literal(repeat('a', 101)) || ')') = '22023';
insert into sonuc select 'N1 arama normallestirme islevi istemci rollerine kapali (authenticated: 42501)',
  public.zz_do_hata('select public.katalog_arama_norm(''x'')') = '42501';
insert into sonuc select 'S1 sku normallesmesi: vrt10010 = VRT-10010 = "vrt 10010"',
  (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'vrt10010') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'VRT-10010') r) s)
  and (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'vrt 10010') r) s);
insert into sonuc select 'S2 turkce harf katlama: sanziman -> Şanzıman Fanı',
  (select (r->>'toplam')::int = 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'sanziman') r) s);
insert into sonuc select 'S3 sozcuk sirasi onemsiz, marka + seri adi dahil: "aksiyel alpha" = "alpha aksiyel"',
  (select (a.r->>'toplam')::int > 0 and (a.r->>'toplam') = (b.r->>'toplam') from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'aksiyel alpha') r) a,
        (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'alpha aksiyel') r) b);
insert into sonuc select 'S4 barkod aranir',
  (select (r->>'toplam')::int >= 1 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'bc10010') r) s);
insert into sonuc select 'S5 olmayan sozcuk 0',
  (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'zzzyokzzz') r) s);

-- SÜZGEÇLER
insert into sonuc select 'F1 grup G1 = A1 + A2 serileri (867 model), grup G2 (dogrudan bagli) = 433',
  (select (r->>'toplam')::int = 867 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_grup => 'd4430000-0000-0000-0000-000000000001') r) s)
  and (select (r->>'toplam')::int = 433 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_grup => 'd4430000-0000-0000-0000-000000000002') r) s);
insert into sonuc select 'F2 tur T1a = A1 modelleri (433), tur filtresi dogrudan gruba bagli seriyi getirmez',
  (select (r->>'toplam')::int = 433 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_tur => 'd4430000-0000-0000-0000-00000000000a') r) s)
  and (select (r->>'toplam')::int = 0 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_tur => 'd4430000-0000-0000-0000-000000000002') r) s);
insert into sonuc select 'F3 marka Beta = A2 modelleri (434)',
  (select (r->>'toplam')::int = 434 from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_marka => 'a4430000-0000-0000-0000-000000000002') r) s);
insert into sonuc select 'F4 stok var + yok = toplam, ikisi de bos degil',
  (select (a.r->>'toplam')::int > 0 and (b.r->>'toplam')::int > 0 and (a.r->>'toplam')::int + (b.r->>'toplam')::int = 1300
     from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_stok => 'var') r) a,
          (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_stok => 'yok') r) b);
insert into sonuc select 'F5 gecersiz p_stok 22023',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'', p_stok => ''bogus'')') = '22023';

-- SATIR ŞEKLİ: eski alanlar duruyor, yeni alanlar eklendi
insert into sonuc select 'R1 eski alanlar sabit, yeni alanlar eklendi (sku VRT-10010: dogrudan degil T1a? i=10 -> aile 2)',
  (select (s ?& array['id','sku','model_kodu','ad_tr','ad_en','aile_id','aile_ad_tr','marka_ad','durum','teklif_modu','kdv_orani','kaynak','guncelleme','gorsel_sayisi','stok_adedi','fiyat'])
      and (s ?& array['marka_id','grup_id','grup_kod','grup_ad_tr','grup_ad_en','tur_id','tur_kod','tur_ad_tr','tur_ad_en','gorsel_url','barkod','dusuk_stok_esigi'])
     from (select (public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'vrt10010') -> 'satirlar' -> 0) s) x);
insert into sonuc select 'R2 gruba dogrudan bagli seri: tur_id null, grup_id = G2; ad_en bos ise null (odunc ad yok)',
  (select (s->'tur_id') = 'null'::jsonb and (s->>'grup_id') = 'd4430000-0000-0000-0000-000000000002' and (s->'grup_ad_en') = 'null'::jsonb
     from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_grup => 'd4430000-0000-0000-0000-000000000002', p_boyut => 1) -> 'satirlar' -> 0 as s) x);
insert into sonuc select 'R3 gorsel_url en kucuk sirali model fotografi (https adresi); fotografsiz model null',
  (select (s->>'gorsel_url') like 'https://medya.venthub.com.tr/urun/%' from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'vrt10004') -> 'satirlar' -> 0 as s) x)
  and (select (s->'gorsel_url') = 'null'::jsonb from (select public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'vrt10003') -> 'satirlar' -> 0 as s) x);

-- A3 KATEGORİ AĞACI
insert into sonuc select 'A1 agac: 2 grup, G1 altinda 2 tur, model sayilari tutar',
  (select jsonb_array_length(r->'gruplar') = 2
      and (select jsonb_array_length(g->'turler') from jsonb_array_elements(r->'gruplar') g where g->>'kod' = 'g1') = 2
      and (select (g->>'model_sayisi')::int from jsonb_array_elements(r->'gruplar') g where g->>'kod' = 'g1') = 867
      and (select (g->>'model_sayisi')::int from jsonb_array_elements(r->'gruplar') g where g->>'kod' = 'g2') = 433
      and (select (g->'ad_en') = 'null'::jsonb from jsonb_array_elements(r->'gruplar') g where g->>'kod' = 'g2')
      and (select (t->>'id') is not null and (t->>'kod') = 't1a' from jsonb_array_elements((select g->'turler' from jsonb_array_elements(r->'gruplar') g where g->>'kod' = 'g1')) t where t->>'kod' = 't1a')
     from (select public.katalog_panel_kategori_agaci('e4430000-0000-0000-0000-000000000001') r) x);

-- SÜRE: 1.300 modelde en pahalı çağrılar (eşik 300 ms). Canlıda istatistik güncel olur; sentetik veri aynı işlemde eklendiği için önce analyze.
reset role;
analyze public.katalog_model; analyze public.katalog_aile; analyze public.katalog_model_stok; analyze public.katalog_model_gorsel; analyze public.katalog_kategori;
select public.zz_claims('c4430000-0000-0000-0000-0000000000a1', 'e4430000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;
do $$
declare t0 timestamptz; ms numeric; mx numeric := 0; r jsonb;
begin
  t0 := clock_timestamp(); r := public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001'); ms := extract(milliseconds from clock_timestamp() - t0); mx := greatest(mx, ms);
  t0 := clock_timestamp(); r := public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', 'alpha aksiyel fan 1'); ms := extract(milliseconds from clock_timestamp() - t0); mx := greatest(mx, ms);
  t0 := clock_timestamp(); r := public.katalog_panel_model_liste('e4430000-0000-0000-0000-000000000001', p_grup => 'd4430000-0000-0000-0000-000000000001', p_stok => 'var', p_sirala => 'stok', p_yon => 'desc'); ms := extract(milliseconds from clock_timestamp() - t0); mx := greatest(mx, ms);
  t0 := clock_timestamp(); r := public.katalog_panel_kategori_agaci('e4430000-0000-0000-0000-000000000001'); ms := extract(milliseconds from clock_timestamp() - t0); mx := greatest(mx, ms);
  insert into sonuc values ('T1 1.300 modelde en yavas cagri ' || round(mx) || ' ms (esik 300)', mx < 300);
end $$;

-- YETKİ: başka kiracı yöneticisi, müşteri, profilsiz, anon
reset role;
select public.zz_claims('c4430000-0000-0000-0000-0000000000b1', 'e4430000-0000-0000-0000-000000000002', 'admin');
set local role authenticated;
insert into sonuc select 'Y1 baska kiracinin yoneticisi A kiracisini okuyamaz (42501)',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'')') = '42501'
  and public.zz_do_hata('select public.katalog_panel_kategori_agaci(''e4430000-0000-0000-0000-000000000001'')') = '42501';
reset role;
select public.zz_claims('c4430000-0000-0000-0000-0000000000a2', 'e4430000-0000-0000-0000-000000000001', 'user');
set local role authenticated;
insert into sonuc select 'Y2 musteri (user rolu) okuyamaz (42501)',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'')') = '42501'
  and public.zz_do_hata('select public.katalog_panel_kategori_agaci(''e4430000-0000-0000-0000-000000000001'')') = '42501';
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
insert into sonuc select 'Y3 anon cagiramaz (42501)',
  public.zz_do_hata('select public.katalog_panel_model_liste(''e4430000-0000-0000-0000-000000000001'')') = '42501'
  and public.zz_do_hata('select public.katalog_panel_kategori_agaci(''e4430000-0000-0000-0000-000000000001'')') = '42501';
reset role;
insert into sonuc select 'Y4 ACL: anon yok, eski 11 argumanli imza kalkti',
  not has_function_privilege('anon', 'public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer, uuid, uuid, uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.katalog_panel_kategori_agaci(uuid)', 'execute')
  and to_regprocedure('public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer)') is null;

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not coalesce(ok, false)) then raise exception 'ALT-442 A2/A3 gölge sınaması KIRMIZI'; end if;
end $$;
rollback;
