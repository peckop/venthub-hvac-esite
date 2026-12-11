# KTL-141: ürün aktarımı kuru koşusu (10 Aralık 2026)

Cetvel: `docs/standards/pim-hatti-standard.md` §3 ve §3b. Kart: KTL-141 (OPS-180).

## Nasıl ölçüldü

- Kaynak: Design Venthub New veri dosyalarının 8 Aralık kopyası ve UnoPIM'den salt okunan 1307 ürün (10 Aralık).
- Hedef: yerel gölge veritabanı (taban 2026-12-09; M1 ve M2 dahil). Yazma kapısı canlıdakiyle aynıdır:
  `katalog_yukle` (`unopim_paketi`). Canlıya ve UnoPIM'e yazım yok.
- Canlıdaki katalog tabloları boş olduğu için `katalog_onizle` canlıda alt satırları "üst kayıt yok" diye
  reddederdi; sıralı yükleme gölgede yapıldı.
- Gölge sınırı: `auth.role()` gölgede boş döndüğü için gölge veritabanında yerine koyma fonksiyonu yazıldı. Yetki
  davranışı bu koşuda ölçülmedi.
- Güvenilmez sayılan 17 Vorticent CMS eğrisi (KTL-140) pakete eğri olarak girmedi.
- Betik: `node scripts/icerik-hatti/katalog-m2-golge.mjs --kaynak <design> --unopim <urunler.json> --cikti <klasör>`

## Sonuç

| Tablo | Gelen | Sözlük olduğu gibi: yüklenen / hata | Sözlük tamamlanınca: yüklenen / hata |
|---|---|---|---|
| katalog_ozellik (+grup, değer) | 78 | 78 / 0 | 83 / 0 |
| katalog_marka | 7 | 7 / 0 | 7 / 0 |
| katalog_kategori (+bağ) | 34 | 34 / 0 | 34 / 0 |
| katalog_ust_aile | 17 | 17 / 0 | 17 / 0 |
| katalog_aile | 104 | 104 / 0 | 104 / 0 |
| katalog_kategori_sss | 17 | 17 / 0 | 17 / 0 |
| katalog_model | 1164 | 394 / 770 | 1164 / 0 |
| katalog_model_gorsel | 1959 | 716 / 0 (1243'ü modeli reddedildiği için) | 1959 / 0 |
| katalog_model_kademe (eğri) | 742 | 0 / 0 (742'si modeli reddedildiği için) | 742 / 0 |
| uygulama alanı, bölüm, kalem, seri etiketi | 93 | 93 / 0 | 93 / 0 |
| uygulama_mahal (+parça) | 65 | 63 / 1 (+1 bağlı) | 63 / 1 (+1 bağlı) |

## Bulgular

1. **Sözlükte beş teknik anahtar yok:** `pq_curve`, `max_pressure_pa`, `noise_lpa_3m_casing_db`,
   `thermal_efficiency_curve`, `discharge_velocity_curve`. Sözlük dosyasına eklenmeli (Design). Betik
   `--sozluk-eksiksiz` bayrağıyla bunları ekleyerek koşar; bayraksız koşu açığı olduğu gibi gösterir.
2. **Adres çakışması:** sığınak mekân sayfası ile sığınak uygulama alanı aynı İngilizce adresi taşıyor
   (`/en/application/shelter-ventilation`). Türkçeleri farklı. Design düzeltmeli.
3. **Kategori bağı kurulamıyor:** `konut → dehumidifiers`. Hedef kendisi 1. kademe grup; veritabanı bağı yalnız
   bir alt kademeye kurar. Design ağacı ya da kural değişmeli.
4. **Model atlandı: 143.** Design kataloğunda yoklar: 142 sonradan açılan ürün (KTL-142, KTL-143) ve
   SEA-61102010. UnoPIM'de görünmeleri tek başına yetmiyor; seri bağı ve adres Design'dan geliyor.
5. **Paket yayın durumu yazamıyor.** `durum` panel kolonu olduğu için her satır `taslak` doğar. Cetvel §3b'deki
   "onayli → yayinda" eşlemesi paketle uygulanamaz; yayınlama panel adımı olur.
6. UnoPIM'de 1307 ürünün tamamı `status=false`.

## Pakette henüz olmayanlar

- Lineo'nun 3 hız kademesi (bugün model başına tek eğri yazılıyor; §3b).
- Üç hikâye görselinin medya adresi (`C:/tmp/ktl129/mekan/esleme.json`).
- `vitrin_ayari`, yazı ve yasal metin tabloları, fiyat, stok: paket yazmaz (§3).
