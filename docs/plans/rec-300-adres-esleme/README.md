# Eski site → yeni site adres eşleştirme tablosu (URN-157, yeniden üretim URN-181)

Sahibi: URUN · İlk üretim: 2026-11-10 (URN-157) · Yeniden üretim: 2026-12-10 (URN-181, canlıya geçiş planı OPS-180) · Cetvel: `docs/standards/adres-semasi-standard.md` v0.3 (§1A, §3), `docs/standards/departman-defter-standard.md`

**Bu klasör yalnız bir TABLODUR.** Yönlendirme kodu yazılmaz, canlıya hiçbir kural girmez. Recep kararı (10 Kasım): tablo tamamlanmadan yönlendirme yok.
Yeni site adresleri Design `adres.json`'dan gelir (kural Design'ındır); eşleştirme `sku` ve canlı kimlikle yapılır, ad benzerliğiyle değil.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `eski-yeni.csv` | Asıl tablo. Ayraç `;`, başlık `eski;yeni;kod;tur;kaynak;not`. `kod` 308 ya da 410 (410'da `yeni` boş). Model satırlarında eski adres `?sku=<SKU>` taşır, başka satırda `?` yoktur. |
| `degismeyen.txt` | Eski adresi yeni sitede aynı yolla yaşayan satırlar (yönlendirme yok, 200). |
| `eslesmeyen.txt` | Hedefi olmayan adresler ve nedeni. CSV'ye girmez. 10 Aralık: yalnız 2 dilsiz adres (rota dili ALTYAPI'da). |
| `yeni-site-adresleri.txt` | Hedef-200 denetimi için yeni sitenin yaşayan adres listesi: Design `adres.json` + adres kuralının koruduğu rehber yazıları. |
| `canli-anlik.mjs` | Canlı DB anlık görüntüsü (10 Kasım, 10 Aralık tazelendi; yalnız SELECT): aktif ürün 441, aile 47, kategori 36, takma adlar. Yalnız slug ve SKU. |
| `canli-site-haritasi-2026-12-10.txt` | Canlı site haritası (107 adres, 10 Aralık; 10 Kasım'da 101). |
| `uret.mjs` | Üretici: `node docs/plans/rec-300-adres-esleme/uret.mjs --adres <Design adres.json> [--ek <eski adres listesi>] [--yaz]` |

## Kapsam (eski evren)

| Grup | Eski adres | Eşleşen | Not |
|---|---|---|---|
| Canlı site haritası | 107 | 107 | TR adresleri; EN karşılıkları ayrıca |
| Kategori (DB) | 36 (aktif 29, pasif 7) | 36 | Dal adresi (`/category/<üst>/<alt>`) ve 12 takma ad, 17 tohum adı dahil |
| Aile (DB) | 47 | 47 | 40 takma ad ve 6 tohum adı dahil. 10 Aralık: her ailenin aktif modeli var |
| Model (DB) | 441 aktif SKU | 441 | Canlıda model sayfası yok: model, aile sayfasında `?sku=`. Hedef Design `model[sku]` |
| Ürün adı (takma/tohum) | 7 | 7 | `/products/<eski-urun-adi>` |
| Marka | 6 + flexiva + `frekans-konvertoru` | 8 | Son ikisi sitemap'te yok |
| Rehber / bilgi merkezi | 20 yazı + liste + 4 eski konu adresi | tümü | Design bölümü canlı adı aldı (`/tr/bilgi-merkezi`); adres kuralı yazının canlı adresini korur, 20 yazı aynı adreste (200). 5'i Design rehber listesinde, 15'i geçici (BLOG taşır) |
| Sabit sayfalar | destek, yasal, hesaplayıcı, iletişim, hakkımızda | tümü | Destek alt sayfaları Design'da yasal sayfalara karşılık geliyor |

Her satır hem TR hem EN için üretilir (EN canlıda 200 verir, `EN_YAYIN` kapalı ve noindex).

## Geçici ve bekleyen satırlar

**11 Aralık yeniden üretimi (URN-181, geçerli):** girdi prototip `adres.json` sha256 `e225071f…90fd42` (11 Aralık 19:37; seri adresleri uzun Türkçe adlarla, Recep kararıyla kalıcı). CSV 1298 satır (hepsi 308, 410 yok), değişmeyen 53, bekleyen 0, eşleşmeyen 2 (dilsiz), `[gecici]` 13 (TR 6 + EN 7: ürün seçici, hesaplayıcılar, eski konu adresleri). Bu dosyada Design giriş/kayıt (`/tr/auth/*`), ödeme (`/tr/odeme`) ve ödeme sonucu (`/tr/odeme/sonuc`) adreslerini verdi; eski giriş/kayıt ve EN sepet/ödeme yolları yeni sitede aynı yolla yaşıyor (200). Rehber adresi yalnız canlı site haritasında yazı olarak duruyorsa aynı adreste kalır; `/tr/bilgi-merkezi/isi-geri-kazanim` ve `otopark-jet-fan` canlıda yazı değil (canlıda listeye yönleniyor), bu yüzden liste sayfasına 308 olur; eski konu adresleri (`destek/konular/hrv`, `jet-fan`) de listeye gider. Üretici iki yerde düzeldi: yalnız `tr`/`en` alanları yeni adres sayılır (seri kaydındaki `canliTr` eski adrestir), Design'da aynı yolla yaşayan eski adres 200 olur.

10 Aralık sayımı (URN-181, bayat): CSV 1271 satır (308: 1271, 410: 0), değişmeyen 80, bekleyen 0, eşleşmeyen 2 (dilsiz). `[gecici]` CSV'de 21 satır (TR 12 + EN 9), `degismeyen.txt`'te 15 rehber yazısı (yalnız TR).

- `[gecici]` ile başlayan `not` satırları: hedef Design'da henüz tam karşılık bulmamış, en yakın sayfa yazıldı. Karşılığı gelince hedef güncellenir. Şu an:
  - 15 rehber yazısı aynı adreste kalır (adres kuralı `kural.rehber` canlı adresi korur) ama Design rehber listesinde yok; BLOG taşır. Taşınmayan yazı olursa hedefi liste olur. 4 eski konu adresi bu yazılara gider.
  - Ürün seçici kökte (Design seçici adres vermedi), 5 hesaplayıcı adresi tek `hesapla` sayfasında.
  - Ödeme (`/checkout`) sepete, ödeme sonucu (`/payment-success`) hesaba gider: Design ödeme ekranlarını çizdi (`templates/odeme`) ama `adres.json`'da adresleri yok.
- Sepet (`/cart` → `/tr/sepet`) ve giriş/kayıt (`/auth/*` → `/tr/hesap`) artık kesin: Design girişsiz hesap adresini tek giriş sayfasına götürür (kayıt aynı sayfada). Hepsi noindex.

**Hava perdesi (10 Kasım, Design İçerik cevabı):** H AD modelleri (VRT-65155..65158) `vortice-h-ad-elektrikli` serisine, AD modelleri (VRT-65195..65198) `vortice-hava-perdesi` serisine bağlı. 10 Aralık `adres.json`'da Design bunu düzeltti (H AD modelleri `vortice-h-ad-elektrikli` altında); üreticideki `SERI_ZORLA` artık etkisizdir, zarar vermediği için duruyor.

## 10 Aralık yeniden üretimi (URN-181): ne değişti

Girdi: Design `adres.json` sha256 `bcdd5f66ec0d7a5dc63f2ab115a6c8eda3bc53e6892de4ab3047a9517ddc6a13` (önizleme kopyası `C:/tmp/ops653/site/vitrin/assets/veri/adres.json`, dosya tarihi 9 Aralık), canlı DB ve site haritası 10 Aralık. GEO-SEO dizin listesinin orijinal dosyası bulunamadı; o listenin tabloya kattığı 11 eski adres ve 2 dilsiz adres önceki tablodan geri çıkarılıp `--ek` olarak verildi (tık ve gösterim yine depoda yok).

- 38 satırın hedefi değişti: Design kategori adlarını değiştirdi (`banyo-fanlari`, `aksesuarlar`, `ex-proof-fanlar`, `sulu-bataryali-kanal-isiticilari`, `merkezi-isi-geri-kazanim-cihazlari`, `tek-oda-isi-geri-kazanim-cihazlari`), bölüm adı `rehber` yerine `bilgi-merkezi` oldu, endüstriyel aksiyel aile tür sayfası yerine Vorticel aile sayfasına gidiyor.
- 29 yeni satır: canlıda aktifleşen 10 model (Vort Commercial yuvarlak 7, endüstriyel aksiyel 3), sepet, ödeme, giriş ve kayıt adresleri.
- 410 kalmadı: Design 17 Kasım'da jet fanlar sayfasını (`/tr/urunler/jet-fanlar`) açtı, eski jet fan kategori adresleri oraya gider; Vort Commercial yuvarlak ailenin aktif modelleri var.
- Bölünen aile kuralı genelleşti: serilerden biri ötekini `yeniKimlik` olarak taşıyorsa asıl seriye (Lineo Quiet → `vortice-lineo-quiet`), bütün seriler aynı aile sayfasındaysa o aile sayfasına (endüstriyel aksiyel → Vorticel).

## Çoktan-bire birleşmeler (10 hedef, kasıtlı; 10 Aralık)

Farklı eski adres aynı yeni adrese gider. Teknik sorun değildir; anlam kararı bu tabloda yol haritasına göre verildi:

| Yeni hedef | Eski kaynaklar | Karar |
|---|---|---|
| `/tr/urunler` | fanlar, hava-şartlandırma (kök kategoriler), hedefsiz eski kategori adları, ürün seçici | Design'da bu iki kök kategorinin tek karşılığı yok (konut ve ticari fanlar, ısıtıcılar ve nem alma ayrı gruplarda); ürünler kökü. Risk: arama motoru bunu alakasız hedef sayabilir. Alternatif gerekirse tek grup seçilir |
| `/tr/urunler/aksesuarlar` | aksesuarlar, elektrik aksesuarları (+ kontrol-sistemleri, kontrol-ve-suruculer takma adları) | Design iki kategoriyi tek grupta birleştirdi (10 Aralık adı `aksesuarlar`) |
| `/tr/urunler/kanal-tipi-fanlar` | kanal tipi fanlar + iki pasif kategori (kanal içi, dikdörtgen kanal) | Pasif kategoriler dizinde değil |
| `/tr/urunler/frekans-konvertorleri` | frekans konvertörleri kategorisi + `brands/frekans-konvertoru` | Bugün de bu yönlendirme var |
| `/tr/hesap` | hesap, giriş, kayıt, ödeme sonucu | Giriş ve kayıt Design'da hesap adresinden açılır; ödeme sonucu geçici |
| `/tr/sepet` | sepet, ödeme | Ödeme geçici (Design adres vermedi) |
| `/tr/bilgi-merkezi` | eski destek merkezi ve konular kökü | Liste sayfası |
| `/tr/bilgi-merkezi/hava-perdesi` | eski `destek/konular/hava-perdesi` ve `air-curtain` | Aynı konunun iki eski adresi, yazının korunan adresine |
| `/tr/hesapla` | 5 hesaplayıcı adresi | Geçici, Design tek hesapla sayfası |
| `/tr/destek` | `destek/sss` ve Design `yonlenSabit` (`nasil-teklif-alinir`) | SSS Design'da destek sayfasında (#sss) |

Endüstriyel aksiyel aile artık `/tr/urunler/aksiyel-fanlar` yerine Vorticel aile sayfasına (`/tr/urunler/vortice-vorticel-serisi`) gider: üç Design serisi o aile sayfasında toplanıyor.

## Sınırlar (bu turda kapsam dışı ya da bekleyen)

- **GEO-SEO dondurulmuş dizin listesi (SEO-76, 10 Kasım):** eklendi (`--ek`). 10 Aralık'ta orijinal dosya bulunamadı; tabloya kattığı 13 eski adres önceki tablodan geri çıkarılarak verildi. Liste tazelenirse GEO-SEO'dan yeni dosya istenir. 208 satır, 200 benzersiz yol (sha256 `561084da…aaca4c`, depo dışı; tık ve gösterim depoya girmedi, yalnız adres sütunu kullanıldı). 198 yol tabloda eşleşti (11 yeni satır, `kaynak=dizin-listesi`: dal adresleri ve takma slug'lı kategori adresleri; ötekiler zaten vardı), 2 dilsiz adres (`/` ve `/category/jet-fans`) `eslesmeyen.txt`'de: rota dili kuralı ALTYAPI'nın, önce dilli adrese gider. `?brand=` ve `?dept=` parametreli iki adres taban yola indirildi. Listede `?sku=` adresi yok (Search Console'da ve site haritasında olmadığı ölçüldü).
- **Dilsiz adresler** (`/category/...`, `/products/...`): önce rota dili kuralıyla (ALTYAPI) dilli adrese gider; tablo dilli adresleri kapsar.
- **Güncel ürün adı adresleri** (`/products/<urun-slug>` 441 adet, takma ad olmayanlar): kodda tanınıyor ama sitemap'te ve takma adlarda yok; dizin listesinde çıkarsa eklenir (DB'den slug listesi alınabilir).
- **Eski SKU biçimi** (`?sku=10911` gibi, Design `cevir` tablosu 1060 giriş, 327'sinin hedefi canlıda aktif): bu adreslerin eski sitede yayında olduğuna dair kanıt yok; GEO-SEO listesinde çıkarsa `eski-sku` olarak girer.
- **Oturum alt sayfaları** (`/account/*`, `/auth/*` diğerleri): noindex, tablo dışı.
- **Design verisi tazeliği:** 10 Aralık girdisi `adres.json` sha256 `bcdd5f66…dc6a13` (önizleme kopyası `C:/tmp/ops653/site`, dosya tarihi 9 Aralık; Venthub New artık claude.ai yapıtı, Drive `VentHub-Tasima/design` zip'i ile aynı kaynak varsayıldı, zip ayrıca ölçülmedi). Önceki girdi `ff91f451…`(6 Kasım). Design değişince üretici yeniden koşulur:
  `node docs/plans/rec-300-adres-esleme/uret.mjs --adres <adres.json> --ek <dizin listesi> --yaz` ardından `node scripts/ci/yonlendirme-kapisi.cjs`.
