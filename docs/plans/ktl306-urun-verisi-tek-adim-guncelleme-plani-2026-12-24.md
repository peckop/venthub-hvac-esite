# KTL-306 · Ürün verisi değişince siteyi tek adımda güncelleme planı (OPS-910) — sürüm 2

> **Kayıt:** Kanban KTL-306 · OPS-910 · **Tarih:** 2026-12-24 · **Durum:** PLAN (kod yok; kabul bekliyor) · **Sürüm 2:** bağımsız çürütmenin (`ktl306-plan-red-team-2026-12-24.md`, hüküm KOŞULLU, 3 kritik 6 yüksek) bulguları işlendi.
> **Yöneten cetveller:** `docs/standards/pim-hatti-standard.md` (§8 değer kaynağı ve üçlü kontrol; **sürüm 1 bunu atlamıştı**), `docs/standards/catalog-ingestion-standard.md` (§6.3 kaynak dizini, §6.9 kaynak dosya özeti kapısı), `docs/standards/csv-import-export-standard.md`, `docs/standards/arac-envanteri-standard.md` (AXIOM 3).
> **Öncül:** OPS-911 genel yazıcı `scripts/db/product-data/veri-paketi-yaz.mjs` (PR 3691, ilk paket KTL-305).
> **YÖNTEM:** önce plan → çürütme → düzeltme → yeniden çürütme → dilim kartları.
> **ÖNCEKİ ÇALIŞMA:** KTL-80 `unopim-donustur.mjs` · KTL-83 `tasarim-unopim-fark.mjs` (anlık görüntü yaşı kapısı, `BOZMA=1` bozma testi) · HRT-160 `urun-veri-cek.mjs` (yalnız sayfalama/kesin sayı deseni; eski `products` tablosunu okur) · REC-357 plan ve `scripts/pim/unopim-kopru.cjs` · OPS-256 (245 betik) · OPS-911 betik ölçümü · **`scripts/db/product-data/ktl280-yazim-sonrasi-kontrol.mjs`** (24 Aralık: prototip ↔ canlı karşılaştırması: teknik, eğri, seri adı, açıklama, `icerik`, `seri_kaydi`; boşları gerekçeli/gerekçesiz ayırır) · **`scripts/icerik-hatti/icerik-uclu-kontrol.mjs` + `icerik-uclu-kabul.mjs`** (22 Aralık: İçerik ↔ UnoPIM ↔ canlı, özet kilidi, `BOZMA=1`, kilitli istisna kaydı). Sürüm 1 son ikisini atlamıştı; yeni bir karşılaştırıcı yazılmaz, bu ikisi birleştirilir (§8 D3).

## 1 · Sorun ve ölçülen zemin

Ürün verisi değişince her değişiklik için yeni bir program yazılıyor. Ölçüm (24 Aralık, master 3484b9f97; çürütmede doğrulandı):

| ölçüt | sayı |
|---|---|
| `scripts/db/product-data` yazıcı (`*-yaz.mjs`) | **58** |
| `*-motor.mjs` | 10 |
| `*-kurallar.mjs` / veri dosyası (manifest json) | 55 / 65 |
| `--apply` taşıyıp adı `-yaz` olmayan yazıcı | 10 (`airdoor-akim-fix`, `content-write`, `family-description-write`, `identity-fix`, `katalog-kisa-ad`, `lineo-quiet-ses-fix`, `radon-ca-rm-fix`, `seat-content-write`, `seat-net-agirlik-fix`, `t138-model-split`) |
| **kaldırma planının evreni** | **68** (58 + 10), ad deseni değil "canlıya yazma bayrağı taşıyan betik" ölçütüyle |
| elle eklenen canlı ürün | **0**: `katalog_model.kaynak` 1306 modelin hepsinde `unopim`; `katalog_*` yazımlarında panel kaynaklı kayıt 0 (çürütmede ölçüldü) |

OPS-911 yazım programını veri dosyasına indirdi. Kalan boşluk: veri dosyasını kim, hangi kaynaktan, hangi güvenceyle üretiyor?

## 2 · Hedef: tek rapor komutu + tek yazıcı

