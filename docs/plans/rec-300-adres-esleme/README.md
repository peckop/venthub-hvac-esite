# Eski site → yeni site adres eşleştirme tablosu (URN-157, yeniden üretim URN-181)

Sahibi: URUN · İlk üretim: 2026-11-10 (URN-157) · Son üretim: 2026-12-11 (URN-181, canlıya geçiş planı OPS-180; kayıtlar URN-185) · Cetvel: `docs/standards/adres-semasi-standard.md` v0.4 (§1A, §3), `docs/standards/departman-defter-standard.md`

**Bu klasör yalnız bir TABLODUR.** Yönlendirmeyi yeni sitenin yönlendirme haritası (`apps/site/lib/yonlendirme`, ALTYAPI) bu tablodan üretir; eski siteye (canlı) hiçbir kural girmez. Recep kararı (10 Kasım): tablo tamamlanmadan yönlendirme yok.
Yeni site adresleri Vitrin-ERP prototipinin `adres.json`'undan gelir (yeni sitenin tek kaynağı prototiptir; canlı adres yalnız "eski adres nereye gider" sorusunda kullanılır). Eşleştirme `sku` ve canlı kimlikle yapılır, ad benzerliğiyle değil.

<!-- URET-SAYIM:readme BASLA — uret.mjs --yaz üretir, elle düzenleme; tutarlılık: uret.mjs --kontrol -->
**Son üretim (sayılar `sayim.json`'dan):** Girdi prototip `adres.json` sha256 `e225071f…90fd42`; CSV 1298 satır (308: 1298, 410: 0), değişmeyen 53, bekleyen 0, eşleşmeyen 2, `[gecici]` 13 (TR 6 + EN 7), site haritası kapsamı 107/107.
<!-- URET-SAYIM:readme BITIS -->

Sayılar yalnız yukarıdaki bloktan okunur; README'nin başka yerinde, defterde ya da PR gövdesinde sayı elle yazılmaz (URN-185). Üretici koşulduktan sonra `--kontrol` dosyaların bu koşumla aynı olduğunu doğrular.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `eski-yeni.csv` | Asıl tablo. Ayraç `;`, başlık `eski;yeni;kod;tur;kaynak;not`. `kod` 308 ya da 410 (410'da `yeni` boş). Model satırlarında eski adres `?sku=<SKU>` taşır, başka satırda `?` yoktur. |
| `degismeyen.txt` | Eski adresi yeni sitede aynı yolla yaşayan satırlar (yönlendirme yok, 200). |
| `eslesmeyen.txt` | Hedefi olmayan adresler ve nedeni. CSV'ye girmez. Şu an yalnız 2 dilsiz adres (rota dili ALTYAPI'da). |
| `yeni-site-adresleri.txt` | Hedef-200 denetimi için yeni sitenin yaşayan adres listesi: prototip `adres.json` + adres kuralının koruduğu rehber yazıları. |
| `sayim.json` | Son üretimin sayıları ve girdi sha256'sı; README ve defterdeki `URET-SAYIM` blokları bundan yazılır. |
| `canli-anlik.mjs` | Canlı DB anlık görüntüsü (10 Kasım, 10 Aralık tazelendi; yalnız SELECT): aktif ürün 441, aile 47, kategori 36, takma adlar. Yalnız slug ve SKU. |
| `canli-site-haritasi-2026-12-10.txt` | Canlı site haritası (107 adres, 10 Aralık; 10 Kasım'da 101). |
| `uret.mjs` | Üretici: `node docs/plans/rec-300-adres-esleme/uret.mjs --adres <adres.json> [--ek <eski adres listesi>] [--yaz \| --kontrol]` |

## Kapsam (eski evren)

| Grup | Eski adres | Eşleşen | Not |
|---|---|---|---|
| Canlı site haritası | 107 | 107 | TR adresleri; EN karşılıkları ayrıca |
| Kategori (DB) | 36 (aktif 29, pasif 7) | 36 | Dal adresi (`/category/<üst>/<alt>`) ve 12 takma ad, 17 tohum adı dahil |
| Aile (DB) | 47 | 47 | 40 takma ad ve 6 tohum adı dahil. Her ailenin aktif modeli var |
| Model (DB) | 441 aktif SKU | 441 | Canlıda model sayfası yok: model, aile sayfasında `?sku=`. Hedef prototip `model[sku]` |
| Ürün adı (takma/tohum) | 7 | 7 | `/products/<eski-urun-adi>` |
| Marka | 6 + flexiva + `frekans-konvertoru` | 8 | Son ikisi sitemap'te yok |
| Rehber / bilgi merkezi | canlıdaki yazılar + liste + eski konu adresleri | tümü | Bölüm adı canlıdaki gibi `/tr/bilgi-merkezi`. Canlı site haritasında yazı olarak duran 18 adres aynı adreste kalır (200) ve 18'i de prototip listesinde var. Canlıda yazı olmayan eski adresler (`isi-geri-kazanim`, `otopark-jet-fan`, `destek/konular/hrv`, `jet-fan`) listeye gider |
| Sabit sayfalar | destek, yasal, hesaplayıcı, iletişim, hakkımızda, sepet, ödeme, giriş | tümü | Destek alt sayfaları prototipte yasal sayfalara karşılık geliyor |

Her satır hem TR hem EN için üretilir (EN canlıda 200 verir, `EN_YAYIN` kapalı ve noindex).

## Geçici satırlar (`[gecici]`)

`not` sütunu `[gecici]` ile başlayan satırın hedefi prototipte henüz tam karşılık bulmamış, en yakın sayfa yazılmıştır. Karşılığı `adres.json`'a girince üretici yeniden koşulur. Kalan geçici satırlar üç grupta:

- Ürün seçici (`/tr/urun-secici`, `/en/urun-secici`) ürünler köküne gider; prototip seçici adresi vermedi.
- Hesaplayıcılar (`destek/hesaplayicilar` ve 4 alt adres, TR ve EN) tek `hesapla` sayfasına gider.
- EN eski konu adresi `/en/destek/konular/jet-fan` hesapla sayfasına gider.

Sepet (`/tr/sepet`), ödeme (`/tr/odeme`), ödeme sonucu (`/tr/odeme/sonuc`) ve hesap adresleri kesindir. Eski giriş ve kayıt (`/tr/auth/login`, `/tr/auth/register`) ile EN sepet ve ödeme yolları yeni sitede aynı yolla yaşar (200).

**Hava perdesi (10 Kasım, Design İçerik cevabı):** H AD modelleri (VRT-65155..65158) `vortice-h-ad-elektrikli` serisine, AD modelleri (VRT-65195..65198) `vortice-hava-perdesi` serisine bağlı. Prototip bunu düzeltti; üreticideki `SERI_ZORLA` artık etkisizdir, zarar vermediği için duruyor.

## Üretim geçmişi

- **11 Aralık (URN-181, geçerli):** girdi 11 Aralık 19:37 prototip `adres.json` (seri adresleri uzun Türkçe adlarla, Recep kararıyla kalıcı). Üretici üç yerde düzeldi. Birincisi: yalnız `tr`/`en` alanları yeni adres sayılır, seri kaydındaki `canliTr` eski adrestir. İkincisi: prototipte aynı yolla yaşayan eski adres 200 olur. Üçüncüsü: rehber adresi yalnız canlı site haritasında yazıysa korunur. Ödeme ve ödeme sonucu artık kendi adreslerine gider.
- **10 Aralık (URN-181, bayat):** girdi Design 9 Aralık `adres.json` (sha256 `bcdd5f66…dc6a13`). Kategori adları ve bölüm adı (`rehber` → `bilgi-merkezi`) değişti, 10 model aktifleşti, 410 kalmadı (jet fanlar sayfası). Bu turun girdisi Drive zip'iyle aynı varsayılmış, ölçülmemişti; 11 Aralık prototipi farklı çıktı ve tablo yeniden üretildi.
- **10 Kasım (URN-157):** ilk üretim, girdi `ff91f451…` (6 Kasım).

Bölünen aile kuralı: serilerden biri ötekini `yeniKimlik` olarak taşıyorsa asıl seriye (Lineo Quiet), bütün seriler aynı aile sayfasındaysa o aile sayfasına gider (endüstriyel aksiyel → Vorticel, OPS kabulü).

## Çoktan-bire birleşmeler (kasıtlı)

Farklı eski adres aynı yeni adrese gider. Teknik sorun değildir; anlam kararı bu tabloda yol haritasına göre verildi:

| Yeni hedef | Eski kaynaklar | Karar |
|---|---|---|
| `/tr/urunler` | fanlar, hava-şartlandırma (kök kategoriler), hedefsiz eski kategori adları, ürün seçici | Prototipte bu iki kök kategorinin tek karşılığı yok; ürünler kökü. Risk: arama motoru bunu alakasız hedef sayabilir. Alternatif gerekirse tek grup seçilir |
| `/tr/urunler/aksesuarlar` | aksesuarlar, elektrik aksesuarları (+ kontrol-sistemleri, kontrol-ve-suruculer takma adları) | Prototip iki kategoriyi tek grupta birleştirdi |
| `/tr/urunler/kanal-tipi-fanlar` | kanal tipi fanlar + iki pasif kategori (kanal içi, dikdörtgen kanal) | Pasif kategoriler dizinde değil |
| `/tr/urunler/frekans-konvertorleri` | frekans konvertörleri kategorisi + `brands/frekans-konvertoru` | Bugün de bu yönlendirme var |
| `/tr/bilgi-merkezi` | eski destek merkezi, konular kökü, canlıda yazı olmayan eski konu adresleri | Liste sayfası |
| `/tr/bilgi-merkezi/hava-perdesi` | eski `destek/konular/hava-perdesi` ve `air-curtain` | Aynı konunun iki eski adresi, yazının korunan adresine |
| `/tr/hesapla` | 5 hesaplayıcı adresi | Geçici, prototipte tek hesapla sayfası |
| `/tr/destek` | `destek/sss` ve prototip `yonlenSabit` (`nasil-teklif-alinir`) | SSS prototipte destek sayfasında (#sss) |

## Sınırlar (kapsam dışı ya da bekleyen)

- **GEO-SEO dondurulmuş dizin listesi (SEO-76, 10 Kasım):** eklendi (`--ek`). 10 Aralık'ta orijinal dosya bulunamadı; tabloya kattığı 13 eski adres önceki tablodan geri çıkarılarak verildi. Liste tazelenirse GEO-SEO'dan yeni dosya istenir. Orijinal liste 208 satır, 200 benzersiz yol (sha256 `561084da…aaca4c`, depo dışı; tık ve gösterim depoya girmedi). 2 dilsiz adres (`/` ve `/category/jet-fans`) `eslesmeyen.txt`'de: rota dili kuralı ALTYAPI'nın, önce dilli adrese gider.
- **Dilsiz adresler** (`/category/...`, `/products/...`): önce rota dili kuralıyla (ALTYAPI) dilli adrese gider; tablo dilli adresleri kapsar.
- **Güncel ürün adı adresleri** (`/products/<urun-slug>` 441 adet, takma ad olmayanlar): kodda tanınıyor ama sitemap'te ve takma adlarda yok; dizin listesinde çıkarsa eklenir.
- **Eski SKU biçimi** (`?sku=10911` gibi, prototip `cevir` tablosu): bu adreslerin eski sitede yayında olduğuna dair kanıt yok; GEO-SEO listesinde çıkarsa `eski-sku` olarak girer.
- **Oturum alt sayfaları** (`/account/*`, `/auth/*` diğerleri): noindex, tablo dışı.
- **Girdi tazeliği:** girdi sha256'sı `sayim.json`'da. Prototip `adres.json` değişince sırayla şu komutlar koşulur: `node docs/plans/rec-300-adres-esleme/uret.mjs --adres <adres.json> --ek <dizin listesi> --yaz`, `node scripts/ci/yonlendirme-kapisi.cjs`, ardından ALTYAPI yönlendirme haritasını yeniden üretir (harita testi tablonun sha256'sını kilitler). Üretilmiş tablo 400 satırı aşıyorsa PR'dan önce `urun-dogrulayici` sayıları dosyalara karşı ölçer (URUN-kurallar).
