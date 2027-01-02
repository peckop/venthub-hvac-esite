# Red Team Mimari Denetim Raporu: KTL-306 · Ürün verisi tek adım güncelleme planı

> **Plan:** [ktl306-urun-verisi-tek-adim-guncelleme-plani-2026-12-24.md](ktl306-urun-verisi-tek-adim-guncelleme-plani-2026-12-24.md) · **Tarih:** 2026-12-24
> **Ölçüm zemini:** çalışma ağacı 3484b9f97 · genel yazıcı PR 3691, commit `88ae603ab` (AÇIK, birleşmemiş) · canlı veritabanı yalnız `select` · prototip kopyası `C:/tmp/prototip-icerik-2026-12-24/assets`
> **Hüküm: KOŞULLU.** D5 hemen başlayabilir. D1-D4 kartları K1, K2, K3 ve Y1-Y4 plana işlenmeden açılmamalı.

## 0. Dört soru tablosu (kapsam denetimi)

Vaka kümesi: planın §3 tablosundaki kapsam içi **10 hedef satırı** (11. satır "kapsam dışı").
Genel yazıcının bugün yazabildiği: 3 tam (teknik boş, teknik dolu, `olcu_cizimi`) + 1 kısmi (`seri_kaydi` var; `aciklama_*` ve `kisa_ad_*` yok).

| Adım | S1 gerekli mi (sayı) | S2 zaten var mı | S3 kaç yol test ediliyor | S4 neyi bozabilir (canlı ÖNCE/SONRA) | Hüküm |
|---|---|---|---|---|---|
| **D1** yazıcıya kademe, satır ekleme, `$tam`, son denetim | 10 satırdan tam kapsanan 3 → 4 (yalnız kademe eklenir). 5 satır ve `aciklama_*`/`kisa_ad_*` D1'den sonra da **yazılamaz** (Y1) | `$tam` **var**: `hucre: "olcu_cizimi"` bütün kolonu yazar, testi de var. Kademe, ekleme, son denetim yok | Planda 0 kol sayılmış → ⚠SINANMIYOR (yazıcının 12 kolu yalnız bugünkü iki tabloyu sınar) | Bugün `rpcDenetle` satır eklemeyi reddeder. ÖNCE: 1353 kademe satırı, hepsi `yayinda`. SONRA: ekleme yalnız paket açıkça isterse; öteki tablolarda ret sürmeli (regresyon kolu) | **DARALT + GENİŞLET** (`$tam` çıkar, eksik tablo/kolonlar girer) |
| **D2** adaptörler | 10 satırın 5 kümesi. `kisa_aciklama_*` (UnoPIM), `olcu_cizimi`, `katalog_ozellik`, `icerik_yazi` için adaptör yok | **Kısmen var**: `ktl277/278/296/297/300-*-manifest-uret.mjs`, `ops882-egri-manifest-uret.mjs`; okuma ve karşılaştırma `ktl280-yazim-sonrasi-kontrol.mjs` | 0 → ⚠SINANMIYOR | Kaynak seçimi yanlışsa canlıya yanlış değer (K1, K2). ÖNCE: bilerek boşaltılmış 137 teknik hücre boş. SONRA: 137'si de boş kalmalı | **DARALT** (önce tek adaptör: teknik; K1 çözülmeden başlamaz) |
| **D3** fark üretici + istisnalar + elle ekleme ölçümü | 10 satırın tamamı için liste üretir; yazılabilir paket yalnız yazıcının desteklediği satırda çıkar | **Büyük ölçüde var**: `ktl280-yazim-sonrasi-kontrol.mjs` (A, dolu-farklı, gerekçeli ayrımı), `icerik-uclu-kontrol.mjs` (üç kaynak + bozma), `icerik-uclu-kabul.mjs` (istisna listesi). Elle ekleme ölçümü bu raporda yapıldı (O3) | 1 kabul ölçütü, ama bugünkü hâliyle geçemez (Y3) | Salt okur. Zararı ürettiği A paketi üzerinden (K2) | **DARALT** (mevcut iki aracın birleştirilmesi; yeni istisna biçimi değil) |
| **D4** `veri-guncelle.mjs` sarmalayıcı | **0 vaka**: 10 satırın hiçbirini kurtarmaz, iki komutu bire indirir | Var: aynı iki program elle sırayla koşar | 0 → ⚠SINANMIYOR | Yazım adımında yeniden üretim, onaylı özeti bozar (O1). ÖNCE: onay diskteki dosyaya bağlı. SONRA: aynı kalmalı | **ÇIKAR** |
| **D5** akıbet tablosu | 58 yazıcının 58'i. Glob dışında kalan **10 yazan betik** daha var (O4) | yok (envanter satırı var, yazım tarihi ve akıbet yok) | ölçüm işi, kapı gerekmez | dokunmuyor | **KALSIN**, evren 68'e çıkar |
| **D6…** kaldırma dalgaları | Veri güncelleme akışına 0 vaka; bakım yükünü azaltır. 30 gün kuralıyla son yazımların (22-24 Aralık) programları **21-23 Ocak 2027'den önce** kaldırılamaz | git geçmişi zaten geri alma sağlar | `INV-ARAC` tazelik kolu fiilen ölçmüyor (Y4) → ⚠SINANMIYOR | `ktl280` 5 manifesti ve 2-3 hariç dosyasını okur; `scripts/icerik-hatti` 2 betikte `yedek-denetim-kurallari.mjs` içe aktarır. SONRA: ikisi de çalışmalı | **AYRI KAYIT** (KTL-306'dan ayrılır; kart numarası henüz yok, KATALOG açar) |
| `istisnalar.json` (§6) | 7 kayıt; ölçülen bilerek-boş küme en az 137 teknik hücre + 177 içerik öğesi (K2) | **var**: `icerik-uclu-kabul.mjs`, `ops879/880/881/882-*-haric.json`, `ktl266 HARIC` | 0 → ⚠SINANMIYOR | Planlanan yola konursa paket testini kırar (Y2) | **YENİDEN YAZMA** → mevcut kabul listesini genişlet |