```
veri-farki-uret   (SALT OKUMA: kuru koşu raporu; paket taslağını git DIŞI çıktı klasörüne yazar)
   kaynakları oku (özet kapısı) → canlıyla karşılaştır → sınıfla → rapor + A1 taslağı
        │ (OPS karar verir; onay numarası; taslak dosyası paketler/ altına OPS onayıyla, özet onayli-ozetler.json'a OPS onayından SONRA girer)
        ▼
veri-paketi-yaz.mjs --paket <ad>   (OPS-911; yazım yalnız OPS penceresinde, donmuş paket dosyasıyla)
```

**Sarmalayıcı yok** (sürüm 1'in `veri-guncelle.mjs`'i çıkarıldı): yazımda üretim adımlarını yeniden koşmak onaylı özeti bozar ya da işi boşa çıkarır. Yazım her zaman onaylı, donmuş paket dosyasıyla doğrudan `veri-paketi-yaz.mjs` üzerinden yapılır.

## 3 · Değer kaynağı: iki cetvel çelişiyor, tek karar gerekir (OPS'a)

| cetvel | ne diyor |
|---|---|
| `pim-hatti-standard.md` §8 | UnoPIM merkezdir; değer kaynağı **yalnız İçerik klasörüdür** (`venthub-pdf-ingestor/icerik-kaynak/`, `SHA256.json` kilitli); `katalog-2026-10-04.json` ve eski özet dosyası **değer kaynağı olamaz** (yalnız seri adı ve sıra). Her değer önerisi dört sütun taşır: İçerik değeri + belge sayfası · UnoPIM değeri · canlı değer · sitenin okuduğu alan; biri eksikse öneri kabul edilmez. |
| `catalog-ingestion-standard.md` §6.9 | prototipten okuyan paket kabul edilir; kaynak dosya özeti kapısı ister; tek kaynak klasörü `C:/tmp/prototip-icerik-2026-12-24/assets`. |

Bugünkü paketler (`ops873`, `ktl270`, `ktl278`, KTL-305) `urun[sku].t` ya da prototip seri dosyalarından okudu. Çürütme: bu, §8'in yasakladığı dosya olabilir; çelişki çözülmeden "kaynak seçimi yeni karar değildir" denemez.

**Önerim (karar OPS→Recep):** prototip değerin **kaynağı değil adayıdır**. Her teknik satır (a) kaynak dizininde / İçerik sayfasında birebir doğrulanmış olur, (b) UnoPIM değeriyle çelişmez, (c) sitenin okuduğu alana karşılık gelir; `paketIhlalleri` bu dört sütundan eksik olanı REDDEDER. Karar iki cetvele aynı PR'da yazılır. **Karar çıkmadan D2/D3 başlamaz.** Bu karar KTL-305 paketini de etkiler (§11).

## 4 · Fark sınıfları ve onay

| sınıf | anlam | yazılır mı | onay |
|---|---|---|---|
| **A1 · güvenli doldurma** | canlı hücre boş, kaynak dizininde/İçerik'te birebir doğrulanmış, UnoPIM ile çelişmiyor, denetim izinde ve hariç dosyalarında **hiç elenmemiş** | evet; taslak paket üretilir | paket başına tek onay numarası, toplu |
| **A2 · şüpheli boş** | canlı boş ama kaynak doğrulanmamış / UnoPIM'le çelişiyor / elenmiş | **hayır**, yalnız liste | kart + karar |
| **B · dolu-farklı** | canlı dolu, kaynaktan farklı | hayır; satır satır liste (İçerik değeri+sayfa · UnoPIM · canlı · site alanı) | ayrı onay; `beklenen_eski` kilidi; UnoPIM çelişkisi önce Recep'e tek soru; **B için paket üreten komut D3'ün açık kalemidir** (§8) |
| **C · canlıda yok** | kaynakta var, canlıda yok | hayır, bu akışın dışında (açma planı + kuru koşu engel raporu) | ayrı kart |
| **D · yalnız canlıda** | canlıda var, kaynakta yok | **asla** dokunulmaz | listelenir (bugün elle ekleme vakası 0, kural bedava) |
| **E · kayıtlı istisna** | bilerek farklı | atlanır | §6 |

