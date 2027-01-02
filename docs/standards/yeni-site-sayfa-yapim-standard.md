# Yeni Site Sayfa Yapım Standardı — v1.0

> **Ne yönetir:** Yeni sitenin (`apps/site`) her vitrin ve panel sayfasının nasıl yapılacağı: şartname (kod öncesi), kod (şartnamenin tüm satırları),
> kabul (tek yan yana ölçüm). Sayfa şartnamesiz kodlanmaz.
> **Niçin var:** 21 Aralık 2026'da sayfalar parça parça ilerliyordu: bir dilim yazılıyor, "sayfa açılıyor" deniyor, prototiple fark sonradan ölçülüyordu
> (markalar sayfası ve arama sayfası ilk ölçümde prototipten uzaktı: kart ızgarası 3 sütun yerine 6, filtre paneli, sayfalama, kırıntı yoktu). Recep itirazı
> OPS-786'yı doğurdu. Bu cetvel parçayı kaldırır: önce eksiksiz döküm, sonra tüm satırlar, sonra tek ölçüm.
> **Sahibi:** TASARIM
> **Kayıt:** OPS-786 (Recep talimatı, 21 Aralık 2026) · TSR-151
> **Son doğrulama:** 2026-12-22 (S3a şablon adı kuralı, OPS emri; önceki: 2026-12-21 (ilk uygulama: TSR-149 markalar, arama, ana sayfa tablosu; şartname kartı biçimi bu tablodan çıkarıldı))
> **İlgili cetveller:** `yeni-site-standard.md` (kalıcı kurallar, dosya sahipliği; ALTYAPI) · `execution-method-standard.md` (§8 tam iş, emirde YÖNTEM satırı)
> · `is-kayit-duzeni-standard.md` (kart ve KAYNAK/CETVEL bloğu) · emsal: OPS-683 teklif modülü devir paketi (`defter/yeni-site-gecis.md`).

---

## 1. Kapsam

**S1 — Kapsam:** `apps/site` içindeki her vitrin sayfası ve her panel (ERP) ekranı. Tek bileşen ya da tek bölüm değişikliği (bir bileşenin boşluğu, bir hata)
şartname gerektirmez; ama sayfanın yapısını, bölüm sırasını, bir düğmeyi ya da bağlantıyı ekleyen/kaldıran her iş, sayfanın şartnamesindeki satıra bağlanır.

**S2 — Prototip tek kaynaktır:** Venthub New (`onizleme.venthub.com.tr/vitrin/templates/<sayfa>/<Sayfa>.dc.html` ve tasarım sistemi paketi). Canlı site
(`venthub.com.tr`) ve eski kod kaynak değildir. Prototipte cevabı olan bir konu Recep'e sorulmaz; prototipte olmayan ya da gerçek verisi eksik olan konu
tek cümleyle OPS üzerinden sorulur.

## 2. Şartname (kod öncesi, TASARIM çıkarır)

