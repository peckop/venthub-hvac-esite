# Ölçüm defteri: ürün görseli ve eğri kaynağı

Sahibi: KATALOG · Son doğrulama: 2026-12-09 (KTL-137, KTL-136) · Bağlı defter: [pim-unopim.md](pim-unopim.md)

Bu defter iki soruyu cevaplar: (1) bir ürünün görseli hangi dosyadan geliyor, ne zaman hangi düzeltme yapıldı; (2) bir ürünün P-Q eğrisi hangi belgeden, hangi sayfadan geliyor ve UnoPIM'e girdi mi. Aynı ölçümü tekrarlamadan önce burası okunur; yeniden ölçme yalnız her bölümün "yeniden ölçme tetikleyicisi" oluşunca yapılır.

## 1. Eğri kaynağı

### 1.1 Kök neden (2026-12-09, KTL-137)

UnoPIM'deki eğriler ölçülmüş değildir. 8 Aralık 21:01 yedeğinde (damga 20261208T180137Z, 1307 ürün) `pq_curve` 140 üründe dolu, 1167 üründe boş; `thermal_efficiency_curve` 13, `discharge_velocity_curve` 8 üründe dolu. Bu 140 değer, vitrin verisindeki `c.pq` ile 140/140 aynıdır: ikisi de canlı veritabanından gelen 3 noktalı eğrilerdir. KTL-7 ölçümü (docs/audits/ktl7-pq-egri-olcumu-2026-10-08.md) bu 3 noktanın orta noktasının kitapçıktan okunmadığını, `Qmax/2` ve `%50` ya da `%75·Pmax` formülüyle kurulduğunu gösterdi (Haziran 2026 çıkarım hattı, "basitleştirilmiş 3 noktalı eğri").

Design İçerik ise aynı kitapçıkların grafiklerinden 16 noktalı eğri okumuştu: 64 İçerik veri dosyasında 769 ürün için (15 Ekim - 2 Kasım). Bu eğriler UnoPIM'e hiç taşınmadı; taşıyan betik yoktu. UnoPIM'de eğri kaynak etiketi alanı da yoktur (`pq_curve_kaynak` özniteliği yok), bu yüzden `unopim-donustur-kurallar.mjs` eğriyi etiketsiz diye pakete almaz.

"154 kaynaksız eğri" (KTL-129, KTL-136) bu yüzden şunu söyler: değer VAR, kaynak kaydı YOK ve değer ölçüm değil. 154 = pq 133 + ısı verim 13 + hız 8; UnoPIM'deki 148 eğrili ürünün 136'sı bu kümeden.

### 1.2 Sayılar

