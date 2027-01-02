# KTL-306 · Ürün verisi değişince tek komut, tek onay: sade plan (25 Aralık 2026, sürüm 4b; plan-challenger hükmü KOŞULLU işlendi)

Kayıt: KTL-306, OPS-910. Yöneten cetveller: catalog-ingestion-standard.md (§6.9 kaynak özeti, §6.10 paket + onaylı özet), csv-import-export-standard.md, migration-safety-standard.md; ayrıca pim-hatti-standard.md §8. Ayrıntı: ktl306-urun-verisi-tek-adim-guncelleme-plani-2026-12-24.md (sürüm 3, §10b bağlayıcı), çürütme raporu, D5 akıbet tablosu. Bu belge onların iki sayfalık özetidir. Kod yok, yazım yok. ÖNCEKİ ÇALIŞMA: KTL-80, KTL-83, HRT-160, REC-357, KTL-296, KTL-300; KTL-319 sürüm 3'ten sonra açıldı, kanıtı §4 sonundadır.

## 1. Hedef

Ürün verisi (prototip veya UnoPIM) değişince yeni BETİK yazılmaz. Paket başına yalnız veri dosyası taşıyan küçük bir PR açılır (paket + onaylı özet kaydı; yazıcı master'da olmayan paketi yazmaz, bu kapı gevşemez). İki adım: (1) salt okur fark komutu rapor ve taslak paket üretir; (2) OPS "yaz" onayıyla, donmuş paket dosyasıyla, genel yazıcı koşar. Onay numarası paketin `onay_no` alanından ve master'daki onaylı özetten gelir, komut satırından değil.

## 2. Bugünkü `veri-paketi-yaz.mjs` bu hedefin hangi parçasını zaten yapıyor

| parça | durum |
|---|---|
| paket biçimi (tablo, anahtar, hücre, beklenen eski, yeni, kaynak, alıntı) ve ihlal denetimi | VAR |
| kuru koşu varsayılan; dolu-farklı hücrede ve yayında olmayan modelde yazılmaz (aile için yayın şartı yok; kademe yalnız boş hücreye, satır yalnız hiç kademesi olmayan modele) | VAR |
| tek yazım yolu `katalog_yukle`, en çok 50 satırlık dilim, yazımdan önce yedek, geri okuma, geri alma | VAR (geri almada geri okuma ve atlanan satırda hata çıkışı eksik: D1a'ya eklenir) |
| onay kapısı: paketteki `onay_no` + master'daki özet kaydı + `--beklenen-ozet` | VAR |
| kaynak dosya özeti kapısı (§6.9) | VAR |
| hedefler: `katalog_model.teknik`, `katalog_aile.olcu_cizimi` ve `seri_kaydi`, `katalog_model_kademe` (boş hücre doldurma, yeni satır, `egri_pq`, `ses_lw`), kategori SSS | VAR |
| düz kolonlar (aile açıklama, kısa ad, `ad_en`, kapak; model sıra, kısa açıklama, ad, durum, slug), `katalog_ozellik` ve grup, `icerik_yazi`, `katalog_ust_aile.icerik`, `katalog_model_gorsel`, kademe `ses_lp`/`egri_pw`, `yeni: null` ile boşaltma | YOK (D1a, D1d) |
| fark üretimi; `unopim.durum` ve `site_alani` zorunluluğu, tek eşitlik tanımı, UnoPIM anlık görüntü özeti | YOK. Bugün iki salt okur araç var: `ktl280` (cetvelin yasakladığı `katalog-2026-10-04.json` dosyasını okuyor) ve `icerik-uclu-kontrol` (yalnız debi, devir, basınç, ses; ±%0,5 tolerans) |
| UnoPIM'e yazım | bilerek YOK; bu akışın dışında |

Yazma tarafı büyük ölçüde hazır; eksik olan fark üretici ve kalan hedef kolonlarıdır. Yeni üçüncü karşılaştırıcı yazılmaz, iki araç birleştirilir; bu küçük iş değildir. D3a'nın ön şartları: B1 (tek kaynak klasörü kararı, OPS'ta), B4 (tek eşitlik tanımı), B5 (UnoPIM özeti), B6 (yazıcıda `celisiyor` satırı reddi).

## 3. Hangi eski betikler arşive gider (D5 ölçümü; muaf liste bugün 69 betik)

Hiçbiri tek taramayla silinmez (AXIOM 3: KAL → geri alma penceresi → OLU-ADAY → ikinci göz → Recep silme onayı). Silmeden önce ortak kural dosyaları adsız modüle taşınır, kaldırma PR'ında içe aktarma taraması ve eski programın kuru koşusu çıktısı bulunur.

| dalga | betikler | koşul |
|---|---|---|
| BİTTİ | eski site `products` yazıcıları (9) | #3710 24 Aralık'ta birleşti |
| 1b (ayrı kart) | UnoPIM'e PUT atan 14 yol: 6 betik (cap-paket, duzeltme4, ktl236, ktl248, onaysiz-paket, ops803) + 8 motorlu (ktl240, 242, 246, 247, ops864, 866, 867, 869) | ktl236/248 23 Aralık'ta yazdı: pencere 22 Ocak 2027'ye kadar; UnoPIM yedekleri kalıcı klasörde yok, kopyalanıp özetlenir; `ktl236-kurallar` 9 dosyaca içe aktarılıyor |
| 2 | `katalog_model.teknik` yazıcıları (ktl238, 239, 244, 266-isil-sinif, 270, 275, 278, ops870, 873, 878…) | pencere (öneri 30 gün) dolunca |
| 3 | `ops865`, `ops879`, `ktl215`, `katalog-olcu-cizimi.mjs` | önce canlı farkı ölçülür; sonuncunun yazım bayrağı zaten durdurulmuş (canlı 26 ailede daha ileri) |
| 4a | kademe yazıcıları, genel yazıcı karşılığı VAR: ktl235, 249, 277, 296, 300, ops868, ops882 | KTL-310 paketi canlıda doğrulanınca |
| 4b | karşılığı YOK, silinmez: ktl227-229 (var olan modele kademe 2+), ktl244-egri2 (değer değiştirir), ktl217 (`ses_lp`, `egri_pw`) | tek seferlik kalır ya da yeni yetenek ister |
| 5 | düz kolon ve içerik yazıcıları; ktl245, adres-yaz (durum, slug) ve `yayin-*` ailesinin akıbeti D1d'de yazılır | D1a, D1d sonrası |
| kalır | `_ops-onay`, `_kaynak-ozeti`, taşınabilir paket modülü | tutarlı modül |

Yeni `*-yaz`/`*-motor` eklenmesini engelleyen kapı ARC-444 kural satırı olarak ARAÇ'tan gelir.

## 4. Bilerek farklı tutulan değerler: tek istisna tablosu

İkinci liste açılmaz; `icerik-uclu-kabul.mjs` biçimi genişletilir: her kayıt (SKU, kolon, kaynak değeri, UnoPIM, canlı) üçlüsüne kilitli; biri değişirse eşleşmez, satır yeniden kırmızı olur. Neden, kanıt ve sahip testle zorunlu. Bugünkü kabul yalnız KIRMIZI satırda aranır, oysa asıl risk "canlı boş" durumlarıdır. D3a'nın açık işi: kabulü boş durumlarda çalıştırmak, `tablo`/`hucre` alanı eklemek, testin "34 kayıt, SEA-61103110 listede yok" kuralını değiştirmek. Üretici tabloyu A1'den ÖNCE okur; eşleşen satır E olur, pakete girmez.

| küme | sayı | gerekçe | kanıt | sahibi |
|---|---|---|---|---|
| ölçü düzeltmeleri, İKİ YANI DOLU (`DUZELTMELER`: Vorticent C-E 162, CMS 53, Ariett 12, Vort Press 10, SEAT 9-12, Lineo Quiet 9, Nimus 6, CA In-line Circular 5, diğer) | 277 (ölçülen 280, 3 fark SEAT'te) | canlı sayfa okumasıyla düzeltilmiş, prototip eski | KTL-319 | KATALOG; Design'a KTL-286 listesi |
| SEAT/Storm harf adı kayması | 41 | prototip Y2/X2/X3 = canlı Y1/X1/X2; OPS: dokunma | KTL-319 | OPS |
| CANLI BOŞ, prototip dolu ölçü hücreleri (asıl A1 riski): SEAT 44 model Y2/X3 88, Storm 19 model 32, CMS X/Z 15 ve 30187-90 harfleri, Lineo N 1; `DUZELTMELER`'in tümüyle çıkardığı 6 model (SEA-51350000, 52302000, 52302010, 52352000, VRT-10930, VRT-12101) prototipte 91 | 182 + 91 | bilerek yok ya da ad kayması; ölçü adaptörü açılmadan SKU × harf olarak dondurulur | k6/k7 ölçümü | KATALOG |
| Sanikit VRT-25095 F/G, VRT-25096 C/D | 4 | açıklamasız fark, üretici sayfası doğrulanamadı | KTL-319 notu | KATALOG (açık) |
| AVE ses değerleri (`noise_*` canlıda boş) | 49 model (NS 14, NX 15, ENKEC 9, 24xxxx 11) | ölçüm mesafesi belirsiz; mesafesiz ses yazılmaz (KTL-235) | KTL-317 madde 1 | üretici sorusu OPS/Recep |
| AVenS fiyat listesi kodları | 15 kod (SKU kimliği; hücreye çevrilecek) | #3504 bilerek kapatıldı | KTL-241 kapanış notu | OPS |
| `icerik-uclu-kabul` kayıtları (VRT-41154, VRT-11281, VRT-15000, Storm 28) + SEA-61103110, VRT-15000 güç | 34 + 3 | kaynakta iki satır ya da doğrulanamıyor | kabul-edilen-farklar-2026-12-22.md | KATALOG |
| Vorticent CMS 30141/30149 eğri; 30187-30190 harf takımı | 2 model; 4 × 11 = 44 hücre | prototip eğrisi başka modelin kopyası; grafik okuma yasak | KTL-317 madde 3 | OPS |
| sürüm 3 §6 ve B3 kayıtlıları: Lineo ES ses ayrımı (OPS-796), `size_c` H (OPS-797), SEAT 35 yedi model ve Notus iki model eğri, NIC-11909, SEA-51253300 (OPS-908), Quadro/SEAT 50 boşaltılanlar (KTL-242/247), Nordik HVLS `voltage_v` (OPS-878), OPS-873 elenen 3 hücre, ktl270 artığı, KTL-305 dışarıda bıraktıkları | SKU × kolon olarak ölçülecek | bilerek ya da elenmiş | sürüm 3 | KATALOG |
| denetim izinde silinmiş teknik hücre ve elenmiş içerik | 137 hücre + 177 öğe (yeniden ölçülecek) | yanlış olduğu için silinmiş | red-team K2 | zorunlu girdi; A1'e DÜŞMEZ |

Kanıt dosyaları (KTL-319): C:/tmp/ktl-sira/k6-harf.json, k7-siniflama.json, k8-eksik-sinif.mjs ve OPS notlar klasöründeki KTL-317 hüküm dosyaları; yollar KTL-319 kartına not olarak yazılır. 137 hücrelik küme denetim izinden çıkarıldı ve henüz dosyada dondurulmadı: D3a'nın ilk işi donmuş, özetli bir liste yazmaktır.

## 5. Akış ve güvenceler

- B1 KARARI (OPS, 25 Aralık; Recep'in 23 Aralık K1 metni geçerli): teknik değer UnoPIM anlık görüntüsü ve prototip `assets/veri/icerik/*.json` (UnoPIM'de olmayan alanlarda `assets/icerik`, `assets/veri`) olmak üzere iki kaynaktan okunur; iki kaynakta aynıysa ya da yalnız birinde varsa yazılabilir, çelişirse yazılmaz ve listelenir. Eğri, kademe (ses dahil), SSS ve seri kaydı prototipten okunur. `katalog-2026-10-04.json` yasak kalır.
- KAYNAK KÖKÜ TEK (OPS kararı): prototipin güncel yerel kopyası. `C:/tmp` altındaki yerler kalıcı değildir (şu an üç kopya: `prototip-guncel` 309 MB, `ops653` 316 MB, `prototip-icerik-2026-12-24` 181 MB). Kalıcı yer önerisi: tüm kopya değil, aracın okuduğu veri alt kümesi (`vitrin/assets/veri` 5,6 MB + `vitrin/assets/icerik` 8,9 MB, toplam yaklaşık 15 MB) kardeş depo `venthub-pdf-ingestor/icerik-kaynak/prototip/` altına alınır (git'te, mevcut `SHA256.json` kilidiyle birlikte, aynı klasörün ilkesi). Her pakete `kaynak_dosyalar` listesinde kullanılan her dosyanın özeti yazılır (§6.9 kapısı zaten bunu ister; fark komutu listeyi kendisi doldurur). Kopyalama ve depoya alma ayrı iştir (kaynak klasörü emriyle, yazım değil ama kardeş depoya commit); fark üretici ilk sürümde kökü tek bir ayarla okur, varsayılan kalıcı klasördür.
- A1 yalnız: canlı boş, kaynakta (yukarıdaki kurala göre) dolu, çelişen yok, sitenin okuduğu alan belli, istisna tablosunda ve elenmiş kümede yok (PDF yalnız çelişkide).
- A2 şüpheli boş, B dolu-farklı, C canlıda yok, D yalnız canlıda: yalnız liste, yazılmaz.
- Kaynak dosya yoksa ya da özeti farklıysa üretici durur; UnoPIM kapalıysa A1 üretilmez.
- Kabul: 137 hücre, ops881 dört giriş metni ve §4'ün "canlı boş" ölçü kümesi A1'de 0; her adaptörde bozma kolu (`BOZMA=1`); A1+A2+B+C+E+"zaten aynı" toplamı kaynak satır sayısına eşit; üretici `onayli-ozetler.json`'a yazmaz.

## 6. Sıra ve bedel

1. B1 karara bağlandı (§5); §7'deki A/B seçimi Recep'te; 137 hücre ve istisna kümelerinin dondurulması.
2. D3a (B4-B6 dahil): 1 PR + bağımsız denetim; D1a/D1d (düz kolonlar, boşaltma, geri alma düzeltmesi) ayrı PR'lar.
3. Kaldırma dalgaları ayrı kartlarda, ön şartlarıyla; "hemen silme" yok; silmelerin hepsi Recep onayıyla. Migration gerekmez.

## 7. "PR'sız" hedefi: iki seçenek (KARAR, OPS 25 Aralık: A seçildi. Komut yalnız TASLAK PR açar; numarayı ve özet kaydını OPS farkı okuyunca işler; paket PR'ını OPS birleştirir (§6.10). B seçilmez, kapılar aynı kalır. Aşağıdaki döküm tarihçedir.)

Önce bugünkü durumun dürüst tarifi: Recep tarafında zaten tek onay var ("<no> evet", OPS penceresinde). PR, yazımdan önceki birleştirme adımıdır; Recep'e iş çıkarmaz ama yazımı geciktirir. Son beş paket PR'ında açılıştan birleşmeye 18-37 dakika geçti (#3732 18, #3780 24, #3787 37, #3794 35, #3804 32; CI ve okumayı birlikte içerir).

Bugün yazımı kapıdan geçiren şeyler: (K1) iki onay yolundan biri: YOL 2 Recep'in numaralı sözü, YOL 1 OPS'un anahtar dosyası (YOL 1 Recep'in sözünü aramaz); (K2) iki yolda da: paket ve onaylı özet kaydı birleşmiş master'da, diskteki dosya master'dakiyle aynı (GitHub master'ı sabit adresten doğrulanır); (K3) PR'da zorunlu CI (`ci`, `admin-smoke`, `yeni-site`, `tarayici`) ve OPS'un farkı okuması; ikincisi zorlanmıyor (zorunlu inceleme sayısı 0; yazar ile birleştiren aynı hesap olabilir; hangi pencerenin birleştireceği rol dosyalarında tutarsız); (K4) depoda kalıcı iz; (K5) yazıcının kendi denetimi: paket kuralları, dolu-farklı hücre reddi, yazımdan hemen önce ikinci kuru koşu ve eski değer denetimi, yedek, geri okuma; (K6) canlıda denetim kaydı (migration düzeyinde doğrulandı, canlıdaki hâli ölçülmedi); (K7) kancayla "kim koşar": yazım bayraklı komut OPS penceresi dışında reddedilir; (K8) kaynak dosya özeti kapısı (§6.9) ve `--beklenen-ozet` zorunluluğu.

| | A · bugünkü gibi küçük veri PR'ı | B · paket özeti Recep'in onay numarasına bağlanır, PR yok |
|---|---|---|
| nasıl | fark komutu taslak paketi çıkarır; OPS paket + özet kaydını tek küçük PR ile birleştirir; Recep "<no> evet" der; OPS yazıcıyı koşar | fark komutu paketi depo dışında tutar; OPS Recep'e tek tablo sunar; Recep "<no> evet <paket özeti>" der (tam 64 hane OPS'un tablo kaydında durur ve yazıcıda karşılaştırılır; 8 hane yetmez); yazıcı diskteki paketin özeti sözdekiyle eşitse yazar |
| Recep'in işi | aynı: tek onay | aynı: tek onay, sözün içinde özet var |
| yerini alan kapı | yok; kod kapıları değişmez | K2 yerine "Recep'in sözündeki özet" gelir. K3 ve K4 kalkar. K1 (YOL 2), K5-K8 kalır |
| neyi kazandırır | kod kapıları gevşemez; PR adımı kalır (18-37 dk) | PR adımı ve CI beklemesi kalkar; söz içeriği bağlar (bugün söz yalnız numarayı, içeriği master'daki çift bağlıyor) |
| açık kalan risk | bugünkü sınırlar: sahte onay yazılabilirliği (aynı Windows kullanıcısı), onay 24 saat içinde tekrar koşabilir, söz içerik taşımıyor. Ek açık (A için de geçerli): aynı numaranın özet kaydı onaydan sonraki 24 saatte ikinci bir PR ile değişirse eski "evet" yeni içeriği açar; önlem: var olan numaranın özeti değiştirilemez, yeni içerik yeni numara alır, CI testiyle zorlanır | (1) KRİTİK: YOL 1 (anahtar dosyası) Recep'in sözünü aramaz; bugün K2 iki yolda da şarttır, B'de yerine konan "sözdeki özet" YOL 1'de bulunmaz, yani anahtarla, koşanın kendi hesapladığı `--beklenen-ozet` ile hiç onaylanmamış bir paket yazılabilir. B seçilirse YOL 1 genel yazıcıda kapatılmalı ya da sözdeki özet orada da şart olmalı. (2) Geri alma: değerler paketten okunur, yedek yalnız seçim yapar; depo dışı paket silinir ya da değişirse bu yazıcıyla geri alma yapılamaz; emekli paketi özet kaydını silerek kapatma yolunun karşılığı yok. (3) Sahte onay tek başına yeter: bugün ikinci engel insan onayı değil, aynı hesapla CI yeşilken birleştirme ve depoda görünür iz; B'de ikisi de yok (kanca K7 kalır). (4) İkinci göz kalkar: pakete özel testler ve fark okuması; genel paket testi (`paketIhlalleri`, özet eşitliği) yazıcıda her koşuda zaten çalışır, asıl kayıp isteğe bağlı testler ve insan okumasıdır. (5) Kaynak ve alıntı metni yedekte YOK (yedekte yalnız tablo, anahtar, hücre, önceki değer, özetler vardır); B'de bu iki bilgi yalnız depo dışı paket dosyasında kalır. (6) Onay metnini tanıyan bölüm (`_ops-onay.mjs`; bugünkü dilbilgisi `<no> evet <8 hane>`'yi reddeder) değişir: ALTYAPI'nın dosyası, bağımsız denetim, sabotaj testleri ve Recep onayı ister. (7) Recep'in özeti okuyup doğrulaması beklenemez; fiilen güvence OPS'un sunduğu tabloya bağlıdır |
| ölçülmemiş | PR'da bugüne dek yakalanmış paket hatası sayısı; fark komutunun taslağının OPS tarafından ne kadar okunduğu | aynısı |

A için not: "tek komut" fark komutunun PR'ı da açmasıyla kurulabilir, ama bunun görev ayrımı bedeli vardır: üretici özet kaydını da işlerse "OPS onayladı" anlamı "üretici hesapladı"ya düşer (planın "üretici `onayli-ozetler.json`'a yazmaz" kuralıyla çelişir). Kabul edilebilir biçim: komut yalnız paketi içeren TASLAK PR açar (özet kaydı olmadığı için CI kırmızı kalır); numarayı ve özet kaydını OPS farkı okuduktan sonra ayrı adımda işler; komut birleştirmez, otomatik birleştirmeyi açmaz; "paket PR'ını kim birleştirir" kuralı rol dosyalarında tek yere bağlanır. Bu durumda gevşeyen kapı yoktur. Aksi biçimde (komut özeti de işler, OPS tek tıklar) kod kapıları gevşemez ama okuma aşınır.
