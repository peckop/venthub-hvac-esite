# VentHub Ürün Yapısal Verisi Standardı (Cetvel) — v1.0

> **Bu dosya nedir?** "Ürün ve aile sayfalarının arama motorlarına **hangi yapısal veriyi
> (JSON-LD / schema.org) beyan ettiği**" sorusunun karar veren tek doğruluk kaynağıdır.
> Çelişki durumunda bu cetvel kazanır.
>
> **Kapsam DIŞI, karıştırılmasın:** ürün **veritabanı** şeması → `product-schema-standard.md`
> (ayrı cetvel, ayrı şerit). Bu belge veritabanını değil, o verinin arama motoruna
> **nasıl beyan edildiğini** yönetir. Adresler/canonical → `INV-CANONICAL-*` kapıları.
>
> **SSOT kod:** `src/lib/seo/jsonld.ts`. Yapısal veri üreten ikinci bir yer YOKTUR ve açılmaz.

---

## 0. Niçin bu cetvel sonradan yazıldı (dürüstlük notu)

Bu belge 2026-09-08'de, **REC-269 bulgu 3** ile birlikte yazıldı. O ana kadar ürün yapısal
verisi için yazılı cetvel **yoktu**; kurallar kodun yorumlarında ve tek tek kapılarda
dağınık duruyordu. REC-269 ölçümü boşluğu adıyla tespit etti ve düzeltme işi cetveli
yazmayı da kapsadı (CLAUDE.md kural 1). Aşağıdaki maddelerin çoğu **yeni kural değil**,
zaten uygulanan ve kapıyla korunan hükümlerin yazıya geçirilmesidir; kaynağı her maddede
yazılıdır.

---

## 1. Aksiyomlar

* **A1 — Beyan, gerçeğin aynısıdır.** Yapısal veri müşteriye görünmez ama arama motoruna
  verilen bir **taahhüttür**. Vitrinde görünmeyen bir şeyi beyan etmek (fiyat), ya da
  elimizde olmayan bir şeyi varmış gibi yazmak (üretici kodu, temsili görsel) yanlış
  beyandır. Yanlış beyanın bedeli sıralama kaybı değil, **güven kaybıdır**.
* **A2 — Eksik alan, uydurulmuş alandan iyidir.** Bir alanın değeri yoksa alan **hiç
  yazılmaz**; `null`, boş dize ya da temsili bir yedek yazılmaz. schema.org bu alanların
  çoğunu zorunlu tutmaz.