| Ölçüt | Sayı | Kaynak / tarih |
|---|---|---|
| Vitrin `c.pq` eğrisi | 718 (hepsi 3 nokta, 4'ü Punto 6 nokta) | katalog-2026-10-04.json |
| Bunlardan model kaynak kaydı olan | 585 | KTL-129 (model._kaynak 573, aile 6, lineo-dosyası 6) |
| Kaynaksız (YOK) | 154 (pq 133, ısı 13, hız 8) | KTL-129 `egri-kaynak-c.tsv` |
| İçerik 16 noktalı eğri | 769 ürün, 768 SKU, 64 dosya | İçerik veri dosyaları (Venthub New `_gecici/icerik-veri/`) |
| İçerik eğrisi olan ürünlerin UnoPIM'de bulunması | 768/768 (SKU = `VRT-` ya da `AVE-` + anahtar) | 8 Aralık yedeği |
| UnoPIM'de `pq_curve` | 140/1307 | 8 Aralık yedeği |

Kaynaksız 154'ün İçerik karşılığı: pq 133'ün 115'inde İçerik eğrisi var; olmayanlar ticari dikdörtgen in-line 5 (belge hiç yok, değerler OPS-485'te kaldırıldı), Radon 8 (İçerik'in Radon dosyasında eğri boş), VRT-15000, VRT-12219 pq, AVenS 3. Isı verim (13) ve hız (8) eğrisi İçerik'te yok; hava perdesi kataloğu açıkça "eğri yok" der.

### 1.3 Görsel örnekleme doğrulaması (2026-12-09, KTL-137 aşama 1)

64 aileden her birinde bir ürün seçildi, kaynak sayfa 250-700 dpi çizdirilip eksen çentiklerinden kalibre edildi, %25/50/75 debide İçerik noktalarıyla kıyaslandı; ölçüt Pmax'ın %5'i. Doğrulayıcı dört ayrı ajandı, hiçbir yere yazılmadı.

| Karar | Aile | Ürün |
|---|---|---|
| Eşleşti (çoğunlukla fark %1-3 Pmax) | 55 | 651 |
| Sapma | 3: Phantom 10927 (baş/orta kesim %12-31 Pmax düşük), Vorticel MP (debi ekseni sıfırdan başlamıyor, %9-18), Vorticel A-E ES 41226 (orta debilerde %14-23; grafik raster) | 33 |
| Ölçülemedi (ilk ölçüm) | 6: EHP, EHP-ES, ELP, MHP, CRC-A, CRC-R (kaynak 164034 sanıldı yok; PDF `C:/tmp/design-veri/uploads/vortice-pdf-2026-10-16/` altında bulundu, aşağıdaki 1.7'de ölçüldü) | 85 |

"Eşleşti" aile örneğidir, ürün başına tek tek ölçülmedi. Değerler doğru, ama en az 10 ailede İçerik'in `sku_kaynak` metnindeki sayfa numarası yanlıştı (Phantom s.77 yerine 87; C-ATEX s.23 yerine 107; Torrette TR-E s.39 yerine 123, TR-E-V s.49 yerine 133, TR-ED s.56 yerine 140, TR-ED-V s.66 yerine 150, RF-EU s.33 yerine 117; Vorticent C-E s.9 yerine 93; NIMAX/NIMUS'ta kesit dosyası ile basılı numara karışık). Düzeltme tablosu `scripts/icerik-hatti/egri-aktar-kurallar.mjs` `SAYFA_DUZELTME`.

Üç "tutarsızlık" notu (C-ATEX 30308, TRM 10 E 4P, Vorticel E 404 M) yanlış alarmdı: İçerik eğrinin ilk noktasını Q=0'daki tablo basıncıyla kıyaslamış, oysa eğri Q=0'a çizilmiyor.

### 1.4 Katalog içi çelişkiler (kitapçığın kendisi; üreticiye yazmak Recep kararı, sorulmadı)

- Quadro Evo 60/35: grafik max eğri 71 m³/h ve 375 Pa'a gidiyor, tablo (s.15) 60 m³/h ve 343 Pa diyor.
- CA-IL 160 Q min hız: grafik 150 m³/h ve 110 Pa'da bitiyor, tablo 160 m³/h ve 220 Pa.
- Ariett: grafik lejantı siyahı "min" yazıyor, tablo yüksek değerleri max'a veriyor.
- MPC-E: tablo max basınç 588 Pa, grafikte en yüksek yaklaşık 431 Pa.
- E-ATEX 40331-40333: tabloda ve eğri sayfasında kodlar ters; QBK 43163/43164 başlıkta başka modelin adı; Lineo 100 Q iki katalogda farklı en düşük hız.
- VRT-11313: aynı kod İçerik'in iki dosyasında farklı eğriyle (Ariett LL temel, 118 Pa'da başlıyor; Punto Evo Flexo MEX 100/4", 39 Pa'da başlıyor). İkisi `cift-kayit` durumunda bekliyor.

### 1.4b Üç sapmanın yeniden okunması (2026-12-09, KTL-137)

Sapma veren üç ailenin tamamı PDF'ten yeniden okundu (vektör yol verisi, ayrı x/y kalibrasyonu; raster grafikte ızgara kalibrasyonu ve piksel izleme). Veri: `scripts/icerik-hatti/duzeltmeler/egri-yeniden-okuma-2026-12-09-{mp,phantom,aees}.json`.

- Vorticel MP (16 ürün): 9 üründe İçerik'in sol kenarı gerçekten yanlıştı (debi ekseni sıfırdan başlamıyor; örn. MP 354 M eski 726, doğrusu 1300; MP 504 T eski 980, doğrusu 4099); 7 sıfır tabanlı üründe eski başlangıç doğruydu. Hiçbir eğri tablodaki azami basınca ulaşmıyor (tablo değeri kapalı damper basıncı olabilir, uydurulmadı). Güven B: 42224 ve 42334 (çizgi eksen üst kenarından giriyor, kesilmiş olabilir) ve 42304 (eğri 2199 m³/h'de bitiyor, tablo 2040 diyor: katalog içi çelişki).
- Phantom (6 ürün): 10914/10927 eğrisinin başlangıcı 255,7 Pa değil, 425,7 Pa'dı (İçerik kalın güç eğrisinin değerini almıştı); 200 ailesi (10925, 10927, 10914, 11291) en yüksek 205,8 m³/h ve 425,7 Pa, 350 ailesi (10926, 11293) 350 m³/h ve 572,7 Pa; hepsi tabloyla uyumlu, vektör, güven A.
- Vorticel A-E ES (11 ürün): 41226 ve 41227'ye İçerik'te BAŞKA ÜRÜNLERİN eğrisi yazılmıştı (41226'nın eski eğrisi 41228'in, 41227'ninki 41229'un); kendi eğrileri okundu. Grafiklerde "tek hız" yerine üç kademe var (siyah 10 V; yeşil ve mavinin voltajı lejanttan kesinleşmiyor, renk adıyla yazıldı). 41228'de tablo basıncı eğriden %8,7 yüksek (grafikte eğri 191,8 Pa'dan başlıyor, tablo 210), tablo esas. 4 grafik vektör (güven A), 7 raster (güven B). 41223 (A-E 400 M ES) İçerik'te yok.

