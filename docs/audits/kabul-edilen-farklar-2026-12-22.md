# Üçlü kontrol: kabul edilen farklar (22 Aralık 2026, KTL-192)

Liste kodda: `scripts/icerik-hatti/icerik-uclu-kabul.mjs` (34 kayıt). Cetvel: `docs/standards/pim-hatti-standard.md` §8. Bir kayıt yalnız İçerik, UnoPIM ve canlı değerinin üçü de kayıttakiyle aynıyken geçer; biri değişirse satır yeniden kırmızı olur. Hiçbir değer yazılmadı ve değiştirilmedi; liste yalnız "bu fark bilinen ve gerekçeli" der.

## 1. Storm (SEAT) — 28 değer

Kaynak: SEAT broşürü Kasım 2024 (`seat-brochure-2024-11.pdf`), P.23-P.31 sayfa görüntüsü olarak açıldı (22 Aralık 2026).

- Gövde sayfalarındaki "NOISE LEVELS" tablosu "Acoustic (dB)" başlığı altında Speed (T/min), Qv (m³/h), Sp (Pa), LwA, LpA* sütunlarını verir; tek dipnot "Lp at 3 meters". Sayfada "maksimum" ya da "çalışma noktası" yazmaz; Qv ve Sp ses ölçümünün yapıldığı hız satırının debi ve basıncıdır.
- Eğri sayfalarında (P.25, 27, 29, 31; raster görüntü) kırmızı 50 Hz eğrisi eksen etiketleriyle ölçeklenip okundu (yaklaşık ±1-2). Tablodaki 2870 satırının debi/basıncı eğrinin üstüne oturur ve eğrinin ORTASINDADIR, ucunda değildir:

| Gövde | Tablo (Qv / Sp) | Eğride o debide basınç | Eğrinin okunan en yüksek debisi | Eğrinin okunan en yüksek basıncı |
|---|---|---|---|---|
| Storm 10, 2870 | 157 / 308 | 313 Pa | ~213 m³/h | ~422 Pa |
| Storm 12, 2870 | 346 / 652 | 648 Pa | ~494 m³/h | ~782 Pa |
| Storm 14, 2870 | 780 / 1155 | 1163 Pa | ~1090 m³/h | ~1387 Pa |
| Storm 16, 2870 | 855 / 1970 | 1949 Pa | ~1988 m³/h | ~2044 Pa |
| Storm 10, 1450 | 80 / 79 | 77 Pa | ~107 m³/h | ~106 Pa |
| Storm 12, 1450 | 175 / 167 | 158 Pa | ~244 m³/h | ~193 Pa |

- İçerik'in q/p değerleri bu çalışma noktalarıdır. UnoPIM'in 200/600, 500/1200, 1000/2000, 1800/3000 değerleri P.23 "seri zarfı"dır (model değeri değil). Eğriden okunan rakamlar sayfada yazılı değildir; hiçbir yere yazılmaz.
- Storm 14 statik basınç 1700 Pa (UnoPIM ve canlı): "Storm 14" ya da "61143" geçen hiçbir SEAT sayfasında yok (P.23 zarfı 2000, P.28 tablosu 1155). Kaynağı bulunamadı; SEAT'e tek soru olarak deftere yazıldı (`docs/defter/katalog-unopim-icerik.md` §2.5).
- Kapsam dışı: SEA-61103110 `rpm_max` (kod sayfada yok, ayrı üretici sorusu).

## 2. HRI flat (VRT-11281) — 2 değer

Vortice MEV 188510 aynı katalogda iki tablo basar: s.64 teknik tablo debi 206 ve basınç 426; s.66 "MAX FLOW RATE" / "MAX PRESSURE Pa" 210 ve 475. İçerik s.64'ü, UnoPIM ve canlı s.66'yı taşır. Başlıktan hangi tablonun "en çok" değeri verdiği çıkmaz; üretici sorusu defterde (§2.5, VRT-10917 satırıyla birlikte HRI flat).

## 3. Vorticel E (VRT-41154) — 2 değer

Industrial Ventilation 163043 s.5: 41154 kodu iki satıra basılı (E 454 T: 3900 m³/h, 147 Pa; E 504 T: 4800 m³/h, 115 Pa). İçerik birinci, UnoPIM ve canlı ikinci satırı taşır; kodun hangi modele ait olduğu sayfadan çıkmaz. Üretici sorusu defterde (§2.5).

## 4. Tiracamino (VRT-15000) — 2 değer

İçerik 910 m³/h ve 255 Pa; UnoPIM ve canlı 750 m³/h ve 186 Pa. Hiçbir değer kaynak sayfada doğrulanamadı: İçerik'in kaynağı (Tiracamino ürün kataloğu ya da OPS-327 teknik veri föyü, 18 Kasım) kaynak dizininde yok; 750 yalnız AVenS 2026 fiyat listesi s.29'da (ticaret kaynağı). Belge kaynak dizinine girince kayıt yeniden ölçülür (defter §2.5).

## Listede OLMAYANLAR

AVE-248636106 (debi), VRT-11177, VRT-11903 (Notus basıncı), VRT-16257 (Radon basıncı): üretici sayfası İçerik değerini doğruladı, UnoPIM ve canlıyı düzelten paket hazır (`duzeltme4`); düzelene kadar kontrol bunlar için KIRMIZI verir, doğru olan budur.