* **A3 — Tek doğruluk kaynağı.** Vitrinde bir hükmü veren fonksiyon neyse, yapısal veride
  de **o fonksiyon** çağrılır. İkinci bir kopya yazmak, gün gelip ayrışacak iki gerçek
  üretir. (Ölçülmüş vaka: teklif modu iki yerde ayrı yazılmıştı; 80 ürün adresinin
  72'sinde vitrin "Teklif Alın" derken JSON-LD gerçek fiyat yayınlıyordu — REC-111.)
* **A4 — Yapısal veri dili bilir.** `/en` sayfasının beyanı Türkçe ad taşıyamaz; ad ve
  açıklama vitrinin kullandığı dil çözücüsünden geçer (REC-108, REC-110).

---

## 2. Aile sayfası — `ProductGroup` yalnız tüm varyantı fiyatlıysa, aksi halde `CollectionPage`

Aile sayfası tek `Product` değil, `ProductGroup` + `hasVariant[]` yayınlar — **YALNIZ ailenin tüm
varyantlarında geçerli ve görünür teklif (§3.2) varsa** (`tumVaryantlarFiyatliMi`, `jsonld.ts`).

**URN-138 (SEO-56 A, 16 Ekim 2026):** Google ürün snippet'i `offers`, `review` ya da `aggregateRating`dan en az
birini ZORUNLU tutar (Search Console "Ürün snippet'leri" KRİTİK: "hasVariant.offers, review veya aggregateRating
belirtilmelidir"; canlıda 47 aile, 441 varyant, 0 offers). Teklif kipinde `offers` yazılamaz (§3.2), gerçek yorum
yoktur, `price: 0` ve uydurma puan yasaktır (A1). Çözüm alan eklemek değil, **ürün işaretlemesini hiç yazmamaktır**:

| aile durumu | JSON-LD |
| -- | -- |
| tüm varyantı görünür fiyatlı (kategori `hide_price` değil, fiyat > 0) | `ProductGroup` + `hasVariant[]` (aşağıdaki tablo, §3) |
| en az bir varyantta teklif kipi / fiyat yok (fiyatsız, **karışık**, `hide_price`, `mainCategory` bilinmiyor, varyantsız) | `CollectionPage` + `mainEntity` `ItemList`; `Product`, `ProductGroup`, `hasVariant`, `offers`, `price`, `review`, `aggregateRating` **HİÇ yazılmaz**; kısmi `hasVariant` yazılmaz |

`CollectionPage` biçimi `buildSeriesLandingJsonLd` ile aynıdır (`isPartOf` WebSite, liste `mainEntity` içinde) ve
`name` (`familyName`), `description`, `url` (aile adresi), `image` (§2.1 kapak kuralı, varsa), `about: Brand` (marka
varsa) taşır. `ItemList.numberOfItems` = varyant sayısı; her `ListItem` `position` + `name` (görünen ürün adı,
`getProductDisplayName`) taşır, `sku`/`mpn` taşımaz. `ListItem.url` YALNIZ adres şeması bayrağı açıkken ve model
sayfası dizine açıkken (`sitemapModelMi`) yazılır; bayrak kapalıyken varyant başına benzersiz adres yoktur ve aile
adresi satırlara yinelenmez. Kapılar: `jsonld.test.ts` (URN-138 bloğu), `jsonld-fiyat-sizintisi.test.ts`.

Fiyatlı aile çıkarsa (satış kipi) eski biçim aynen çalışır; geçiş otomatiktir, sayfa başına işaretleme yoktur.

| alan | kural | kaynak / kapı |
| -- | -- | -- |
| `productGroupID` | `family.slug` | REC-105 |
| `name` | `familyName(family, lang)` — ham kolon YASAK | REC-108 |
| `url` | aile adresi; **varyant adresi yazılmaz** | F5-B |
| `image` | **varsa yazılır, yoksa alan hiç yazılmaz** (§2.1) | `INV-URUNGRUBU-GORSEL-1` |
| `brand` | `family.brand_name` varsa | — |
| `hasVariant[]` | her varyant için `Product` (§3) | — |

### 2.1 Grup görseli — kapak kuralı KOPYALANMAZ

Grup görseli, **varyant sırasına göre ilk görselli varyantın ilk görselidir**. Bu kural
yeni değildir: `family.service.ts` (`getSeriesLanding`) ve `get_family_detail` RPC'si aynı
kapak kuralını uygular. Builder, sırayı zaten koruyan `hasVariant` dizisinden ilk görselli
düğümü seçer — yani kuralı **yeniden yazmadan** aynı sonucu verir.

**Ayrı bir "grup kapağı" kuralı icat etmek yasaktır**: üçüncü bir doğruluk kaynağı olur ve
gün gelir üçü ayrışır (A3).

Hiçbir varyantın görseli yoksa **alan hiç yazılmaz** (A2). Yedek/temsili görsel koymak,
arama motoruna "o ailenin ürünü budur" demektir ve yanlış beyandır.

> **Ölçüm, 2026-09-08 (canlı):** 47 ailenin **34'ü** bu kuralla görsel türetir, **13'ünde**
> hiç ürün görseli yoktur. O 13 aileyi kod değil **katalog verisi** kapatır. Kapı yeşilken
> bile bu 13 aile görselsiz kalır; kapı bunu kusur saymaz çünkü kusur orada değildir.

### 2.2 `variesBy` — BUGÜN BEYAN EDİLMEZ, ve bu bir eksiklik değil karardır

`variesBy`, varyantların hangi eksende ayrıştığını (çap, debi, gövde) söyler. **Bugün
yazılmaz**, çünkü varyantlarda o ekseni taşıyan yapılandırılmış özellik yoktur. Ekseni
beyan edip varyantlarda o özelliği vermemek, A1'in ihlalidir: Google'a "bu eksende
ayrışıyorlar" deyip ekseni gösterememek, hiç söylememekten kötüdür.

**Ön koşul:** ayrışma ekseninin varyant düzeyinde yapılandırılmış veri olarak var olması
(katalog verisi işi). O koşul sağlanmadan bu alanı ekleyen değişiklik **reddedilir**.

---

## 3. Varyant düğümü — `Product`

| alan | kural | kaynak / kapı |
| -- | -- | -- |
| `name` | `getProductDisplayName(variant, family, lang)` — ham `variant.name` YASAK | REC-110 |
| `sku` | **yazılır.** Satıcının kendi kodudur, bizimdir, beyanı doğrudur | REC-272 |
| `mpn` | yalnız `model_code` varsa. **`sku`'ya düşmek YASAK** (§3.1) | `INV-IC-KOD-SIZINTISI-1` |
| `image` | varyantın ilk görseli varsa | — |
| `offers` | yalnız teklif modu KAPALI ve fiyat geçerliyken (§3.2) | REC-111 |

### 3.1 `mpn` ≠ `sku`

`mpn` **üreticinin** kodudur, `sku` **bizim** kodumuzdur. `model_code` yokken `sku`'ya
düşmek, arama motoruna "üreticinin kodu budur" diye yanlış beyandır. `getProductModelLabel`
kod yoksa `null` döner ve alan hiç yazılmaz.

> Bu kusur üç yüzeyde birden yaşadı ve **bir test onu sabitlemişti** (`mpn = model_code ??
> sku` diye ölçüyordu). Bugün 374 ürünün 374'ünde `model_code` dolu olduğu için yedek dal
> hiç çalışmıyordu — yani kusur **uyuyordu** ve kaynağında kodu olmayan ilk ürün geldiği
> gün sessizce uyanacaktı (REC-272).

### 3.2 Fiyat — teklif modunda `offers` YAZILMAZ

Karar `quoteModeHesapla(mainCategory, variant)` ile verilir; vitrinle **aynı fonksiyon**.
Görünmeyen bir fiyatı yapısal veride bildirmek Google politikasının ihlalidir. Fiyatı
`null`, 0 veya negatif olan varyanta da `offers` yazılmaz — "0,00 ₺" beyanı fiyatsızlığın
yanlış yazılışıdır.

`mainCategory` bilinmiyorsa (`null`) hüküm **güvenli tarafa düşer**: teklif modu varsayılır.

---

## 4. Değişiklik kuralı

Bu cetvele bir alan eklemek isteyen değişiklik şunları getirmek zorundadır:

1. **Alanın değerinin nereden geldiği** — vitrinde o hükmü veren fonksiyonun adı (A3).
2. **Değer yoksa ne olacağı** — cevap A2 gereği "alan hiç yazılmaz" olmalıdır.
3. **Bir kapı** (`INV-*`) ve o kapının **sabotajla** kırmızı verdiğinin kanıtı.
4. Beyanın **doğru olduğunun ölçümü** — kaç kayıtta alan dolar, kaçında boş kalır ve
   boş kalanların sebebi kod mu veri mi.

---

## 4a. Konum yolu (`BreadcrumbList`) — TEK kalıp, her sayfa türünde (URN-164, karar K1, 14 Kasım 2026)

**Kural (tüm sayfa türlerinde aynı):**

1. **JSON-LD'de ANA SAYFA halkası yoktur.** Görünür `<nav>` kırıntısında "Ana Sayfa" (TR) / "Home" (EN) kalır; yapısal veride yazılmaz.
2. **Her halkanın `item` adresi doludur ve SON halkanın `item`'ı sayfanın kanonik adresidir** (canonical ile aynı kaynak).
   Adressiz halka yoktur.
3. **Zincir gerçek adres yapısıyla birebir** (kökten sayfaya; yeni kademe uydurulmaz).
4. **JSON-LD'de 2 halkaya ulaşılamıyorsa BreadcrumbList BASILMAZ** (kök kategori, Bilgi Merkezi liste sayfası). Görünür kırıntı kalır.
5. Görünür kırıntıdaki ana sayfa adı tek yazım: TR "Ana Sayfa", EN "Home"; tek sözlük anahtarı `category.breadcrumbHome`, tek okuyucu
   `kirintiAnaSayfaAdi(t)` (`src/lib/seo/kirinti.ts`).

**Üretici:** tek yardımcı `konumYoluJsonLd({ lang, baseUrl, steps, sayfaAdresi })` (`src/lib/seo/jsonld.ts`); aile/model
(`aileSayfasi.tsx`) ve Bilgi Merkezi yazı/liste (`bilgiMerkeziRotasi.tsx`) onu çağırır, kategori/alt kategori/seri/marka görünümleri
`Breadcrumb.tsx` içinde aynı kuralı uygular (`sayfaYolu` = sayfanın kanonik yolu). `buildBreadcrumbJsonLd` yalnız eski sözleşme testleri için
durur; sayfa üretimi onu çağırmaz.

**Kaynak — kurumsal ölçüm (14 Kasım 2026, Google TR sonuç satırları + sayfa kaynağı):**

| Site | Sayfa kaynağında | Google satırı |
|---|---|---|
| erfgroup | JSON-LD tam zincir, ilk halka item = sitenin kökü | "erfgroup.com › Blog" (kök halkası gizli, son halka yok) |
| orfan | RDFa Anasayfa(/) › Bloglar › Genel › başlık (son adressiz) | "orfan.com.tr › Bloglar › Genel" |
| haviksan, vitlofan | BreadcrumbList YOK | ham adres yolu "blog › slug" |
| fanturk | JSON-LD [Ana sayfa(kök) › başlık(adressiz)] | ham adres yolu |
| Systemair TR | yapısal kırıntı YOK | "tr-tr › fanlar › kanal-fanlari" (ham yol) |
| Vensis (Vortice dağıtıcısı) | yalnız Article JSON-LD | ham adres yolu |
| S&P TR | kırıntı YOK | ham adres yolu |
| Ziehl-Abegg TR | WebPage.breadcrumb tam 4 halka adresli (Home item /tr) | yine ham yol |
| VentHub (kural öncesi) | JSON-LD Ana sayfa(/tr) › Bilgi Merkezi › başlık (son adressiz) | "venthub.com.tr › Ana sayfa › Bilgi Merkezi" |

Okuma: Google son halkayı (bulunulan sayfa) satırda göstermiyor; ilk halkanın adresi sitenin KÖKÜ ise ana sayfa halkasını gizliyor.
Bizde ilk halka `/tr` (kök 308 ile `/tr`'ye gider) olduğundan "Ana sayfa" satıra çıkıyordu. **Google kırıntıyı ipucu sayar: satırı
kendi seçer, görünmesi garanti değildir**; bu kural yalnız sayfanın verdiği veriyi doğru ve tek biçimli yapar.

**Kapılar:**
* `INV-KONUM-YOLU-1` (`src/lib/seo/__tests__/konumYolu.test.tsx`): yardımcı (ana sayfa düşer, son halka adresi, <2 → null, sözleşme
  ihlali ATAR, sabotaj kolu), `Breadcrumb` (kök / alt / üç kademe / marka / adressiz), Bilgi Merkezi'nin TÜM TR yazıları + liste.
  Aile/model: `src/app/__tests__/aileSayfasiUcKademe.test.tsx` (JSON-LD adları ana sayfasız, son halka kanonik adres).
* `INV-KIRINTI-ANA-SAYFA-1` (`kirintiAnaSayfaAdi.test.ts`): görünür kırıntıdaki ana sayfa adı tek yazım.
* Canlı ölçüm: `node scripts/seo/konum-yolu-olc.mjs --ek <tam adresler> --kirintisiz <tam adresler>` (kusurda çıkış 1; bayraklar
  ADRESSIZ, ANA-SAYFA-HALKASI, SON-HALKA-ADRES-FARKLI, KIRINTI-YOK, KIRINTI-BEKLENMEZDI).
* Arama satırı ölçümü (GEO-SEO): birleşmeden +7 ve +28 gün sonra aynı sorgularda satır biçimi okunur; sonuç bu kuralı değiştirmez,
  yalnız beklentiyi günceller.

---

## 4b. Yeni site (`apps/site`) kapsam tablosu (URN-349, 23 Aralık 2026)

Yeni sitede yapısal veri tek saf modülden gelir (`apps/site/lib/katalog/sayfa/yapisal-veri.ts`: `koleksiyonVerisi`, `konumYoluVerisi`) ve gövdelerde
`_bilesen/yapisal-veri.tsx` ile basılır. Değer kaynağı görünür sayfadır: kırıntı dizisi (`konum`) bir kez kurulur, hem görünür şeride hem
`BreadcrumbList`e gider (A3, ikinci zincir yok); adlar ve adresler sayfa verisinden gelir. Boşta (veri yok, adres yok) alan hiç yazılmaz.

| Sayfa | Düğümler | Not |
|---|---|---|
| Ürünler kökü | `CollectionPage` + `ItemList` (gruplar) | konum yolu yok (tek halka, §4a) |
| Grup (kök kategori) | `CollectionPage` + `ItemList` (türler) + `BreadcrumbList` | açıklama yalnız doluysa |
| Tür | `CollectionPage` + `ItemList` (seriler) + `BreadcrumbList` | |
| Seri ailesi | `CollectionPage` + `ItemList` (seriler) + `BreadcrumbList`, `about: Brand` | |
| Seri | `CollectionPage` + `ItemList` (modeller) + `BreadcrumbList`, `about: Brand` | `ProductGroup` DEĞİL (§2: tüm varyant fiyatlı değil) |
| Model | yalnız `BreadcrumbList` | `Product` yok: `offers`/`review` olmadan ürün snippet'i geçersiz (URN-138) |

Yazılmayanlar (§2, §3.2, R6): `Product`, `ProductGroup`, `hasVariant`, `Offer`, `price`, `review`, `aggregateRating`, `FAQPage`, `variesBy`/`additionalProperty`.
Kapı: `lib/katalog/sayfa/yapisal-veri.test.ts` (modül sözleşmesi) ve `_bilesen/yapisal-veri.test.tsx` (bileşen + ürünler kökü gövdesi: ld+json var, yasak tür/alan yok).
Doğruluk ölçümü (yayın sonrası): her sayfa türünde `application/ld+json` sayısı ve Rich Results Test; Offer/Product bulunursa kırmızı.

## 5. Bilinen sınırlar

* Bu cetvelin kapıları **builder'ın sözleşmesini** ölçer, canlı sayfayı değil. Fonksiyonun
  sayfada çağrıldığını ve çıktının HTML'e basıldığını başka kapılar tutar.
* `aggregateRating` / `review` **hiç yayınlanmıyor** — gerçek değerlendirme verimiz yok.
  Uydurulmuş puan A1'in en ağır ihlalidir ve Google yaptırımı doğrudan cezadır.
* Kategori sayfası `CollectionPage` + `ItemList` yayınlar; bu cetvelin kapsamında ama
  bugün ayrı bir hüküm gerektirmemiştir.
