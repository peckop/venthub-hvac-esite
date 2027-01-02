# K19 — Stokun tek kaynağı (ALT-301, 14 Aralık 2026)

Yöneten cetveller: `docs/standards/yeni-site-standard.md` §8 (K19 açık karar), `docs/plans/yeni-site-ortak-temel-2026-12-10.md`
§3 (stokun tek kaynağı, satır 303-307) ve karar tablosu (K19: ALTYAPI + Satış, OPS onayı, P2; ALT-260 planı §4), `migration-safety-standard.md`,
`rendering-cache-standard.md` (tazeleme tetiği; sahibi URUN), `pim-hatti-standard.md` (kolon sahipliği; sahibi KATALOG).
Durum: **taslak v2, çürütme (14 Aralık, şartlı onay) bulgularıyla düzeltildi; OPS onayı bekliyor.**

## 1. Kural (standarda yazılacak metin)

Bu metin standarda, Adım B planı ayrı çürütmeden geçtikten sonra yazılır (çürütme: §1, F2-F4 çözülmeden standarda girmez).
Model `apps/site/lib/alan/stok.ts` (ADM-16 dilim 3, ADMIN) ile hizalıdır; ikinci bir model yazılmaz.

1. Yeni katalogda fiziki stoğun **tek kaynağı `stok_hareket`** tablosudur. Hareket türleri yalnız `giris`, `cikis`, `transfer`
   (stok.ts `HareketTuru`); iş anlamı `neden` sütunundadır (satın alma, mal kabul, açılış, sipariş düşümü, iptal/iade dönüşü,
   sayım farkı). Sayım farkı ve düzeltme de `giris`/`cikis` + `neden` olarak yazılır; ayrı tür yoktur.
2. Hareket satırı **değişmez**: UPDATE ve DELETE tetikle reddedilir. Düzeltme, ters yönlü yeni bir harekettir; ters bağı yalnız
   yeni satırda tutulur (`ters` → asıl hareket, `unique (tenant_id, ters)`), asıl satır güncellenmez.
3. **Rezerv hareket değildir.** Ayrı tablo `stok_rezervasyon` (stok.ts `StokRezervasyon`: `durum` aktif/dustu/kullanildi, `bitis`,
   `kaynak`, `neden`). Kullanılabilir = fiziki stok − aktif rezervasyon toplamı. Özet tabloda "ayrılmış" kolonu tutulmaz;
   rezerv alma, kullanılabilir miktarı aynı işlemde kilitli okuyan koşullu yazımla yapılır.
4. `katalog_model_stok.stok_adedi` **türetilmiş özettir**: yalnız `stok_hareket` AFTER INSERT tetiğinin çağırdığı DEFINER fonksiyon
   yazar. İstemci, panel (`katalog_yukle(..., 'panel')`), paket ve betik yolları yazamaz. Bekçi: özet = hareket toplamı.
5. **Rezerv sipariş durumundan hesaplanmaz.** Eski `inventory_summary` görünümü (`20260302_inventory_premium.sql:15`) ödenmemiş ve
   ödenmiş-sevksiz siparişi rezerv sayıyor; stok ödeme onayında zaten düştüğü için ödenmiş-sevksiz kalem iki kez düşmüş görünür
   (14 Aralık canlı: koşula uyan 1 sipariş, ödemesi başarısız). Kalıp yeni siteye taşınmaz.
6. Kaporanın rezerv doğurup doğurmayacağı **ürün kararıdır (Recep)**; kapora akışı (STS-29) gelince rezervasyon tablosuna bağlanır.
7. Vitrin tazelemesi yalnız **var/yok geçişinde** tetiklenir: `katalog_model_stok` AFTER UPDATE, `WHEN` eski ve yeni
   `stok_adedi > 0` farklıysa (her harekette değil). URN-193'ün stok etiketi buna bağlanır.

## 2. Bugünkü durum (14 Aralık, ölçüldü)

