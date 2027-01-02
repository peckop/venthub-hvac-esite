# KATALOG defteri: UnoPIM ürün içeriği (neler dolu, neler doldurulmalı)

Sahibi: KATALOG · Son doğrulama: 2026-11-15 · Cetvel: `docs/standards/departman-defter-standard.md` · Kaynak: KTL-86 (OPS emri), KTL-82, KTL-83, KTL-85

**Tazelik kuralı:** ölçüm her sabah kör koşmaz. Tetik KAYNAK değişikliğidir: UnoPIM'in son ürün güncelleme damgası ya da Design anlık görüntü dosyalarının sha256'sı değişince ölçüm yeniden koşulur ve bu sayfa güncellenir. Kaynak değişmediyse son sonuç geçerlidir (`--kontrol` "kaynak değişmedi" der) ve sayfa yalnız yaşı yüzünden bayat sayılmaz. Manifest tetiği: `kart-kapanisi` + `dis-kaynak`.

Bu sayfa "UnoPIM'de hangi ürün alanı ne kadar dolu, neyin doldurulması gerekiyor, Design ile aradaki fark ne" sorusunun tek cevabıdır. Aynı ölçüm
yeniden kurulmaz: sayılar `node scripts/icerik-hatti/unopim-icerik-olc.mjs` ile canlı yerel UnoPIM'den (salt okuma) alınır; manifestteki `olcum`
komutu (`--kontrol`) bu sayfadaki özet bloğunu canlıyla kıyaslar, sayı sapması ya da kaynak değişikliği varsa sayfa bayattır ve önce o düzeltilir. Bloğun dışındaki tablolar elle taşınmaz, `--md` çıktısından üretilir.
**UnoPIM'e doğrudan değer yazılmaz:** değer düzeltmesi Design'da yapılır, fark betiği yeniden koşar, UnoPIM'e yazım ancak ayrı onayla (kart + yedek +
geri okuma + hedef dışı karşılaştırma). Ham ayrıntı (ürün SKU listeleri) depoya girmez, aşağıda yolu ve sha256'sı yazılıdır (cetvel D5).
Eski ölçüm ve işlem tarihçesi: `docs/olcum/pim-unopim.md` ("Ölçüm 2026-11-05…08" bölümü).