> **Kural 13** — adım `supabase/migrations/*.sql` içeriyorsa master'a merge **prod DB'ye otomatik uygular**; PR yalnız kullanıcının açık onayıyla merge edilir, şerit kendi merge etmez.
> **Kural 14** — testi/kapıyı sonraki işe bırakmak adımı tamamlamaz; hata yolları (ağ yok, veri boş, yetki yok) aynı adımın kapsamındadır.
> (Yukarıdaki her S4 hücresi için geçerlidir. Plan migration içermiyor; §3 hedeflerinin RPC yazma hakkı mevcut migration'larda aranıp yalnız kısmen doğrulandı, bkz. §2.4 sınırlar.)

## 1. Giriş ve metodoloji

**Planın iddiası (çürütülen birim):** Prototip ve UnoPIM'den okuyan tek bir fark üreticisi, boş hücreler için otomatik paket çıkarır; bu paketler toplu onayla yazılabilir. Dayandığı varsayım: "canlı hücre boş ve kaynakta değer var" güvenli bir yazma ölçütüdür ve genel yazıcı küçük bir ekle §3'ün tamamını yazabilir. İkisi de yanlışsa akış, daha önce elle elenmiş yanlış değerleri toplu onayla yayına alır.

İncelenenler: plan; genel yazıcının kural, program, test ve paket dosyaları (PR 3691); `katalog_yukle` / `katalog_isle` / `katalog_tablo_kurali` gövdesi; `pim-hatti-standard.md`, `catalog-ingestion-standard.md` §6.9, `arac-envanteri-standard.md`; `ktl280`, `icerik-uclu-*`, hariç dosyaları, canlı yazım kancası; canlı `katalog_*` ve `admin_audit_log` sayımları.
Beş VentHub başlığından RSC, Edge middleware ve webhook bu plana dokunmuyor. Kiracı başlığı temiz: yazıcı tek onaylı kiracıya kilitli, okuma ve RPC kiracı süzgeçli.
Bu denetim planı yazan bağlamdan ayrı koştu; ayrıca ikinci bir alt ajan açılmadı.

## 2. Detaylı teknik analiz ve çürütmeler

### 2.1 Kritik

#### K1. Plan, ürün verisinin yöneten cetvelini anmıyor ve onun yasakladığı dosyayı değer kaynağı yapıyor
* **Bulgu:** Plan başlığındaki "yöneten cetvel" satırında `pim-hatti-standard.md` yok. O cetvelin §8'i "Değer kaynağı yalnız İçerik klasörüdür" der ve `katalog-2026-10-04.json` dosyasını adıyla **değer kaynağı olamaz** sayar. Planın §3 ilk satırındaki `prototip urun[sku].t` tam olarak bu dosyadır. Aynı §8, değer önerisinde dört sütun ister (İçerik değeri ve sayfası, UnoPIM, canlı, sitenin okuduğu alan); biri eksikse öneri kabul edilmez. Planın B listesi UnoPIM ve site alanını, A paketi ise UnoPIM ile kıyası hiç taşımıyor.
* **Ek çelişki:** §3 ilkesi "ham ürün verisi UnoPIM (referans)" derken tablo teknik değerlerin kaynağını prototip yazıyor. Canlı boşken prototip ile UnoPIM farklıysa plan bunu A sayar; çelişki hiç görünmez.
* **Somut kanıt:** [pim-hatti-standard.md:148](../standards/pim-hatti-standard.md#L148) · [ops873-yaz.mjs:3](../../scripts/db/product-data/ops873-yaz.mjs#L3) (`katalog-2026-10-04.json urun[sku].t`) · [ktl280-yazim-sonrasi-kontrol.mjs](../../scripts/db/product-data/ktl280-yazim-sonrasi-kontrol.mjs) (aynı dosya).
* **Dürüst karşı kanıt:** `catalog-ingestion-standard.md` §6.9 (24 Aralık) prototipten okuyan paketi kabul edip düzenliyor; yani iki cetvel birbiriyle çelişiyor. Plan bu çelişkiyi çözmeden "yeni karar değildir" diyemez.
* **Hangi kural:** CLAUDE.md #1 (yöneten cetvel) · pim-hatti §8 · **Risk:** Kritik · **Sınıf:** geçerli, uygulanabilir

#### K2. "Canlı boş + kaynakta dolu = A, otomatik" ölçütü, bilerek boş bırakılmış değerleri geri yazar
* **Bulgu:** Canlıda boşluğun iki anlamı var: hiç girilmedi, ya da yanlış olduğu için silindi/elendi. Plan ikisini ayırmıyor; ayrımı 7 satırlık istisna listesine bırakıyor. Ölçülen küme çok daha büyük.
* **Somut kanıt 1 (silinen teknik hücreler):** `admin_audit_log` sayımında `teknik` içinden çıkarılmış ve bugün hâlâ boş **137 hücre** var: `insulation_class` 78, `max_ambient_temp_c` 32, `noise_lpa_3m_db` 23, `max_total_pressure_pa` 3, `absorbed_current_a` 1. `urun[sku].t` bu 137'nin hiçbirini taşımıyor. Ama §3'te ikinci kaynak olarak yazılı `teknik-degerler-2026-11-03.json` **33'ünde** dolu: 22 modelde `yalitim` = "II" ya da "I (topraklama gerekli)" ve 11 modelde (VRT-15260, 15268-15270, 15304-15310) `sicaklik` = "80 (istek üzerine 120)". Buradaki `yalitim` elektrik koruma sınıfıdır, `insulation_class` ise ısıl sınıf; aynı kaynak alanı başka modelde "sınıf F" taşıyor. Bu 33'ün hiçbiri §6 listesinde yok. Mevcut ktl270 kuralı `^Class [BFH]$` deseniyle bu değerleri eler; plan ise "her adaptör kendi kural dosyasını taşımaz" diyor ve bu desenin taşınacağını yazmıyor.
* **Somut kanıt 2 (elenmiş içerik):** `ops879-haric.json` 115, `ops880-haric.json` 58, `ops881-haric.json` 4 öğeyi doğruluk kapısında elemiş. ops881'deki dört giriş metni (vort-mpc, vorticel, torrette, vort-hri) bugün canlıda boş (ölçüldü). Örnek gerekçe: "190.000 m³/h sınırı tablo ve canlı değerle aşılıyor". Üretici bunları karşılaştırma derinliğine göre A ya da kalıcı B diye çıkarır. §6 bu dosyaların hiçbirini anmıyor.
* **Somut kanıt 3 (emsal):** OPS-873 paketi 62 hücreden, kaynak dizininde karşılığı olmayanlar çıkarılarak 59'a indi (commit db9b21be6). Otomatik A paketi böyle bir eleme içermiyor. Yazıcının `sayi-katalog-metninde` doğrulaması `katalog_metni` alanı ister; planın adaptör çıktısında (`tablo, anahtar, hucre, yeni, kaynak, alinti`) bu alan yok.
* **Hangi kural:** pim-hatti §8 · filo ortak kural "kaynakta birebir yoksa yazma" · **Risk:** Kritik (yanlış teknik değer toplu onayla yayına çıkar) · **Sınıf:** geçerli, uygulanabilir

#### K3. İstisna kaydı, planın söz verdiği uyarıyı üretemez; aynı işi yapan daha sıkı liste zaten var
* **Bulgu:** §6 şeması `{tablo, anahtar, hucre, canli_kalir, neden, karar_no, tarih}`; **kaynak değeri** saklanmıyor. Dolayısıyla "istisnanın kaynak değeri değişti" uyarısı hesaplanamaz: üretici neye göre değiştiğini bilemez. Yeni baskı değeri düzeltse bile satır sessizce E'de kalır.
* **Mevcut varlık:** `icerik-uclu-kabul.mjs` istisnayı (İçerik, UnoPIM, canlı) üçlüsüne kilitler; üçünden biri değişirse kayıt eşleşmez ve satır yeniden kırmızı olur, neden ve kanıt dosyası testle zorunludur. VRT-41154 orada zaten kayıtlı (debi ve basınç için); plan aynı modele ikinci bir listede üçüncü kayıt açıyor.
* **Ayrıca:** §6 satırları hücre adresi değil: "SEAT 35'in 7 modeli", "Notus 2 modeli", "SEAT 50 debi/basınç" makinece eşleşmez; SKU ve kolon tek tek yazılmalı.
* **Somut kanıt:** [icerik-uclu-kabul.mjs:4](../../scripts/icerik-hatti/icerik-uclu-kabul.mjs#L4) · [icerik-uclu-kabul.mjs:37](../../scripts/icerik-hatti/icerik-uclu-kabul.mjs#L37)
* **Risk:** Kritik (K2'nin tek savunması bu liste) · **Sınıf:** geçerli, uygulanabilir

### 2.2 Yüksek

#### Y1. §3 hedeflerinin yarısı genel yazıcıda yazılamaz ve D1 bunu saymıyor
* **Bulgu:** Yazıcının izinli listesi yalnız `katalog_model.teknik` ve `katalog_aile.olcu_cizimi, seri_kaydi`. Şunlar "bu programda yazılamaz" ihlali verir: `katalog_ust_aile.icerik`, `katalog_model.sira`, `katalog_model.kisa_aciklama_*`, `katalog_ozellik`, `icerik_yazi`, ayrıca `katalog_aile.aciklama_*` ve `kisa_ad_*`. Plan §8 eksik diye yalnız kademe, `$tam` ve UnoPIM kolunu yazıyor.
* **Adres derinliği:** `hucreAyir` en çok iki parça kabul eder (`kolon.alan`). `icerik.katalogModu.giris` gibi iç içe anahtar adreslenemez.
* **Kademe:** `TABLOLAR` tek anahtar kolonu varsayar; kademenin anahtarı `(model_id, kademe_no)`. SKU → `model_id` çözümü, bileşik anahtar, ekleme ve arşivleme, onların geri alması yazıcının okuma, karar, yedek ve geri alma yollarının hepsini değiştirir. D1 "küçük ek" değildir.
* **Ters yanlış:** `$tam` "yok" yazılmış, oysa var: `alan: null` dalı kolonu bütün yazar ve test kolu "bütün kolon hücresi" adıyla mevcut.
* **Somut kanıt:** PR 3691 `veri-paketi-kurallar.mjs` `TABLOLAR`, `hucreAyir`, `hucreKarari`; `__tests__/veri-paketi.test.ts:110` (commit `88ae603ab`) · [20261208120000_katalog_yukle_m2.sql:231](../../supabase/migrations/20261208120000_katalog_yukle_m2.sql#L231)
* **Risk:** Yüksek · **Sınıf:** geçerli, uygulanabilir

#### Y2. `istisnalar.json` ve otomatik A taslağı `paketler/` klasörüne konursa CI kırmızı olur; çözüm onay kapısını boşa düşürebilir
* **Bulgu:** Paket testi klasördeki `onayli-ozetler.json` dışında **her** `.json` dosyasını paket sayar: ihlalsiz olmalı ve özeti `onayli-ozetler.json` içinde kayıtlı olmalı. `istisnalar.json` bu testi kırar. Onaysız A taslağı da kırar; geçmesi için üreticinin ya da KATALOG'un özeti "onaylı" listesine onaydan **önce** yazması gerekir. O zaman "onaylı özet" kaydı onayı kanıtlamaz.
* **Somut kanıt:** PR 3691 `__tests__/veri-paketi.test.ts:13-25`
* **Hangi kural:** kanca/onay kapısını zayıflatmama · **Risk:** Yüksek · **Sınıf:** geçerli, uygulanabilir

#### Y3. Kabul ölçütü bugünkü hâliyle yanlış önermeye dayanıyor
* **Bulgu 1:** "Bugün canlıya YAZILMIŞ dört paket" arasında KTL-305 var; yazılmadı. PR 3691 açık ve paketteki AVE-ENKEC155/190/250/310 modellerinin `rated_power_w` alanı canlıda boş (ölçüldü). Bu paket için A 0 değil, 72'ye yakın çıkar. (KTL-270, 278 ve 300'ün yazılıp yazılmadığı tek tek ölçülmedi.)
* **Bulgu 2:** Üretici paketi değil kaynağı yeniden okur. Paketlerde bilerek dışarıda bırakılan değerler (KTL-305'te ses, sıcaklık, faz; KTL-270'te gerekçeli artık listesi) A olarak döner. Doğru çalışan bir üretici "A = 0" vermez; ölçüt ya hep kırmızıdır ya da sonradan gevşetilir.
* **Bulgu 3:** "A = 0" tek başına boş çıktı veren bozuk üreticiyi de geçirir. Bozma kolu var ama yalnız tek hücre; adaptör başına yok.
* **Risk:** Yüksek · **Sınıf:** geçerli, uygulanabilir

#### Y4. Kaldırma sırası envanter cetveliyle çelişiyor ve dayandığı kapı bu ihlali görmüyor
* **Bulgu:** §8 adım 2 programı `OLU-ADAY` yapıp 30 gün bekletebiliyor. Cetvele göre `OLU-ADAY` 14 günden eski olamaz (INV-ARAC-3). Plan ayrıca "INV-ARAC kapıları yeşil olmadan birleşmez" güvencesine yaslanıyor; oysa gerçek belgeyi ölçen kol betiği `--bugun 2026-09-07` sabit tarihiyle koşuyor. 2026 Aralık ya da 2027 tarihli satırın yaşı negatif çıkar, kapı bayatlığı hiç yakalamaz. Yeşil burada kanıt değildir.
* **Somut kanıt:** [arac-envanteri-standard.md:123](../standards/arac-envanteri-standard.md#L123) · [arac-envanteri.test.ts:299](../../src/__tests__/conformance/arac-envanteri.test.ts#L299)
* **Ek:** Plandaki `AKTIF` cetvelin `durum` kümesinde yok (envanterde product-data için 44 satırda kullanılıyor); geçişin başlangıç durumu da tanımsız.
* **Risk:** Yüksek (süreç) · **Sınıf:** geçerli, uygulanabilir

#### Y5. "Kalan ortak yardımcılar" listesi eksik; kaldırma çalışan araçları kırar
* **Bulgu:** Plan yalnız `_ops-onay.mjs` ve `_kaynak-ozeti.mjs` KALIR diyor. Ölçülen ortak bağımlılıklar: `ktl239-kurallar` (12 yerden içe aktarma), `ktl236-kurallar` (10), `ktl238-kurallar` (9-10), `yedek-denetim-kurallari` (klasörde 7 + `scripts/icerik-hatti` içinde 2 betik), `ktl247-motor` (ops864 testi de kullanır), `yayin-paketi-yaz` (iki yazıcı `main` alır). `ktl280-yazim-sonrasi-kontrol.mjs` ktl270/271/275/277/278 **manifestlerini** ve ops879/ops880 hariç dosyalarını diskten okur; bunlar içe aktarma aramasında görünmez. Plan 65 veri dosyasının akıbetini hiç yazmıyor.
* **Somut kanıt:** [ktl280-yazim-sonrasi-kontrol.mjs:15](../../scripts/db/product-data/ktl280-yazim-sonrasi-kontrol.mjs#L15) · [katalog-seri-kaydi-unopim.mjs:25](../../scripts/icerik-hatti/katalog-seri-kaydi-unopim.mjs#L25) · [katalog-seri-metni-unopim.mjs:22](../../scripts/icerik-hatti/katalog-seri-metni-unopim.mjs#L22)
* **Risk:** Yüksek · **Sınıf:** geçerli, uygulanabilir

#### Y6. Önceki çalışma satırı en yakın iki aracı atlıyor
* **Bulgu:** `ktl280-yazim-sonrasi-kontrol.mjs` (24 Aralık) prototip ↔ canlı karşılaştırmasını teknik, eğri, seri adı, açıklama, `icerik` ve `seri_kaydi` için zaten yapıyor; boşları gerekçeli/gerekçesiz ayırıyor, dolu-farklıyı sayıyor. `icerik-uclu-kontrol.mjs` (22 Aralık) İçerik ↔ UnoPIM ↔ canlı kıyasını özet kilidi ve `BOZMA=1` ile yapıyor. Plan ikisini de anmadan `veri-farki-uret.mjs` yazmayı öneriyor. Alıntılanan HRT-160 `urun-veri-cek.mjs` ise eski `products` tablosunu okur; yalnız sayfalama deseni taşınabilir.
* **Somut kanıt:** [icerik-uclu-kontrol.mjs:3](../../scripts/icerik-hatti/icerik-uclu-kontrol.mjs#L3) · [ktl280-yazim-sonrasi-kontrol.mjs:3](../../scripts/db/product-data/ktl280-yazim-sonrasi-kontrol.mjs#L3)
* **Risk:** Yüksek (üçüncü paralel karşılaştırıcı) · **Sınıf:** geçerli, uygulanabilir

### 2.3 Orta ve düşük

#### O1. Sarmalayıcı, onaylanan dosya ile yazılan dosyayı ayrıştırır (Orta)
Yazım bayrağıyla koşan sarmalayıcı 1-3. durakları yeniden koşarsa paket dosyası yeniden üretilir; canlı arada değiştiyse özet değişir ve yazıcı durur. Kapı kapalı düşer, yani veri bozulmaz; ama akış yazımda tıkanır. Yazımda üretim adımları atlanacaksa sarmalayıcının işi kalmaz. Yazım yalnız donmuş paket dosyasıyla, doğrudan `veri-paketi-yaz.mjs` üzerinden olmalı. **Sınıf:** geçerli, uygulanabilir (D4'ü çıkar).

#### O2. Eşzamanlı değişiklik ve yarım yazım (Orta)
RPC `teknik` kolonunu bütün olarak değiştirir ve eski değer koşulu koymaz (`v_aday := v_eski || v_payload`; `update ... where id`). Yazıcı okuma ile yazma arasında başka bir paket yazarsa o hücreler sessizce ezilir; geri okuma yalnız paketteki hücrelere baktığı için görmez. Pencere saniyelerdir ama 2000 hücrelik eşik onu büyütür: 50'lik dilimler ayrı işlemlerdir. Ortadaki dilim düşerse program geri okumaya ulaşmadan çıkar; yeniden koşumda yazılmış hücreler "zaten-yeni" olur ve yeni yedeğe girmez, geri alma iki yedek ister. Planın "son denetim" kalemi (D1) doğru yönde; RPC raporundaki `fark.eski` ile okunan değeri karşılaştırmak ve çok yedekli geri almayı tanımlamak eklenmeli.
Kanıt: [20261208120000_katalog_yukle_m2.sql](../../supabase/migrations/20261208120000_katalog_yukle_m2.sql) `katalog_isle`; PR 3691 `veri-paketi-yaz.mjs` `yukle`. **Sınıf:** geçerli, uygulanabilir.

#### O3. "Elle eklenen ürün" ölçümü yapılabilir; bugün vaka 0 (Orta)
Planın "ölçülmedi" dediği iki şey canlıda ölçüldü. `katalog_model.kaynak` kolonu var, ama 1306 modelin hepsinde `unopim` yazıyor; ayırt etmiyor. Ayırt eden alan `admin_audit_log.cagiran_kaynak`: `panel` kaynaklı `katalog_*` yazımı **0**. D sınıfı kural olarak kalsın (bedava), D3'ün "ilk işi" olmaktan çıksın. **Sınıf:** geçerli, uygulanabilir.

#### O4. Sayımlar eksik (Orta)
58 (`*-yaz.mjs`), 10 motor ve 65 manifest doğrulandı. Kural dosyası planda 56, ölçülen ağaçta 55. Ada göre sayım, `--apply` taşıyan 10 betiği kaçırıyor: `airdoor-akim-fix`, `content-write`, `family-description-write`, `identity-fix`, `katalog-kisa-ad`, `lineo-quiet-ses-fix`, `radon-ca-rm-fix`, `seat-content-write`, `seat-net-agirlik-fix`, `t138-model-split`. D5'in evreni ad deseni değil "canlıya yazma bayrağı taşıyan betik" olmalı. **Sınıf:** geçerli, uygulanabilir.

#### O5. 30 günlük pencere yanlış şeyi koruyor (Orta)
Programın kendisi git geçmişinden her zaman geri gelir. Kaybolabilecek olan, `--cikti` ile verilen klasöre yazılan **yedek dosyasıdır**; plan bu dosyaların nerede durduğunu ve 30 gün saklandığını yazmıyor. Yedeklerin gerçek konumu ölçülmedi. **Sınıf:** geçerli, uygulanabilir.

#### O6. B sınıfının yolu yarım (Orta)
"B'den paket üretmek ayrı komut ve ayrı kart" deniyor; ama üç program ve altı dilim arasında bu komut yok. Plan kabul edilirse B düzeltmeleri için yine elle betik yazılır, yani §1'deki sorun B'de sürer. `katalog_ozellik` etiketi ve `olcu_cizimi` (26 aile farkı, dolu kolon) doğrudan bu boşluğa düşer. **Sınıf:** geçerli, uygulanabilir.

#### D1n. Eşikler (Düşük)
2000 hücre eşiği ölçülen en büyük paketin (1475) üstünde, 200 satır B eşiği ise hiçbir ölçüme dayanmıyor. Plan bunu öneri diye işaretlemiş; açık ödünleşimdir. OPS-873 deneyimi, asıl sınırın hücre sayısı değil kaynak dizininde doğrulanmış satır oranı olması gerektiğini gösteriyor. **Sınıf:** geçerli ödünleşim.

### 2.4 Çürütülemeyenler ve bu raporun sınırları

* **UnoPIM toplu yüklemesi A değerlerini ezer mi?** Bugün hayır: `katalog-m2-canli.mjs` model tablosu doluyken yazmaz, son `unopim_paketi` model yazımı 15 Aralık.
* **Kanca atlatması:** sarmalayıcı `scripts/db/product-data` altında dururken aynı bayrakla çağrılırsa canlı yazım kancası onu tanır. Farklı bayrak adı seçilirse bu geçerliliğini yitirir.
* **ops882 hariç listesi** canlı risk sayılmadı: bakılan 6 modelin eğrisi sonraki paketlerle dolmuş (kalan 9 ölçülmedi).
* **ÖLÇÜLEMEDİ / ölçülmedi:** A sınıfının toplam büyüklüğü (üretici yok), yedek dosyalarının yeri, KTL-270/278/300'ün hücre hücre yazım durumu, silinen 137 hücrenin her birinin silinme gerekçesi (kart notlarında; denetim izi yalnız silindiğini gösterir), §3'teki her kolonun canlı RPC yazma hakkı.

## 3. Stratejik öneriler ve aksiyon planı

| No | Düzeltme | Kalıcı katman |
|---|---|---|
| K1 | Başlığa `pim-hatti-standard.md` ekle. §8 ile §6.9 çelişkisini OPS'a tek soru olarak götür: prototip değer kaynağı mı, yalnız aday mı? Önerim: aday; her teknik satır İçerik sayfası ya da kaynak dizini eşleşmesi taşısın. A'ya "UnoPIM ile çelişmiyor" şartı koy. | Karar iki cetvele aynı PR'da yazılır; `paketIhlalleri` UnoPIM ve sayfa sütunu olmayan teknik satırı reddeder |
| K2 | A'yı ikiye böl: **A1** boş, kaynak dizininde birebir doğrulanmış, denetim izinde hiç silinmemiş → pakete girer; **A2** gerisi → yalnız liste. Mevcut hariç dosyalarını üreticinin zorunlu girdisi yap. ktl270/278 değer desenlerini `alan_kurallari`na taşı. | Regresyon kolu: silinmiş 137 hücre ve ops881'in 4 giriş metni A paketinde **0** çıkmalı |
| K3 | Yeni `istisnalar.json` açma; `icerik-uclu-kabul.mjs` biçimini `tablo` ve `hucre` ile genişlet, kaynak değerini kilitle, değişince kırmızı ver. Grup satırlarını SKU × kolon olarak yaz. | Mevcut kabul listesi testi |
| Y1 | D1'e tablo/kolon matrisi koy (§3'ün 10 satırı × yazıcı desteği). `$tam` kalemini çıkar. Kademeyi ayrı dilime ayır. İç içe jsonb için ya derin yol ya "kapsam dışı" yaz. | Test: §3'teki her hedef ya `TABLOLAR`da ya açık kapsam dışı listesinde |
| Y2 | Taslaklar `paketler/` dışına, git dışı çıktı klasörüne yazılsın; özet yalnız OPS onayıyla `onayli-ozetler.json`a girsin. | Üretici testi: `onayli-ozetler.json`a hiç yazmaz |
| Y3 | Ölçütü değiştir: yazılmış paketlerin **kendi hücreleri** "zaten aynı"; geri kalan A satırlarının her biri gerekçeli ya da gerçek yeni aday; beklenen sayı sabitlenir. KTL-305'i yazıldıktan sonra ekle. Her adaptöre en az bir bozma kolu. | Vitest fikstürü + canlı salt okuma koşusu |
| Y4 | Pencere dolana dek `KAL`, sonra `OLU-ADAY` ve 14 gün içinde ikinci göz. INV-ARAC-3'ün sabit tarihini ARAÇ'a ayrı kart olarak bildir. | INV-ARAC-3 gerçek tarihle koşan zamanlanmış kontrol |
| Y5 | D5 tablosuna iki sütun: "kim içe aktarıyor" ve "kim dosya olarak okuyor". Ortak kuralları önce adsız ortak modüle taşı, sonra sil. Manifestler için açık akıbet yaz. | Kaldırma PR'ında dosya adı araması ve `ktl280` kuru koşusu |
| Y6 | D3'ü "ktl280 ile üçlü kontrolün birleştirilmesi" olarak yeniden yaz; ÖNCEKİ ÇALIŞMA satırına ikisini ekle. | Eski ikisi aynı PR'da emekliye ayrılır |
| O1-O6 | D4'ü çıkar; son denetime `fark.eski` kıyası ekle; D3'ten elle ekleme ölçümünü çıkar; D5 evrenini 68 yap; yedek saklama yerini yaz; B paketleyiciyi D3'e açık kalem olarak ekle. | ilgili dilimin testleri |

Önerilen sıra: D5 (68 betik) → K1 kararı → D1a (basit kolonlar + son denetim) → D3a (yalnız teknik, A1/A2 ayrımı, mevcut araçlar üstüne) → bir gerçek güncellemede dene → kademe ve öteki adaptörler → kaldırma ayrı kart.

## 4. Sonuç

**KOŞULLU.** Yön doğru: paket başına program yazmayı bırakıp tek yazıcıya geçmek ölçülmüş bir sorunu çözüyor ve yazım kapısı korunuyor. Ancak planın merkezindeki "boşsa otomatik paket" ölçütü, elle temizlenmiş yanlış değerleri geri getirecek biçimde tanımlı; kaynak seçimi yöneten cetvelle çelişiyor; yazıcının kapsamı olduğundan geniş gösterilmiş. K1-K3 ve Y1-Y4 plana işlenince yeniden çürütme yeterlidir. Sayım: 3 Kritik, 6 Yüksek, 6 Orta, 1 Düşük.

DURUM: CEKINCELI

- **SEBEP:** Çürütme tamamlandı; plan bu hâliyle uygulanmaya hazır değil (K1-K3, Y1-Y4).
- **DENENEN:** Kod, PR 3691, RPC gövdesi, cetveller, canlı salt okuma ve prototip dosyaları ölçüldü; ölçülemeyenler §2.4'te yazılı.
- **ÖNERİ:** KATALOG planı bu rapora göre düzeltir ve K1 kaynak sorusunu OPS'a gönderir; D5 kartı beklemeden açılabilir.