### 1.5 Aktarım planı (kuru koşu, yazım yok)

`scripts/icerik-hatti/egri-aktar.mjs` (kurallar: `egri-aktar-kurallar.mjs`, test: `__tests__/egri-aktar.test.ts`) İçerik veri klasörünü ve UnoPIM yedeğinden çıkarılan SKU listesini okur, ürün başına bir plan satırı üretir; yazma modu yoktur. İlk koşu (9 Aralık, 769 ürün): 649 hazır, 118 bekliyor, 2 çift kayıt, 0 geçersiz; üç sapma ailesi yeniden okunup `--yeniden-okuma` ile verilince: **682 hazır, 85 bekliyor (hepsi kaynak 164034), 2 çift kayıt**. Okuma gürültüsü mekanik temizlenir (Pmax'ın %3'üne kadar negatif basınç sıfırlanır, q=-1 taşması sıfırlanır; nokta eklenmez): 16 satır bu kuralla kurtuldu. 31 üründe yeni eğrinin debi ucu eskisinden %5'ten fazla farklı (Quadro Evo 23: grafik uçları tablodan büyük; 1.4 ilk madde).

Yazım için ön koşullar (hiçbiri yapılmadı): UnoPIM'de `pq_curve_kaynak` özniteliği ve tam nokta dizisi için alan (ALTYAPI iş tanımı OPS'tan); canlı yazım Recep'in sözüyle OPS penceresinde. Eğriyi okuyanlar (kural: alan değişmeden önce taranır): `src/components/products/PqEgriNotu.tsx` (nokta sayısı + kaynak etiketi), `src/lib/hvac/ductFanSelection.ts` `parsePQCurve` (seçici; 16 nokta okur, 3 noktalı varsayım yok), `ProductDetailPageView.tsx`, `scripts/kademe2-load/planla.mjs` `pqKapisi` (3 noktalı formül desenini `turetilmis` dışında reddeder). Statik vitrin sayfasında eğri değişince sayfanın tazelenmesi için rendering-cache cetvelinde `technical_specs` değişimine tetik bulunamadı: yazımdan önce ayrıca ölçülecek.

