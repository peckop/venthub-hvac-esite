# K19 — Stokun tek kaynağı (ALT-301, 14 Aralık 2026)

Yöneten cetveller: `docs/standards/yeni-site-standard.md` §8 (K19 açık karar), `docs/plans/yeni-site-ortak-temel-2026-12-10.md`
§3 (stokun tek kaynağı, satır 303-307) ve karar tablosu (K19: ALTYAPI + Satış, OPS onayı, Dalga 2), `migration-safety-standard.md`,
`rendering-cache-standard.md` (tazeleme tetiği). Durum: **taslak, OPS onayı bekliyor.**

## 1. Kural (standarda yazılacak metin)

1. Yeni katalogda stoğun **tek kaynağı `stok_hareket`** tablosudur. Her stok değişikliği bir hareket satırıdır; hareket satırı
   değişmez (yalnız INSERT; düzeltme, ters yönlü yeni bir harekettir).
2. `katalog_model_stok.stok_adedi` **türetilmiş özettir**: yalnız `stok_hareket` AFTER INSERT tetiğinin çağırdığı DEFINER fonksiyon
   yazar. İstemci, panel (`katalog_yukle(..., 'panel')`) ve paket yolları `stok_adedi`'ne yazamaz.
3. Hareket türleri (Satış'ın 14 Aralık cevabı ve eski akıştan): `giris` (satın alma, mal kabul, açılış), `cikis` (sipariş düşümü,
   ödeme onayında), `iade_donus` (iptal, iade, süre dolması), `rezerv`, `rezerv_birak`, `duzeltme` (sayım farkı, gerekçe zorunlu).
   `rezerv` ve `rezerv_birak` stok_adedi'ni değil **ayrılmış** miktarı değiştirir; kullanılabilir = stok_adedi − ayrılmış.
4. **Rezerv yalnız hareketten türer.** Sipariş durumuna bakarak rezerv hesaplamak yasaktır. Eski `inventory_premium` görünümü
   bunu yapıyor ve ödenmemiş siparişi rezerv sayıyor (14 Aralık canlı ölçüm: 1 sipariş). Bu kalıp yeni siteye taşınmaz.
5. Kaporanın rezerv doğurup doğurmayacağı **ürün kararıdır (Recep)**. Kural `rezerv` türünü taşır, kapora akışı (STS-29) gelince bağlanır.
6. Stok değişince vitrin tazelemesi bu tetikten tetiklenir (DB tetiği + webhook dalı; `rendering-cache-standard`). URN-193'ün
   stok etiketi bu tetiğe bağlanır.

## 2. Bugünkü durum (14 Aralık, ölçüldü)

| Ölçü | Değer | Kaynak |
|---|---|---|
| `katalog_model_stok` satır / toplam stok | 0 / 0 | canlı SELECT |
| `stok_hareket` tablosu | yok (hiçbir migration'da) | git grep, master |
| `katalog_model_stok` istemci grant'i | yok (yalnız postgres, service_role) | canlı `role_table_grants` |
| Yeni katalogda stok_adedi'ne yazan yol | yalnız `katalog_yukle(..., 'panel')`: M2 `katalog_tablo_kurali` satırı `stok_adedi = Y` | M2 20261208120000:247 |
| Hareketten türeten tetik | yok | M1, M2, taban |
| Eski site `products` stoklu / toplam | 374 / 442 | canlı SELECT |
| Eski site `inventory_movements` satırı | **0** (374 stoklu ürünün hiçbirinin hareket geçmişi yok) | canlı SELECT |
| Eski ↔ yeni stok köprüsü | yok (plan: `inventory_movements` eski `products`'a bağlı kalır, devirde emekli) | plan §3, karar 413 taslağı |

Sonuç: yeni tarafta taşınacak stok verisi ve açılış hareketi ihtiyacı **yok**; kural temiz başlangıçla kurulabilir.

## 3. Uygulama (iki adım)

**Adım A — şimdi (Dalga 2 öncesi, tek küçük migration):** panel yolunun `stok_adedi`'ne yazmasını kapat. Yeni migration
`katalog_tablo_kurali`'nda `katalog_model_stok.stok_adedi` iznini `Y`'den yasağa çevirir (M2 değiştirilmez). Bekçi testi:
`katalog_tablo_kurali` zincirinde `stok_adedi` için panel/paket yazma izni yok; `katalog_model_stok`'ta istemci grant'i yok.
Tablo boş olduğu için veri etkisi 0. `dusuk_stok_esigi`, `depo_yeri`, `barkod` panelde yazılır kalır (özet değil, ayar).

**Adım B — ERP-2 ile (stok modülü):** `depo`, `stok_hareket`, `stok_rezervasyon` tabloları; AFTER INSERT tetiği → DEFINER
fonksiyon `stok_adedi` ve ayrılmış miktarı günceller (satır kilidi, negatife düşme `check >= 0` ile reddedilir); UPDATE/DELETE
`stok_hareket`'te yasak (tetik); tazeleme olayı. Sipariş düşümü ve geri verme (`process_order_stock_reduction/_restore`)
yeni sipariş akışında `stok_hareket`'e yazar (Satış + ALTYAPI; ödeme Edge dosyaları EDGE'in, izin OPS'ta). Gölge ve CI
postgres hattında davranış testi (ERP-1a kalıbı).

## 4. Açık / kapsam dışı

- Kapora → rezerv: Recep kararı (STS-29).
- Eski site stoku (`products.stock_qty`, hareketsiz 374 ürün): karar 412 süzgecine göre düzeltilmez; devirde (G günü)
  açılış hareketi olarak `stok_hareket`'e taşınması ERP-2 devir migration'ının işidir.
- M1 yorumu (`:1073`) vitrinin "stokta bool" RPC'sinden okuyacağını söylüyor; RPC M2'de yok. Dalga 2 vitrin okuması bu RPC ile
  açılır (Ürün), `stok_adedi`'ni değil yalnız var/yok'u gösterir.

## 5. Onay

OPS onayı (K19 sahipliği: ALTYAPI + Satış). Adım A migration'ı taslak PR, birleştirme Recep sözüyle.

Kanban: ALT-301