**Elenmiş değer geri gelmesin (K2):** canlıda boşluğun iki anlamı vardır: hiç girilmedi, ya da yanlış olduğu için silindi/elendi. Çürütmede ölçülen: denetim izinde teknik hücresi silinmiş ve bugün hâlâ boş **137 hücre** (`insulation_class` 78, `max_ambient_temp_c` 32, `noise_lpa_3m_db` 23, `max_total_pressure_pa` 3, `absorbed_current_a` 1), hariç dosyalarında 177 elenmiş içerik öğesi (`ops879` 115, `ops880` 58, `ops881` 4; ops881'in dört giriş metni bugün canlıda boş). Üretici bu iki kümeyi **zorunlu girdi** olarak okur; içindeki her hücre otomatik A2'ye düşer. `teknik-degerler-2026-11-03.json` bu 137'nin 33'ünde dolu ve **yanlış anlamlıdır** (22 modelde elektrik koruma sınıfı "II"/"I (topraklama gerekli)" ısıl sınıf alanına, 11 modelde "80 (istek üzerine 120)" sıcaklığı düşer). ktl270'in `^Class [BFH]$` gibi değer desenleri paketin `alan_kurallari` bölümüne taşınır.

**Regresyon kolu (kabul şartı):** denetim izindeki 137 hücre ve ops881'in 4 giriş metni üretici çıktısında **A1 olarak 0** çıkmak zorundadır.

**Eşikler (öneri, ölçüme dayanmıyor; OPS değiştirir):** A1 paketi en çok 2000 hücre (ölçülen en büyük 1475); B en çok 200 satır. Asıl sınır hücre sayısı değil, kaynak dizininde doğrulanmış satır oranıdır (OPS-873: 62 hücreden doğrulanmayanlar çıkarılınca 59).

## 5 · Kapsam dışı (bilerek)

- Ürün açma/kaldırma, slug, ad (C sınıfı ve kimlik alanları): yapısal karar; kuru koşu engel raporu okunmadan sorulmaz (KATALOG dersi KTL-109/114).
- UnoPIM'e yazım: bu akış yazmaz. Ayrı kart ve onay.
- Eğri grafikten nokta okuma (KTL-7): okuma işi; okunmuş değer kaynak dosyaya girer.
- `scripts/icerik-hatti` altındaki yazıcılar: sayımı D5'te, kaldırması ayrı kart.
- Aynı anda iki yazımın yarışması: Edge/RPC tarafı (§8 D1a son denetim yalnız tespit eder).

## 6 · Bilerek ayrı tutulan değerler: ikinci liste AÇILMAZ

Sürüm 1'in yeni `istisnalar.json` önerisi geri çekildi (çürütme K3): mevcut **`scripts/icerik-hatti/icerik-uclu-kabul.mjs`** istisnayı (İçerik, UnoPIM, canlı) **üçlüsüne kilitler**; üçünden biri değişirse kayıt eşleşmez ve satır yeniden kırmızı olur; neden ve kanıt dosyası testle zorunludur. VRT-41154 orada zaten kayıtlı. Yapılacak: bu biçim `tablo` ve `hucre` alanlarıyla genişletilir (teknik dışı hedefler için), kaynak değeri kilitli kalır, "SEAT 35'in 7 modeli", "Notus 2", "SEAT 50 debi/basınç" gibi grup satırları SKU × kolon olarak tek tek yazılır. Kayıtlı istisnalar (kart notlarından): VRT-41154 akım, Lineo ES/Quiet ES emiş ↔ gövde ses ayrımı (OPS-796 iptal), `size_c` H harfi (OPS-797 iptal), SEAT 35 yedi model ve Notus iki model eğri, NIC-11909 ve SEA-51253300 (OPS-908), bilerek boşaltılan Quadro/SEAT 50 değerleri (KTL-242/247), Nordik HVLS `voltage_v` (OPS-878).

## 7 · Kaynak yokken, bayatken, servis kapalıyken

- Kaynak dosya yok ya da özeti farklı: §6.9 kapısı **durur** (çıkış 2); fark listesi üretilmez, eski liste "bayat" damgası alır; otomatik indirme yok, kaynak klasörü OPS emriyle bildirilir. Anlık görüntü yaşı KTL-83 kuralıyla (7 gün) uyarır.
- UnoPIM yerel Docker kapalı: UnoPIM sütunu "ölçülemedi" yazılır; **bu durumda öneri dört sütun şartını sağlayamayacağı için A1 üretilmez** (yalnız rapor). UnoPIM servisini başlatma/durdurma bu akışın işi değildir (OPS koşarken ortak servise dokunulmaz dersi).
- Canlı okuma: 500'lük sayfalar, kesin sayı önce, sayfa arası bekleme; 1000 satır tavanı sessiz eksik döndürmez (HRT-160 deseni).

## 8 · Uygulama dilimleri ve 68 eski programın akıbeti

**Genel yazıcının bugünkü sınırı (çürütmede ölçüldü, PR 3691):** yalnız `katalog_model.teknik`, `katalog_aile.olcu_cizimi`, `katalog_aile.seri_kaydi`; `hucreAyir` en çok iki parça (`kolon.alan`). Aşağıdaki matris D1'in kapsamıdır; her hedef ya yazıcıda desteklenir ya da açıkça kapsam dışı yazılır (test bunu sınar).

| hedef | bugün yazıcıda | D1 sonrası |
|---|---|---|
| `katalog_model.teknik.<alan>` | evet | evet |
| `katalog_aile.olcu_cizimi` (bütün kolon) | evet (`alan: null` dalı) | evet |
| `katalog_aile.seri_kaydi` | evet | evet |
| `katalog_aile.aciklama_tr/en`, `kisa_ad_tr/en` | **hayır** | D1a (düz kolon) |
| `katalog_model.sira`, `kisa_aciklama_tr/en` | **hayır** | D1a (düz kolon) |
| `katalog_ozellik` etiket/grup | **hayır** | D1a (anahtar sütunu `anahtar`) |
| `icerik_yazi` EN alanları | **hayır** | D1a (anahtar sütunu `slug`; ölçülecek) |
| `katalog_ust_aile.icerik.<iç içe>` | **hayır** (iki parçalı adres yetmez) | D1c derin yol ya da kapsam dışı |
| `katalog_model_kademe` (satır, `egri_pq`, ses) | **hayır**; bileşik anahtar `(model_id, kademe_no)`, SKU→`model_id` çözümü, ekleme ve arşivleme | D1b ayrı dilim; küçük ek değil |

| dilim | iş | bağımlılık |
|---|---|---|
| **D5** | **68 betiğin akıbet tablosu (hemen başlar):** yazıldı mı (yedek dosyası, kart, canlı doğrulama), yazım tarihi, bekleyen mi; "kim içe aktarıyor" ve "kim dosya olarak okuyor" ayrı sütun (ktl280 manifestleri ve hariç dosyaları diskten okur); 65 veri dosyası ve `yedek-denetim-kurallari`, `ktl236/238/239-kurallar`, `ktl247-motor`, `yayin-paketi-yaz` ortak bağımlılıkları; **yedek dosyalarının gerçek konumu** (ölçülmedi); `scripts/icerik-hatti` yazıcı sayımı | bağımsız |
| **K1 kararı** | §3 çelişkisi (OPS→Recep) | D2, D3'ü bekletir |
| **D1a** | düz kolonlar (matris) + son denetime `fark.eski` karşılaştırması (RPC `teknik` kolonunu bütün olarak değiştirir, eski değer koşulu yok: eşzamanlı yazım sessizce ezilir; yarım kalan dilimde çok yedekli geri alma tanımı) | OPS-911 birleşmiş |
| **D1b** | `katalog_model_kademe` bileşik anahtar, ekleme/arşivleme, geri alma | D1a |
| **D3a** | **birleştirme:** `ktl280-yazim-sonrasi-kontrol` + `icerik-uclu-kontrol` tek fark üreticiye (yeni üçüncü karşılaştırıcı YOK; eski ikisi aynı PR'da emekliye ayrılır); yalnız teknik hücre; A1/A2 ayrımı, zorunlu girdiler (137 hücre, hariç dosyaları), dört sütun şartı, kabul listesi genişletmesi (§6) | K1, D1a |
| **D3b** | B için paket üreten komut (`beklenen_eski` kilitli); `olcu_cizimi` ve `katalog_ozellik` etiketi bu yoldan | D3a |
| **D3c** | kademe/eğri ve öteki adaptörler (seri kaydı, açıklama, kısa ad, sıra, üst aile içeriği) | D1b, D3a |
| **D6…** | kaldırma dalgaları (aşağıda), her dalga ayrı kart/PR | D5 |

**Kabul ölçütü (D3 için, sürüm 1'in "A=0" ölçütü yanlış önermeye dayandığı için değiştirildi):**
1. Yazılmış paketlerin KENDİ hücreleri "zaten aynı" çıkar; geri kalan her A1 satırı gerçek yeni aday olarak gerekçeli listelenir; beklenen sayı sabitlenir. KTL-305'in hücreleri PR 3691 yazılıp doğrulanınca fikstüre eklenir (bugün canlıda boş).
2. Regresyon kolu (§4): 137 silinmiş hücre + ops881 dört giriş metni → A1 **0**.
3. Her adaptör için en az bir bozma kolu (`BOZMA=1` deseni): bir değer bozulunca üretici yakalamazsa KIRMIZI; boş çıktı veren üretici de KIRMIZI (A1+A2+B+E toplamı kaynak satır sayısına eşit olmalı).
4. Üretici `onayli-ozetler.json` dosyasına **hiç yazmaz** (test).

**Taslak paket yeri (Y2):** üretici taslağı git dışı çıktı klasörüne yazar; `paketler/` altındaki her dosya onaylı paket sayılır ve CI özet kaydı arar. Taslak OPS onayından sonra `paketler/` altına girer, özeti `onayli-ozetler.json`'a aynı PR'da OPS onayı ve numarasıyla işlenir. İstisna listesi `paketler/` altına konmaz (§6).

### Kaldırma düzeni (AXIOM 3'e uygun; hiçbir program tek taramayla silinmez)

1. **D5 tablosu** (yukarıda).
2. **Başlangıç durumu:** envanterdeki `AKTIF` cetvelin `durum` kümesinde yok (kümeler: KAL · KAL-KAPISIZ · OLU-ADAY · OLU-DOGRULANDI · CIKTISI-REDDEDILDI · KARANTINA · SILINDI · OLCULEMEDI). Yazılmış paketler geri alma penceresi dolana dek **KAL** kalır; pencere dolunca **OLU-ADAY** olur ve **14 gün içinde** ikinci göz (katalog-dogrulayici) hüküm verir (INV-ARAC-3: OLU-ADAY 14 günden eski olamaz). Sürüm 1'in "30 gün OLU-ADAY" adımı bu yüzden değişti.
3. **Geri alma penceresi:** koruması gereken şey program değil (git geçmişi geri getirir), **yedek dosyasıdır** (`--cikti` klasörü). D5, yedeklerin yerini ve saklama süresini yazar; pencere süresi (öneri 30 gün) bu ölçüme göre kesinleşir. Gerçek geri alma sayısı ve gecikmesi ölçülmedi.
4. **Yazılmamış bekleyen paketler:** önce veri dosyasına çevrilir (kuru koşu çıktısı eski programla birebir aynı olmalı: karşılaştırma testi), sonra eski program adım 2'den geçer.
5. **Ortak dosyalar:** `ktl239-kurallar` (12 yerden içe aktarma), `ktl236-kurallar` (10), `ktl238-kurallar` (9-10), `yedek-denetim-kurallari` (klasörde 7 + `scripts/icerik-hatti` içinde 2), `ktl247-motor`, `yayin-paketi-yaz`, `_ops-onay.mjs`, `_kaynak-ozeti.mjs`: kuralları önce adsız ortak modüle taşınır, sonra çağıranlar silinir; manifestlerin akıbeti D5 tablosunda tek tek yazılır (`ktl280` bunları diskten okuduğu için ktl280 emekliye ayrılmadan manifest silinmez).
6. Her PR'da en çok 10 program; envanter satırı aynı PR'da güncellenir; PR gövdesinde "çağıranı yok, yazım tarihi, pencere bitti" kanıtı; silme yalnız Recep onayıyla.
7. **Kapı notu (ARAC'a ayrı kart):** `INV-ARAC-3` testinin gerçek belgeyi ölçen kolu `--bugun 2026-09-07` sabit tarihle koşuyor; 2026 Aralık/2027 satırlarının yaşı negatif çıkar, bayatlık yakalanmaz. Bu yüzden "INV-ARAC yeşil" tek başına kanıt sayılmaz; kaldırma PR'ları gerçek tarihle elle ölçüm taşır.

## 9 · Çürütme

Bağımsız red-team raporu: `docs/plans/ktl306-plan-red-team-2026-12-24.md` (hüküm KOŞULLU: 3 kritik, 6 yüksek, 6 orta, 1 düşük). Bu sürümün işlediği bulgular:

| bulgu | nerede işlendi |
|---|---|
| K1 cetvel çelişkisi, dört sütun şartı | başlık, §3, §4 (A1), §7 |
| K2 elenmiş/silinmiş değerler geri gelir | §4 (A1/A2, 137 hücre, hariç dosyaları, regresyon kolu) |
| K3 istisna şeması kaynak saklamıyor, yinelenen liste | §6 (ikinci liste açılmaz, `icerik-uclu-kabul` genişletilir) |
| Y1 yazıcı kapsamı, `$tam` yanlış | §8 matris (D1a/D1b/D1c) |
| Y2 `paketler/` ve taslak | §8 taslak yeri |
| Y3 kabul ölçütü yanlış önerme | §8 kabul ölçütü yeniden yazıldı |
| Y4 OLU-ADAY 14 gün, sabit tarih | §8 kaldırma 2 ve 7 |
| Y5 ortak dosyalar eksik | §8 kaldırma 5, D5 sütunları |
| Y6 ktl280 ve üçlü kontrol atlanmış | başlık ÖNCEKİ ÇALIŞMA, D3a |
| O1 sarmalayıcı | §2 (sarmalayıcı çıkarıldı) |
| O2 eşzamanlı yazım | D1a son denetim `fark.eski` |
| O3 elle ekleme ölçüldü | §1, §4 D |
| O4 sayımlar | §1 (55 kural, 68 evren) |
| O5 yedek dosyası | §8 kaldırma 3 |
| O6 B yolu | D3b |
| D1n eşikler | §4 (öneri olarak işaretli, oran ölçütü) |

Çürütülemeyen/ölçülemeyen: A sınıfının toplam büyüklüğü (üretici yok), yedek dosyalarının yeri, KTL-270/278/300'ün hücre hücre yazım durumu, 137 hücrenin her birinin silinme gerekçesi (kart notlarında; denetim izi yalnız silindiğini gösterir), her hedef kolonun canlı RPC yazma hakkı. **Yeniden çürütme** sürüm 2 için yapılacaktır (plan kabulünden önce).

## 10 · Kabul ettirilecekler

1. **Tek karar (yapısal):** değer kaynağı kuralı (§3): prototip aday mıdır, kaynak mıdır? Önerim aday.
2. §4 sınıfları (A1 toplu / A2-B-C-D dokunulmaz ya da satır satır) ve §8 kabul ölçütü.
3. §8 kaldırma düzeni: KAL → pencere → OLU-ADAY (14 gün) → ikinci göz → karantina → Recep'in silme onayı.
4. D5 kartının hemen açılması; D1a'nın OPS-911 birleşince açılması.

## 11 · Bu plandan KTL-305 paketine düşen (PR 3691)

KTL-305 satırları prototip seri dosyalarından okundu ve her satırda kaynak ile alıntı var; ama §3'ün dört sütunundan **UnoPIM değeri ve sitenin okuduğu alan sütunu pakette yok** (güç hücreleri için UnoPIM'deki alan farklı: `permissible_motor_power_w`, site `rated_power_w` okuyor; KTL-301'de ölçüldü). Ayrıca denetim izindeki 137 silinmiş hücreden `absorbed_current_a` olan **1 hücrenin KTL-305'in 14 akım satırı içinde olup olmadığı ölçülemedi** (denetim izi okuması bu oturumda otomatik moddan engellendi). Karar §3 çıkana ve bu hücre kontrol edilene dek KTL-305'in yazım onayı için OPS'a bu iki çekince bildirildi.