Yeniden ölçme tetikleyicisi: İçerik veri dosyalarının yeni sürümü, UnoPIM'e eğri alanı eklenmesi, 164034 PDF'inin dizine girmesi.

### 1.6 154 kaynaksız eğrinin kaynak taraması (2026-12-09, KTL-136)

Kaynak dizininde (4469 sayfa, 7 Aralık) metin taramasıyla sınıflandı: A (nokta dizisi) 0, B (grafik sayfası var) 119, C (sayfa yok) 24, belirsiz 11. Metin dizini vektör grafiği göremez; bu yüzden C'den iki satır (VRT-10911, 12106 pq) İçerik'in s.47 grafiğinden okunmuş olarak çıktı. B için 130 satır görselden doğrulandı: 120 eşleşti, 2 eşleşmedi, 8 belirsiz. Kayıt paketi (120 satır: 86 `grafik`, 34 `turetilmis`, türetilmişte kaynak teknik tablo sayfası) hazırlandı, yazılmadı; İçerik eğrisi bulununca paketin kaynak sütunu İçerik'in sayfa metniyle yeniden yazılacak. Dosyalar: `C:/tmp/ktl136/`.

### 1.7 164034 dört aile, kod-eğri taraması, canlı fark ölçümü (2026-12-09, KTL-137 aşama 2)

**164034 doğrulaması.** ELP (4), MHP (15), EHP ES (4) ve CRC-A (18) ürünlerinin tamamı, EHP ve CRC-R örnekleriyle birlikte PDF vektör yoluyla bağımsız ölçüldü: en büyük sapma Pmax'ın %0,52'si, hiçbir üründe başka ürünün eğrisi yazılı değil, sayfa numaraları (6, 20, 25-27, 33-35, 13, 42) doğru. İki katalog içi not: MHP 454 M tablo debisi 6350, grafik ucu 6527 (%2,8); ELP ve EHP ES tablo basıncı grafiğin başlangıcından %2'ye kadar düşük. Ortak kör nokta: İçerik ve doğrulayıcı aynı vektör yolunu kullandı; bağımsız olan kalibrasyon kodu ve 8 panelde görsel okuma. Bu altı aile planda artık bekleyen sayılmıyor.

**Kod-eğri karışması taraması** (741 ürün, eğrinin azami debisi ile aynı ürünün tablo debisi): %10'dan fazla ayrılan 24 üründen (kademe düzeyinde fark çok hızlı ürünlerde beklenen olduğu için ürün düzeyinde, en yüksek hız karşılaştırıldı) 8'i kod-eğri karışması şüphesi taşıyor ve planda "bekliyor"; kalan 16 (quadro-evo 10: eğri tablo debisinin %19 ötesine uzanıyor, vort-quadro 2, vorticel-mp 42254/42354, vario-i 12413, in-line-yuvarlak 16153) kaynak sayfayla BAKILMADI, açık iş: lineo-es 17179 (17159'un eğrisi), vario-i 12416 (12413'ün), notus 11177 ve 11903 (eğri 48, tablo 42-62), vorticel-e 41154 ve 41459 (%-19 / %-16), vorticent-cms 30141 ve 30149 (14/5 modelinin eğrisi). Kaynak sayfayla çözülene kadar yazılmaz.