**S3 — Çıktı:** Sayfa başına **tek kart**, kartta tek not: satır numaralı tablo. Kart numarası sayfanın adına bağlıdır (örnek: "TSR-150 · seri, model,
grup, tür"). Şartname bitmeden sayfaya kod işi verilmez (S13).
**S3a — Şablon adı ilk satırdır:** Her şartname dökümünün ilk satırı, prototip rota tablosundaki şablon adıdır (`surec/bolme-plani.json` hedefi; dosya depoda değil, Venthub New projesinde; kanıt yoluyla); başka şablondan çıkarılan döküm geçersizdir. Olay: 22 Aralık 2026'da teklif onay ekranının dökümü eski şablondan (TeklifOnay) çıkarıldı, rota tablosu TeklifOnayYeni'yi gösteriyordu; onay geri alındı.
**S3b — Kaynak satırları başlıkta zorunlu (24 Aralık 2026, ALT-404):** Şartname başlığı iki satır daha taşır: `görünüş: <prototip dosyası>` ve `mantık: <canlı sitedeki dosya ya da yok>`. Mantık kaynağı bölüme göre `yeni-site-standard.md` Y28 tablosundadır (vitrin ve panelde canlı sitenin kodu uyarlanır; ERP'de prototip, "mantık: yok" yazılır). Satırı olmayan şartname eksik sayılır.
**Geçiş (21 Aralık 2026):** şartname biçiminde olmayan mevcut döküm (örn. TSR-149 markalar ve arama özet tablosu, URN-202'nin prototip DOM dökümü) TASARIM tarafından bu cetvelin
biçimine (S5) çevrilir; çevrilene kadar o sayfaya yeni kod işi verilmez, düzeltme küçükse (tek satır, hata) sahibi satır numarasını sonradan bağlar.

**S4 — Ölçüm:** Prototip, Chrome'da, **1366×900 ve 375×812**, aynı sabit veriyle. Her bölümde `getBoundingClientRect` dökümü (üst, yükseklik, genişlik),
yazı boyutu ve ağırlığı, öğe sayıları. Ölçüm kuralları:

- Her ölçümden önce `innerWidth` okunur; pencere kendiliğinden 1024'e düşebilir, o turun sayıları atılır.
- Tarayıcı emülasyonunda 375 isteği 376 verebilir; sayfa genişliği pencere genişliğine eşitse taşma yoktur.
- Sayfaya geçici stil eklenirse (örn. `content-visibility: visible`) taşma ve yükseklik **ölçülmez**; ölçüm artefaktı olur (TSR-149 A1: çalışanın eklediği stil sayfayı 392 px gösterdi, yayında 376'ydı).
- Yükseklik ölçmeden önce sayfa sonuna kadar kaydırılır, görsellerin yüklenmesi (`img.complete`) beklenir ve en üste dönülür: `loading="lazy"` görseller yüklenene dek 0 px sayılır ve bölüm yüzlerce px kısa çıkar (URN-372: Nicotra RDH "Ölçüler" 215 ↔ 1952 px görünüp kaydırınca 1928 px çıktı; kaydırmadan yapılan ölçüm geçersizdir).
- Çerez şeridi kapatılır; durum bağımlı öğeler (liste tepsisi, bildirim) sabit veriyle ölçülür ya da "durum bağımlı" diye yazılır.

**S5 — Satır içeriği.** Her satır şu sütunları taşır:

| Sütun | İçerik |
|---|---|
| No | Sayfa harfi + sıra (örn. `GR-12`); numara bir kalemdir, liste kapanana kadar değişmez |
| Bölüm | Bölümün prototipteki adı ve sırası (yukarıdan aşağı) |
| Öğe | Düğme, bağlantı, görsel, yazı, çip, giriş alanı; her biri ayrı satır |
| Hedef / davranış | Bağlantının gittiği adres (yoksa "hedefsiz `#`"), düğmenin yaptığı iş |
| Ölçü 1366 | Yükseklik, sütun sayısı, genişlik, yazı boyutu |
| Ölçü 375 | Telefon görünümü: sütun, yükseklik, kaydırma, gizlenenler |
| Durumlar | Boş, yükleniyor, hata, seçili, hover/odak; olmayan durum "yok" yazılır |
| Veri alanı ve kaynağı | Gösterilen alan (örn. `seriSayisi`) ve nereden geldiği (tablo/sütun, yükleyici, sözlük anahtarı, sabit) |
| Sahip | TASARIM / URUN / SATIS / KATALOG / veri-Recep (tek sahip; ikinci sahip ayrı satır). KATALOG: ürün verisinin kendisi (model adı, sayım, görsel eksikliği); URUN kodu düzeltemez, kart KATALOG'a açılır |
| Bilinçli fark | Prototipten ayrılan yer ve **kaynağı** (Recep kararı + tarih, yasal metin, erişilebilirlik); yoksa boş |
| Canlı kıyas | Yeni sitedeki bugünkü hâl (ayrı sütun; şartname canlıya göre değil prototipe göre yazılır) |

**S6 — Şartname canlı fark tablosu değildir.** Eksiksiz bir döküm olmalı; canlıda zaten doğru olan satır da yazılır (eşit). Aksi hâlde kabul ölçümünde
"eksik satır" sorusu çıkar.

**S7 — Veri uydurulmaz.** Numara, adres, yanıt süresi, adet, sertifika gibi kaynağı olmayan değer şartnameye "veri-Recep" sahibiyle girer; kodda taşınmaz.

**S8 — İki ayrı kural, karıştırılmaz** (21 Aralık 2026, OPS düzeltmesi):

- **Hedef sayfası henüz olmayan bağlantı:** prototipte görünüyorsa yeni sitede de **görünür** kalır (önizleme müşteriye açık değil; 404 kabul). Uydurma
  hedef konmaz. Bağlantı yeni sitenin menüsündeyse canlı menü testi (`yeni-site-standard.md` Y24) 404'te kırmızı verir: adres
  `apps/site/e2e/bekleyen-menu.ts` listesine, açık Ürün kartıyla tam adres olarak eklenir; "404 kabul" yalnız menü dışı bağlantı içindir.
- **Kiracı ya da veriye bağlı öğe** (örnek: WhatsApp, Ara): önizlemede prototipteki her öğe görünür; veri (numara) yokken de görünür kalır, değer yerine — ya da
  prototipteki boş hâl çizilir; numara uydurulmaz. (21 Aralık akşamı kararı; önceki "çizilmez" satırının yerini alır. Örnek: Destek acil kartı, TSR-196.)

Şartnamede iki durum ayrı yazılır: "hedefsiz görünür" ve "veriye bağlı görünür (veri yoksa: —)".

## 3. Kod

**S9 — Şartnamenin TÜM satırları** sahiplerince kodlanır. Dilim büyüklüğü serbest; ara ölçüm ve "sayfa açılıyor = bitti" yoktur. Dosya sahipliği
`yeni-site-standard.md` Y1'dedir; başka sahibin dosyasına dokunmak gerekiyorsa o satır sahibine devredilir ya da OPS'a yazılır.
Şartnamesi henüz çıkmamış sayfa için **bileşen düzeyi iş** (sayfadan bağımsız katman: liste, kıyas, teklif kabuğu, DS bileşeni) başlayabilir; **sayfaya bağlama** şartnameden sonra yapılır.

**S10 — PR gövdesi** şu satırı taşır: `Şartname: <kart> · satırlar: n-m`. Kapsam dışı kalan satır gövdede "bu PR'da değil: <satır no> (sahibi, kart)" diye yazılır. Sayfa birden çok PR ile geliyorsa **son PR** gövdesine "Kalan satır: yok" yazar; kabul ölçümü (S12) bu PR'dan sonra istenir.

**S11 — Sapma:** Kod şartnameden ayrılacaksa önce şartname satırı güncellenir (kaynağıyla); sessiz sapma hatadır.

**S11a — Hareket, kaydırma ve açılma işi (TSR-324b).** Kod yazılmadan önce işe karışan parçalar (site başlığı, yapışık şeritler, hedef eleman, kaydırma kabı) ve her birinin SON HÂLİ yazılır. Önce son hâl belirlenir, hareket oraya tek hamlede gider; hedefi tahmin edip bitişte düzelten kod (zamanlayıcıyla yeniden ölçme, "ikinci tur" kaydırma) yazılmaz. Birbirini tetikleyen parça varsa (kaydırma → başlık gizlenir → yapışık şerit kayar) tetiklemeyi sahibine bildiren açık sözleşme kurulur (örnek: `vh-baslik-tut`). PR'da gerçek tarayıcı ölçümü şarttır; birim testi bunun yerine geçmez: gövdeye 1604 ve 375 için ölçüm tablosu konur (satır başına kaydırma çağrı sayısı, geri sekme, hedef başlığın şeride uzaklığı, 2,5 sn sonra site başlığının durumu). Ölçülemeyen hücre "ölçülmedi" yazılır, uydurulmaz.

## 4. Kabul

**S12 — Tek yan yana ölçüm** (1366 ve 375), prototip ↔ yeni, **aynı sabit veriyle**, Chrome'da. Her satır için sonuç: **eşit**, **bilinçli fark** (S5'teki kaynağıyla), **veri farkı** (sahibi KATALOG ya da veri-Recep; kart numarasıyla yazılır, sayfa kartını bekletmez, sahibine kart açılır) ya da **fark**.
Bilinçli farklar ve veri farkları dışında fark 0 değilse sayfa kartı kapanmaz. **Kabul ölçümünü TASARIM yapar**, kodu yazan sahip değil (kendi kendini ölçmez; bağımsız göz); rapor kartta sahipli tablo olarak durur.
Satır satır sonuç `XX-1 · eşit` biçiminde kalır; karta ayrıca **tek satır** olarak **`KABUL: fark 0`** ile başlayan kabul notu yazılır (bilinçli farklar S5 kaynağıyla hariç, satırın devamında sayılır). Vitrin sayfa kartı bu not ve `Şartname: <kart>` bağı olmadan Done olmaz.
**Kabul notunun üç kuralı (ALT-393, Hesabım dersi 23 Ara 2026: oturumlu hâl hiç ölçülmeden ve fark "bilinçli" sayılarak sayfa kapandı).** Kanca (`vitrin-teslim-kapisi.cjs`) Done'a taşırken şunlarda reddeder:
1. Not altı hâli tek tek saymıyorsa: `1366: eşit · 375: eşit · dolu: eşit · boş: eşit · oturumsuz: yok · oturumlu: eşit`. Sayfada olmayan hâl "yok" diye yazılır; "ölçülmedi", "ölçülemedi" ya da boş değer ret sebebidir.
2. Notta "bilinçli" ya da "peşinden gidilmez" geçiyor ve aynı notta Recep onaylı bir OPS kart numarası yoksa (`OPS-<sayı> (Recep onayı)`). OPS'un tek başına verdiği "bilinçli fark" hükmü sayfa kapatmaz.
   Değerler yalnız `eşit`, `yok` (1366 ve 375 için değil), `veri farkı`, `bilinçli fark` olabilir; hâller KABUL satırıyla aynı notta ve tek tek yazılır (`1366+375: eşit` gibi birleştirme geçmez). Kanca **biçimi** denetler; OPS kartının varlığını ya da Recep onayının gerçekliğini doğrulamaz.
3. Notta prototip dosyasının yolu yoksa: `C:/tmp/ops653/site/vitrin/templates/<sayfa>.dc.html` (yayındaki karşılığı `onizleme.venthub.com.tr/vitrin/templates/...`).

## 5. Sıra ve sahiplik

**S13 — Şartnamesi olmayan sayfaya kod işi verilmez.** OPS emir açarken kartta `Şartname: <kart>` satırı arar; yoksa önce şartname işi açılır. Kart bağı: kartın açıklamasında ya da notunda `Şartname: <kart>` satırıdır.

**S14 — Bilinçli farklar tekrar sorulmaz.** Recep kararıyla (tarih ve kaynakla) şartnameye yazılmış fark, sonraki ölçümlerde "fark" sayılmaz ve yeniden Recep'e gitmez.

## 6. Ek A — Şartname şablonu

Kart notu başlığı: `ŞARTNAME <sayfa> · prototip <dosya> · ölçüm <tarih> · 1366×900 ve 375×812 · sabit veri: <ne>` ve hemen altında (S3b) `görünüş: <dosya>` · `mantık: <dosya ya da yok>`

```
| No | Bölüm | Öğe | Hedef / davranış | 1366 | 375 | Durumlar | Veri alanı ve kaynağı | Sahip | Bilinçli fark (kaynak) | Canlı kıyas |
|----|-------|-----|------------------|------|-----|----------|-----------------------|-------|------------------------|-------------|
| XX-1 | Kırıntı | "Anasayfa › Markalar" | Anasayfa: /tr; son öğe bağlantı değil | 143×18, 15 px | gizli (kabukta ‹) | yok | sözlük t.markalar | TASARIM | — | yok → #3137 |
```

Bölümler yukarıdan aşağı, her bölümün altında öğeleri; sayfa sonunda tek satırlık özet: satır sayısı, sahip dağılımı, "veri-Recep" satırları.

Kabul ölçümü (S12) aynı numaralarla yazılır: `XX-1 · eşit`, `XX-7 · fark: kart 201 ↔ 413 px`, `XX-9 · bilinçli (Recep 20 Ara)`.

## 7. Sınırlar

- Bu cetvel panel (ERP) sayfalarını da kapsar; ama panelde prototip kaynağı Vitrin-ERP devir paketidir (OPS-683 emsali). Devir paketinde satır numaralı şartname varsa
  ayrıca çıkarılmaz; **yoksa şartnameyi TASARIM bu cetvelin biçimiyle çıkarır** (teklif listesi, teklif sayfası gibi satış ekranları dahil; hangi sahibin olduğu satırda yazılır).
- Ölçülemeyen satır (durum bağımlı, kaynak erişilemiyor) "ölçülemedi: neden" diye yazılır; boş bırakılmaz, tahminle doldurulmaz.
- Denetim: PR gövdesindeki `Şartname:` satırı CI kapısıyla denetlenir (ARC-424, PR 3140, `scripts/board/pr-sartname-kapisi.cjs`; yalnız `(vitrin)` ve `lib/katalog/sayfa` üretim kodu kapsanır, test ve belge muaftır); kart Done kapısı vitrin teslim kancasıyla (`KABUL: fark 0` notu + `Şartname:` bağı) denetlenir. Kapıların sahibi ARAÇ'tır.

## 8. Panel ekranları

- Ekranın şablonu (`.dc.html` ve `_kart` mantığı) öğe öğe, aynı yapı, yazı ve ölçüyle aktarılır; örnek veri prototipteki kayıtların aynısıdır.
- Kodu yazan departman PR açmadan önce 1366 ve 375 genişliğinde prototiple yan yana kendisi bakar ve farkı kapatır. PR gövdesine `yan yana bakıldı: <prototip yolu>.dc.html, kalan fark: yok` satırı yazılır.
- Gerçek veri, görünüş değişmeden bağlanır.
- PR, TASARIM tek kabul ölçümüyle kabul edilir (`TASARIM KABUL: fark 0`); ikinci tur istisnadır. İlk ölçümde çok fark çıkan ekran yamanmaz, şablondan yeniden kurulur.