**Eşitleme kuralı (KTL-114, 2026-12-07):** Design İçerik ↔ UnoPIM karşılaştırması her seferinde baştan yapılmaz, 2.6 "Eşitleme kaydı" tablosundan başlar. Yalnız sha256'sı tablodakinden farklı olan Design veri dosyaları, durumu kapalı olmayan satırlar ve tabloda olmayan yeni veri dosyaları yeniden ölçülür; kapalı (EŞİT ya da KARARLA KAPALI) ve sha'sı değişmemiş seri yeniden ölçülmez. KARARLA KAPALI: fark var ama OPS kararıyla yazım ya da Design düzeltmesi gerekmiyor; karar ve dayanağı satırda yazılır (KTL-119). Listeyi `node scripts/icerik-hatti/esitleme-kiyas.mjs <dosya-listesi.json>` verir (girdi: Design İçerik'in güncel dosya listesi `[{path, size, sha256}]`).

## 1 Ne yaptık

<!-- DEFTER-KANBAN:ne-yaptik BASLA — Kanban'dan üretilir (defter:katalog-unopim-icerik etiketi), elle düzenleme; node scripts/hijyen/defter-uret.cjs --bolum kartlari katalog-unopim-icerik --yaz · Üretildi: 2026-11-10 -->
| Kapanış | Kart | İş | Sahip |
|---|---|---|---|
| 2026-11-10 | KTL-91 | OPS emri (yeni site geçiş defteri A3): görselsiz 5 ürüne resmî kaynaktan görsel… | KATALOG |
| 2026-11-10 | KTL-89 | katalog-unopim-icerik defteri | KATALOG |
| 2026-11-10 | KTL-88 | katalog-unopim-icerik defteri | KATALOG |
| 2026-11-10 | KTL-87 | UnoPIM içerik defteri ve Design↔UnoPIM fark betiği | KATALOG |
| 2026-11-10 | KTL-86 | UnoPIM ürün içeriği yaşayan defteri | KATALOG |
<!-- DEFTER-KANBAN:ne-yaptik BITIS -->

| Tarih | İş | Sonuç | Kart |
|---|---|---|---|
| 2026-12-08 | Design İçerik devri i-24 (124 satır) UnoPIM etkisi + üç yazım paketi (Heatmaster güç silme, 16280/17143 akım ve ağırlık, NIMUS 401 / SEAT 51203011 / ENKEC560) | Etki yalnız 13 üründe; OPS-640/641 ile yazıldı, geri okuma 8/8 · 4/4 · 8/8, hedef dışı fark 0. Ayrıntı `docs/olcum/pim-unopim.md` "Yazım 2026-12-08"; tutarsızlıklar §2.5 ve §2.5b | KTL-126, KTL-127, KTL-128 · **NIMUS 401 T2 kararı yerini aldı (2026-12-22, KTL-200):** 3 kW CV092024 değeriydi; CV032025 s.192-193 ve Casals Fanware (sürüm 2026.12.22-01) 4 kW; düzeltme paketi hazır, yazım Recep onayıyla, bu satır tarihçe olarak durur |
| 2026-11-30 | Design İçerik seri verisi (28 Kasım dışa aktarımı) ↔ UnoPIM teknik değer karşılaştırması, salt okuma | §2.3 son satır; ayrıntı `docs/olcum/pim-unopim.md` "Ölçüm 2026-11-30" | KTL-99 |
| 2026-11-16 | Marka örneklemi, Vortice dışı: UnoPIM ↔ üretici kataloğu. Nicotra 12 ürün/46 alan sapma 0 (debi ölçülemedi, 2 ürün eşleşmedi); Danfoss FC 101 ve FC 102 tam tarama (33 ürün) sapma 0, FC 51 faz/kasa boş; AVenS 14 ürün: sapma (KENTALFAN 315 T2 devir, 630 T6 debi, IGK 2000 ölçüleri belgeler arası çelişki; 16 Kasım KTL-96 düzeltmesi: ilk bildirilen "400 V akımı" sapması yanlış alarmdı, 14 plug fanın akım ve gerilimi katalogla uyumlu, ek olarak 400 T4 devir 1400 ↔ 1440); SEAT/STORM/JET 14 ürün: 3 ağırlık sapması, 4 ağırlık kaynak çelişkisi, 1 eşleşmeyen kod, ad alanında devir/gerilim etiketi | Liste: `~/VentHub-Gorsel-Arsiv/_liste/ktl95-marka-ornekleme-2026-11-16/marka-sapma.csv`; UnoPIM veritabanı konteyneri yalnız salt okuma için açıldı ve kapatıldı | KTL-95 (OPS-306) |
| 2026-11-15 | Fark betiği ve doluluk ölçümü yeniden koşuldu (UnoPIM damgası 15 Kasım 17:02): fark 0 (Design görüntüleri 2-7 Kasım, tazelenmedi); görsel 1162/1165, galeri 257 | §2.3 son satır | KTL-95 (OPS-306) |
| 2026-11-10 | Design-İÇERİK `sku` alanı (katalog kodu → UnoPIM kodu) fark betiğine ve kaynak damgasına bağlandı; İÇERİK 1162 ↔ UnoPIM 1165: fark 3 SKU (`SEA-51201003`, `SEA-61102010`, `VRT-253100106XN`) | 2.3b; `tasarim-unopim-fark.mjs` `icerikSku` | KTL-87 |
| 2026-11-09 | Design tarafı güncel dosyalardan okundu: adres dizini toplamı 1165 = UnoPIM 1165; 41 çift kod 7 Kasım'da Design'da çözülmüş (öneksiz kayıtlar çıkarıldı, `EDF-*` → `VRT-EDF-*` çevirisi); Design'ın 18 fotoğrafsız ürününden 13'ü UnoPIM'de görselli | `surec/ops-cevap-2026-11-07-galeri-ve-cift-kod.md`, `assets/veri/adres-model-dizin.json` (Venthub New) | KTL-86 |
| 2026-11-09 | Bu defter ve ölçüm betiği kuruldu; ilk canlı ölçüm (yerel UnoPIM, salt okuma) | 1165 ürün, 106 aile; teknik alanlarda 115 kısmi + 156 ailede tamamen boş alan, 2841 boş hücre | KTL-86 |
| 2026-11-09 | Ölçüm defteri `docs/olcum/pim-unopim.md` 5-8 Kasım işleriyle güncellendi | PR #2460 | KTL-85 |
| 2026-11-08 | Çevrimdışı ön ölçüm (5 Kasım yedeğinden): 118 kısmi aile×alan (`max_delivery_m3h` 74, `max_static_pressure_pa` 72 boş hücre) | Bu defterin ilk satırı; arşiv `_liste/ktl84-2026-11-08/cevrimdisi-kismi-alanlar.json`; bugünkü ölçüm canlıdan, ölçüt farklı (115 kısmi + 156 tam boş) | KTL-84 (mükerrer kapandı) |
| 2026-11-07 | Galeri (253), alt metin (1158), Notus/Sanikit yazımı | `docs/olcum/pim-unopim.md` | KTL-82 |
| 2026-11-06 | Design↔UnoPIM fark betiği depoya taşındı (bozma testli); adres 1165/1165 | `tasarim-unopim-fark.mjs` | KTL-83, KTL-82 |
| 2026-11-05 | KDV %20 (1165), liste fiyatı 343 ürün; fiyat kaynağı olmayan 822 | `docs/olcum/pim-unopim.md` | KTL-82 |

## 2 Envanter

Tüm satırların dayanağı: `node scripts/icerik-hatti/unopim-icerik-olc.mjs --md` (canlı yerel UnoPIM `products` tablosu, 2026-11-09).
Ürünlerin durumu: 1165'i de kapalı/taslak (hiçbir ürün yayında değil).

### 2.1 Genel alanlar (her ürün için aranır)

<!-- olcum-ozet:basla
{
 "sema": 1,
 "kaynak": {
  "unopimSonGuncelleme": "2026-11-15 17:02:39",
  "unopimUrunSayisi": 1165,
  "tasarimGoruntuSha": "fb788565cc3e325a068b03c1954cf0177d091b7e7f289332f3ef1b50d453be13"
 },
 "urun": 1165,
 "aile": 106,
 "durum": {
  "false": 1165
 },
 "genel": {
  "name@tr_TR": "1165/1165",
  "name@en_US": "1165/1165",
  "description@tr_TR": "1165/1165",
  "description@en_US": "1165/1165",
  "short_description@tr_TR": "1165/1165",
  "short_description@en_US": "1165/1165",
  "image": "1162/1165",
  "gallery": "257/1165",
  "image_alt_tr": "1162/1165",
  "image_alt_en": "1162/1165",
  "gallery_alt_tr": "257/1165",
  "gallery_alt_en": "257/1165",
  "adres_tr": "1165/1165",
  "adres_en": "1165/1165",
  "url_key": "1165/1165",
  "brand": "1165/1165",
  "categories": "1165/1165",
  "list_price_eur": "343/1165",
  "list_price_source_doc": "343/1165",
  "list_price_source_page": "343/1165",
  "vat_rate_percent": "1165/1165"
 },
 "teknik": {
  "bosHucre": 2841,
  "kismiAlan": 115,
  "tamBosAlan": 156
 }
}
olcum-ozet:bitti -->

| Alan | Dolu | Toplam | Boş | Dayanak (komut, tarih) |
|---|---|---|---|---|
| `name@tr_TR` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `name@en_US` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `description@tr_TR` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `description@en_US` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `short_description@tr_TR` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `short_description@en_US` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `image` | 1162 | 1165 | 3 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `gallery` | 257 | 1165 | 908 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `image_alt_tr` | 1162 | 1165 | 3 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `image_alt_en` | 1162 | 1165 | 3 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `gallery_alt_tr` | 257 | 1165 | 908 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `gallery_alt_en` | 257 | 1165 | 908 | `unopim-icerik-olc.mjs --md`, 2026-11-15 |
| `adres_tr` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `adres_en` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `url_key` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `brand` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `categories` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `list_price_eur` | 343 | 1165 | 822 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `list_price_source_doc` | 343 | 1165 | 822 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `list_price_source_page` | 343 | 1165 | 822 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `vat_rate_percent` | 1165 | 1165 | 0 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |

Ayrıntı notları: `image` 3 ürün boş (AVE-13050, AVE-13051, SEA-810105; 15 Kasım ölçümü, UnoPIM veritabanı sorgusu; 9 Kasım'da boş olan VRT-HP-1400 ve VRT-HP-1400-D 15 Kasım 17:02'ye kadar görsel almış). Önceki not: 5 ürün boştu (üretici görseli bekleniyor, bkz. `pim-unopim.md`). KTL-91 (10 Kasım): HP-1400 ve HP-1400-D için seri-tahmin görsel kaynaklı hazırlandı (22 kardeş ürünle aynı seri fotoğrafı, sha256 listede); AVE-13050, AVE-13051 ve SEA-810105 için resmî kaynakta görsel bulunamadı, nedenleri listede. Liste ve görseller depo dışında (`~/VentHub-Gorsel-Arsiv/_liste/ktl91-a3-2026-11-10/`); UnoPIM'e yazım Design-İÇERİK'te.
`gallery` ve `gallery_alt_*` yalnız galerisi olan 255 üründe (Design verisi galeri taşıyan ürünler); galerisiz ürünün galeri alanı boş olması eksik
sayılmaz, kaç ürünün galerisi olması gerektiği Design kararıdır. `list_price_*` yalnız Avensair 2026 liste fiyat kaynağı olan 343 üründe; kalan 822
ürünün fiyat modeli ürün kararıdır (`fiyat-kaynagi-olmayan-urunler.csv`, arşiv deposu `_liste/ktl82-faz-c-2026-11-04/`).

### 2.2 Teknik alanlar (aile bazında)

Ölçüt: ailenin öznitelik tanımında olup bir üründe boş olan alan "boş hücre"dir. Aile içinde hiçbir üründe dolu olmayan alan "ailede tamamen boş"
(asıl kaynakta o aile için değer yok olabilir, yani eksik olmayabilir: ayırt etmek Design ve kaynak kontrolünün işidir); en az bir üründe dolu olan
ama başka üründe boş kalan alan "kısmi" (asıl şüpheli). Toplam: 2841 boş hücre, 115 kısmi aile×alan, 156 ailede tamamen boş aile×alan.

En çok boşluk olan 20 teknik alan (tam liste: ölçüm betiği `--md`):

| Teknik alan | Boşluklu aile | Boş hücre | Ailede tamamen boş (aile sayısı) | Kısmi boş hücre | Dayanak (komut, tarih) |
|---|---|---|---|---|---|
| `ip_rating` | 56 | 707 | 50 | 32 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `diameter_mm` | 51 | 613 | 48 | 11 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `noise_level_db_a` | 13 | 210 | 9 | 40 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `rpm_max` | 22 | 206 | 16 | 37 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `absorbed_current_a` | 15 | 198 | 9 | 34 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `max_static_pressure_pa` | 16 | 181 | 10 | 72 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `max_absorbed_power_w` | 13 | 127 | 5 | 35 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `weight_kg` | 6 | 94 | 4 | 6 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `max_delivery_m3h` | 9 | 76 | 1 | 74 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `min_static_pressure_pa` | 2 | 45 | 0 | 45 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `atex_zone` | 3 | 43 | 0 | 43 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `voltage_alt_v` | 3 | 42 | 0 | 42 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `min_delivery_m3h` | 2 | 39 | 0 | 39 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `wiring` | 1 | 33 | 0 | 33 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `nominal_delivery_m3h` | 5 | 22 | 0 | 22 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `phase` | 7 | 20 | 0 | 20 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `nominal_static_pressure_pa` | 4 | 16 | 0 | 16 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `atex_marking` | 2 | 15 | 0 | 15 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `noise_lpa_3m_db` | 3 | 15 | 0 | 15 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |
| `voltage_v` | 4 | 14 | 0 | 14 | `unopim-icerik-olc.mjs --md`, 2026-11-09 |

En çok boş hücresi olan 15 aile (66 ailede en az bir boşluk var; tam liste `doldurulacak.csv`):

| Aile | Ürün | Kısmi alan | Ailede tamamen boş alan | Boş hücre | Dayanak (komut, tarih) |
|---|---|---|---|---|---|
| `vortice_mpc_ed_f400` | 40 | 0 | 7 | 280 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `seat_serisi` | 40 | 13 | 0 | 274 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_vorticent_cms` | 39 | 1 | 5 | 197 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_mpc_hp` | 24 | 0 | 7 | 168 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_mpc_ed` | 22 | 0 | 7 | 154 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_torrette_tr_ed` | 20 | 6 | 2 | 112 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_torrette_tr_ed_v` | 20 | 6 | 2 | 112 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_jet_a_f400` | 24 | 0 | 4 | 96 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_lineo_quiet` | 18 | 15 | 0 | 85 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `storm_serisi` | 20 | 12 | 0 | 81 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_heatmaster_f400` | 11 | 0 | 6 | 66 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_punto` | 47 | 7 | 1 | 61 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_vorticel_ehp` | 28 | 0 | 2 | 56 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_qbk_he_comfort` | 15 | 2 | 3 | 48 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |
| `vortice_qbk_he_sal` | 15 | 2 | 3 | 48 | `unopim-icerik-olc.mjs` (`doldurulacak.csv`), 2026-11-09 |

### 2.3 Design ↔ UnoPIM fark sonucu

| Tarih | Komut | Sonuç | Not |
|---|---|---|---|
| 2026-11-09 | `node scripts/icerik-hatti/tasarim-unopim-fark.mjs` | 1165 üründe fark 0: ad 1153 kontrol, açıklama 2330, kısa açıklama 2330, teknik 4130, marka 1165, kategori 1165 | Design anlık görüntüleri 1,9 ile 6,9 gün eski (11-09; en eskisi `ops-foto-urun-listesi-2026-11-02.csv`, eşik 7 gün aşılınca fark betiği çıkış 2 verir; yaş her koşuda betik çıkışından okunur). Teknik karşılaştırmada 454 ürünün Design karşılığı yok (kaynak UnoPIM'in kendisi) ve 12 ürün için ad kaynağı yok: "fark 0" bu ürünler için güvence değildir. Recep 9 Kasım'da Design'da teknik özellikleri yeniden kontrol ettiriyor; Design değişince anlık görüntüler `DesignSync` ile tazelenir ve betik yeniden koşar. |
| 2026-11-15 | `node scripts/icerik-hatti/tasarim-unopim-fark.mjs --eski-kabul` (UnoPIM damgası 2026-11-15 17:02:39; KTL-95 / OPS-306) | 1165 üründe fark 0: ad 1153 kontrol, açıklama 2330, kısa açıklama 2330, teknik 4130, marka 1165, kategori 1165; `icerikSku` bölümü aynı (İÇERİK'te olup UnoPIM'de olmayan 0; UnoPIM'de olup İÇERİK dizininde olmayan 3: `SEA-51201003`, `SEA-61102010`, `VRT-253100106XN`) | Design anlık görüntüleri DesignSync ile TAZELENMEDİ (en eski 2026-11-02, en yeni 2026-11-07; 7 günlük eşik aşıldığı için `--eski-kabul` kullanıldı): "fark 0" yalnız "UnoPIM'in 15 Kasım değerleri, Design'ın 2-7 Kasım görüntüleriyle aynı" demektir, Design 7 Kasım'dan sonra değiştiyse bu ölçüm onu görmez. Ölçüm (`unopim-icerik-olc.mjs`): UnoPIM damgası 7 Kasım 19:59 → 15 Kasım 17:02; teknik alanlar değişmedi (2841 boş hücre, 115 kısmi, 156 ailede tamamen boş); görsel 1160 → 1162 (VRT-HP-1400 ve -D), galeri 255 → 257 |
| 2026-11-30 | Tek seferlik karşılaştırma (KTL-99): Design seri veri dosyalarının model değerleri ↔ UnoPIM dökümü | 4767 teknik alan çifti: aynı 3982, farklı 152, UnoPIM'de alan boş 513, model yok 120; model: Design 1262, UnoPIM 1268, ortak 1215 | Girdi Design İçerik 28 Kasım dışa aktarımı; yukarıdaki fark betiğinden ayrı ölçüttür (anlık görüntü değil seri veri dosyası), sayılar onunla kıyaslanmaz. Ad, açıklama, marka, kategori bu koşuda ölçülmedi |
| 2026-12-07 | Aynı fark listesi, 30 Kasım'da yazılan dört paketle eşleştirildi (KTL-109; UnoPIM yeniden okunmadı) | Farklı 152: yazıldı 13, basınç/RECT paketi dokundu 27, açık 112. Boş 513: yazıldı 29, açık 484. Açık kalemler ve 47 + 53 model farkı karar sorusu olarak OPS'a verildi | Yazım ayrıntısı `docs/olcum/pim-unopim.md` "Yazım 2026-11-30". UnoPIM 30 Kasım'dan sonra değiştiyse bu sayılar onu görmez |

### 2.3b Design-İÇERİK ↔ UnoPIM model eşlemesi (`sku` alanı)

Design-İÇERİK `veri/seri-veri-dizin-2026-11-02.json` her modele UnoPIM koduyla `sku` verir (katalog kodu → UnoPIM kodu); eşleme bu alanla yapılır, veri dosyasındaki `D` anahtarıyla değil (öneksiz `EDF-450` ile önekli `VRT-EDF-450` ikisi ayrı model gibi okunup çift üretiyordu).

| Tarih | Komut | Sonuç | Not |
|---|---|---|---|
| 2026-11-10 | `node scripts/icerik-hatti/tasarim-unopim-fark.mjs --eski-kabul` (`icerikSku` bölümü) | İÇERİK 104 seri, 1163 model, 1162 tekil `sku`; `VRT-11313` iki seride (Ariett ve Punto Evo Flexo, bilinen çift). UnoPIM'de olup İÇERİK dizininde olmayan 3 ürün: `SEA-51201003`, `SEA-61102010`, `VRT-253100106XN`. İÇERİK'te olup UnoPIM'de olmayan sku: 0 | İÇERİK 9 Kasım cevabı 3 model farkı için "Lineo T ve 160 modelleri" adayını önermişti; ölçüm farkın bu üç SKU olduğunu gösterdi (tahmin yok, `sku` listeleri karşılaştırıldı). Dayanak: `_liste/ktl87-icerik-2026-11-10/seri-veri-dizin-2026-11-02.json` (arşiv deposu, sha256 `f3c1c63f84ed54ce53fe72fd5d4cfb1e6e5ad4f9e77b46621f82ba549100fb46`; bu dosya kaynak damgasına dahildir). 41 çift kod temizliği İÇERİK'in işi |

### 2.4 Doldurulması gereken (özet; ayrıntı depo dışında)

| Liste | Sayı | Yer |
|---|---|---|
| Ürün/aile × teknik alan boşlukları (SKU listeli) | 271 aile×alan (115 kısmi + 156 ailede tamamen boş), 2841 boş hücre | `~/VentHub-Gorsel-Arsiv/_liste/unopim-icerik-olcum/doldurulacak.csv` (sha256 `ea272f1acc5e86cc0a99cc9c1d06319adc68f11e96f4a49d6d27eedbb801cdbe`) |
| Liste fiyatı kaynağı olmayan ürün | 822 | `_liste/ktl82-faz-c-2026-11-04/fiyat-kaynagi-olmayan-urunler.csv` (arşiv deposu); ticari statü ürün kararı |
| Design'da olup UnoPIM'de olmayan kayıt | 0 (çözüldü) | 6 Kasım'da 41 kayıt (`DAN-80141` + `EDF-*` 40) vardı; 7 Kasım'da Design'da öneksiz kayıtlar çıkarıldı, adres dizini toplamı 1165 = UnoPIM 1165 (`surec/ops-cevap-2026-11-07-galeri-ve-cift-kod.md`). 41'lik liste yalnız tarihçe: `_liste/ktl82-faz-c-2026-11-04/design-fazla-41-sku-ad.csv` |
| Design'da kaynağı olmayan fotoğrafsız ürün | 18 (Design 11-07) → UnoPIM'de görselsiz 5 | 13'ü sonradan üretici/Supabase görseliyle UnoPIM'de görselli (VRT-12103, -10914, -10925, -10926, -10927, -11291, -11293, -11177, -11903, -12108, -25095, -25096, SEA-61102010); kalan 5: VRT-HP-1400, VRT-HP-1400-D, AVE-13050, AVE-13051, SEA-810105 |
| Ölçülmedi | Boşluğun "kaynakta değer var, yazılmamış" mı "kaynakta zaten yok" mu olduğu 271 aile×alan için ayrıştırılmadı | Ayrıştırma kaynak dizini + Design kontrolüyle yapılır (3. bölüm) |

### 2.4b Eş kod eşlemesi (fiyat listesi kodu ↔ Design kodu)

UnoPIM'de ürün fiyat listesi koduyla açılır; Design İçerik'in eski kodu yalnız burada tutulur, UnoPIM alanına yazılmaz (OPS kararı 2026-12-07: `product_number` ürünün kendi numarasıdır, eş kod taşımaz). Design İçerik bu ürünlerde fiyat listesi kodunu kullanacak (KTL-114 Design notu).

| UnoPIM / fiyat listesi kodu | Design İçerik kodu | Ürün | Kaynak |
|---|---|---|---|
| NIC-11936 | NIC-AT-12-12 | Nicotra AT 12/12 | AVenS 2026 fiyat listesi s.53 |
| NIC-11937 | NIC-AT-15-11 | Nicotra AT 15/11 | AVenS 2026 fiyat listesi s.53 |
| NIC-11940 | NIC-AT-18-18 | Nicotra AT 18/18 | AVenS 2026 fiyat listesi s.53 |
| NIC-11903 | NIC-6M0669 | Nicotra DD 9/9 420 W (motor art. no 6M0669) | AVenS 2026 fiyat listesi s.52 |

### 2.5 Üretici soruları (kayıtta, iletilmeye hazır; gönderilmedi)

Sahip kararı (OPS-627, 2026-12-07): üreticiye şimdilik yazılmaz; sorular burada iletilmeye hazır biçimde tutulur. Kaynak sayfaları kaynak dizininden okundu (`venthub-pdf-ingestor/kaynak-dizini/sayfalar.jsonl`). Yeni soru çıkınca bu tabloya satır eklenir.

| Ürün kodu | Soru | Katalog ve sayfa | Bizdeki geçici durum |
|---|---|---|---|
| VRT-41154 (Vorticel E) | 41154 kodu iki satıra basılmış: E 454 T (Lp 66,0 dB(A)) ve E 504 T (Lp 61,5 dB(A)). Kod hangi modele ait, öteki modelin kodu nedir? | Vortice Industrial Ventilation (`industrial_Ventilation.pdf`) s.5 teknik tablo; s.11 aksesuar uyum listesinde de 41154 | UnoPIM'de 61,5 duruyor; KTL-114 paketlerinin dışında, dokunulmadı |
| VRT-10917 (VORT HRI 350 FLAT IoT) | 350 FLAT satırının değerleri 200 FLAT (10916) satırıyla birebir aynı (Ø125, 176 m³/h, 125 W, 430 Pa, 32,8 dB(A)); ölçüler (s.71) ve çap farklı. 10917'nin doğru teknik değerleri nedir? | Vortice MEV IoT (188510) s.70; aynı tablo Radon broşürü EN s.70 | UnoPIM değeri değiştirilmedi; KTL-114 paketlerinin dışında |
| SEA-52152010, 52153010, 52202010, 52203010, 52252010 (SEAT EC) | Motor gücü 0,45 kW mı 0,6 kW mı? | SEAT broşürü 2024-11 s.8: 0,45 kW; aynı broşür s.11 ve SEAT 15 teknik föyü (03-2024) s.2: 0,6 kW | 5 model UnoPIM'de açılmadı (KTL-117). Design İçerik i-23/i-24 (OPS kararı): güç 0,6 kW, ad "0,6 kW"; UnoPIM etkisi yok (KTL-128) |
| VRT-15315 (Heatmaster F400 400 T4 0,55 kW 80 °C) ve kardeşi 15263 | Tablo 7.870 m³/h basıyor (aynı sayı bir alttaki 450 T4 satırında da var); eğri ve aynı motorlu 400 M4 / 400 T4/8 satırları 5.340 m³/h. Doğru en yüksek debi hangisi? | Vortice Torrette 2026 EN (194503) s.6; Roof Fans (189882) s.6 | Design ve site 5.340; 21 model açılmadı (KTL-115) |
| VRT-16091, 16092, 16093 (CA WE D) | Güç iki baskıda farklı: 3 hız 12/24/50 W (16093'te 12/57/50) ile 60–80 W aralığı. Hangisi geçerli, 16093 orta hız 57 W doğru mu? | Vortice In-Line Fans (191875) s.75; Commercial Ventilation In Line s.54 | 6 model 2026-12-07 kapalı açıldı (KTL-116): en yüksek hız 50 W yazıldı (191875 ile Design aynı); 57 W orta hız UnoPIM'e gitmez, Design İçerik notunda |
| NIC-11910 (art. 610982) ve katalogdaki NIC-6106E7; aynı satırda 11905 (6M06MH), 11908 (6M06MF) | Fiyat listesindeki 610982 iki DD katalog baskısında yok; katalogda "DD 7/7 1F 4P 1V" olup +SCT'siz tek satır 6106E7 (M968, 147 W). 610982 = 6106E7 mi, 610982 güncel numara mı? 6M06MH ve 6M06MF de katalogda yok: karşılıkları hangi artikeller? | AVenS 2026 fiyat listesi s.52 ("DD 7/7 150W 1F 4P 1V - 610982"); Nicotra DD 493-series-dd s.15 (= Katalog-DDMB-DDM-DD-eng s.119) | 6106E7 açılmadı (KTL-118, olası çift); 11910, 11905, 11908'de teknik değer boş |
| SEA-61103110 (STORM 10, 220 V) | Fiyat listesi bu kod için 1.400 d/dk ve 2,70 kg veriyor; broşürde kod geçmiyor, en yakın satır dış rotorlu 61102010RE (1.200 d/dk, 2,75 kg). 61103110'un broşürdeki karşılığı hangisi? | AVenS 2026 fiyat listesi s.42; SEAT broşürü 2024-11 s.22 | UnoPIM devir 1.400 kaldı; KTL-114'ten çıkarıldı, Design notuna yazıldı |
| AVE-NS4012100 (NIMUS 401 T2) | Fiyat listesi kodu "NIMUS 401 T2 4kW" diye basıyor; NIMUS kataloğu aynı kodu "NIMUS 401 T2 3kW" olarak veriyor (2.880 d/dk, 3 kW, 9.650 m³/h, 66 dB(A), 61,47 kg). Kod 3 kW mı 4 kW mı? 4 kW ise devir, ses ve ağırlık nedir? | AVenS 2026 fiyat listesi s.47; Casals NIMUS kataloğu s.14 (s.41'deki satır ATEX sürümü, kodu NS4012100XY) | OPS kararı (Design i-23/i-24): Casals CV092024 s.209 tablo, s.210 ve s.214 üç yerde 3 kW; Design 3 kW. KTL-128 yazıldı (2026-12-08, OPS-640/641, yedek 20261208T070331Z, geri okuma 8/8): güç 3.000 W, akım 5,92 A (400 V), ad ve görsel alt metni "3kW"; adres ve url_key ayrı karar. **Kural notu:** AVenS fiyat listesi s.47 hâlâ "4kW" basıyor; fiyat listesinden içe aktarımda bu ürünün adı ve gücü fiyat listesinden alınmaz. **YERİNİ ALDI (2026-12-22, KTL-200, OPS kararı):** yukarıdaki 3 kW kararı Casals CV092024 (Eylül 2024) basısına dayanıyordu; Casals CV032025 (Mart 2025) s.192-193 ve Casals Fanware ürün sayfası (casals.com/en/fanware, NIMUS 401 T2 4kW, sürüm 2026.12.22-01) aynı kodu 4 kW verir: motor 4 kW (112M), 2.880 d/dk, akım 13,3 / 7,63 A (230/400 V), azami debi 9.660 m³/h. Adı ve görsel alt metni "3kW"den "4kW"ye, gücü 3.000 W → 4.000 W, akımı 5,92 → 7,63 A çeviren ve boş debiyi 9.660 yazan paket hazırlandı (ad_tr, ad_en, image_alt_tr, image_alt_en dahil; eski değer birebir kilitli, farklıysa durur), yazım Recep onayıyla. CV032025 s.197 eğri lejantı hâlâ "3kW" yazıyor (baskı içi tutarsızlık, tablo ve Fanware 4 kW). Fiyat listesinden içe aktarım kuralı değişmedi (fiyat listesinden ad ve güç alınmaz). **Geri yazma riski:** UnoPIM'e ad ve alt metni "3kW" olarak yazan Design içerik dosyasının kaynağı eski kalırsa sonraki devir "3kW"yi geri yazar; yazımdan sonra içerik dosyasındaki kaynak da 4 kW'a çekilmeden yeni devir alınmaz |
| VRT-15304 (Heatmaster F400 315 T4/8 120 °C) ve ikizi 15326 (80 °C) | İki hızlı (Dahlander) 315 modelinde güç 120 °C satırında yalnız "250" W, 80 °C ikizinde "250/30" W basılı; aynı motorlu 355 T4/8 (15305) satırı da "250/30". 15304'ün düşük hız gücü 30 W mı? | Vortice Torrette 2026 EN (194503) s.6 ve s.7 | UnoPIM'de yalnız en yüksek güç tutulur (250 W, iki modelde eşit); düşük hız değeri yazılmadı |
| VRT-15313 (Heatmaster F400 315 T4 80 °C) ve kardeşi 15261 (120 °C) | 230 V akımı 80 °C satırında 1,6 A, 120 °C kardeşinde 1,38 A; iki satır başka her sütunda aynı (400 V 0,79 A). Hangisi doğru? | Vortice Torrette 2026 EN (194503) s.7 ve s.6 | Heatmaster'da akım alanı yazılmıyor (Design'da akım yok); soru Design akım eklerse diye kayıtta |
| SEA-51253300 (SEAT 25) | Akım s.8'de 11,4 / 6,6 A, model sayfasında 9,9 / 5,71 A. Hangisi? | SEAT broşürü 2024-11 s.8 ve s.15 | UnoPIM'de akım boş; kaynak bulunmadan yazılmaz (KTL-128) |
| SEA-51301003 (SEAT 30 ATEX) | Akım 2,60 / 1,50 A ↔ 3,5 / 2 A; ağırlık 11 ↔ 18 kg | SEAT broşürü 2024-11 s.8 ve s.17 | UnoPIM'de akım ve ağırlık boş; kaynak bulunmadan yazılmaz (KTL-128) |
| SEA-52202010 (SEAT 20 EC) | Ağırlık 8,3 ↔ 9,2 kg | SEAT broşürü 2024-11 s.8 ve s.13 | Ürün UnoPIM'de açılmadı; açılıştan önce kaynak aranır (KTL-128) |
| SEA-61183003 (STORM 18 ATEX) | Ağırlık 7,7 kg ↔ "77"; UnoPIM 20,59 kg (AVenS fiyat listesi s.45). Üç değer çelişiyor | SEAT broşürü 2024-11 s.22 ve s.33; AVenS 2026 fiyat listesi s.45 | UnoPIM 20,59 duruyor; değiştirilmedi (KTL-128) |
| SEA-71253000 (JET 25) | Ağırlık 26,2 ↔ 26,4 kg; UnoPIM 41,2 kg iki katalog değerinden de %57 ağır | SEAT broşürü 2024-11 s.34 ve s.39 | UnoPIM 41,2 duruyor; değiştirilmedi (KTL-128) |
| SEA-72252010 (JET 25 EC) | Ağırlık 15,2 ↔ 9,8 kg | SEAT broşürü 2024-11 s.34 ve s.39 | UnoPIM'de ağırlık boş; kaynak bulunmadan yazılmaz (KTL-128) |
| Heatmaster F400 seri en düşük debisi | Tanıtım metni "2,500 m³/h'den 22,550 m³/h'ye" diyor; model tablosundaki en düşük debi 2.590 m³/h. Metindeki sayı yuvarlama mı, baskı hatası mı? (düşük öncelik) | Vortice Torrette 2026 EN (194503) s.4 metin ve s.6 tablo (kaynak dizininde ölçüldü, 2026-12-07) | Design seri kaydı ve UnoPIM kısa açıklaması tablo değerini (2.590) kullanır; cevap bir değeri değiştirmez, yalnız kaydı kapatır |
| VRT-15165 (TRT 20 ED-V 4P) ve tek fazlı kardeşi VRT-15164 (TRM 20 ED-V 4P) | Ses TR-ED-V sayfasında 68 dB(A), aynı güç ve debideki TR-ED ikizlerinde (VRT-15045, VRT-15043) 62 dB(A). Öteki 16 TR-ED / TR-ED-V çiftinde ses aynı; ED-V 20'nin 68'i bir üst boyutun (30) 67'sinden de yüksek. 68 doğru mu, baskı hatası mı? | Vortice Industrial Ventilation (`industrial_Ventilation.pdf`) s.148 (ED-V) ve s.138 (ED); sayfa görüntülerinden okundu, 2026-12-22 (KTL-191) | Canlı ve UnoPIM sayfaları aynen izliyor (68 ve 62); değer değiştirilmedi |
| VRT-17147, 17148, 17149, 17184, 17185, 17186, 17187, 17188, 17189, 17197 (Lineo 100 Q ... 250 Q T) | Tek sütunlu "Sound Pressure Lp dB(A)" 3 m serbest alan diyor, ölçüm noktasını (emiş, üfleme, gövde) yazmıyor; büyük Lineo modellerinde (200, 250, 315) ayrı "Sound levels" tablosu noktayı veriyor. Küçük modellerin Lp noktası hangisi? | Vortice Lineo Range (`Doc_Pubblicita_Lineo_Range_193047.pdf`) s.28 üst tablo ve alt "Sound levels" tablosu, 2026-12-22 (KTL-188) | Canlıda bu 10 modelde ses alanı boş (siteyi "—" gösterir); kardeşleri 17143-17146 eski alanda tutuyor; yazılmadı |
| SEA-61103110 (Storm 10, 2870 d/dk modeli) | Referans tablosunda bu kod yok; yalnız 61102010RE satırında 1200 d/dk yazılı. 61103110 hangi motor ve devir (1200 mi 1400 mü)? | SEAT broşürü 2024-11 P.22 ve P.25 (kaynak dizininde ölçüldü, 2026-12-22, KTL-192) | Değişmez: Design İçerik değeri ve UnoPIM aynı kalır; cevap kodu eşleştirir |
| VRT-15000 (tiracamino) | Tek sayfada debi ve basınç değerini doğrulayan belge yok: İçerik'in kaynağı olan "Tiracamino ürün kataloğu / OPS-327 teknik veri föyü (18 Kasım)" kaynak dizininde YOK; İçerik debi 910, basınç 255 ve 186; UnoPIM debi 750 | Eksik belge: Tiracamino ürün kataloğu ya da OPS-327 teknik veri föyü (18 Kasım); kaynak dizinine alınmadı | Değişmez; belge dizine girince ölçülür (KTL-192, 2026-12-22). UnoPIM 750 yalnız AVenS fiyat listesi s.29'da (ticaret kaynağı) |
| SEAT Storm 10, 12, 14, 16 (tüm gövdeler ve hızlar; SEA-61102000 ... 61163003) | TEK SORU (SEAT'e gönderilecek, gönderme kararı OPS/Recep'te): Storm gövdelerinin her biri ve her hızı (1450 ve 2870 d/dk) için model başına EN YÜKSEK debi (m³/h) ve EN YÜKSEK statik basınç (Pa) nedir? Broşürde (P.24, 26, 28, 30) yalnız "NOISE LEVELS" tablosundaki ses ölçüm noktasının debi ve basıncı ile P.23'te seri başına "Flow rate / P max" aralığı var; model başına en yüksek değer yazılı değil. Ek olarak Storm 14 için UnoPIM'deki 1700 Pa hangi belgeden? (P.23 seri zarfı 2000, P.28 ses tablosundaki nokta 1155, eğriden okunan en yüksek yaklaşık 1387; 1700 hiçbir SEAT belgesinde yok) | SEAT broşürü 2024-11 P.23-P.31 sayfa görüntüsü; SEAT-CATALOGUE.pdf, seat-katalog.pdf, Storm_series.pdf ve Storm web metni tarandı (KTL-192, 2026-12-22) | Değişmez: UnoPIM seri zarfı (200/600, 500/1200, 1000/2000, 1800/3000) ve İçerik çalışma noktası (80/79 ... 855/1970) kalır; eğriden okunan yaklaşık değerler hiçbir yere yazılmaz. Üçlü kontrol bu 28 değeri gerekçeli "kabul edilen fark" olarak taşır (docs/audits/kabul-edilen-farklar-2026-12-22.md) |
| SEAT 50 (SEA-51501000, 51502000, 51502003), SEAT ve JET serileri | SEAT'e TEK SORU (Storm sorusuyla birlikte gider): SEAT 50'nin üç modeli için EN YÜKSEK debi (m³/h) ve EN YÜKSEK toplam basınç (Pa) nedir? Canlıdaki max_delivery_m3h 5100 (51501000) ve 7950 (51502000, 51502003), max_total_pressure_pa 723 ve 1757 iki ses ölçüm noktasının değerleridir (İçerik q 3165/5100 ve 4935/7950; p 723/533 ve 1757/1300; alanNot: "azami ya da toplam basınç değildir"). Föydeki eğri çok daha ötede: 1450 d/dk 5,5 kW eğrisi yaklaşık 2450 m³/h'te ~2150 Pa'dan başlayıp yaklaşık 15 800 m³/h'te ~300 Pa'da bitiyor; 930 d/dk 4 kW eğrisi yaklaşık 1600 m³/h, ~870 Pa'dan yaklaşık 10 100 m³/h'e kadar (raster görüntü, piksel okuması, ± birkaç yüz m³/h). Model başına en yüksek değer yazılı değil. SEAT ve JET serileri için aynı soru (İçerik seat-serisi ve jet-serisi dosyalarında da q ve p ses ölçüm noktasından alınmış) | SEAT 50 teknik föyü (seat-50-fiche-technique-gb-03-2024.pdf) s.2 ve SEAT broşürü 2024-11 s.21 sayfa görüntüsü; İçerik seat-serisi-veri-2026-10-16.json, jet-serisi-veri-2026-10-16.json; canlı katalog_model (KTL-198, 2026-12-22) | OPS kararı (2026-12-22): üç modelde değer ve alan adı DEĞİŞMEZ, gizlenmez; değerler gerçek en yüksekten düşük olduğu için müşteriye fazlasını vaat etmez. Düzeltme SEAT'in cevabıyla tek seferde yapılır. Eğriden okunan yaklaşık değerler hiçbir yere yazılmaz (KTL-198, SEAT cevabı bekliyor) |

### 2.5b Kaynak içi tutarsızlıklar: not yeter (KTL-128, 2026-12-08)

Design İçerik devir listesi (i-24) (e) bölümünden, UnoPIM değeri Design'ın seçtiği değerle aynı ya da farkın yazıma etkisi olmayan maddeler. Kaynak aranacak olanlar 2.5'te.

| Kod | Çelişki | UnoPIM | Not |
|---|---|---|---|
| SEA-51203011 | Ağırlık s.8 11 kg ↔ s.13 8,3 kg | 11 kg (KTL-128, 2026-12-08 yazıldı) | SEAT 20 föyü 11 kg |
| SEA-51302000 | Gerilim s.8 230/400 V ↔ s.17 "130/400" | `voltage_v` 400 | s.17 baskı hatası |
| SEA-61103003 | Akım s.22 0,69/0,4 A ↔ s.25 0,69/0,04 A | boş | s.25 baskı hatası; yazılırsa 0,4 |
| SEA-71203003 | Akım s.34 3,46/2 A ↔ s.37 3,45/2 A | boş | Yuvarlama farkı |
| SEA-51253007, SEA-71203006 | Referans tablosunda (s.8, s.34) yok, yalnız model sayfasında | değer yok | Değerler model sayfasından |
| AVE-NS311471 | Debi tablo 2.360 ↔ eğri ucu 2.214 m³/h (Casals CV092024 s.209 / s.214) | 2.360 | Tablo esas |
| VRT-30167 | Debi tablo 8.100 ↔ eğri ucu 7.530 m³/h (193646 s.5 / s.15) | 8.100 | Tablo esas |
| VRT-30136, 30144 | Debi tablo 1.540 ↔ eğri ucu 1.471 m³/h (193646 s.5 / s.10–11) | 1.540 | Tablo esas |
| VORT MONO 12431–12444 (8 kod) | Güç eğrisi tepesi tablodan +%16…+%77 (186926 s.18–26) | tablo değerleri (KTL-125) | Tablo esas (MONO kararı) |

### 2.6 Eşitleme kaydı (Design İçerik ↔ UnoPIM, seri başına)

Design İçerik kaynağı: taşınan proje, sürüm 1796468334-e48a (dosya listesi 2026-12-07, OPS-632). Karşılaştırma: 2026-11-30 KTL-99 fark listesi (28 Kasım dışa aktarımı) ve 2026-12-07 taşınan içerikle yeniden ölçüm (değişen 18 dosyanın paketi etkileyen sayıları aynı çıktı). Yazım paketi: KTL-114; değer paketi 2026-12-07 12:00-12:06 yazıldı (OPS, sahip onayı; yedek 20261207T090004Z; 82 ürün, 120 alan, okuma 120/120), açılış paketi 2026-12-07 yazıldı (yedek 20261207T091310Z; 12 ürün kapalı ve fiyatsız, okuma 12/12) (`yaz.cjs c` değer düzeltmesi, `yaz-ac.cjs` kapalı ve fiyatsız açılış; depo dışı `C:/tmp/ktl109c/`, parmak izi sütunda).

Durumlar: **EŞİT** (açık fark, açılmamış model ve boş alan yok; yeniden ölçülmez) · **YAZIM BEKLİYOR** (paket hazır, koşulmadı; doğrulama sütunu yazım sonrası okuma sonucuyla dolar) · **AÇIK** (sebebi ve kaydı yazılı; boş alan Design İçerik'in doldurma işidir) · **ÖLÇÜLMEDİ** (Design'da veri dosyası yok). Eski ses alanı (`noise_level_db_a`) temizliği site yeni alanı okuyunca ayrı iştir; bu tabloda açık sayılmaz.

**Aile birleşmesi ayrı iştir (KTL-115, 2026-12-07).** UnoPIM 3.1.3'te bir ürünün ailesi yalnız oluşturulurken seçilir. REST güncelleme ucu (`SimpleProductController::update`) gövdeden yalnız `status`, `parent`, `additional`, `values` ve `associations` alır; `family` alanını sessizce atar ve 200 döner. Yönetim ekranı da aileyi yalnız ürün oluşturulurken alır. Ölçüm: OPS-635 birinci koşumda VRT-15260'ın ailesi değişmedi, paket durdu ve geri alındı. Heatmaster F400 bu yüzden iki ailede kaldı: `vortice_heatmaster_f400` 22 ürün ve `vortice_vort_heatmaster_slimroof_smoke` 20 ürün; her ikiz kardeşinin ailesinde. Tek aileye geçmenin tek yolu ürünü silip yeni ailede yeniden açmaktır. Bunun fotoğraf, adres ve geçmiş kaybı riski var; karar ayrı iştir.

<!-- ESITLEME:BASLA -->
| Seri | Design veri dosyası | sha256 (ilk 16) | Karşılaştırma | Yazım paketi | Yazılan / silinen | Doğrulama | Durum |
|---|---|---|---|---|---|---|---|
| avens-bvu-ls | — | — | — | — | — | — | ÖLÇÜLMEDİ (Design veri dosyası yok; fiyat listesi s.56 BVU-LS 30110/30111 için teknik değer basmıyor, aksesuar) |
| avens-dikdortgen-kanal-radyal | avens-dikdortgen-kanal-radyal-veri-2026-12-07.json | 95bcc600eb521268 | 2026-12-07 (KTL-115, Design 1796638229-6f56) | KTL-121 `yaz.cjs` 19540d41 · plan 937c4cd2 · OPS-636 yazıldı 2026-12-07 (yedek 20261207T103759Z) | 7 / 0 | oku: aile özelliği `nominal_delivery_m3h` eklendi, değer 7/7 (2026-12-07) | EŞİT (debi → `nominal_delivery_m3h` 7/7 = AVenS 2026 fiyat listesi s.27) |
| avens-elektrikli-isiticilar | — | — | — | — | — | — | ÖLÇÜLMEDİ (Design veri dosyası yok) |
| avens-enkelfan-ec-plug | avens-enkelfan-ec-plug-veri-2026-10-16.json | b0bab6cc07923cf6 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 18 (Design İçerik doldurur) |
| avens-hiz-anahtarlari | — | — | — | — | — | — | ÖLÇÜLMEDİ (Design veri dosyası yok) |
| avens-hucreli-aspiratorler | avens-hucreli-aspiratorler-veri-2026-12-07.json | be00c34b9981ea87 | 2026-12-07 (KTL-115, Design 1796638229-6f56) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT (debi → nominal_delivery_m3h 6/6, basınç kaybı → nominal_static_pressure_pa 6/6, güç 6/6; güç addaki motor gücü, `max_absorbed_power_w`'da duruyor: K9 alan adı borcu) |
| avens-hucreli-hf-s | avens-hucreli-hf-s-veri-2026-12-07.json | 09be886b872dab3e | 2026-12-07 (KTL-115, Design 1796638229-6f56) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT (debi 7/7, basınç kaybı 7/7, güç 7/7; aynı K9 alan adı borcu) |
| avens-isi-geri-kazanim | avens-isi-geri-kazanim-veri-2026-11-01.json | 1ec3eedfc9c19204 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 8 (Design İçerik doldurur) |
| avens-nimax | avens-nimax-veri-2026-10-16.json | 65cba1ce2c87f01a | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 43 (Design İçerik doldurur) |
| avens-nimus | avens-nimus-veri-2026-10-16.json | df37014f586c81ec | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632), 2026-12-07 (KTL-115, Design 1796638229-6f56) | KTL-121 `yaz.cjs` 19540d41 · plan 937c4cd2 · OPS-636 yazıldı 2026-12-07 (yedek 20261207T103759Z) | 42 / 1 | oku: aile özelliği `max_delivery_m3h` eklendi, değer 43/43 (debi 28, akım 14, silme 1) (2026-12-07) | AÇIK: boş alan 1 (NS4012100 debisi 9.650 m³/h kararla yazılmadı: 3/4 kW üretici sorusu, defter 2.5; ürün UnoPIM'de kapalı). Debi → `max_delivery_m3h` 28/29 (Design "Azami debi" = Casals AF 2024 s.14); akım → `absorbed_current_a` 14 yazıldı + 14 zaten eşit (Design "Nominal akım (400 V)"); NS4012100'ün Design'da karşılığı olmayan 7,63 A akımı silindi; NS5624100 akımı kararla 400 V sütunu; devir 29/29 ve güç 29/29 eşit; **2026-12-22 (KTL-200):** NS4012100 için "3/4 kW üretici sorusu" kapandı, 4 kW (CV032025 s.192-193 + Fanware 2026.12.22-01); debi 9.660 m³/h (9.650 CV092024 değeriydi, yerini aldı), yazım paketi hazır |
| avens-plug-fanlar | avens-plug-fanlar-veri-2026-10-16.json | c14c874f321725c6 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 2 / 14 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| avens-qe-b-kasa | qe-b-kasa-veri-2026-11-01.json | 2eb5be0146d85c1f | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| avens-siginak-havalandirma-uniteleri | avens-siginak-havalandirma-uniteleri-veri-2026-12-07.json | 5e44f85762e304c6 | 2026-12-07 (KTL-115, Design 1796638229-6f56) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT (en yüksek debi 3/3, güç 3/3) |
| avens-sulu-batarya | — | — | — | — | — | — | ÖLÇÜLMEDİ (Design veri dosyası yok) |
| danfoss-fc101 | danfoss-fc101-veri-2026-10-16.json | 4964a7fd5ae3008f | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 16 (Design İçerik doldurur) |
| danfoss-fc102 | danfoss-fc102-veri-2026-10-16.json | 4f1fd18af9509d96 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 17 (Design İçerik doldurur) |
| danfoss-fc51 | danfoss-fc51-veri-2026-10-16.json | c5d43c305030eea9 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 2 (Design İçerik doldurur) |
| jet-serisi | jet-serisi-veri-2026-10-16.json | e4a149d2dc3ae981 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz-ac.cjs · ac-plan 18afb8e8 · yazıldı 2026-12-07 | 0 / 0 · açılış 3 | yaz-ac.cjs oku: açılış 12/12 (2026-12-07) | AÇIK: boş alan 21 (Design İçerik doldurur) |
| nicotra-gebhardt-adh | nicotra-gebhardt-adh-veri-2026-10-16.json | 8839636d732faeab | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 16 (Design İçerik doldurur) |
| nicotra-gebhardt-at | nicotra-gebhardt-at-veri-2026-10-16.json | daa4f69da69f889e | 2026-11-30 (KTL-99); 2026-12-07 KTL-115: sha değişti, değerler aynı (yalnız 3 üründe fiyat listesi kodu notu) | yaz-ac.cjs · ac-plan 18afb8e8 · yazıldı 2026-12-07 | 0 / 0 · açılış 3 | yaz-ac.cjs oku: açılış 12/12 (2026-12-07) | EŞİT |
| nicotra-gebhardt-dd | nicotra-gebhardt-dd-veri-2026-10-16.json | 2090497691b11d6e | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632); 2026-12-07 KTL-115: sha değişti, değerler aynı (yalnız fiyat listesi kodu notları) | yaz-ac.cjs · ac-plan 18afb8e8 · yazıldı 2026-12-07 | 0 / 0 · açılış 1 | yaz-ac.cjs oku: açılış 12/12 (2026-12-07) | AÇIK: açılmamış model 1, boş alan 49 (Design İçerik doldurur) — 6106E7 açılmaz, olası çift: üretici sorusu (defter 2.5, KTL-118) |
| nicotra-gebhardt-rdh | nicotra-gebhardt-rdh-veri-2026-10-16.json | 98ad32ccec950304 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 6 (Design İçerik doldurur) |
| seat-atex-ptc-sensor | — | — | — | — | — | — | KAPALI KONU (26 Aralık 2026, KTL-364): Design veri dosyası yok; görsel ve değer olmadığı için aile ve tek model SEA-810105 bilerek taslak bırakıldı (23-24 Aralık model sayısı farkı kayıtları). DB: ikisi de taslak. Görsel ve değer gelirse açılır |
| seat-serisi | seat-serisi-veri-2026-10-16.json | 6196d07cc6760395 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz-ac.cjs · ac-plan 18afb8e8 · yazıldı 2026-12-07 | 0 / 0 · açılış 5 | yaz-ac.cjs oku: açılış 12/12 (2026-12-07) | AÇIK: açılmamış model 5, boş alan 42 (Design İçerik doldurur) — engelli açılış KTL-117 (SEAT EC 5) |
| storm-serisi | storm-serisi-veri-2026-10-16.json | 5576eff239e7c15d | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 5 / 1 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | AÇIK: fark 1, boş alan 13 (Design İçerik doldurur) — Design notu (KTL-114 §4) |
| vortice-ariett | ariett-veri-2026-10-16.json | 5a9ee19ca16a54e0 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-bravo-s | vortice-bravo-s-veri-2026-11-10.json | 2fd362fca6daee79 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-c-atex | c-atex-veri-2026-10-16.json | da032bc5ff687213 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-es | ca-es-veri-2026-10-16.json | 2c6a8d9163943c3c | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-in-line | ca-in-line-veri-2026-10-16.json | b895bd1345454880 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-in-line-quiet | ca-in-line-quiet-veri-2026-10-16.json | 2995e7344015f49c | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-in-line-quiet-es | ca-in-line-quiet-es-veri-2026-10-16.json | 50a97890718e24a9 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-md-e-rf | ca-md-e-rf-veri-2026-10-16.json | 9434cdff9a07e1db | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-md-e-w | ca-md-e-w-veri-2026-10-16.json | 5e3fff5d84133697 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-v0 | ca-v0-veri-2026-10-16.json | dad67b0ac9196b67 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-ca-we-d | ca-we-d-veri-2026-11-10.json | 79b1ea0b5446c174 | 2026-11-30 (KTL-99); 2026-12-07 (KTL-116 satır kıyası: 54 alan, 51 eşit); 2026-12-07 KTL-115: Design düzeltmesi sonrası motor 3/3 Design = kaynak (191875 s.74 "AC motors") | KTL-116 yaz-ac.cjs · ac-plan 96d590ec · yapı c684eee1 · yazıldı 2026-12-07; KTL-115 motor yaz.cjs · plan 13a6efac · yazıldı 2026-12-07 (OPS-634, yedek 20261207T102349Z) | 3 / 0 · açılış 6 (+ aile 1, kategori 2) | yaz-ac.cjs oku: 9/9; motor oku: 3/3 (2026-12-07) | EŞİT |
| vortice-deumido-range | deumido-ng-veri-2026-11-01.json | 3e7d876333ca75a8 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-e-atex | e-atex-veri-2026-10-16.json | 39cf26fcb82df6d1 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-h-ad-elektrikli | air-door-veri-2026-10-16.json | f025bf116a96d736 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 4 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-hava-perdesi | air-door-veri-2026-10-16.json | f025bf116a96d736 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-heatmaster-f400 | heatmaster-f400-veri-2026-10-16.json | f7a7f3b61e8dcbea | 2026-11-30 (KTL-99); 2026-12-07 i-12 dosyası: önceki 43027bd4 ile sayısal fark yalnız 15268 güç eğrisi (16 nokta; UnoPIM'de eğri alanı yok, `max_absorbed_power_w` 580 W düzeltilmiş eğriyle tutarlı); 2026-12-07 KTL-115: 21 ikiz × 7 alan Design = Torrette 2026 EN (194503) s.7, 146/147 eşit; 21 kardeş ad, sıcaklık ve 2 debi s.6 ile eşit | KTL-115 yaz-ac.cjs sürüm 2 · d9d9a661 · ac-plan a27f0b19 · kardes-plan 98009295 · yazıldı 2026-12-07 (OPS-635, yedek 20261207T103046Z) | kardeş 21 (ad 21, sıcaklık 21, debi 2) / 0 · açılış 21 (11 f400, 10 slimroof; kapalı, fiyatsız) · aile alanı +6 | yaz-ac.cjs oku: 44/44 (2026-12-07); KTL-122 açıklama oku 168/168 (OPS-637, yedek 20261207T121539Z); KTL-124 akım oku 74/74, aile özelliği 2/2 (OPS-638, yedek 20261207T121827Z) | AÇIK: 15315 debisi (Design 5.340 ≠ kaynak 7.870, yazılmadı; üretici sorusu defter 2.5). Kısa/uzun açıklama 42/42 Design seri kaydı `26bf110c` ile eşit; akım 42/42 (`voltage_v` sütunu) ve `voltage_v` 42/42 dolu; 36 Design akımı kural gereği yazılmadı (defter 3, ayrı karar). Geçerli kaynak 194503 (Şubat 2026). Dizindeki `heat-master-slimroof-cati-fanlari-yeni.pdf` eski baskı (metin tarihi 2024-11; Roof Fans 189882 2024-05 baskısı); ingestor PR 26 ile `arsiv/` altına alındı, dizin kaydı duruyor. KTL-126: 21 kardeşin `max_absorbed_power_w` değeri eski baskının W sütunundan (çekilen güç tepesi); 13 kod 194503 s.12–17 güç eğrisiyle %3 içinde, kalıyor. İki hızlı 7 kodda (15304–15310) yeni baskıda çekilen güç yok, silme yönü onaylı; 15303 (620 W, eğri tepesi 460 W) Design i-24 ile teyitli. 2026-12-08 yazıldı: 8 silme (15303 + 15304–15310), yedek 20261208T070152Z, geri okuma 8/8 (OPS-640/641) |
| vortice-hri-dh | hri-dh-veri-2026-10-16.json | d7c8e00b9ea84fd6 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-hri-flat | hri-flat-veri-2026-10-16.json | b49466552177bf09 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: açılmamış model 1, boş alan 6 (Design İçerik doldurur) — üretici sorusu (defter 2.5) |
| vortice-isi-geri-kazanim | vort-hr-veri-2026-10-16.json | d47095e999437bde | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 5 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-jet-a | jet-a-veri-2026-10-16.json | 651168cbd484a548 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-jet-a-f400 | jet-a-f400-veri-2026-10-16.json | c98973470dc30969 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-jet-r | jet-r-veri-2026-10-16.json | ae9c20fbbde85f7f | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-jet-r-f400 | jet-r-f400-veri-2026-10-16.json | ec52ddfb8eef664e | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-k-range | k-range-veri-2026-10-16.json | f512332be7dba884 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-lineo | lineo-veri-2026-10-16.json | c299ae7eeefc9a0b | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 3 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | AÇIK: boş alan 33 (Design İçerik doldurur) |
| vortice-lineo-es | lineo-es-veri-2026-10-16.json | 269b2da9d6d1b038 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 16 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-lineo-quiet | lineo-quiet-veri-2026-10-15.json | 4ebd76180704ab19 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 13 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-lineo-quiet-es | lineo-quiet-es-veri-2026-11-02.json | af467a75af83652a | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 12 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-mpc-ed | mpc-ed-veri-2026-10-16.json | e98395e8f0e2ee45 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-mpc-ed-f400 | mpc-ed-f400-veri-2026-10-16.json | 715f8037e86680e4 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-mpc-hp | mpc-hp-veri-2026-10-16.json | f5401a2d992b1a9e | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-notus | notus-veri-2026-10-16.json | 0b007665c6ff24c9 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 4 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-penta | penta-veri-2026-10-16.json | ec4729cbedf57b36 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-phantom | phantom-veri-2026-10-16.json | 955e1d5ecf5dbdee | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-platt | platt-veri-2026-10-16.json | 4919233880d4673d | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto | punto-veri-2026-10-16.json | 5d18065ceddeeb51 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-evo | punto-evo-veri-2026-10-16.json | b83c64a7c0f0d135 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-evo-es | punto-evo-es-veri-2026-10-16.json | 2fe1c596be6aeb6b | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-evo-flexo | punto-evo-flexo-veri-2026-10-16.json | bd488003745bcf9a | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-evo-gold | punto-evo-gold-veri-2026-10-16.json | 02153210a8c4f659 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-filo | punto-filo-veri-2026-10-16.json | 157247fe13d0d9a7 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-four | punto-four-veri-2026-10-16.json | 3d13b05adb4c930e | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-punto-ghost | punto-ghost-veri-2026-10-16.json | 2de194fde89700a8 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-qbk-he-comfort | qbk-he-comfort-veri-2026-10-16.json | 9096d5a25eafa7c1 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-qbk-he-sal | qbk-he-sal-veri-2026-10-16.json | 6f8acc05f1c5eeef | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-radon-range-circular | radon-veri-2026-11-01.json | 4580eb9c1051eb1a | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 9 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-radon-range-roof | radon-veri-2026-11-01.json | 4580eb9c1051eb1a | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 5 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-sanikit | sanikit-veri-2026-10-16.json | 62efafdeaa8031e9 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-slimroof-es | slimroof-es-veri-2026-10-16.json | 96e736186bcdd9bd | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 10 (Design İçerik doldurur) |
| vortice-torrette-rf-eu | torrette-rf-eu-veri-2026-10-16.json | 53db7f1b185fddba | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-torrette-tr-e | torrette-tr-e-veri-2026-10-16.json | 89c80c64073f47a2 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-torrette-tr-e-v | torrette-tr-e-v-veri-2026-10-16.json | 279d2cf84e340dea | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-torrette-tr-ed | torrette-tr-ed-veri-2026-10-16.json | ed62c3dd867f5d74 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 24 (Design İçerik doldurur) |
| vortice-torrette-tr-ed-v | torrette-tr-ed-v-veri-2026-10-16.json | 001e8f601cdcb9ae | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 24 (Design İçerik doldurur) |
| vortice-vario | vario-veri-2026-10-16.json | 515fc8bce16bffbe | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vario-i | vario-i-veri-2026-10-16.json | 35d50d20c2f710d8 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-commercial-in-line-circular | in-line-yuvarlak-veri-2026-10-16.json | b1d20d3ea3f6f634 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-commercial-in-line-rectangular | — | — | — | — | — | — | ÖLÇÜLMEDİ (Design veri dosyası yok) |
| vortice-vort-industrial-ventilation-roof | tiracamino-veri-2026-11-18.json | f25e28b429960f78 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı; 2026-12-07 karar (KTL-119) | — | 0 / 0 | — (yazım gerekmedi) | KARARLA KAPALI: 50 Hz (UnoPIM 120 W, 750 m³/h; Design'ın 50 Hz sütunu ve fiyat listesi s.29 ile aynı). Not: güç için basılı kanıt kaynak dizininde yok, dayanak Design'ın 50 Hz değeri; TC 10 M föyü bulunursa dizine eklenir |
| vortice-vort-mono | vort-mono-veri-2026-10-16.json | 8566d45f880fb4f6 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-nordik-hvls | nordik-hvls-veri-2026-10-16.json | 1c4a8468589c588d | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-press | vort-press-veri-2026-10-16.json | 9a3261f1aee82f21 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-qbk-sal-kc-evo | qbk-sal-kc-evo-veri-2026-10-16.json | afb162e27b6a544b | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-quadro | vort-quadro-veri-2026-10-16.json | 620db8c859fdccb3 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vort-quadro-evo | quadro-evo-veri-2026-10-15.json | f6163eb702b40e37 | 2026-11-30 (KTL-99), 2026-12-07 (OPS-632) | yaz.cjs c · plan b3d04d60 · yazıldı 2026-12-07 | 23 / 0 | oku c: 120/120 alan, aile 11/11 (2026-12-07) | EŞİT |
| vortice-vort-quadro-i | vort-quadro-i-veri-2026-10-16.json | 19a88f6a84057f76 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vortice-bravo-s | bravo-s-veri-2026-11-01.json | 9597ea197d42c96b | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-a-e | vorticel-a-e-veri-2026-10-16.json | aaf6c224f1b1ad5a | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-a-e-es | vorticel-a-e-es-veri-2026-10-16.json | a384aab994c8d1f3 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-e | vorticel-e-veri-2026-10-16.json | 7fce0ec77bce0d05 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: fark 1 — üretici sorusu (defter 2.5) |
| vortice-vorticel-ehp | vorticel-ehp-veri-2026-10-16.json | 45df51e8c669e65b | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-ehp-es | vorticel-ehp-es-veri-2026-10-16.json | 1662d9bd63c44224 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-elp | vorticel-elp-veri-2026-10-16.json | 484c8cd2f1414212 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-mhp | vorticel-mhp-veri-2026-10-16.json | 57c523d433034f9c | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-mp | vorticel-mp-veri-2026-10-16.json | 63754d0057f01082 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticel-mpc-e | vorticel-mpc-e-veri-2026-10-16.json | 58d3351f20a9a3a0 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticent-c-e | vorticent-c-e-veri-2026-10-16.json | 4083250e2092d077 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticent-cms | vorticent-cms-veri-2026-10-16.json | 6c85cb87e483bfbc | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 35 (Design İçerik doldurur) |
| vortice-vorticent-cms-atex | vorticent-cms-atex-veri-2026-11-01.json | 014c3d03d05afb0b | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 22 (Design İçerik doldurur) |
| vortice-vorticent-crc-a | vorticent-crc-a-veri-2026-10-16.json | 5efdeae5dae540a2 | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | EŞİT |
| vortice-vorticent-crc-r | vorticent-crc-r-veri-2026-10-16.json | 1828b53b0074c92c | 2026-11-30 (KTL-99); sha 2026-12-07 aynı | — | 0 / 0 | — (yazım gerekmedi) | AÇIK: boş alan 1 (Design İçerik doldurur) |
<!-- ESITLEME:BITIS -->

## 3 Sırada ve yapılabilecekler

<!-- DEFTER-KANBAN:sirada BASLA — Kanban'dan üretilir (defter:katalog-unopim-icerik etiketi), elle düzenleme; node scripts/hijyen/defter-uret.cjs --bolum kartlari katalog-unopim-icerik --yaz · Üretildi: 2026-11-10 -->
| Kart | İş | Durum | Sahip |
|---|---|---|---|
| (etiketli açık kart yok) | | | |
<!-- DEFTER-KANBAN:sirada BITIS -->

| Madde | Gerekçe | Öncelik | Kart |
|---|---|---|---|
| 115 kısmi aile×alanın kaynakla karşılaştırılması ve değer eksiğinin giderilmesi: SAHİBİ Design-İÇERİK (veri işleme ve eksiklik analizi Design'da; Recep Design'da teknik özellik kontrolünü yürütüyor). KATALOG yalnız Design değişince fark betiğini ve bu ölçümü yeniden koşar, sonucu bu deftere yazar | Kısmi boşluk, aynı ailenin diğer ürünlerinde dolu olduğu için en olası eksik; ama düzeltme UnoPIM'e doğrudan yazılmaz, Design verisinden gelir | Yüksek | Design-İÇERİK (KATALOG başlatmaz) |
| 156 ailede tamamen boş alanın sınıflanması (ailede uygulanmaz mı, tanım fazlası mı, kaynakta var mı): SAHİBİ Design-İÇERİK; KATALOG yalnız ölçümü yeniden koşar | Tanım fazlası alan, boş görünüp yanlış eksik sayısı üretir | Orta | Design-İÇERİK (KATALOG başlatmaz) |
| Design teknik değerleri değişince anlık görüntüleri tazele, fark betiğini ve bu ölçümü yeniden koş, defteri güncelle | Recep Design'da teknik özellikleri yeniden kontrol ettiriyor (9 Kasım) | Yüksek | — |
| Ölçümü kaynak değişikliği tetiğine bağla (UnoPIM damgası ya da Design anlık görüntü sha değişince açılışta ölç); Docker yerel olduğu için zamanlayıcı ayrı karardır | `olcum` komutu Docker kapalıyken 2 (ölçülemedi) verir; kör günlük koşu istenmiyor | Orta | ALTYAPI / OPS |
| İkinci gerilim akımı ve düşük hız akımı için alan açılıp açılmayacağı (örnek: `voltage_alt_v` ile eşli ikinci akım alanı, iki hızlı motorda düşük hız akımı ve gücü). Bugün akım `voltage_v` ile aynı gerilimin sütunundan tek değer, iki hızlıda yüksek hız yazılır (product-schema-standard "Akım"; OPS onayı 2026-12-07) | Heatmaster'da 36 Design değeri bu yüzden UnoPIM'e girmiyor: 230 V sütunu 20, 690 V sütunu 2, düşük hız 14 (KTL-124). Karar bütün ürünlerin alan modelini değiştirir; bugün ihtiyaç yok | Düşük | — (ayrı karar, OPS) |

## 4 Kararlar

| Tarih | Karar | Karar no / kayıt |
|---|---|---|
| 2026-11-08 | UnoPIM'e doğrudan değer yazılmaz; ürün verisi işi Design İçerik'in, KATALOG yalnız kaynak doğrulama ve ölçümü yapar | KTL-82 kart notu (Recep kararı, OPS iletti) |
| 2026-11-05 | KDV varsayılanı %20 UnoPIM'e yazıldı; satış fiyatı ve stok UnoPIM'e yazılmaz | KTL-82 kart notu; `pim-unopim.md` |
| 2026-11-09 | UnoPIM ürün içeriği yaşayan defterle izlenir; sahip KATALOG | OPS-258 çerçevesi, KTL-86 |
| 2026-11-09 | Ölçüm kör günlük koşmaz; tetik kaynak değişikliği (UnoPIM damgası, Design anlık görüntü sha); kaynak değişmediyse son sonuç geçerli | OPS iletti (Recep düzeltmesi), KTL-86 |
| 2026-11-10 | Eksiklik analizi ve değer düzeltmesi Design-İÇERİK'indir; KATALOG katalog/föy hazırlar, ölçümü ve fark betiğini Design değişince koşar | OPS iletti, 14 Ekim kuralı, KTL-88 |
| 2026-12-07 | Üreticiye soru şimdilik gönderilmez; sorular 2.5 tablosunda iletilmeye hazır tutulur | OPS-627 (sahip kararı, OPS iletti), KTL-114 |
| 2026-11-09 | Design tarafı sayısı güncel Design dosyasından alınır (adres dizini toplamı), eski anlık görüntüden değil | OPS iletti, KTL-86 |
