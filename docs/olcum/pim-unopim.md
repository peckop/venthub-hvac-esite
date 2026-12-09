# Ölçüm defteri: PIM / UnoPIM

Sahibi: OPS · Son doğrulama: 2026-12-08 (KATALOG, KTL-132 canlı okuma 1307 ürün; KTL-99 ölçümü 2026-11-30; güncel durum "Ölçüm 2026-11-30" bölümü ve onun ardından gelen "Yazım 2026-11-30" ekidir (KTL-109, 2026-12-07); en son yazım "Yazım 2026-12-08 öğleden sonra" (KTL-132, 1307 ürün canlı okuma), "Ölçüm 2026-11-05…08" yazım tarihçesidir; 11-04 bölümü o günün tablosudur, 09-29 ve 11-02 satırları tarihçedir) · Kaynak: Recep 09-29 "önceki ve şimdiki ölçümleri bir md'de birleştir"
Son ölçüm: 2026-09-29 (OPS, Sonnet). Önceki: REC-357 (In Review), karar 36 EVET (09-22), 81/82 EVET.
Eğri ve görsel kaynağı: [urun-gorsel-ve-egri-kaynagi.md](urun-gorsel-ve-egri-kaynagi.md) (UnoPIM `pq_curve` 140/1307, hepsi canlı veritabanından gelen 3 noktalı eski değer, 2026-12-09).