| Ölçü | Değer | Kaynak |
|---|---|---|
| `katalog_model_stok` satır / toplam stok | 0 / 0 | canlı SELECT |
| `stok_hareket`, `stok_rezervasyon` tabloları | yok (hiçbir migration'da) | git grep, master |
| `katalog_model_stok` istemci grant'i | yok (yalnız postgres, service_role) | canlı `role_table_grants` |
| Yeni katalogda stok_adedi'ne yazan yol | yalnız `katalog_yukle(..., 'panel')`: `katalog_tablo_kurali` satırı | M2 `20261208120000:247` |
| Etiket kapısı | kurala bağlı tabloda etiket `panel`/`katalog_betigi`/`unopim_paketi` dışı yazım 42501 | M2 `:583-587` |
| Hareketten türeten tetik | yok | M1, M2, taban |
| Eski site `products` stoklu / toplam | 374 / 442 | canlı SELECT |
| Eski site `inventory_movements` satırı | **0** | canlı SELECT |

Sonuç: yeni tarafta taşınacak stok verisi yok; kural temiz başlangıçla kurulabilir.

## 3. Uygulama

**Adım A — şimdi, tek küçük migration (taslak PR, birleştirme Recep sözüyle):**

1. `katalog_tablo_kurali` satırında `katalog_model_stok` panel kolonlarından `stok_adedi` çıkarılır (M2 dosyası değişmez; yeni
   migration kural satırını günceller). `dusuk_stok_esigi`, `depo_yeri`, `barkod` panelde kalır (ayar, özet değil).
2. Etiket kapısı (F1): B'de DEFINER tetiğin özeti yazabilmesi için kapı dizisine dördüncü kaynak `stok_hareket` eklenir; bu
   etiket yalnız tetik fonksiyonunun içinde `set_config(..., true)` ile kurulur ve yalnız `stok_adedi` kolonuna izin verir.
   A'da etiket tanımlanır ama yazan yok; B'de tetik onu kullanır. Denetim izi `atla: stok_adedi` (her hareket ikinci iz yazmasın).
3. `katalog_model_stok` üzerinde `service_role`'den TRUNCATE kaldırılır (F5); ALL'ın daraltılması OPS onayına bağlı ayrı satır.
4. Davranış testi CI postgres hattında (ERP-1a kalıbı): panel yolu `stok_adedi` yazınca reddedilir, `dusuk_stok_esigi` yazılır;
   etiketsiz doğrudan yazım 42501; `stok_hareket` etiketi `stok_adedi` dışı kolona yazamaz.
5. Geri alma dosyası `scripts/db/geri-alma/`, şema tabanı aynı gün, tip dosyası değişmez (kolon eklenmiyor).
6. `pim-hatti-standard.md` satır 62 (`katalog_model_stok` panel kolonları) güncellenir; cetvel KATALOG'un, değişiklik sahibine
   sorularak aynı PR'a girer.

**Adım B — ERP-2 ile, ayrı plan + ayrı çürütme:** `depo`, `stok_hareket`, `stok_rezervasyon`, `stok_sayim`; özet tetiği;
tür-yetki matrisli tek DEFINER RPC (F7), idempotency anahtarı ve Σiade ≤ Σçıkış (F6), kiracı başına advisory kilit + satır kilidi
sırası gölgede ölçülür (F8), miktar tipi stok.ts `Sayisal` ile (F15), vitrin "stokta" bool RPC'si (F12, Ürün ile). Sipariş düşümü
ve geri verme yeni sipariş akışında `stok_hareket`'e yazar (Satış; ödeme Edge dosyaları EDGE'in, izin OPS'ta, edge PR'ı Recep).

## 4. Açık / kapsam dışı

- Kapora → rezerv: Recep kararı (STS-29).
- Eski site stoku: eski siteye düzeltme yapılmaz (yeni site geçişi süresince eski sitenin yalnız bugün zarar veren hataları
  düzeltilir; bugünkü etki 1 sipariş). Devir (G günü) ayrı iştir (F11): 442 ürünün sku eşlemesi, açılış hareketi, G sonrası
  eski siparişlerin iadesi, açık siparişler, sayım ve uzlaştırma — ERP-2 devir planında.
- `apps/site/lib/alan/stok.ts` (ADMIN) ve `lib/tazeleme` (EDGE) bu hafta kapalı; dokunmak gerekirse OPS'a yazılır.

## 5. Onay sırası (F10)

1. OPS onayı (K19 sahipliği ALTYAPI + Satış) ve karar numarası; ADMIN ve KATALOG'a bilgi.
2. Adım A migration'ı taslak PR; birleştirme Recep sözüyle (kural 13).
3. B planı ayrı çürütmeden geçince §1 standarda (`yeni-site-standard.md` §8) yazılır.

Kanban: ALT-301