**Plan sayıları** (769 aday): hazır 759, bekliyor 8, çift kayıt 2 (VRT-11313). Hazırın 634'ü boş-doldur, 125'i üzerine-yaz (UnoPIM'de önceki eğri dolu).

**Canlıyla kesişim** (products tablosu, VRT- ile başlayan 184 SKU): hazır 759'dan 134'ü canlıda (114 üzerine-yaz, 20 boş-doldur), 625'i canlıda yok; bu 625 eğri işi değil yeni ürün aktarımının parçası. Canlıda olup planda olmayan 48 VRT SKU var.

**114 üzerine-yazma farkı** (canlı pq_curve ile İçerik eğrisi, ortak debi aralığında 41 noktada en büyük basınç farkı / İçerik Pmax'ı): 93 üründe fark %10'u aşıyor, medyan %32. Aşanlar: quadro-evo 23/23, qbk-sal-kc-evo 21/21, e-atex 14/14, vorticel-mp 8/8, in-line-yuvarlak 7/7, lineo 7/7, vorticel-a-e 4/4, vorticel-e 3/3, vort-hr 2/4, vort-mono 2/8, lineo-quiet 1/6, lineo-quiet-es 1/6. En uç: vorticel-mp 42344 %191, 42302 %126. Canlıdaki üç noktalı formül eğrisi grafikten çok farklı. Fan seçicide yanlış model önerisi ölçülmedi. Karar: Recep 9 Aralık "658-137 evet", 114 ürün doğrulanmış eğriyle değiştirilecek; yazımı OPS koşar. Paket: `scripts/icerik-hatti/teknik-duzelt.py` + düzeltme JSON'u, yazım sonrası denetim `scripts/icerik-hatti/egri-yazim-denetle.py` (salt okuma).

### 1.8 UnoPIM şeması: eğri kaynağı öznitelikleri (2026-12-09, KTL-138, yerel yığın)

Yerel UnoPIM'e (v3.1.3, 7/7 sağlıklı) iki öznitelik açıldı: `pq_curve_kaynak` (seçim: `kitapcik_tablo`, `kitapcik_grafik`, `turetilmis`) ve `pq_curve_kaynak_ref` (metin: dosya + sayfa). Eğri aktarımının hedefi olan 65 ailenin hepsinin `technical_specs` grubuna `pq_curve` (54 ailede yoktu), `pq_curve_kaynak` ve `pq_curve_kaynak_ref` eklendi. Doğrulama: 65/65 ailede üç öznitelik tam, önceki görüntüyle karşılaştırıldığında hedef dışı grup ya da öznitelik değişimi 0. `pq_curve_kaynak` bilerek zorunlu (`is_required`) yapılmadı: aynı ailelerdeki eğrisiz ürünler kayıt sırasında düşerdi; "boş olamaz" kuralı dönüştürücüde uygulanır (`unopim-donustur-kurallar.mjs`: geçerli etiket yoksa eğri teknik alana girmez, eksik raporuna düşer; çözümlenemeyen ya da debisi artmayan eğri HATA). Yedek: `C:/tmp/pim-unopim/yedek-2026-11-04/unopim-db-ktl138-pqkaynak-oncesi.dump` (4,5 MB). Betikler (depo dışı, yerel kurulum): `C:/tmp/pim-unopim/kurulum/09-pq-kaynak.cjs` (idempotent, `--uygula`), `10-pq-dogrula.cjs`. Canlı siteye bir şey yazılmadı. Sırada: UnoPIM'e 759 ürünün eğrisinin yazımı (kuru koşu önce).

## 2. Ürün görseli

Görsel kuralı: `docs/standards/product-image-standard.md` (saydamlık korunur), barındırma `barindirma-standard.md` §B7 (R2 `venthub-gorsel`, adres `medya.venthub.com.tr`).

| Tarih | Kart | Ne oldu | Durum |
|---|---|---|---|
| 21 Kasım | KTL-101 | R2'ye siyah-beyaz maske yüklenen 10 SKU (Phantom 6, Notus 2, Penta 1, Platt 1) üretici fotoğrafıyla düzeltildi (715x640, alfa farkı 0, yedek 10/10); 86 içerik/733 adres tarandı (maske/boş/yanlış ürün 0); opak zeminli 8 içerik (117 adres) saydam yazıldı; ısı geri kazanım kapağı AVE-30102 saydam WebP hazır | Bitti; önbellek temizliği OPS'ta |
| 22 Kasım | OPS-366 | Temiz görseller `urun/<sha16>.webp` olarak yüklendi | Kart OPS'ta |
| 22 Kasım | KTL-102 | Medya adresi olmayan opak görseller için 65 saydam WebP, 277 SKU eşlemesi (`C:/tmp/ktl102-out/teslim/`); R2'ye yüklenmedi | Teslim edildi |
| 24 Kasım | OPS-389 | Opak asılların `<seri>/<SKU>.webp` kopyası R2'ye alındı: kaynak canlı veritabanındaki beyaz zeminli asıllardı; R2'de 270 SKU beyaz zeminli kaldı (267'sinin temiz dosyası KTL-102'de, 3'ü sığınak ve iki Vortice) | Kusur ölçüldü |
| 25 Kasım | OPS-395 | 270 modelin 22 Kasım temiz dosyalarıyla geri konma planı ve bağımsız doğrulama; yazım betiği hazır, Recep'in yazım sözüyle koşulacak | Plan hazır |
| 26 Kasım | KTL-105 | AVE-248 plug fan serisinde (14 model) temiz görselde motor silinmişti; onarılan dosya (`2fa50db4`) UnoPIM'e yazıldı (570/570), R2'de sığınak 7/7 ve motor 15/15; eski `urun/f548…` (35) ve `urun/9e7d…` (76) adreslerine 9 dosyada başvuru kaldı | Bitti; başvurular Design'da |
| 26 Kasım | KTL-106 | Temiz görsellerde silinen yazı ve işaretler (photo non contractuelle 40 model, Ex ATEX 21, NIMAX/NIMUS 30) | Karar bekliyor, dokunulmadı |
| 9 Aralık | KTL-134 / OPS-654 | Medya galeri yollarında beyaz zeminli 120 görsel için saydam üretim istendi; OPS iptal etti: `urun/<hash>.webp` eski görseldir, sayfa kodu (`katalog.js` `gorselKur`/`ESKI_YENI`) bunları temiz `seri/SKU` görselleriyle değiştiriyor, bulgu ölçüm hatasıydı. Tasarım yerel yedeğinde 82 beyaz kopya ayrıca not edildi | İptal |

Ders (KTL-105): her temiz görsel için asıl-temiz karşılaştırması yapılır; asılda zemin olmayan ama temizde saydam kalan bölge (min kanal < 232, 5 px aşındırma) kırmızı boyanıp gözle bakılır. Saydamlık oranı ve küçük kare kontrolü ürün parçasının silindiğini yakalamadı.

Yeniden ölçme tetikleyicisi: yeni görsel yüklemesi, R2 anahtar şeması değişikliği, Design katalog dosyasının yeni sürümü.

## 3. Açık işler

- [KAPANDI 9 Aralık, bkz. 1.7] 164034 "Ventilazione Industriale novità" PDF'i yerelde bulundu ve 85 ürünün eğrisi doğrulandı; PDF'in ingestor kaynak dizinine eklenmesi (ayrı PR) açık. Eski not: 85 ürün buna bağlı (EHP 28, MHP 15, CRC-A 18, CRC-R 16, ELP 4, EHP ES 4). Design projesinde (Venthub New) PDF yok, yalnız 13 sayfa görüntüsü var (s3, s4, s5, s8, s9, s10, s18, s19, s22, s23, s24, s28, s29): hepsi tablo ve ölçü sayfası; eğri sayfaları (ELP s.6, EHP s.11, EHP ES s.20, MHP s.25-27, CRC-A s.33, CRC-R s.41) yok. Tablo uç noktalarıyla eğri şekli doğrulanamaz.
- Phantom, Vorticel MP ve A-E ES yeniden okuması: tamamlandı (1.4b), `egri-aktar.mjs` bunları plana alıyor.
- VRT-11313: aynı kod İçerik'te Ariett LL temel ve Punto Evo Flexo MEX 100/4" dosyalarında farklı eğriyle; hangi model olduğu kaynak sayfayla karşılaştırılacak.
- UnoPIM şema işi: `pq_curve_kaynak` + tam nokta dizisi alanı (OPS → ALTYAPI).
- 28 eğri (hız 8, ısı verim 13 + ticari dikdörtgen in-line 5 + VRT-15000 + VRT-12219 pq): kaynak belge yok, üretici föy isteği durdu (OPS-656 beklemede); bekliyor.