| Konu | Bulgu |
|---|---|
| Barındırma | YALNIZ bu makinede yerel Docker (C:/tmp/pim-unopim, 7 konteyner, v3.1.1). Sunucu yok; karar 59 açık. |
| Model | Canlı DB Supabase; UnoPIM yerel tezgâh; köprü tek yönlü tek yazıcı. |
| Köprü | Okuma kolu: 442 ürün, 6.542 hücre, fark 0 (#1350). Yazma kolu plan-challenger BLOK (5 koşul). 2026-12-08: karar 413 ile köprünün doğrudan yazma kolu açılmaz; siteye yazma `katalog_yukle` RPC'sinden (`docs/standards/pim-hatti-standard.md`, KTL-129). |
| Açıklar | Tek yazıcı bugün İHLAL (admin form/CSV/kategori ekranı PIM alanlarına yazıyor); köprü DB rolü (migration); SKU/slug/ad politikası; 24 ürün teknik verisi boş; tek makine/tek kişi. |
| Olgunluk | 11.013 yıldız, MIT, v3.1.2 (09-24), 2 ayda 5 sürüm, 32 katkıcı. PHP 8.4 + MySQL/PG16 + Redis + kuyruk (+Elasticsearch) → AYRI sunucu. |
| Alternatif | Akeneo CE (destek bitişi doğrulanmadı), Pimcore (lisans, elendi), AtroPIM (küçük), "PIM yok" (Supabase tabloları). |

## Ölçüm 2026-11-02 (ALTYAPI, ALT-129 / OPS-202)
| Konu | Bulgu |
|---|---|
| Ayağa kalkış | Docker Desktop 4.43.2 (motor 28.3.2) bayat `run/dockerInference` soketiyle açılışta çöküyordu; `wsl --shutdown` + `run` klasörü kenara taşınarak açıldı. Kapsayıcılar yeniden kurulmadan `docker start` ile başlatıldı; 7/7 sağlıklı (app, queue, scheduler, pgsql 16, redis 7.2, elasticsearch 8.17, mailpit). |
| Sürüm | Görüntüler `webkul/unopim:3.1.1` (Laravel 13.30.1). 09-29 kaydıyla aynı; yükseltme yapılmadı. |
| Veri | 442 ürün (hepsi simple), 48 aile, 97 öznitelik, 1 kategori, 1 kanal, 2 etkin dil. En kalabalık aileler seat_serisi 40, vortice_vort_quadro_evo 23. Son ürün güncellemesi 2026-09-23; o günden beri veri değişmemiş. |
| Görsel alanı | Tek görsel özniteliği `image` (tip image, zorunlu değil); galeri ya da dosya tipi öznitelik yok. Görseli dolu ürün 0/442. |
| API | Yönetim paneli `/admin/login` 200; REST kimliksiz 401, mevcut anahtarla `GET products` 200 (total=442), `GET attributes/image` 200. 2 API anahtarı, 2 OAuth istemcisi tanımlı. |
| Sınır | Ölçüm salt okumadır: UnoPIM'e ürün verisi yazılmadı, canlı Supabase'e dokunulmadı. |

## Ölçüm 2026-11-04 (KATALOG, KTL-80 / KTL-81 / KTL-82; yerel UnoPIM, canlı Supabase'e yazım yok, hiçbir ürün yayında değil)
| Konu | Bulgu |
|---|---|
| Sürüm | v3.1.1 → v3.1.3 (görüntü etiketi `compose.yaml`'da sabit). Yükseltme öncesi veritabanı ve dosya yedeği alındı; ürün sayısı ve 5 örnek ürünün özeti önce/sonra aynı. |
| Veri | 1165 ürün (hepsi kapalı/taslak), 107 aile (102 + 5 yeni), 201 kategori, 2 etkin dil (tr_TR, en_US). 12 ürün Design'ın yeni modelleri (Penta, Platt, Notus, Phantom, Sanikit), değerleri Design İçerik veri dosyalarından. |
| Metin | 1153 ürünün tr+en açıklaması ve kısa açıklaması, Design seri kaydından (KTL-80 Faz B); 59 ürün Design'ın eksik-içerik dosyasından; ürün adı (tr) Design model adı. |
| Marka | `brand` seçim özniteliği, 1165/1165 (Vortice 916, SEAT 82, Casals 53, AVenS 44, Danfoss 35, Nicotra Gebhardt 35). |
| Kategori | İki kök ağaç: site menüsü (Design katalog-grup v2.4: 11 grup, 21 tür, yaprak 25/25 dolu) ve Marka · Aile · Seri (6 marka, 56 aile, 104 seri). Her ürün iki ağaçta da. Eski sitenin kategori tablosu kaynak DEĞİL (karar 412). |
| Görsel | Ana görseli olan ürün 1157/1165 (KTL-81: 429; yeni modellerden 10). Eksik 8: eski 6 + Sanikit 2. (11-04 anındaki durum; o gün galeri ve alt metin özniteliği yoktu. Sonrası: "Ölçüm 2026-11-05…08" bölümü.) |
| Fiyat / KDV / stok | (11-04 anındaki durum; 11-05'te fiyat ve KDV alanları açılıp yazıldı, bkz. "Ölçüm 2026-11-05…08") UnoPIM'de yoktu, yazılmamıştı. Kaynak ölçümü: fiyat kaynağı tek (Avensair 2026 liste, EUR, KDV hariç) ve 1165 ürünün 348'ini kapsıyor; KDV eski 442 ürünün hepsinde %20; Supabase `stock_qty` yalnız 0 ya da 50 (yer tutucu). Ayrıntı: venthub-gorsel-arsiv `_liste/ktl82-faz-c-2026-11-04/RAPOR.md`. |
| Fark kontrolü | `scripts/icerik-hatti/tasarim-unopim-fark.mjs` (KTL-83: depoda, vitest bozma testli; Design anlık görüntüleri ↔ UnoPIM; görüntü 7 günden eskiyse çıkış 2): ad, açıklama, kısa açıklama, teknik değer, marka, kategori; ilk koşuda 1165 üründe fark 0, bozma testinde farkı yakaladı. |
| Yazım güvencesi | Her toplu yazım: yedek, tam değer klonu (UnoPIM PUT `values.common`'ı tamamen değiştirir), geri okuma, hedef dışı karşılaştırma, ilk farkta durma. |

## Ölçüm 2026-11-05…08 (KATALOG, KTL-82 / KTL-83; yerel UnoPIM v3.1.3, canlı Supabase'e yazım yok, hiçbir ürün yayında değil)
Bu bölüm 2026-11-09'da yeniden ölçülmeden, KATALOG durum kaydından ve kart notlarından yazıldı; sayıların tarihi satırlardadır. Ayrıntı ve ham dosyalar: venthub-gorsel-arsiv `_liste/ktl82-faz-c-2026-11-04/RAPOR.md` (madde 4, 4b-4f) ve aynı klasördeki `*-rapor.json` dosyaları.
| Konu | Bulgu |
|---|---|
| Yeni öznitelikler (11-05) | `adres_tr`, `adres_en` (benzersiz, adres kalıbına uyan), `gallery`, `image_alt_tr`, `image_alt_en` açıldı; 106 ailenin general grubuna eklendi, değer yazılmadı (yedek `unopim-db-adres-galeri-oncesi.dump`). Aynı gün `list_price_eur`, `list_price_source_doc`, `list_price_source_page`, `vat_rate_percent` açıldı (metin, dil yok). `gallery_alt_tr` ve `gallery_alt_en` 11-07'de galeri yazımıyla geldi. 11-02 ve 11-04 satırlarındaki "galeri ya da alt metin özniteliği yok" ifadesi bu tarihten sonra GEÇERSİZDİR. |
| KDV (11-05) | `vat_rate_percent` %20, 1165/1165 ürün (varsayılan oran Recep kararı, OPS iletti). Geri okuma ve hedef dışı karşılaştırma temiz. |
| Liste fiyatı (11-05) | EUR liste fiyatı + kaynak belge + kaynak sayfa: 343 ürün (kaynak: ingestor `paket/fiyatlar.csv`, Avensair 2026 liste, KDV hariç). CSV'de tekil 348 SKU vardı; beş Casals ürününde (`VRT-CA-IL-*-ES-RECT`) EUR, belge ve sayfa boş olduğu için yazılmadı. Satış fiyatı ve stok yazılmaz. 1164 yazım temiz, fark betiği 0. |
| Fiyat kaynağı olmayan | 822 ürün (1165 − 343). Liste: `fiyat-kaynagi-olmayan-urunler.csv` ve `.md` (aynı klasör). Ticari statü (teklif ya da liste modu) ürün kararıdır; KATALOG fiyat aramaz. |
| Adres (11-05…06) | Design adresleri 7 parçalı dosyayla TAM okundu (1206 model kaydı; tekrar eden SKU 0). UnoPIM'in 1165 ürününün 1165'i Design'da adresli (adressiz 0); `/tr/urunler/…-p-…` ve `/en/products/…-p-…` kalıbı 1165/1165 uyumlu, tr ve en benzersiz. `adres_tr` ve `adres_en` 1165 üründe dolu (1164 yazım + 1 aynı değerli atlandı); `url_key` değişmedi 1164/1164. UnoPIM `url_key` değeri Design adresiyle birebir DEĞİL (0/832, 11-05 kesik okuma); ayrı alan olarak duruyor. Durum dağılımı: 442 ürün eski plan adresi, 723 ürün yeni üretilmiş. Yedek `unopim-db-adres-deger-oncesi.dump`. |
| Design'da fazla 41 (11-06) → çözüldü (11-07) | 6 Kasım'da Design adres dizininde (1206) olup UnoPIM'de (1165) olmayan 41 kayıt vardı: `DAN-80141` (UnoPIM karşılığı `AVE-80141`) ve önekli olmayan `EDF-*` 40 kayıt (UnoPIM SKU'su `VRT-EDF-*`). 7 Kasım'da Design bunları çıkardı (önekli kod kalır; `EDF-*` → `VRT-EDF-*` çevirisi), adres dizini toplamı 1165 = UnoPIM 1165 (Design: `surec/ops-cevap-2026-11-07-galeri-ve-cift-kod.md`; OPS-260 arşivlendi). 4 Kasım listesi yalnız tarihçe: venthub-gorsel-arsiv `_liste/ktl82-faz-c-2026-11-04/design-fazla-41-sku-ad.csv`. |
| Galeri (11-07) | Design parçaları birleştirildi (tek dosya 291 KB, DesignSync 256 KiB'da kesiyor): 1147 ürün, 1828 görsel, 253 galerili ürün. Kuru koşum temiz (Supabase 1110/1110 adres 200, sha 429/429). `gallery` 253/253 ve `gallery_alt_tr/en` 253/253 yazıldı; galerilerin hepsi Supabase kaynaklı, Design arşivi indirmesi gerekmedi. Geri okuma ve hedef dışı fark 0; yedekler `unopim-db-galeri-alan-oncesi.dump`, `unopim-db-galeri-deger-oncesi.dump`. |
| Alt metin (11-07) | `image_alt_tr` ve `image_alt_en`: 1158 ürün (1147 Design + 11 üretici görseli). Üretici görselleri 20/20 indirildi (`_teslim/uretici-gorsel-2026-11-07/MANIFEST.tsv`). Fotoğrafsız kalan 5 ürün (VRT-HP-1400, VRT-HP-1400-D, AVE-13050, AVE-13051, SEA-810105): üretici görseli Recep tedarik edecek. |
| Notus / Sanikit (11-07) | Notus VRT-11177 ve VRT-11903: ad takası, 62/76/35 ölçüleri, kısa açıklama yazıldı (2/2, fark 0; eğri `pq_curve` dokunulmadı). Sanikit 250/400 görselleri yazıldı: 5 resmi vortice.com dosyası, gallery 3+2, alt tr/en, doğrulama temiz. Design kataloğunda s.4 ile s.6 tabloları ters ad/kod veriyor; değerler OPS onayıyla web değerlerine göre yazıldı. |
| Fark kontrolü | `tasarim-unopim-fark.mjs` 1165 üründe fark 0 (KTL-83, PR 2279 11-06'da birleşti; 11-07 yazımlarından sonra da 0). |
| Kardeş iş (11-08) | KTL-84 mükerrer çıktı ve kapandı: 11-04…11-07 işleri KTL-82 kapsamında zaten yapılmıştı. Yeniden başlatmadan önce bu defter ve KTL-82 notu okunur. |
| Ölçülmedi (bu bölümde) | 11-09'da canlı UnoPIM'den yeniden sayım yapılmadı; sayılar yazım günlerindeki geri okumalardır. |

## Ölçüm 2026-11-30 (KATALOG, KTL-99; yerel UnoPIM salt okuma, hiçbir yere yazım yok)
Girdi: Design İçerik 28 Kasım dışa aktarımı (94 seri veri dosyası) ve 30 Kasım UnoPIM dökümü. Dosyalar depo dışındadır; fark listesinin sha256 başı `bbd493b9ad9fec70`.
| Konu | Bulgu |
|---|---|
| Veri | UnoPIM 1268 ürün (veritabanında son değişiklik 26 Kasım). 21 Kasım'da 103 ürün açıldı ve 117 teknik değer yazıldı (KTL-99); 26 Kasım'da görseller (KTL-103, KTL-105) ve AVE-20150 değerleri (KTL-107) yazıldı. |
| Model | Design veri modeli 1262; ikisinde de olan 1215; UnoPIM'de olmayan 47 (Heatmaster 21, SEAT/JET 13, CA WE D 6, Nicotra 5, VRT-10917, VRT-30145). UnoPIM'de olup Design veri dosyası olmayan 53 (47'si veri dosyasız serilerde, 6'sı Design dizininde yok: `SEA-51201003`, `VRT-253100106XN`, `VRT-41228`…`VRT-41231`; son dördü kapalı duruyor). |
| Teknik değer | 4767 alan çifti: aynı 3982, farklı 152 (122 model), UnoPIM'de alan boş 513 (357 model), model UnoPIM'de yok 120 (44 model). Farklının 14'ünde, boşun 167'sinde aynı değer UnoPIM'de başka alanda durur. |
| Karşılaştırma dışı | Tek değerli debi 745 (yalnız en düşük debidir); hedef alanı olmayan ses ölçüm noktası basıncı 79; UnoPIM'de dolu, Design model verisinde kaynağı olmayan 189 alan (113 model; 72 akımın 32'sinde dosyanın ek bölümünde akım etiketi var). |
| Doğrulama | Bağımsız yeniden sayım aynı sayıları verdi. Elle seçilmiş 24 farklı satırın kaynak dizini kontrolü: Design doğru 7, iki değer de kaynakta (anlam ya da belge farkı) 15, dizinde bulunamayan 2 (örneklem oranlanamaz). |
| Eksik belge | Kaynak dizininde yok: Vortice Ventilazione Industriale novità 164034; TIRACAMINO TC 10 M teknik föyü. |
| Ölçülmedi | Ad, açıklama, görsel, marka, kategori, ses gücü (LwA), eğri bölümleri; canlı site ve canlı veritabanı. |

## Yazım 2026-11-30 (KTL-109 iki paket, OPS-485 basınç ve RECT; yerel UnoPIM, canlı veritabanına yazım yok)
Paketleri KATALOG hazırladı, OPS koştu. Her pakette yazım öncesi eski değer kontrolü, tam yedek, ürün başına geri okuma ve hedef dışı alan denetimi vardı. Yalnız Design İçerik dosyasında aynen duran ve kaynak dizinindeki tablo satırına karşı doğrulanmış değer girdi.
| Paket | Ne yazıldı | Sonuç |
|---|---|---|
| KTL-109 birinci | Nominal güç 68 (Nicotra DD 46, Nimus 14, Nimax 8), Lineo en yüksek devir 10, VRT-17180/17181 debi, güç, akım ve devir düzeltmesi 8 | 80 ürün, 86 alan; hedef dışı fark 0; yedek 2026-11-30T08:09:32Z; KATALOG'un bağımsız geri okuması 86/86 |
| KTL-109 ikinci | Önce 6 aileye 7 özellik eklendi (Lineo ve MPC HP en düşük debi, MPC HP en düşük statik basınç, hava perdesi ve AVenS ısı geri kazanım devir, JET ve SEAT nominal güç); sonra 41 yeni değer, 9 düzeltme, 4 silme | Aile özelliği 7/7; 34 ürün, 54 alan; hedef dışı fark 0; yedek 2026-11-30T08:20:04Z; geri okuma 7/7 ve 54/54 |
| OPS-485 basınç | Statik ya da toplam olduğu kaynakta yazmayan basınç `max_static_pressure_pa` alanından yeni `max_pressure_pa` alanına taşındı (534 ürün); üç SEAT ürününde değer `max_total_pressure_pa` alanına geçti | 54 aile, 537 ürün, geri okuma 1074/1074, hedef dışı 0 |
| OPS-485 RECT | `VRT-CA-IL-*-ES-RECT` 5 üründe kaynağı olmayan basınç, ses, devir, eğri ve ağırlık değerleri kaldırıldı | 5 ürün, 23 değişiklik |
Bu yazımlardan sonra 30 Kasım karşılaştırmasında açık kalanlar: farklı 152 satırın 13'ü yazıldı, 27'sine basınç ya da RECT paketi dokundu, 112'si açık; UnoPIM'de boş 513 alanın 29'u yazıldı, 484'ü açık. Açık kalemlerin karar soruları 7 Aralık'ta OPS'a verildi (KTL-109). Bu ek UnoPIM yeniden okunmadan, paket dosyaları ve 30 Kasım fark listesi eşleştirilerek yazıldı.

## Yazım 2026-12-07 (KTL-122 / OPS-637, KTL-124 / OPS-638; Heatmaster F400 42 ürün; yerel UnoPIM, canlı veritabanına yazım yok)
Paketleri KATALOG hazırladı, OPS sahibin sözüyle koştu. Kalıp aynı: yazım öncesi eski değer kontrolü, tam yedek, ürün başına geri okuma, hedef dışı alan denetimi. Ham çıktılar depo dışında (`C:/tmp/ops632/yazim/ops637-*.txt`, `ops638-*.txt`).
| Paket | Ne yazıldı | Sonuç |
|---|---|---|
| KTL-122 (plan `92eb8f4e`) | Kısa ve uzun açıklama TR/EN, Design İçerik seri kaydından (`26bf110c`, sürüm aa5e) `seriMetni` ile birebir; 21 kardeşte eski metin değişti, 21 ikizde boş alan doldu. Kaynak satırı yalnız Vortice Torrette 2026 EN (194503). Dur koşulları (sürümle çelişen tek sıcaklık, "21 kod", "istek üzerine", 194500/İtalyanca) 0 | 42 ürün, 168 alan; hedef dışı fark 0; yedek 20261207T121539Z; geri okuma 168/168 |
| KTL-124 (plan `e72aa3a6`) | Çekilen akım `absorbed_current_a` 42 (`voltage_v` ile aynı gerilimin sütunu: T 400 V, M 230 V; iki hızlı T4/8 yüksek hız) ve eksik `voltage_v` 32; önce iki aileye birer özellik (f400 ailesine `voltage_v`, slimroof ailesine `absorbed_current_a`). Design İçerik i-8 78 değerin 78'i 194503 s.6–7 ile eşit; 36'sı kural gereği yazılmadı (230 V sütunu 20, 690 V 2, düşük hız 14) | Aile özelliği 2/2; 42 ürün, 74 alan; silme 0; hedef dışı fark 0; yedek 20261207T121827Z; geri okuma 74/74. İkinci yazımdan sonra açıklamalar yeniden okundu: 168/168 |

## Yazım 2026-12-08 (KTL-126, KTL-127, KTL-128 / OPS-640, OPS-641; 13 ürün; yerel UnoPIM, canlı veritabanına yazım yok)
Paketleri KATALOG hazırladı, OPS sahibin sözüyle 10:04'te koştu; kalıp 7 Aralık ile aynı. İzler koşum öncesi bildirilenlerle aynı. Ham çıktılar depo dışında (`C:/tmp/ops632/yazim/ops64x-ktl126-*`, `ops64x-ktl127-*`, `ops64x-ktl128-*`).
| Paket | Ne yazıldı | Sonuç |
|---|---|---|
| KTL-126 (plan `f4bd6a62`) | Heatmaster F400 `max_absorbed_power_w` 8 silme: 15303 (620 W; 194503 s.12 güç eğrisi tepesi 460 W, Design i-24 460,2 W ile teyit) ve iki hızlı 15304–15310 (yeni baskıda çekilen güç yok). 13 kardeşin değeri eski baskının basılı W'ı, 194503 güç eğrisiyle %3 içinde: korundu | 8 ürün, 8 silme; hedef dışı fark 0; yedek 20261208T070152Z; geri okuma 8/8 |
| KTL-127 (plan `2f8080bd`) | VRT-16280 akım 1,0→1,25 A ve ağırlık 7,5→5,3 kg (178112 s.11, 191875 s.61); VRT-17143 akım 0,07→0,11 A (yüksek hız) ve ağırlık 1,25→1,8 kg (193047 s.28). Design İçerik teyitli | 2 ürün, 4 alan; hedef dışı fark 0; yedek 20261208T070243Z; geri okuma 4/4 |
| KTL-128 (plan `9ca867ad`) | AVE-NS4012100 güç 4000→3000 W, akım boş→5,92 A (400 V), ad ve görsel alt metni TR/EN "3kW" (Casals CV092024 s.209); SEA-51203011 ağırlık boş→11 kg; AVE-ENKEC560 `max_static_pressure_pa` boş→672 Pa (aileye özellik eklendi). Adres ve url_key dokunulmadı | Aile özelliği 1/1; 3 ürün, 8 alan; hedef dışı fark 0 (dil alanları dahil); yedek 20261208T070331Z; geri okuma 8/8 |

## Yazım 2026-12-08 öğleden sonra (KTL-131 ölçümü, KTL-132 yazımı; yalnız en_US ad; yerel UnoPIM, canlı veritabanına yazım yok)
Ölçüm (KTL-131 ile KTL-132 kuru koşusu, canlı UnoPIM salt okuma): toplam 1307 ürün (15 Kasım dökümünde 1165 vardı), en_US adı boş ürün 0. Bulunan sorunlar:
- 46 İngilizce adda Türkçe iz var.
- 100 adda "d/dk" birimi geçiyor.
- 211 adda ondalık ayırıcı virgül.
Paketi KATALOG hazırladı, OPS sahibin sözüyle 14:07-14:18 arasında koştu. Ham çıktı depo dışında (`C:/tmp/ktl132/`: plan, kuru koşu, sahte sınama, rapor, önceki değerler).
| Paket | Ne yazıldı | Sonuç |
|---|---|---|
| KTL-132 (plan `5f3e26c4`, önceki değerler `5280929a`) | Yalnız `en_US.name`, üç grup. 26 ad çevrildi; kaynak Design katalog `urun.e`, UnoPIM kardeşlerinde karşılık 0. 100 adda "d/dk" → "rpm". 118 adda yalnız ondalık virgül noktaya çevrildi; binlik ayıraç (,ddd) dokunulmadı. tr_TR, SKU, url_key ve adres_tr/en dokunulmadı. Tasarım kıyası: değişen 218 mekanik adın 155'i tasarımda zaten düzeltilmiş, 63'ünün tasarımda EN adı yok, eski yazımla duran 0. Paket dışı: 20 Vortice MPC ED F400 "(kısa gövde)" adı; terim kaynağı yok, tasarıma iletildi | 244 ürün, 244 alan; silme 0; hedef dışı fark 0; yedek yedek-20261208T111223Z; geri okuma 244/244 (OPS); KATALOG'un bağımsız `oku` koşusu da 244/244 |

## Hüküm (09-29)
441 ürün, tek kanal → ayrı PIM zorunlu değil; asıl acı veri disiplini. UnoPIM YEREL TEZGÂH olarak devam, yazma kolu açılmaz. 4 hafta koşulu (~10-27): 24 boş ürün + 2 hafta fark 0 + challenger 5 koşulu; sağlanmazsa Supabase tabloları.
## Ölçülmedi
Sunucu bedeli, Akeneo destek bitişi, ERP ürün kartı yeteneği.
## Yeniden ölçme tetikleyicisi
Pazaryeri/çok kanal, tedarikçi beslemesi, ikinci kişi ürün girişi, binlerce ürün; 4 hafta sonu.

## KARAR 184 (Recep 2026-09-29 14:17)
UnoPIM = KATALOG penceresinin işi (dondurma 165 kalkınca KATALOG açılır). Görsel ekleme dahil ürün içeriği UnoPIM tarafında halledilecek (Recep). 4 haftalık koşul KATALOG açıldığı gün başlar: 24 boş ürün + 2 hafta fark 0; canlıya yazma kolu challenger 5 koşulu kapanmadan açılmaz; tek yazıcı ihlali (admin form/CSV/kategori ekranı PIM alanlarına yazıyor) KATALOG açılışının ilk işi. Görsel yönetimi UnoPIM DAM ile mi, site kovası ile mi: KATALOG açılışında ölçülür (ADMIN kategori görsel yükleme kusuru buna göre şekillenir).
