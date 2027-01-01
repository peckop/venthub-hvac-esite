-- KTL-398 / OPS-1018 — 7 CA MD modelini ESKİ sitede vitrinden indir (products.status='archived'); silinmez, geri alınır.
-- Kaynak karar: Mevzuat MVZ-46 (Vortice "yalnız AB dışı pazar"; Türkiye'de satış yolu kapatılır). Emsal: rec397-yayindan-kaldir.sql.
-- Mekanizma: products.status = 'archived' (yeni alan / migration YOK). Yeni site tarafı ayrı betik: scripts/icerik-hatti/katalog-taslaga-cek.mjs.
-- CANLI YAZIM: OPS koşar, Recep "yaz" dedikten sonra. KOŞULMADI. Her blok AYRI çalıştırılır: 0 (ön-kontrol), 1 (kuru koşu), 2 (yaz), 4 (ölç); geri alma 3.
-- ⛔ KOŞMADAN ÖNCE: bu paket eski sitedeki aile 'vortice-vort-commercial-in-line-yuvarlak-kanal-fanlari'nin AKTİF ürününü 0 bırakır
--    (7 → 0; ölçüldü 1 Ocak 2027). rehber-bagi-onkontrol.mjs --aile vortice-vort-commercial-in-line-yuvarlak-kanal-fanlari KIRMIZI verdi:
--    src/data/bilgiMerkezi/yazilar.ts:881 `vh:aile/vortice-vort-commercial-in-line-yuvarlak-kanal-fanlari` (KTL-68; REC-397 olayının aynısı).
--    Önce rehber bağı değişir (BLOG/URUN); ön-kontrol yeşil olmadan 2. blok KOŞULMAZ.

-- ───────── 0) ÖN-KONTROL (yazmaz): yazımdan sonra aktif ürünü 0 kalacak aileler ve kategoriler ─────────
select f.slug as aile_slug,
       count(*) filter (where p.status = 'active') as simdi_aktif,
       count(*) filter (where p.status = 'active' and p.sku not in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157')) as yazimdan_sonra_aktif
from public.product_families f
join public.products p on p.family_id = f.id and p.deleted_at is null
group by f.slug
having count(*) filter (where p.status = 'active' and p.sku not in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157')) = 0
   and count(*) filter (where p.status = 'active') > 0
order by f.slug;

-- ───────── 1) KURU KOŞU (yazmaz): 7 satır beklenir, hepsi active ─────────
select sku, status as eski_deger, 'archived' as yeni_deger, updated_at
from public.products
where deleted_at is null
  and sku in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157')
order by sku;

-- ───────── 2) YAZ (tek işlem; 7 satır değilse RAISE ile geri döner) ─────────
do $$
declare v_adet int;
begin
  update public.products
     set status = 'archived'
   where deleted_at is null
     and status = 'active'
     and sku in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157');
  get diagnostics v_adet = row_count;
  if v_adet <> 7 then
    raise exception 'KTL-398: beklenen 7 satir, guncellenen %', v_adet;
  end if;
end $$;

-- ───────── 3) GERİ ALMA (yalnız bu 7 SKU; yalnız archived olanları active yapar) ─────────
do $$
declare v_adet int;
begin
  update public.products
     set status = 'active'
   where deleted_at is null
     and status = 'archived'
     and sku in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157');
  get diagnostics v_adet = row_count;
  if v_adet <> 7 then
    raise exception 'KTL-398 geri alma: beklenen 7 satir, guncellenen %', v_adet;
  end if;
end $$;

-- ───────── 4) ÖLÇ (yazımdan / geri almadan sonra) ─────────
select status, count(*) from public.products
where deleted_at is null and sku in ('VRT-16107','VRT-16108','VRT-16109','VRT-16153','VRT-16155','VRT-16156','VRT-16157')
group by status;
