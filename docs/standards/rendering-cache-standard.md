# Render & Önbellek Standardı (Cetvel) — v1.0

> **Bu dosya nedir?** Hangi sayfanın nasıl üretildiği, hangi verinin nerede gösterildiği ve
> veri değişince neyin tazelendiğinin **tek doğru kaynağı (SSOT)**.
>
> **Neden var?** 2026-08-15'te 1044 fiyat satırı prod'a yazıldı ve **vitrin değişmedi**. Sebep
> tek tek bakınca görünmüyordu: ürün sayfası statik üretiliyor, tazeleme Supabase webhook'una
> bağlı, webhook üç tabloyu dinliyor ve `product_prices` o üçünde yok. Fiyatların sonradan
> görünmesi, alakasız bir PR'ın prod'u yeniden basmasıydı — **tasarım değil tesadüf.**
> Bu cetvel yazılmamıştı; render/önbellek `docs/standards/` altındaki tek boşluktu ve hata
> tam o boşlukta yaşadı.

---

## 1. Rota sınıfları (her rota BİRİNE aittir)

| Sınıf | Nasıl | Nerede | Neden |
|---|---|---|---|
| **Statik + talep-üzerine ISR** | `generateStaticParams()` + **`revalidate = 86400` (yedek, 24 saat)**; birincil tazeleme webhook ile | Vitrin: ana sayfa · kategori · alt kategori · marka · ürün (PDP) · **hakkımızda** (canlı marka/ürün/aile sayacı, URN-75). *(`destek/konular` statik içerik — yedek eklenmedi)* **ALT-187, 15 Kasım 2026:** Vercel Hobby Active CPU kotası; ISR Writes 101 bin/ay (101 adres × saatlik yazım + 5 dk ana sayfa döngüsü); webhook birincil kalır, yedek süre 3600 → 86400. **Bayatlık kabulü:** webhook kaçarsa sayfa en çok 24 saat bayat kalır (eskiden 1 saat) | LCP/SEO. Bu sayfalar herkese aynı; istek başına üretmek israf |
| **Tam statik** | `export const dynamic = 'force-static'` | Yasal metinler · iletişim | İçerik deploy dışında değişmez |
| **Dinamik** | `export const dynamic = 'force-dynamic'` | Admin/** · hesap/** · API rotaları | Kullanıcıya/oturuma özel; önbelleklenirse veri sızar |

**`ssr: false` ana rotalarda YASAK** (CLAUDE.md kural 4). İstemci-tarafı veri gerektiren
parçalar `<Suspense fallback={<Skeleton/>}>` ile akıtılır, sayfanın tamamı CSR'a düşürülmez.

### 1.1 Vitrin rotasını SESSİZCE dinamikleştiren iki desen (REC-59, ölçüm 2026-09-08)

Yukarıdaki tablo bir **beyandır**; rota o sınıfa ait olduğunu `revalidate` yazarak ilan eder.
Ama iki desen bu beyanı **hiçbir hata vermeden** geçersiz kılar — sayfa yine istek anında
üretilir, `revalidate` satırı ölü bir cümleye döner ve **hiçbir kapı bunu görmez**:

| desen | niçin dinamikleştirir |
|---|---|
| sayfanın `searchParams` alması | Next 15'te `searchParams` alan sayfa build'de prerender EDİLEMEZ |
| render yolunda `headers()` okunması (ör. tenant çözümü) | build: *"couldn't be rendered statically because it used `headers`"* |

**İkisi VE ilişkisiyle bağlıdır — üç kollu sabotajla ölçüldü (kategori rotası):**

| kol | üretilen HTML |
|---|---|
| taban (ikisi de var) | **0** |
| yalnız `searchParams` kaldırıldı | **0** |
| yalnız `headers()` kaldırıldı | **0** |
| **ikisi birden kaldırıldı** | **46** ✔ |

Yani **birini onarmak hiçbir kazanım vermez.** Bir rotayı statiğe döndüren iş, ikisini birden
kaldırdığını ölçmeden "onarıldı" diyemez.

**⚠BUILD ÇIKTISININ ETİKETİ AYIRT ETMEZ.** `next build` bu rotayı `● (SSG)` işaretliyor ve
46 yolu listeliyordu — diskte **0 HTML** varken. "Static/ISR işaretli mi" ölçütü bu yüzden
yetersizdir; **kabul ölçütü ÜRETİLEN DOSYA SAYISIDIR**:
`find .next/server -path "*category*" -name "*.html" | wc -l`.

**⭐VE MASKE KALKAR:** rota dinamikken her istek taze render edilir, yani **tazeleme webhook'u
bozuk olsa bile kimse fark etmez.** Statiğe geçen her rota için, geçişten SONRA bir veri
değişikliğinin sayfaya gerçekten yansıdığı **canlıda** ölçülür (hiç sorulmamış adres,
`MISS`/`Age 0`). Bu ölçülmeden iş bitmiş sayılmaz — §3'ün tazeleme sözleşmesi ancak o zaman
kanıtlanmış olur.

**Kapı:** `INV-KATEGORI-STATIK-1` (`kategori-rotasi-statik.test.ts`) iki deseni birden bekler
ve AST ile ölçer (metin taraması yorumla tatmin olur — ilk sürümü kendi gerekçe yorumunu ihlal
saydı). Kapının sınırı kendi dosyasında yazılı: kaynak kodu ölçer, `.next` çıktısını değil.

## 2. Fiyat hangi yüzeyde görünür

**Karar (Recep, 2026-08-15): fiyat YALNIZ ürün satış sayfasında (PDP) gösterilir.**

| Yüzey | Fiyat | Not |
|---|---|---|
| PDP (`/[lang]/products/[family-slug]`) + varyant seçici | **EVET** | Tek gösterim yeri |
| Aile/ürün kartları, kategori, keşif, marka, ana sayfa, arama | **HAYIR** | `ProductCard` çağrıları `hidePrice` geçer |
| Sepet · checkout · sipariş özeti | EVET | Satın alma akışının kendisi |
| Admin · hesabım/siparişlerim | EVET | Yetkili görür / kendi siparişi |

**Gerekçe iki yönlü:** ticari karar (kartta fiyat istenmiyor) ve mimari kural aynı yere bakıyor
— `product-schema-standard.md` §2.2 **PS-042**: fiyat/stok verisi keşif önbelleğini
(`products-discovery-${tenantId}`) çökertmemeli. Kart fiyat taşımazsa keşif önbelleği de
taşımaz ve fiyat değişimi keşif'i tazelemek **zorunda kalmaz**.

> **DİKKAT — bu iki kavram AYRIDIR, birleştirilirse satış yolu sessizce kapanır:**
> `quoteMode` = *satın alınabilir mi* (fiyat yoksa sepet kapalı, "Teklif İste") ·
> `hidePrice`/`showPrice` = *gösterilecek mi*. Eskiden `ProductCard`'da tek değişkendi;
> fiyatı gizlemek istemek sepete eklemeyi de kapatıyordu.

**Kapı:** `INV-RENDER-1` (`src/__tests__/conformance/render-price-surface.test.ts`) — yasak
yüzeylerde `formatCurrency` çağrısı ve `hidePrice` geçmeyen `ProductCard` kullanımı kırmızı yanar.

## 3. Tazeleme sözleşmesi

**Statik vitrin sayfasında görünen HER tablonun (a) DB tetiği ve (b) webhook handler dalı
olmalıdır.** Biri eksikse veri değişir, sayfa değişmez — ve bunu hiçbir test görmez.

| Tablo | Tetik | Handler | Ne tazelenir |
|---|---|---|---|
| `products` | `on_products_change` | var | **aile** PDP yolu + (varsa) **ailenin SERİSİ** + (alan-duyarlı) keşif tag'leri. **`technical_specs` (içindeki `pq_curve` ve `pq_curve_kaynak` dahil) bu satıra düşer:** tetik kolon listesiz `AFTER INSERT OR UPDATE OR DELETE`, handler dalı alan karşılaştırmadan aile zincirini tazeler (URN-179, 9 Aralık 2026: canlı `pg_trigger`'da `on_products_change` etkin, canlıda ailesiz ürün 0). `technical_specs` keşif alanı DEĞİLDİR, kart/keşif önbelleği tazelenmez; kartlar teknik özellik taşımadığı için doğru davranış budur. Tetik ya da webhook ulaşmazsa üst sınır PDP'nin `revalidate = 86400`'üdür (24 saat). |
| `categories` | `on_categories_change` | var | kategori yolları |
| `inventory_movements` | `on_inventory_movements_change` | var | **aile** PDP yolu + (varsa) **ailenin SERİSİ** + kategori yolu (**keşif'e dokunmaz** — PS-042) |
| `product_families` | `on_product_families_change` | var | aile PDP yolu + keşif tag'leri + (bu satır MODEL ise) **üstündeki SERİ** PDP yolu/tag'i |
| `product_prices` | `on_product_prices_ins_del` + `on_product_prices_upd` (`WHEN`) | var | **yalnız** o ürünün aile PDP yolu + (varsa) **ailenin SERİSİ** — keşif tag'lerine DOKUNMAZ (PS-042) |
| `product_images` | `on_product_images_change` | var | **aile** PDP yolu + (varsa) **ailenin SERİSİ** + keşif tag'leri + `/sitemap.xml` — tablo canlıda **1.146 satır, 429 ürün** (25 Ekim 2026 ölçümü; eskiden 0 satırdı); zincir görsel yüklemesinden ÖNCE yerinde olmalıdır (sonra kurulursa görseller girer, hiçbir sayfa tazelenmez) |
| `brands` | `on_brands_change` | var | markanın **tüm ailelerinin** PDP yolları + keşif tag'leri |
| `site_settings` | `on_site_settings_satis_kipi_ins` + `_upd` + `_del` (`WHEN key = 'satis_kipi'`) | var | **yalnız** `SATIS_KIPI_TAG` (+ `/sitemap.xml`) — `satisKipiOku()` sarmalını okuyan sayfalar (checkout, ödeme sonucu ve **ana sayfa**: ürün vitrini bloğunun çizim kapısı, URN-98 2026-10-10) yeniden üretilir; keşif etiketlerine DOKUNMAZ. Ana sayfa bu sarmalı `unstable_cache` içinde okur: içindeki `no-store` fetch Next 15.5.27'de o kapsamda sayfayı dinamik işaretlemez, `resolveTenant(undefined)` başlık okumaz, yani sınıf statik kalır (bekçi INV-ANASAYFA-STATIK-1 + INV-ANASAYFA-VITRIN-1). Önbellek emniyet kemeri `revalidate: 86400` (webhook düşerse "açık" en fazla 24 saat bayat). **ALT-187, 15 Kasım 2026:** eskiden 300 (5 dk) idi; Next sayfa ömrünü en kısa iç önbellek süresine indirdiği için bu değer ana sayfayı (`/tr`, `/en`) her 5 dakikada yeniden ürettiriyordu — Vercel Hobby Active CPU kotası; ISR Writes 101 bin/ay (101 adres × saatlik yazım + 5 dk ana sayfa döngüsü); webhook birincil kalır, bayatlık üst sınırı 24 saat. **Bayatlık kabulü:** satış kipi anahtarı yanlış yönde bayat kalırsa (webhook düşerse) en çok 24 saat görünür; OPS onayıyla kabul edildi. DELETE ve anahtar yeniden adlandırma da düşer (REC-168 plan-challenger Ç1/Ç4) |
| `price_lists` | `on_price_lists_change` | var | **tüm** ailelerin PDP yolları — keşif'e DOKUNMAZ (fiyat yalnız PDP'de görünür, `product_prices` ile aynı gerekçe). ⚠️ **FAN-OUT SINIRI:** aile sayısı kadar yol tazelenir (ölçüm 2026-08-17: **32 aile → 64 çağrı**). Birkaç yüz aileye çıkıldığında tag tabanlı çözüme geçilmeli — sınır burada **sayıyla** yazılı ki sessizce yavaşlamasın |

> **DAR ETİKET KURALI (ALT-460 E1, eski site, 26 Aralık 2026).** Geniş `PRODUCTS_DISCOVERY_TAG` bir keşif önbelleğine YENİ bağlanmaz.
> Önbellek yalnız verinin dayandığı KAYNAK TABLOLARIN etiketini taşır: `kesifEtiketleri(tenantId, [tablolar])` (`src/lib/cache/tags.ts`;
> tablolar `categories`, `products`, `product_families`, `brands`, `product_images`). Webhook olayın geldiği tablonun kaynak etiketini
> (global + kiracı) düşürür; geniş etiket ve kiracı geniş etiketi güvenlik ağı olarak eskisi gibi düşmeye devam eder. Eşlemesi olmayan
> tablo (`price_lists`) bugünkü davranışı korumak için TÜM kiracı kaynak etiketlerini düşürür. `product_prices`, `inventory_movements` ve
> `site_settings` keşif etiketi düşürmez (değişmedi). Şüphede tüketici geniş etikette kalır. **Bekçi:** `INV-KESIF-ETIKET-1`
> (`src/lib/cache/__tests__/kesifEtiketEslemesi.test.ts`: tüketici ↔ tablo kayıt defteri, eşlenmemiş tüketici kırmızı) ve
> `INV-KESIF-ETIKET-2` (`route.kesif-kaynak.test.ts`: tablo → düşen etiket davranışı).
> **Aile detayı (ALT-460 E2):** `get_family_detail` okuması `unstable_cache` ile saklanır (`getAileDetayiOnbellekli`, `src/lib/data/preload.ts`):
> anahtar `['family-detail', lang, tenantId, slug]`, etiketler `familyTag(slug)` + `categories` kaynak etiketi (gömülü kategori satırı/kırıntı için),
> `revalidate: 86400`; hata ve "aile yok" yazılmaz. Webhook `brands` ve `price_lists` dallarında artık aile etiketini de düşürür (yol
> tazelemesi tek başına önbelleği düşürmezdi). Bekçi: `INV-AILE-DETAY-ONBELLEK-1` (`src/lib/data/__tests__/aileDetayiOnbellek.test.ts`).
> **Sayfa ömrü en kısa iç önbellek süresine iner (ALT-187'de 300 sn ile bir kez, ALT-460'ta 3600 ile ikinci kez yaşandı):** sayfa ağacında
> okunan hiçbir `unstable_cache` ya da rota `revalidate` değeri 86400'ün altına inemez; daha kısa süre aile ve model sayfalarını günde 1
> yerine saatlik ürettirir, okuma azalırken artar. Kapı: `INV-ONBELLEK-OMUR-1` (`src/lib/cache/__tests__/onbellekOmru.test.ts`):
> `src` taranır, 86400 altı her değer gerekçeli izin listesinde durmak zorundadır (bugün tek satır: `sitemap.ts` 21600, XML rotası,
> sayfa ağacı dışı), yeni ekleme KIRMIZI.
>
> **HAKKIMIZDA SAYACI (URN-75, 2026-10-09).** `/[lang]/about` artık `tam statik` DEĞİL: marka / aktif ürün / aile sayısı
> `getSiteSayaclari` ile canlı veriden gelir (`src/app/_components/siteSayaclari.ts`, `unstable_cache`, anahtar
> `['site-sayaclari', lang, tenantId]`, etiket `PRODUCTS_DISCOVERY_TAG` + `discoveryTag(tenantId)`, `revalidate = 86400`; ALT-187, 15 Kasım 2026: 3600 → 86400, Vercel Hobby Active CPU kotası, webhook birincil kalır, bayatlık üst sınırı 24 saat).
> Dayandığı üç tablo (`products` status/family_id/deleted_at, `product_families`, `brands`) keşif etiketini ZATEN tazelediği için
> yeni tetik/handler dalı gerekmedi. Okunamazsa sayaç `null` olur ve kartlar çizilmez (uydurma sayı yok). Kapı:
> `INV-HAKKIMIZDA-SAYAC-1` (`src/__tests__/conformance/hakkimizda-sayac.test.ts`). **Canlı tazeleme ölçümü** (§1.1: ürün değişince sayfanın
> gerçekten yenilendiği) yayın sonrası ayrıca yapılır; bu kapı kaynağı ölçer.
>
> **SİTE HARİTASI MODEL `lastmod`'U (REC-300 3e-2, 2026-10-02):** model adresinin `lastModified`'ı `products.updated_at`'tir; `on_products_change` tetiği değere bakmadığı için aynı değerli toplu UPDATE de modelin `updated_at`'ini kaydırır ("hepsi değişti" sinyali) — bilinçli kabul, tetiği değere duyarlı yapmak ayrı ALTYAPI kartıdır.

> **PDP AİLE KANONİKTİR** (`/[lang]/products/[family-slug]`). Yol tazelenirken **ürün** slug'ı
> kullanmak sessiz bir kaçaktır: prerender edilmiş yol aile slug'ı olduğu için var olmayan bir
> yol geçersiz kılınır ve sayfa hiç yenilenmez. `products` ve `inventory_movements` dalları tam
> bunu yapıyordu (2026-08-15 denetimi yakaladı); dört dal (`products`/`inventory_movements`/
> `product_prices`/`product_images`) artık tek yardımcıdan (`revalidateFamilyChain`) çözüyor.
>
> **YOL LİSTESİ ADRES ŞEMASINDAN GELİR (REC-300 Faz 3g, 2026-09-30).** Webhook aile ve kategori yollarını sabit
> `/tr/products/<slug>` biçiminde yazmaz; `src/lib/adres/tazelemeYollari.ts` (`aileYollari`, `kategoriYollari`)
> her iki şemada (bugünkü + K3-b) ve iki dilde üretir. Sebep: `ADRES_SEMASI_K3B` açılınca canlı adres `/tr/urun/<slug>`
> olur; sabit yol yanlış sayfayı tazeler. Bedel: aile başına 3 benzersiz yol (EN'de iki şema aynı yolu verir; `Set` tekilleştirir) (price_lists fan-out **47 aile → 141 çağrı**).
> Kategori dalı (SEO-35 B-1): iki şemada da dalın adresi TEK segmenttir (yeni: `/tr/kategori/<alt>`, EN `/en/category/<alt>`;
> bugünkü: `/<dil>/category/<alt>`), dal nesnesi kök nesnesiyle aynı yolu üretir ve küme tekilleştirir. İç içe
> `/<dil>/category/<üst>/<alt>` ve `/tr/kategori/<üst>/<alt>` yolları HİÇBİR kipte üretilmez: yalnız 308'dir, önbelleği yok
> (URN-7 ölçümü 2026-10-01). Kapı: `INV-TAZELEME-YOL-1`, `INV-TAZELEME-YOL-3` (`src/lib/adres/__tests__/tazelemeYollari.test.ts`). **Model adresi (3g-2, ALT-16, 2026-10-05):**
> products dalı, ürün SKU'su (UPDATE'te eski SKU da) `yayindaModeller` listesindeyse modelin TR + EN sayfa yolunu
> (`/tr/urun/<slug>-p-<sku>`) `skuModelYollari` (adres tek noktası `adresUret`) ile tazeler; liste dışı SKU ve boş listede
> ek yol yoktur, çağrı başına en çok 4 ek yol. Kapı: `INV-WEBHOOK-MODEL-YOLU-1`
> (`src/app/api/webhook/supabase/__tests__/route.model-yolu{,.acik}.test.ts`, bayrak kapalı ve açık kip).
>
> **ESKİ DEĞER TAZELEMESİ (URN-12, REC-300 3g-2a, 2026-10-02).** Webhook yalnız yeni değeri değil, UPDATE'te `old_record`'daki
> ESKİ değeri de tazeler: aile/kategori slug'ı (kategoride `metadata.slug` ve `parent_id` dahil; üst değişince çocukların eski
> iki segmentli yolu), ürünün eski `family_id` (+ serisi), eski ve yeni `category_id` + `subcategory_id`. Yollar/etiketler tekilleştirilir.
> `old_record` INSERT'te NULL, DELETE'te `record` NULL (DELETE zaten eski satırı tazeler); UPDATE'te `old_record` eksikse yalnız yeni
> değer tazelenir (güvenli düşüş). Gerekçe: A→B→A dönüşünde önbellekli 308 döngü yapabilir (ana plan m.9, O2; önbellek doluluğu ÖLÇÜLMEDİ).
> Kapı: `route.tags.test.ts` `U12-a..s` (sabotajla kanıtlandı).
>
> **`revalidateTag` yalnız o tag'i tüketen bir `unstable_cache` varsa iş görür.** `familyTag`'in
> tüketicisi yoktu → çağrı sessiz no-op'tu. PDP verisi `React.cache()` ile sarılı olduğundan
> PDP için etkili olan **`revalidatePath`**'tir.
>
> **T138-VH K6 (2026-08-21) — SERİ↔MODEL fan-out.** `product_families.parent_family_id` (`NULL`
> = seri/landing, `NOT NULL` = model/kart+PDP) prod'a girdikten sonra bir MODEL değiştiğinde İKİ
> sayfa bayatlar: modelin kendi PDP'si VE üstündeki SERİ landing'i (seri sayfası model kartını
> basıyor). `route.ts`'teki `walkFamilyChain`/`revalidateFamilyChain` bu zinciri yürür — hiyerarşi
> DB'de tek seviyeli garantilense de (`product_families_single_level_guard` tetiği) route buna
> KÖR, bu yüzden savunma amaçlı `MAX_FAMILY_CHAIN_HOPS` üst sınırı + döngü koruması vardır. Sınır
> aşılırsa SESSİZCE KIRPILMAZ: `console.error` + yanıt gövdesinde `fanoutTruncated: true`.
> Kapı: `route.tags.test.ts` içindeki `K6-a`/`K6-a2`/`K6-b`/`K6-c` testleri (sabotajla kanıtlandı).

Tetik fonksiyonu `public.handle_supabase_webhook()` jeneriktir (`TG_TABLE_NAME` ile tabloyu
kendi okur) — yeni tablo eklemek yalnız `create trigger` demektir.

**Kapı:** `INV-RENDER-2` (`src/__tests__/conformance/render-revalidation-contract.test.ts`) — yukarıdaki
tabloyu **çift yönlü** zorlar: her tablonun yaşayan bir tetiği VE handler dalı olmalı; ayrıca öksüz tetik
(tetik var, handler yok → boşuna HTTP) ve öksüz handler (handler var, tetik yok → **08-15 hatasının imzası**)
ayrı ayrı kırmızı yanar.

> ⚠️ **Yukarıdaki tablo testin GİRDİSİDİR, süsü değil.** `INV-RENDER-2` denetlenecek tablo listesini
> bu markdown tablosunun ilk sütunundan okur (`| \`tablo\` |` satırları). Yani buraya bir satır
> eklemek kapıyı o tablo için anında açar; biçimi bozmak (backtick'i kaldırmak, sütun sırasını
> değiştirmek) ise listeyi boşaltır — bu yüzden ayrı bir iddia "en az 5 tablo okunabildi mi" diye
> bakar. Elle tutulan ikinci bir kopya bilerek YOK: doküman ile test ayrışamasın diye.

> **Tetikler İKİ kaynakta yaşıyor.** İlk üçü (`on_products_change`, `on_categories_change`,
> `on_inventory_movements_change`) hiçbir migration dosyasında geçmez — yalnız
> `supabase/baselines/2026-06-12_public_schema.sql` anlık görüntüsünde tanımlıdır (repo'dan önce elle
> kurulmuşlar). Sonradan eklenenler `supabase/migrations/` altındadır. Kapı ikisini de tarar ve
> `create`/`drop` etkilerini **CI'ın uyguladığı sırayla** işleyerek yaşayan durumu hesaplar.
>
> **Sıra "kronolojik" değil, BAYT sırasıdır** — çünkü `supabase-migrate.yml` şunu yapar:
> `for f in $(ls -1 supabase/migrations/*.sql | sort)`. Depoda 8-haneli (`20250903_*`) ve 14-haneli
> (`20250915152500_*`) adlar yan yana yaşıyor; aynı gün için bu iki biçim bayt sırasında **ters**
> dizilir (`'1'` 0x31 < `'_'` 0x5F). Kapının ilk sürümü tarihe göre normalleştiriyordu ve bu
> sessiz-yeşil üretiyordu: aynı push'ta gelen `20260815_drop` + `20260815120000_recreate` ikilisinde
> test "tetik yaşıyor" derken CI tersini uygular ve prod'da tetik ölür. **Ders: bir kapı, doğru
> sandığı sırayı değil, ortamın uyguladığı sırayı modellemelidir.**
> *Açık kalem:* workflow `LC_ALL` set etmiyor, yani doğruluk runner locale'ine bağlı;
> `LC_ALL=C sort` yazılması EDGE'e bildirildi (`.github/workflows/**` onun şeridi).
>
> **Baseline ≠ tam şema dökümü.** `2026-08-13_public_schema.sql` kendi başlığında "trigger/RLS
> politikaları DAHİL DEĞİL" diyor ve içinde sıfır `create trigger` var. Bu yüzden "en yeni baseline
> yaşayan durumu tanımlar" varsayımı yanlış olurdu.
>
> **Açık kalem:** ilk üç tetiğin repoda hiçbir migration karşılığı olmaması gerçek bir drift riskidir —
> prod'da elle düşürülseler repo bunu göremez. Bunları idempotent bir migration'la repoya yazmak
> gerekir; migration prod'a otomatik uygulandığı için (CLAUDE.md kural 13) kullanıcı onayı ister.

### 3.1 Ana sayfa (`/[lang]`) — yüzeyden tabloya, ölçüm 2026-09-14 (REC-59 adım 2)

Yukarıdaki §3 tablosu **tablo başına** yazılmıştır: bir tablonun tetiği ve handler dalı var mı.
Bu alt bölüm ters yönü kapatır — **bir SAYFANIN gösterdiği her tablo o zincirde var mı.** İkisi
ayrı sorulardır ve 08-15 hatası tam bu boşlukta yaşadı.

Ana sayfanın RSC'si üç şey okur (`src/app/[lang]/page.tsx`, `getCachedHomeData`):

| Ana sayfada görünen | Kaynak | Tetik + handler | Ana sayfa etiketini tazeliyor mu |
|---|---|---|---|
| Kategori ızgarası (ad, açıklama, görsel, slug) | `categories` | `on_categories_change` + handler var | **EVET** — `revalidateTag(HOME_DATA_TAG)` |
| Öne çıkan 12 ürün kartı | `products` | `on_products_change` + handler var | **EVET** — `revalidateTag(HOME_DATA_TAG)`; ayrıca `UPDATE` dalında `homeDataTag(tenantId)` |
| Boş-kategori gizleme sayacı | `get_category_counts()` RPC → `products` + `categories` | üstteki iki tetik | **EVET** (türev; kendi tablosu yok) |

Yani ana sayfanın tazeleme borcu **YOKTUR**; ayrı kayıt açılmadı. `product_prices` dalının ana
sayfa etiketine bilerek dokunmaması kusur değil kuraldır: fiyat yalnız PDP'de görünür (§2), ana
sayfa kartları `hidePrice` geçer.

**⭐ETİKETİN İKİ UCU AYNI KİRACIYI SÖYLEMELİDİR.** Sayfa etiketi `homeDataTag(tenantId)` ile
kurar, webhook ise `tenantId`yi **DB satırından** okur. Sayfa bu değeri eskiden istek
başlığından alıyordu (`getTenantConfig()` → `headers()`); ikisi ayrışsaydı webhook bir etiketi
tazeler, sayfa başka etiketle önbelleklenmiş olurdu — **tazeleme ıskalar ve hata sessizdir.**
Sayfa artık `DEFAULT_TENANT_ID` derleme sabitini kullanıyor; sabitin canlı `tenants` satırıyla
birebir aynı olduğu prod SELECT ile ölçüldü (2026-09-09, tablo TEK satır).

**Sınıf değişimi ve kanıtı.** Ana sayfa `revalidate = 3600` beyan ediyordu (bugün 86400, ALT-187, 15 Kasım 2026) ama beyan ÖLÜYDÜ:
canlı ölçüm (2026-09-14, `curl -I`) `/tr` ve `/en` için `Cache-Control: private, no-cache,
no-store` + `X-Vercel-Cache: MISS` verdi — yani §1'deki "statik + ISR" sınıfında görünüp
gerçekte **istek başına** üretiliyordu. Tek sebep `headers()` okumasıydı. Kaldırıldıktan sonra
`pnpm build` rota tablosu `● /[lang]` (`/tr`, `/en`) ve `Revalidate 1h` yazdı.

**Kapı:** `INV-ANASAYFA-STATIK-1`
(`src/__tests__/conformance/anasayfa-rotasi-statik.test.ts`) — `headers()`/`cookies()` çağrısını,
başlık okuyan modülün import'unu ve `searchParams` bağını ayrı ayrı yasaklar; `revalidate`
beyanının ve kiracı-kapsamlı önbellek anahtarı/etiketinin (kural 12) durduğunu ayrıca zorlar.
Sabotajla doğrulandı: eski desen geri konduğunda K2 ve K3 kırmızı yanıyor.

### 3.2 Ürünler listesi (`/[lang]/products`) — ölçüm 2026-09-14 (REC-59 adım 2 ikinci yarı)

Bu rota `revalidate` beyanı bile taşımıyordu ve **iki** sebeple dinamikti (her biri tek başına
yeterli): `getTenantConfig()` → `headers()`, ve gövdedeki `searchParams` (`?page=`).

| Ürünler listesinde görünen | Kaynak | Tetik + handler | Keşif etiketini tazeliyor mu |
|---|---|---|---|
| Aile kartları (47 satır, tek sayfa) | `product_families` + `products` | `on_product_families_change`, `on_products_change` | **EVET** — `revalidateTag(PRODUCTS_DISCOVERY_TAG)` |
| Kategori kapısı ızgarası | `categories` | `on_categories_change` | **EVET** |
| Boş-kategori gizleme sayacı | `get_category_counts()` RPC | üstteki tetikler | **EVET** (türev) |

Ana sayfanın etiketi (`HOME_DATA_TAG`) bilerek KULLANILMIYOR: bir yüzeyin tazelenmesi
ötekini sessizce ısıtır/soğuturdu (PS-042). Keşif yüzeyinin kendi etiketi var.

**Fiyat RSC yükünde de taşınmaz (INV-FIYAT-SIZINTI-3, URN-142, ölçüm 2026-10-25).** Teklif modunda
(`quoteModeHesapla`, mod bilinmiyorsa dahil) ham varyant `price` ve liste `min_price` alanları
'use client' sınırından ÖNCE sunucuda `src/lib/pricing/teklifModuSuzgeci.ts` ile çıkarılır; kapı
`src/__tests__/conformance/rsc-yuku-fiyat-sizintisi.test.ts`. Süzgeç `unstable_cache`'in DIŞINDA
uygulanır: önbelleğe giren veri değişmez, bu yüzden etiket/webhook yolu değişmez ve ayrı bir
`revalidateTag` gerekmez; yeni yayın (deploy) ISR sayfalarını yeniden üretir. Yeni bir sayfa
istemci bileşenine fiyatlı nesne verecekse aynı yardımcıdan geçirir.

**Sayfalama kalktı, adres DEĞİŞMEDİ.** `?page=` ve `parsePageParam` kaldırıldı, `PAGE_SIZE`
24 → 72 yükseltildi. Ölçüm (prod SELECT, 2026-09-14): `product_families` = **47** satır, yani
tamamı tek sayfaya sığıyor. Eski `?page=2` adresi **bizim verdiğimiz sinyalde hiç yoktu**
(canlı `sitemap.xml`'de `page=` geçişi 0; üretici `src/app/sitemap.ts` böyle bir adres
yazmıyor). Google'ın kendi keşfiyle dizine almış olması **ölçülmedi** — kanonik adres
konduğu için risk oradan kapanır.

**Boyut (build çıktısı, `gzip -9`, 2026-09-14):** `/tr/products` **111 KB** (ham 488 KB),
`/en/products` 103 KB, 47 ailenin tamamı sayfada. Kabul edilen üst sınır ölçülenin 1,5 katı,
yuvarlanmış: **170 KB**. Karşılaştırma: `/tr/category/fanlar` (34 aile, aynı deseni 09-08'de
almıştı) canlıda 105 KB.

**REC-338 aynı PR'da kapandı:** rotanın `generateMetadata`'sı **hiç yoktu**. Canlı ölçüm
(2026-09-14): `/tr/products` ve `/en/products` HTML'inde `rel="canonical"` **0**, `<title>`
kök layout'un varsayılanı. Artık kendi başlığı (sözlükten, kural 7), kanonik adresi ve
`tr`/`en`/`x-default` hreflang üçlüsü var.

**Kapı:** `INV-URUNLER-STATIK-1` (`src/__tests__/conformance/urunler-rotasi-statik.test.ts`,
9 kol, AST). Sabotajla doğrulandı: eski desen geri konunca K3, K4, K5 ve K7 kırmızı yanıyor.

### 3.3 ⭐ROTA SINIFI İLANI — `force-static` bir üslup tercihi değil, ölçülmüş bir kaldıraç

Statik üretilen bir sayfada, çatıdaki `useSearchParams()` çağıran bileşenler (kök layout'taki
`<Analytics/>`, `ClientLayout` içindeki `NavigationTracker`) HTML'e
`BAILOUT_TO_CLIENT_SIDE_RENDERING` işareti bırakır. **Suspense bu işareti kaldırmaz, KAPSAR**
(`app/layout.tsx`'in kendi notu) — yani "daha çok Suspense" bir çözüm değildir.

Ölçüm (2026-09-14, tek build, 245 üretilmiş HTML):

| Rota | `dynamic = 'force-static'` | HTML'de bailout işareti |
|---|---|---|
| `/[lang]/about` | var | **0** |
| `/[lang]/category/[slug]` | var | **0** |
| `/[lang]` (ilan YOKKEN — 09-14 sabahı) | yok | **2** |
| `/[lang]/brands/[slug]` | yok | **2** |
| `/[lang]` (ilan EKLENDİKTEN sonra) | var | **0** |
| `/[lang]/products` | var | **0** |

Üçüncü satır bir **A/B ölçümüdür**: ana sayfa dosyasına tek satır eklenip aynı build
tekrarlandı ve işaret 2 → 0'a düştü. Değişen başka hiçbir şey yok.

**Ana sayfa ve ürünler rotası artık `about`/kategori ile TEK SINIFTA.** Geriye ilan taşımayan
tek vitrin sınıfı `brands` kaldı (aşağıdaki açık kalem).

> **İlan, ada bildirimini geçersiz kılmaz.** `ANASAYFA_BILINCLI_ADALAR` / `PDP_BILINCLI_ADALAR`
> listeleri **hangi adaların bilinçli olduğunu** söyler; `force-static` ise o adaların işaret
> BIRAKMAMASINI sağlar. İlan altında işaret 0 çıkması, ada bildiriminin yanlış olduğu anlamına
> gelmez — bildirim üst sınır olarak bekçi kalır ve yarın kazara doğacak üçüncü bir ada yine
> kırmızı verir. İkisi birbirinin yerine geçmez.

Ayırt edici değişken bileşenler değil, **sınıf ilanıydı**: `force-static` altında
`useSearchParams()` boş döner ve bailout üretmez. Vitrin sınıfına giren her yeni rota bu
satırı yazar; yazmazsa `admin-smoke` SSR kapısı (`e2e/ssr-html.e2e.ts`) kırmızı verir ve
o kırmızı **kapının tavanı büyütülerek kapatılmaz** — `tests/smoke/ssr-kurallari.ts`'in kendi
notu bunu açıkça yasaklıyor.

> **Açık kalem (marka sayfaları):** `/[lang]/brands/[slug]` hâlâ ilan taşımıyor ve 2 işaret
> üretiyor. Bugün kırmızı vermiyor çünkü o sınıfın kapı kuralı yok. Aynı satırın oraya da
> yazılması ayrı bir iştir; bu değişikliğin kapsamı dışında bırakıldı (kapsam, yetki değil).

### 3.4 Marka sayfası (`/[lang]/brands/[slug]`) — DB'den türeyen gövde özeti, URN-79 (2026-10-09)

Marka sayfasının gövdesi üretici övgüsü yerine markanın sitedeki **ürün ailelerini ve kategorilerini** DB'den yazar
(`markaSayfasi.tsx` → `getBrandCatalogSummary`, sözlük şablonu `brands.detail.catalog*`). Statik sayfada görünen her tablo için
zincir (§3 kuralı) — hepsi aynı keşif etiketine bağlanır, yeni önbellek biçimi YOKTUR:

| Marka sayfasında görünen | Kaynak | Tetik + handler | Keşif etiketini tazeliyor mu |
|---|---|---|---|
| Aile sayısı + aile adları (`name`, `name_i18n`) | `product_families` (+ `products.status='active'` süzgeci, RPC) | `on_product_families_change`, `on_products_change` | **EVET** — `PRODUCTS_DISCOVERY_TAG` |
| Kategori adları (alt kategori, yoksa ana kategori; yalnız `is_active`) | `categories` | `on_categories_change` | **EVET** — handler `PRODUCTS_DISCOVERY_TAG` + `HOME_DATA_TAG` |
| Marka eşleşmesi (`p_brand` adı) | `brands` | `on_brands_change` | **EVET** — handler `PRODUCTS_DISCOVERY_TAG` + `HOME_DATA_TAG` |

Önbellek: `unstable_cache`, anahtar `['brand-catalog-summary', lang, tenantId, markaAdı]` (kural 12), etiketler
`[PRODUCTS_DISCOVERY_TAG, discoveryTag(tenantId)]`, `revalidate: 86400` emniyet kemeri (ALT-187, 15 Kasım 2026: 3600 → 86400, Vercel Hobby Active CPU kotası; webhook birincil kalır) — aile sayısı için kurulan
`brand-active-product-count` sarmalıyla AYNI desen. Kapı: `markaKaynagi.test.ts` "katalog özeti önbellek sarmalı".

**Hata yolu SAYIDAN FARKLIDIR (bilerek):** aile SAYISI okunamazsa karar fırlatır (yanlış "ürünsüz" noindex + harita dışı yazar,
bkz. `markaUrunDurumu.ts`); bu ÖZET ise isteğe bağlı metindir — okunamazsa sayfa özet paragrafsız çizilir, uyarı basılır, hata
önbelleğe YAZILMAZ ve sonraki yenilemede (webhook ya da en geç 24 saat; ALT-187) kendiliğinden döner. Ürünsüz markada (sayı 0) özet sorgusu hiç atılmaz.
Üst veri (`<title>`/meta description) ve Brand JSON-LD bu özeti KULLANMAZ: yalnız kayıttaki nötr cümleden türer
(`markaAciklamasi`, tek kaynak) — arama sonucu açıklaması DB gecikmesine/hatasına bağlanmaz.

### 3.5 Katalog aile listesi TEK okuma — kategori, /products, ön üretim ve site haritası (URN-246, 20 Aralık 2026)

Süzgeçsiz aile listesi `getCachedAileListesi(lang, tenantId)` (`src/lib/data/aileListesi.ts`) girdisinden okunur; anahtar
`['aile-listesi', lang, tenantId]`, seri slug'ları ayrı girdi `['seri-slug-listesi', lang, tenantId]`, etiketler
`[PRODUCTS_DISCOVERY_TAG, discoveryTag(tenantId)]`, `revalidate: 86400` (yeni tetik/webhook dalı YOK). Kategori süzgeci ve
sayfalama bellekte (`listeSayfasi`, RPC'nin `category_id`/`subcategory_id` kuralı ve sırasıyla aynı). Hata fırlatılır,
önbelleğe yazılmaz. **Site haritası:** derleme dışında eskisi gibi doğrudan okur (webhook düşerse harita tazeliği 6 saatte
kalır). **Derleme ölçümü:** CI derleme günlüğünde `[katalog-okuma]` satırlarını say (yalnız gerçek DB okumasında basılır;
veri ve sır içermez). İşçiler arası paylaşım Next dosya önbelleğine dayanır; aynı anda ilk kez okuyan iki işçi iki okuma yapabilir.

### Prod doğrulaması (2026-08-15, `pg_trigger` sorgulandı)

Statik kapı repo SQL'ini denetler; **prod'un gerçekten aynı hâlde olduğu ayrıca ölçülmelidir.** Ölçüm:

| Tablo | Tetik | Etkin | `WHEN` | Fonksiyon `search_path` |
|---|---|---|---|---|
| `products` | `on_products_change` | ✅ | — | `pg_catalog, public, net` |
| `categories` | `on_categories_change` | ✅ | — | ✅ |
| `inventory_movements` | `on_inventory_movements_change` | ✅ | — | ✅ |
| `product_families` | `on_product_families_change` | ✅ | — | ✅ |
| `product_prices` | `on_product_prices_ins_del` | ✅ | — | ✅ |
| `product_prices` | `on_product_prices_upd` | ✅ | **var** | ✅ |

Üç sonuç: (1) §3 tablosu prod ile **birebir** — cetvel gerçeği anlatıyor; (2) 08-15 migration'ı doğru
uygulanmış, ayrık tetikler ve `WHEN` koşulu canlı; (3) `handle_supabase_webhook()` fonksiyonunun
`search_path` kilidi prod'da **duruyor** — yani kurulum betiklerindeki eksik `SET search_path`
teorik değil, çalıştırıldığında bu kilidi gerçekten düşürecek bir regresyondu.

**Kurulum SQL'i TEK KAYNAKTADIR: `scripts/webhook_setup.sql`.** `scripts/setup_webhooks.js` ve
`scripts/setup_webhooks_cli.js` bu dosyayı okuyup yalnız `REPLACE_WITH_ENV_SECRET`'i değiştirir;
kendi SQL kopyalarını **taşımazlar**.

Bu hâline üç turda gelindi ve yol öğreticidir. Başlangıçta aynı SQL üç yerde kopyalıydı ve **üçü de
yalnız ilk üç tetiği kuruyordu** — cetvel doğru, migration doğru, test yeşilken depo, 08-15 hatasını
yeni bir ortamda birebir yeniden kuran bir düğme taşıyordu; üstelik betik sonunda "Setup Completed
Successfully" yazıyordu (sahte başarı). Kopyaları tamamladım. Sonra "hangi kopya çalışıyor" sorusunu
statik olarak cevaplamayı denedim — o da kaçak verdi: tetikleri ölü bir değişkene taşımak, çağrıyı
`if (false)` dalına ya da yoruma almak kapıyı yeşil bırakıyordu. **Erişilebilirlik analizi metin
taramasıyla yapılamaz.** Kalıcı çözüm sorunun kendisini kaldırmak oldu: kopya yoksa "hangi kopya
güncel / hangisi çalışıyor" diye bir soru da yoktur.

**Kapı (`INV-RENDER-2`) bunu iki OLUMLU iddiayla zorlar** — olumsuz bir "kopya yok" iddiası yetmiyordu
(SQL'i başka bir dosyaya taşımak, betiğe başka bir `.sql` okutmak ya da kurulumu tamamen silmek
üçünde de yeşil kalıyordu):
1. `scripts/**` altında webhook tetiği kuran dosya kümesi **tam olarak** `webhook_setup.sql` olmalı.
2. Her kurulum betiği o dosyayı `readFileSync` ile okumalı ve bir yürütme çağrısına beslemeli.

**Migration eklerken kurulum kaynağı da güncellenir — ikisi ayrı kaynaktır.**

**Denetim notu (2026-08-15) — üç pas, beş sessiz-yeşil.** Bu kapının ilk iki sürümü denetimden
geçemedi. Bulunanların hepsi *kanıtlanmış* yanlış-negatiftir (bozma yapılıp test yeşil kaldığı
ölçülmüştür), koda bakarak "doğru görünüyor" demekle hiçbiri bulunamazdı:

| # | Kaçak | Nasıl gizliyordu |
|---|---|---|
| 1 | Keşif-kapısı koşulu (`table === 'a' \|\| table === 'b'`) handler dalı sanılıyordu | Gerçek `product_prices` bloğu silinebiliyordu |
| 2 | SQL düz `;` ile bölünüyordu (dollar-quote yok) | Fonksiyon gövdesinde **metin olarak** geçen `create trigger` gerçek sayılıyordu |
| 3 | Kurulum taraması dosyadaki **metne** bakıyordu | Tetikleri ölü bir `legacySql` değişkenine taşımak yetiyordu — 2'nin JavaScript boyutu |
| 4 | İç içe blok yorumu (`/* … /* … */ … */`, PG §4.1.5) | "Bloğu yorum yaparak kapatma" — en sık devre-dışı bırakma biçimi — görünmezdi |
| 5 | Tarihsiz migration adı | `hotfix_drop_*.sql` en başa sıralanıp `drop`'u hiçbir şeye denk gelmiyordu |

Ayrıca `table === "x"` (çift tırnak) bir öksüz handler'ı kaçırıyordu — repoda `quotes` lint kuralı
ve Prettier yapılandırması yok, yani çift tırnak meşru bir yazım.

**Ders: statik tarayıcının yanlış-negatifi, kapının hiç olmamasından daha kötüdür — çünkü yeşil
ışık güven üretir.** Yeni bir INV-* kapısı, en az bir kez *kendi kaçak senaryosu üretilerek*
çürütülmeden kapı sayılmaz.

**Yan bulgu — kurulum güvenlik sertleştirmesini geri alıyordu.** Betikler
`CREATE OR REPLACE FUNCTION … SECURITY DEFINER` yazıyor ama `SET search_path` yazmıyordu.
`CREATE OR REPLACE` fonksiyonun TÜM özniteliklerini yeniden yazar; `SET` yoksa `proconfig`
**silinir** ve `20260602070000_security_hardening.sql` ile getirilen kilit düşer — prod ölçümü
(yukarıda) o kilidin gerçekten durduğunu gösterdi, yani teorik değil canlı bir regresyondu.
Tek kaynağa `SET search_path = pg_catalog, public, net` eklendi (prod'daki canlı hâlle aynı);
sözdizimi gerçek bir PostgreSQL 17.4 kümesinde koşturularak doğrulandı (`prosecdef=t`,
`proconfig` dolu).

**Yan bulgu 2 — betikler `process.cwd()`'ye bağlıydı.** Repo kökü dışından koşulduklarında
`.env` + `.env.local`'i **yanlış dizine yazdıktan** ve prod DB'ye bağlanıp `CREATE EXTENSION`
çalıştırdıktan *sonra* patlıyorlardı: yan etki, ön koşul doğrulanmadan gerçekleşiyordu. Tüm yollar
artık betiğe göre (`import.meta.url`) çözülüyor ve `cli.js` gizli anahtarı üretmeden önce tek
kaynağın varlığını doğruluyor.

## 4. Bilinen sınırlar (dürüstçe)

- **Toplu fiyat yazımı = satır başına webhook.** Tetikler `FOR EACH ROW`; materialize 1044 satırı
  birden yazar. `UPDATE` tetiğinde `WHEN` koşulu **değişmeyen** satırları eler (asıl gürültü
  kaynağı buydu), ama fiyatların gerçekten hepsi değişirse (kur hareketi) tek tıkla ~1044 webhook
  ateşlenir ve bunlar yalnız ~32 aile yolunu tazeler. İşe yarar ama israf; toplu-değişimi tek
  çağrıya indirmek (statement-level tetik ya da materialize sonrası tek toplu tazeleme) açık kalemdir.
- **PPR hiç açılmadı** (*"kapatıldı" değil — `experimental.ppr` `next.config.mjs`'te hiçbir zaman
  olmadı*). Bugün olan şey SSG + Suspense streaming'dir; kuralın kendisi (Suspense sınırı) aynen
  geçerli, değişen yalnız yanlış adlandırmaydı. **Temizlenen yerler:** `CLAUDE.md` (yığın satırı +
  kural 5 başlığı) · `CONTEXT.md` (yığın tablosu notu + §14 madde 14 başlığı) · `README.md`
  (yığın tablosu + özellik maddesi — PPR'ı *sevk edilmiş özellik* diye pazarlıyordu) ·
  `public/llms.txt` (yeni ajanların onboarding SSOT'u) · `docs/standards/collaboration-protocol.md`
  (kural özeti). **Kalan:** `.claude/skills/venthub-architecture/` + `.agent/` ikizi hâlâ "PPR config"
  tetikleyicisiyle açılıyor ve kasten yok olan bir özelliğin kurulumunu öğretiyor; üretilmiş
  `docs/venthub_hvac_master.md` kopyaları kaynak (README) düzeldiği için sonraki sync'te düşer.
- **Webhook URL/secret'ı `handle_supabase_webhook()` gövdesinde literal** (env değil).
  Ortam değiştiğinde fonksiyon elle güncellenmeli.
- **Aile slug'ı her tetikte ayrı SELECT ile çözülüyor** (N+1). Mevcut desen; hacim artarsa
  toplu çözüm gerekir.

## 5. Yeni site (`apps/site`) — katalog okumaları ve etiketle tazeleme (URN-193, 14 Aralık 2026)

§3 eski sitenin (`src/`, canlı) tablosudur: webhook yolu ve `unstable_cache` etiketi tazeler. **Yeni site (Next 16.5.1, plan
`docs/plans/yeni-site-ortak-temel-2026-12-10.md` §2.11) yalnız ETİKETLE tazelenir** ve §3'teki ana kural burada da geçerlidir:
`revalidateTag` yalnız o etiketi taşıyan önbellekli bir okuma varsa iş görür (yukarıdaki `familyTag` dersi). Etiketi YAZAN taraf
`apps/site/lib/tazeleme/esleme.ts` (tablo → etiket), OKUYAN taraf `apps/site/lib/services/katalog/yukleyici.ts`; ikisi de etiketi
`lib/tazeleme/etiket.ts` kurucularıyla üretir, elle birleştirmez.

**Ön üretim (URN-248, 20 Aralık 2026):** yeni sitede derlemede yalnız kategori, üst aile, seri ve uygulama alanı
sayfaları üretilir (iki dilde 342); **model sayfaları ilk istekte** üretilir, aynı `revalidate = 86400` ve etiketle yaşar.
Niçin: 2983 sayfalık ön üretim her imaj derlemesinde veritabanını yükleyip derlemeyi düşürüyordu. Bunun için
`app/[lang]/layout.tsx` ve sayfa `dynamicParams` dışa vermez (`false` olsaydı üretilmeyen adres 404 olurdu; kapı:
`lib/katalog/sayfa/kaynak-bekcisi.test.ts`). Rota tablosunda olmayan adres veritabanına gidilmeden 404'tür; okuma hatası
fırlatılır, sayfa önbelleğe girmez. Açılıştan önce model sayfalarını ısıtma ayrı iştir.

### 5.1 Önbellek API'si ve kurallar

- **API: `unstable_cache` (`next/cache`).** `'use cache'` bu projede KAPALI: Next 16.5.1 onu `cacheComponents` (`experimental.useCache`)
  bayrağına bağlar, `apps/site/next.config.ts` ikisini de açmaz ve açmak tüm sitenin üretim modelini değiştirir. Eski sitenin kalıbı
  (`unstable_cache(fn, [anahtar…], { tags, revalidate })()`, her çağrıda kurulan sarmal) izlenir.
- **Tek yer:** `lib/services/katalog/onbellek.ts` `katalogOnbellegi()`; yalnız `yukleyici.ts` çağırır, servisler (DI, kural 2) önbelleği
  bilmez. İki katman: dışta `React.cache` (bir render içinde tekilleştirir), içte `unstable_cache` (istekler arası kalır).
- **Anahtar ve etiketlerde kiracı ve dil vardır (kural 12).** Anahtar: `['vh-katalog', ad, kiracı, diller, …girdiler]`. Tek dilli okuma
  (slug dile göre kolon seçer) yalnız kendi dilinin etiketini taşır; iki dilin kolonlarını birlikte getiren okuma iki dilin etiketini
  taşır ve anahtarında `tr+en` yazar. **Kiracı tek kaynaktan gelir:** `lib/tazeleme/kiraci.ts` `VITRIN_KIRACI_ID` (kapı:
  `kiraci-kaynak.test.ts`; sabit UUID, ortam değişkeni ya da başka kiracı kaynağı kırmızı verir). `VITRIN_KIRACI_ID` ile RLS'in
  `jwt_tenant_id()` değerinin eşitliğini ölçen kapı YOKTUR (`kiraci.ts` notu); Faz 2'de kiracı çözülünce yükleyicilere argüman olur.
- **Hata önbelleğe YAZILMAZ** (`unstable_cache` fırlatan okumayı yazmaz; hata yükselir, sonraki çağrı yeniden okur). Boş sonuç (`null`,
  `[]`) yazılır; o satırın INSERT'ü sayfa etiketini zaten çeker. Kural dışı slug ya da etiketi üretilemeyen girdi (UUID olmayan kiracı)
  önbelleksiz okunur: çöp slug ile sınırsız girdi açılamaz.
- **Derleme okumasında SINIRLI YENİDEN DENEME (URN-199, 15 Aralık 2026).** Sebep ölçülmüş bir olaydır: 14 Aralık 14:02-14:04 UTC prod
  migration penceresinde anon `statement_timeout` (3 sn) TEK bir katalog sorgusunu iptal etti (Postgres `57014`) ve bütün `apps/site`
  derlemesi düştü; aynı sorgu normalde ortalama 0,3 ms sürer. Kural: her katalog sorgusu `lib/services/katalog/sorgu.ts` `listeOku` /
  `tekilOku` içinden geçer (kapı: `guvenlik.test.ts`, çıplak `supabase.from(` yok; servis imzaları ve DI değişmez). **Yalnız `57014`**
  yeniden denenir: en çok iki kez (toplam çağrı en çok 3), bekleme artarak 250 ms sonra 750 ms (`YENIDEN_DENEME_BEKLEMELERI_MS`).
  Başka her hata (`42501`, `PGRST116`, kolon ya da RLS hatası, `PGRST000/001/002`, ağ hatası `TypeError: fetch failed`, `PGRST003`, `08006`)
  İLK denemede `KatalogOkumaHatasi` ile yükselir, ikinci çağrı yapılmaz; denemeler tükenirse son hata yine `KatalogOkumaHatasi`dir (geçici
  hata sessizce boş sonuca çevrilmez). Ağ hatası ve PGRST000/001/002 (503) burada yeniden DENENMEZ çünkü postgrest-js 2.120.0
  `fetchWithRetry` GET'te fetch reddini ve HTTP 503/520'yi kendisi 1, 2, 4 sn arayla 3 kez dener (ölçüldü) ve `57014`ü (HTTP 500) DENEMEZ;
  ikinci bir katman kesintide yalnız bekleme eklerdi. Her deneme kurucuya TAZE bir `abortSignal` verir: Next 16 render içinde global
  fetch'i `createDedupeFetch` ile sarar ve aynı istekteki sinyalsiz aynı GET'e ilk yanıtın klonunu döndürür (durum koduna bakmaz); sinyalsiz
  yeniden deneme, kütüphanenin kendi denemeleri dahil, render içinde ilk hatanın kopyasını alırdı (URN-199 doğrulayıcı ölçümü, simülasyon;
  gerçek `next build`'de ölçülmedi). Şüpheli hata geçici sayılmaz: listeyi genişletmek bilinçli karardır ve `sorgu.test.ts`
  sınıflandırma tablosunu da değiştirir. Yeniden deneme önbelleğin ALTINDADIR: `unstable_cache` yalnız nihai sonucu görür ve hata yine
  yazılmaz. Fiyat (oturuma bağlı RPC) bu yola girmez. Kapılar: `sorgu.test.ts` (sınıflandırma, bekleme enjeksiyonu),
  `yeniden-deneme.test.ts` (servis düzeyi; gerçek supabase-js ile kontrat: sorgu kurucusu her await'te yeni istek atar, kütüphane ağ hatasını
  ve 503'ü kendisi dener, 57014'ü denemez: kütüphane bu davranışı bırakırsa kırmızı verir; her HTTP isteği sinyal taşır ve her denemenin
  sinyali farklıdır), `guvenlik.test.ts`.
  **FETCH KATMANI (ALT-332, ALT-354):** `apps/site/lib/supabase/yeniden-dene.ts` (`next build` içinde, yalnız okuma istemcisi) servis katmanının ALTINDA ikinci ve AYRI bir yeniden deneme taşır: 57014/25P02 gövdesi (en çok 2 deneme) ve ağ geçidi hataları 502/504/521/522/523/524 (YALNIZ GET/HEAD, en çok 3 deneme: 1, 3, 7 sn). Ölçülen olay: 22 Aralık 02:07 UTC tek bir Supabase 522'si (o dakika 1256 istekten 4'ü 5xx) "Yeni site imajı" derlemesini düşürdü; postgrest-js yalnız ağ hatasını ve 503/520'yi dener, bu altı kodu hiçbir katman denemiyordu. Çalışma anı, yazma ve 4xx değişmez; denemeler biterse son yanıt aynen döner (derleme düşer, boş veri yayınlanmaz). Eski sitenin kopyası (`src/lib/supabase/yenidenDene.ts`) bayt bayt aynı kalır. Kapı: `apps/site/lib/supabase/yeniden-dene.test.ts` (INV-DERLEME-TEKRAR-1).
- **Yalnız çerezsiz okuma istemcisi** (`supabaseOkumaIstemcisi`) önbelleğe girer; `unstable_cache` içinde `cookies()` zaten reddedilir.
- **FİYAT önbelleksizdir** (INV-FIYAT-SIZINTI-3 / §2): oturuma bağlı sonuç (kademeli, bayi fiyatı) kullanıcılar arasında paylaşılırdı.
  `fiyat.ts` ve `fiyatlariAnahtarlaYukle` yalnız `React.cache` kullanır (bir istekle sınırlı), çerezli sunucu istemcisiyle okur. Kapı:
  `yukleyici.test.ts` (kaynak: fiyat sarmalı `katalogOnbellegi`, `unstable_cache`, `etiket.*` içermez), `yukleyici.tazeleme.test.ts` E
  (üç fiyat çağrısı üç RPC, depoya yazım ve okuma 0), `guvenlik.test.ts`.
- **Emniyet kemeri:** veri girdisi `revalidate: 86400` (24 saat, eski sitenin ALT-187 değeri). Sayfa ISR'si (`revalidate = 86400`) ile
  birleşince webhook düşerse en kötü bayatlık yaklaşık **48 saattir** (ISR yeniden üretim anında 24 saate kadar eski veri girdisini
  okuyabilir ve ürettiği sayfa 24 saat daha sunulur).

### 5.2 Alan → yükleyici → etiket (23 katalog yükleyici satırı, `lib/services/katalog/yukleyici.ts`; tam liste ve tamlık bekçisi: `yukleyici.tazeleme.test.ts`)

Etiketler `esleme.ts` tablo → etiket eşlemesinden çıkarılmıştır; bu tablo yazım tarihlidir (14 Aralık 2026, satırlar `3c16e80ad`;
URN-195 `kademe`, `sss` ve `vitrin-ayari`, URN-197 iki `yasal` satırını ekledi; 16 Aralık 2026 ALT-313 P3 ürünler menüsü satırını ekledi, satır
numarası o günkü `yukleyici.ts`tir), kaynak `esleme.ts` ve `yukleyici.ts`tir. "Çeken olaylar" `esleme.ts`te o etiketi üreten tablolardır.

| Etiket alanı | Yükleyici (`yukleyici.ts` satır) | Servis → okuduğu tablo | Taşıdığı etiket | Çeken olaylar (tablo) |
|---|---|---|---|---|
| `liste` | `kategoriAgaciYukle` (88) | `kategoriAgaci` → `katalog_kategori` | `liste(kategori)`, tr+en | `katalog_kategori`, `katalog_kategori_baglanti`, `katalog_kategori_aile_baglanti` |
| `sayfa` | `kategoriYukle(slug, dil)` (99) | `kategoriGetir` → `katalog_kategori` | `sayfa(<dil>/urunler/<slug>)`, tek dil | `katalog_kategori` |
| `liste` | `markaListesiYukle` (110) | `markaListesi` → `katalog_marka` | `liste(marka)`, tr+en | `katalog_marka` |
| `sayfa` | `markaYukle(slug)` (122) | `markaGetir` → `katalog_marka` | `sayfa(/tr/markalar/<m>)` + `sayfa(/en/brands/<m>)` | `katalog_marka` |
| `sayfa` | `aileYukle(slug, dil)` (133) | `aileGetir` → `katalog_aile` | `sayfa(<dil>/urunler/<slug>)`, tek dil | `katalog_aile` |
| `liste` | `aileAgirYukle(aileId)` (ALT-460; model ve karşılaştır sayfaları) | `aileAgirGetir` → `katalog_aile` (yalnız `olcu_cizimi`, `seri_kaydi`) | `liste(aile)`, tr+en | `katalog_aile`, `katalog_kategori_aile_baglanti`, `katalog_aile_uygulama`, `icerik_yazi_aile` (`liste(aile)` etiketini çeken olaylar) |
| `liste` | `aileModelleriYukle(aileId)` (145) | `aileModelleri` → `katalog_model` | `liste(urun)`, tr+en | `katalog_model`, `katalog_model_gorsel`, `katalog_model_kademe` |
| `sayfa` | `ustAileYukle(slug, dil)` (157) | `ustAileGetir` → `katalog_ust_aile` | `sayfa(<dil>/urunler/<slug>)`, tek dil | `katalog_ust_aile` |
| `liste` | `ustAileSerileriYukle(ustAileId)` (169) | `ustAileSerileri` → `katalog_aile` | `liste(aile)`, tr+en | `katalog_aile`, `katalog_kategori_aile_baglanti`, `katalog_aile_uygulama`, `icerik_yazi_aile` |
| `liste` | `modelYukle(sku)` (181) | `modelGetir` → `katalog_model` | `liste(urun)`, tr+en (SKU okuması sayfa adresini bilmez: fazla tazeler, bayat bırakmaz) | `katalog_model`, `katalog_model_gorsel`, `katalog_model_kademe` |
| `sayfa` | `modelAdresiyleYukle(parca, dil)` (193) | `modelAdresiylaGetir` → `katalog_model` | `sayfa(<dil>/urunler/<slug>-p-<sku>)`, tek dil | `katalog_model` |
| `gorsel` | `modelGorselleriYukle(modelId)` (209) | `modelGorselleri` → `katalog_model_gorsel` | `gorsel(<modelId>)` + kimliksiz geniş `gorsel`, tr+en | `katalog_model_gorsel` |
| `kademe` | `modelKademeleriYukle(modelId)` (224) | `modelKademeleri` → `katalog_model_kademe` | `kademe(<modelId>)` + kimliksiz geniş `kademe`, tr+en | `katalog_model_kademe` |
| `sss` | `kategoriSssYukle(kategoriId)` (239) | `kategoriSss` → `katalog_kategori_sss` | `sss(<kategoriId>)` + kimliksiz geniş `sss`, tr+en | `katalog_kategori_sss` (paket kategori başına sil-yazar: DELETE ve INSERT olayları aynı `kategori_id`yi taşır) |
| `vitrin-ayari` | `vitrinAyariYukle` (251) | `vitrinAyari` → `vitrin_ayari` | `vitrin-ayari`, tr+en | `vitrin_ayari` |
| `yasal` | `yasalMetniYukle(kod, bugün)` (281) | `yasalMetinGetir` → `icerik_yasal` | kimliksiz geniş `yasal`, tr+en; anahtarda kod VE gün | `icerik_yasal` |
| `yasal` | `yasalMetinleriYukle(bugün)` (300) | `yasalMetinleri` → `icerik_yasal` | kimliksiz geniş `yasal`, tr+en; anahtarda gün | `icerik_yasal` |
| `ozellik` | `ozellikSozlugunuYukle` (304) | `ozellikSozlugu` → `katalog_ozellik_grup`, `katalog_ozellik`, `katalog_ozellik_deger` | `ozellik`, tr+en | aynı üç tablo |
| `liste` | `uygulamaAlanlariYukle` (315) | `uygulamaAlanlari` → `uygulama_alani` | `liste(uygulama)`, tr+en | `uygulama_alani`, `uygulama_mahal`, `katalog_aile_uygulama`, `uygulama_kumesi`, `uygulama_bolumu`, `uygulama_bolum_kalemi`, `uygulama_mahal_parca` |
| `liste` | `aileUygulamaAlanlariYukle(aileId)` (327) | `aileUygulamaAlanlari` → `katalog_aile_uygulama`, `uygulama_alani` | `liste(uygulama)`, tr+en | yukarıdaki satırla aynı |
| `liste` | `yaziOzetleriYukle` (579), Bilgi Merkezi (URN-204) | `yaziOzetleri` → `icerik_yazi` | `liste(rehber)`, tr+en | `icerik_yazi` (`icerik_yazi_aile` yalnız `rehberAileBaglariYukle` satırını etkiler) |
| `liste` | `yaziYukle(kod)` (594), Bilgi Merkezi (URN-204) | `yaziGetir` → `icerik_yazi` | `liste(rehber)`, tr+en (gövde yazı koduyla; etiket listeyle aynı: gövde bayat kalmaz) | `icerik_yazi` |
| `liste` (menü) | `menuKategoriAgaciYukle` (112) ve `kategoriModelSayilariYukle` (225), ürünler mega menüsü (URN-213, ALT-313 P3) | `kategoriAgaci` → `katalog_kategori`; `kategoriModelSayilari` → `katalog_aile` + gömülü `katalog_model(id)` | YALNIZ `liste(menu)`, tr+en (kabuk her sayfada çizilir: `liste(urun/aile/kategori)` taşınmaz, sayfa ağacı `kategoriAgaciYukle` ayrı girdidir). Etiket `etiket.liste(kiraci, dil, 'menu')` kurucusuyla üretilir. | KOŞULLU (`esleme.ts` kural 6, `menuAlanlari`): her tabloda INSERT, DELETE ya da eski görüntü yokken UPDATE, ayrıca UPDATE'te şu alanlardan biri değişince. `katalog_kategori`: `id`, `ust_id`, `kod`, `slug_tr`, `slug_en`, `ad_tr`, `ad_en`, `gorsel_yol`, `kademe`, `sira`, `durum`. `katalog_aile`: `kategori_id`, `kapak_gorsel_yol`, `sira`, `kod`, `durum` (`sira` ve `kod` seri kapağının seçim sırasıdır: `sira, kod, id`; ALT-327, URN-213 B7). `katalog_model`: `aile_id`, `durum`. Yayın durumunun kolon adı üç tabloda da `durum`dur (`database.types.ts`); her tabloda ek olarak `tenant_id` (kural 12, kiracı değiştiren satır iki kiracının menüsünü bayatlatır). Model teknik alanı (`teknik`, ad, SKU, KDV, teklif modu...), seri adı/slug'ı (seri `kod`u kapak sırasına girdiği için menüyü ÇEKER), kategori açıklaması ve `katalog_kategori_aile_baglanti` (menüde okunmaz) menüyü ÇEKMEZ. Profil olayın profilidir: yayın durumu `anlik`, ad/kapak/taşıma `max`. **Bilinen sınır:** menü okuması hata verirse `menuGruplariOku` hatayı yutup `[]` döner (kabuk düşmesin diye bilinçli); geçici bir DB hatasında düz "Ürünler" bağlantılı menüyle üretilen sayfa ISR önbelleğinde en çok 24 saat kalabilir (yeni yazım, yani `liste(menu)` olayı, ya da 24 saatlik sayfa `revalidate`i düzeltir). Hata anında da menü etiketinin sayfaya eklendiği Next 16.5.1 `unstable-cache.js` kaynağında okundu (etiket, callback çalışmadan önce toplanır), `next build` ile ölçülmedi. Kapı: `esleme.test.ts` (INV-YENI-SITE-TAZELEME-11), `yukleyici.tazeleme.test.ts` C ve D. |

**Yasal metin SÜRÜM KURALI (URN-197, OPS onayı; tek uygulama `lib/services/katalog/yasal.ts` `yururluktekiSurum`, kapı `yasal.test.ts`):** aynı yasal kod için
gösterilen sürüm, `durum = 'yayinda'` sürümler içinde `yururluk <= bugün` olan EN YENİ yürürlüklü sürümdür; `yururluk = null` olan sürüm
(OPS kararı c) aday DEĞİLDİR ve hiç gösterilmez: tek başına da, tarihli sürümle birlikte de, sürüm numarası ne olursa olsun (yürürlük tarihi yazılı değilse
yürürlükte sayılmaz); aynı gün birden çok sürüm varsa en yeni `surum` seçilir (doğal sayısal sıra: 1.10 > 1.9; sayısal olarak eşit etiketlerde,
1.1 ve 1.01, ham dizgi sırası bakar ve büyük dizgi yenidir: sonuç satır sırasına bağlı değildir);
yürürlükte tarihli sürüm yoksa (yalnız gelecek tarihli, yalnız tarihsiz ya da hiç kayıt) servis ve yükleyici `null` verir, sayfa notFound'a düşer, boş metin dönmez;
liste (`yasalMetinleri`) yalnız tarihsiz sürümü olan kodu dışarıda bırakır. Süzgeç bellekte, `yururluktekiSurum`da tek yerdedir (sorguya tekrarlanmaz). "Bugün"
`Europe/Istanbul` takvim günüdür (UTC+3; yürürlük günü gece 00:00 İstanbul'da başlar). **Tarih bayatlığı:** gün dönünce veritabanında olay yoktur, webhook onu
düşüremez; bu yüzden yükleyicinin önbellek anahtarına GÜN girer (gün dönünce yeni anahtar, yeni okuma). Önbelleğin KENDİSİ bu yüzden bayatlamaz; **sayfanın ISR
çıktısı** bayatlayabilir (gün dönünce sayfa en geç kendi `revalidate` penceresi kadar eski sürümü sunar): yasal sayfa sahibi (Dalga 3) pencereyi bilerek seçer.
Kolon izin listesi `tipler.ts` (`YASAL_KOLONLARI`: `id`, `kod`, `baslik_tr/en`, `govde_tr/en`, `surum`, `yururluk`; liste özeti gövdesizdir); `kaynak` (M2 §11
iç kolon), `tenant_id`, `durum`, `created_at` ve `updated_at` listede YOKTUR. İki dilin kolonları olduğu gibi döner, eksik dil Türkçeyle doldurulmaz.

Üç yeni okumanın (URN-195) kolon izin listeleri `lib/services/katalog/tipler.ts`tedir. Kademe: `kademe_no`, ölçü kolonları (güç, akım, devir, debi,
basınç, ses), eğriler (`egri_pq`, `egri_pw`, `ses_lw`, `ses_lp`) ve `basinc_turu`. SSS: soru ve cevap, iki dilde. Vitrin ayarı: yalnız `garanti_yil` ve
`stok_gosterimi`. Listelerde BULUNMAYANLAR: `kaynak` (üçünde de iç kolon), kademede `kalite` (eğri veri aktarımının güvence derecesi; vitrinde gösterim
kararı yazılı değil, gösterilecekse bilinçli eklenir) ve `vitrin_ayari.sirket`, `yasal_deger`, `satis_kipi` (M2 §11: anon için kolon düzeyinde kapalı;
`satis_kipi` ayrıca yer tutucudur, tek kaynak `site_settings`). `stok_gosterimi` yalnız gösterim kipidir (`sor`, `goster`, `gizle`), stok sayısı değildir:
vitrinin "stokta yok" kuralı ondan bağımsızdır (`yeni-site-standard.md` Y23). Kapılar: `tipler.test.ts`, `guvenlik.test.ts`, `test-destek.ts` (sahte
motor iç kolonu 42501 ile reddeder).

Bu dilimde BAĞLANMAYAN etiket alanları (`lib/tazeleme/bekleme.ts` listesinde durur, eşlik testi `esleme.eslik.test.ts` her birini ayrıca
gösterir):

| Etiket alanı | Durum |
|---|---|
| `fiyat` | Önbelleğe GİRMEZ (yukarıda, INV-FIYAT-SIZINTI-3). Etiket emniyet olarak çekilir, alan bu yüzden listede kalır. |
| `stok` | Tazeleme tetiği ALT-301 (K19 Adım B): kullanılabilir stok (fiziki − aktif rezerv) var/yok geçişinde, bekliyor. Yalnız `stok_adedi` ya da `stok_hareket` geçişi yetmez: rezerv ödemede alınır, fiziki çıkış sevkte yazılır (ALT-302 çürütmesi); tablo ve tetikleri Adım B planı belirler. Vitrin sayıyı değil evet/hayır RPC'sini okur (`yeni-site-standard.md` Y23). Okuma servisi de yok (anon GRANT'i yok); tüketici bugünkü yazma yoluna özel yazılmaz, `esleme.ts` eşlemesine bağlanır. |
| `satis-kipi` | Tüketicisi bu kartta yazılmadı; önbelleğe girip girmeyeceği ayrı karardır. |
| `sitemap` | Tüketici sonraki dalgada: site haritası Dalga 4. (`yasal` URN-197 ile bağlandı ve listeden çıktı; sayfa tüketicisi Dalga 3.) |

### 5.3 Webhook tetikleri ve kapılar

- **Katalog tablolarının tazeleme TETİKLERİ ALT-313 P3 migration'ındadır** (`20261216110000_katalog_tazeleme_kuyrugu.sql`: 24 tabloda satır
  tetiği → `katalog_tazeleme_kuyrugu` → pg_cron işiyle toplu `BATCH` isteği; M3 taslağındaki satır başı istek yerine, katalog şema taslağı §6
  "M3 sapması"). Migration birleşip prod'a uygulanana kadar (kural 13, Recep onayı) canlıda katalog olayı gelmez: yeni sitenin tek tazelemesi emniyet kemeridir (§5.1, yaklaşık 48 saat). §3'ün "her tablonun
  tetiği ve handler dalı" kuralı yeni site için `esleme.ts` (handler tarafı) + tazeleme kuyruğu migration'ı (tetik tarafı) çiftidir; çiftin eşliğini
  INV-YENI-SITE-TAZELEME-10 (`lib/tazeleme/katalog-tetik.eslik.test.ts`, iki yön) ölçer; ikisinden biri eksik
  olduğu sürece vitrin tabloları için §3'ün garantisi YOKTUR.
- **Kapılar (`apps/site`):** `lib/tazeleme/esleme.test.ts` (tablo → etiket kuralları; ürünler menüsü tablo × alan matrisi, INV-YENI-SITE-TAZELEME-11:
  menünün okuduğu alan değişince `liste(menu)` var, okunmayan alan değişince yok); `lib/tazeleme/esleme.eslik.test.ts` (sayfa → tablo → etiket → sayfa; her alan bir tablodan üretilir;
  AST ile tüketen okuma taraması: tüketicisi olan alan bekleme listesinde durursa, olmayan alan listede değilse kırmızı);
  `lib/services/katalog/yukleyici.tazeleme.test.ts` (yükleyicinin etiketi ile gerçek `tazelemeKarari` çıktısının kesişimi, olay
  gelince sayfanın yeni veriyi okuması, kiracı ve dil ayrımı, hata ve fiyat yolları); `onbellek.test.ts` (anahtar, etiket, hata
  önbelleğe yazılmaz); `kiraci-kaynak.test.ts` (kiracı tek kaynak); `guvenlik.test.ts` (`next/cache` yalnız `onbellek.ts`te);
  `yasal.test.ts` (yasal sürüm kuralı, tarih sınırı, bulunamadı yolu; `yukleyici.tazeleme.test.ts` D: gün anahtarı).
- **Ölçülmemiş (dürüstçe):** `unstable_cache` içindeki varsayılan no-store fetch'in sayfayı dinamikleştirmediği Next 16.5.1 kaynağı
  okunarak doğrulandı (`dynamic-rendering.js` `markCurrentScopeAsDynamic`: `unstable-cache` kapsamında etkisiz), `next build` ile
  ölçülmedi (kanıt CI imajı/önizleme). `revalidateTag(t, 'max')` profilinin bayat sunması testte taklit edilmez; yalnız anlık düşme
  (`{ expire: 0 }`) vardır.

### 5.4 Tarayıcı HTML önbellek başlığı (URN-277, 22 Aralık 2026; ALTYAPI adına OPS onayı)

- **Sorun (Next 16.5.1 kaynağı okunarak):** ISR sayfası `Cache-Control: s-maxage=86400, stale-while-revalidate=31449600` ile gider, `max-age` yoktur; tarayıcı tazelik 0 ve SWR ile yayından sonra ilk açılışta eski kopyayı verir.
- **Kural:** dil önekli HTML (`/:lang(tr|en)/:yol*`) için `next.config.ts` `headers()` `max-age=0, must-revalidate` koyar (Next kendi başlığını yalnız yanıtta başlık yokken yazar). Sunucu tarafı ISR ve `revalidateTag` değişmez. `public` ve `s-maxage` yazılmaz.
- **Oturumlu ve her istekte çizilen sayfalar kural dışıdır:** `hesap`/`account`, `panel`, `arama`/`search`, `odeme/sonuc`/`checkout/result` (ödeme sonucu, `searchParams` okur; URN-353) için Next'in kendi değeri (`private, no-cache, no-store, max-age=0, must-revalidate`) son sırada aynen geri yazılır (`HTML_OZEL_KAYNAKLARI`). Genel kural bu sayfalardan `private` ve `no-store` düşürmemelidir (kişisel veri tarayıcı diskinde ve geri tuşu geçmişinde kalırdı).
- **Kapı:** `lib/rota/html-onbellek.test.ts` (etkin değer) ve `lib/rota/html-onbellek-dinamik.test.ts` (`app/[lang]` altında `force-dynamic` bulunan her sayfa iki dilde özel kuralın kapsamında olmalı; yeni oturumlu sayfa eklenip kural unutulursa kırmızı).

### 5.5 Liste okuması ağır jsonb kolon taşımaz (ALT-460, 25 Aralık 2026)

- **Kural:** LİSTE okuması (birden çok satır dönen katalog okuması: kategori serileri, tüm seriler, marka serileri, üst aile serileri, sayım, site haritası) ağır jsonb kolonları
  TAŞIMAZ: `katalog_aile.olcu_cizimi`, `katalog_aile.seri_kaydi` ve `katalog_ust_aile.icerik`. Ağır alan yalnız TEK satırın okumasında gelir: seri sayfası (`aileGetir`,
  tam kolonlar) ve model ile karşılaştır sayfalarının KENDİ serisi için kimlikle tek okuma (`aileAgirGetir` → `aileAgirYukle`, etiket `liste(aile)`); üst aile içeriği `ustAileIcerikGetir`.
  Kısa ad yedeği ham kayıt yerine JSON yoluyla gelir (`kisa_ad_kayit:seri_kaydi->kisaAd`; `aileKisaAdi`, `seriGorunenAdi` bununla çalışır, çıktı değişmez).
- **Neden (ölçüm, 25 Aralık 2026, canlı PostgREST, anon anahtar, 2 istek):** `katalog_aile` yayındaki 104 seri, tür sırasıyla. Eski kolon kümesi (ağır alanlı): ham JSON 1.152.492 bayt;
  yeni (liste kolonları): 90.730 bayt (%92,1 az). gzip (seviye 6, yerelde sıkıştırıldı) 257.722 → 21.099 bayt (%91,8 az). Günlük ölçülen ~950 okuma ve sıkıştırılmış 395-435 KB/okuma
  (ALT-460 kartı, sunucu tarafı sıkıştırma farklı olabilir) için çıkış kotasının büyük kısmı bu kolonlardandı; sayfa çıktıları değişmez.
- **Derleme (ALT-426 anlık görüntüsü):** seri anlık görüntüsü liste kolonlarıyla kurulur; ağır alanlar AYRI sayfalı okumadır (`tumAileAgirlari`: `id, olcu_cizimi, seri_kaydi`), süreç başına bir kez,
  yalnız tek seri çıktılarına (`aileGetir`, `aileAgirGetir`) birleşir (derleme başına `katalog_aile` iki istek grubu: liste ve ağır).
- **Kapı:** `lib/services/katalog/liste-kolonlari.test.ts` (liste kolon sabitleri ham ağır kolon içermez; her `katalog_aile` okuması beklenen sabiti kullanır, ağır sabitler yalnız `aile.ts`teki
  üç işlevde; sabotaj kolu). Yeni bir liste okuması eklenince tabloya eklenir; ağır kolon gerekiyorsa tek seri okumasına (kimlikle) taşınır.

### 5.6 Derleme anlık görüntüsü işçi süreçleri arasında BİR KEZ okunur (ALT-460 madde 2, 26 Aralık 2026)

- **Kural:** `next build` işçi süreçleri (her biri kendi bellek anlık görüntüsünü kuruyordu, §5.5) aynı tabloları Supabase'ten yeniden okumaz: ilk okuyan satırları `.next/cache/venthub-derleme/<kimlik>.<tablo>.json`
  dosyasına yazar, diğerleri dosyadan okur (`lib/services/katalog/derleme-paylasim.ts`, `surecArasiOku`; altı tablo: `kategori`, `ust-aile`, `aile`, `aile-agir`, `model-ozet`, `model-tam`).
  Yeni bir anlık görüntü tablosu eklenince okuması `surecArasiOku` içinden geçer (bekçi çıplak `await tum…(supabase)` yasaklar).
- **Yarış güvenliği:** okuyucu `<kimlik>.<tablo>.lock` dosyasını `wx` ile yaratan süreçtir; sonuç geçici dosya + `rename` ile atomik yazılır; kilit varken gelenler 100 ms aralıkla dosyayı bekler.
  Ölü okuyucunun kilidi 120 sn sonra silinir, bekleme 120 sn'yi aşarsa süreç KENDİ canlı okumasını yapar (uyarı günlüğüyle): paylaşım tasarruftur, doğruluk koşulu değil.
- **Kilidi alınca yeniden bakış:** "dosya yok" görüp bekleyen süreç kilidi aldığında dosyaya bir kez daha bakar; okuyucu bu arada yazıp kilidi bırakmışsa canlı okuma yapılmaz (kapı: `derleme-paylasim.test.ts` YARIŞ testi).
- **Ölçüm günlüğü (CI imaj derlemesi günlüğünden sayılır):** her canlı okuma `[derleme-paylasim] canli-okuma tablo=<ad> kimlik=<ilk 8 hane> pid=<pid>`, paylaşımdan okuyan `[derleme-paylasim] dosyadan tablo=<ad> pid=<pid>` satırı yazar (stdout, sır yok).
  Başarı ölçütü: günlükte tablo başına `canli-okuma` satırı sayısı 1 (uyarı satırları `katalog-derleme-paylasim-*` yoksa).
- **Bayatlık ve kiracı (kural 12):** kimlik her derlemede rastgele üretilir (`lib/supabase/derleme-kimligi.ts`, `next.config.ts` yüklenirken, yalnız `next build` komutunda; işçilere ortam değişkeni olarak miras kalır).
  Önceki derlemenin dosyası (kalıcı `.next/cache`) eşleşmez, okunmaz; zarf kimlik, vitrin kiracısı, veritabanı adres kökü, tablo adı ve sürümü taşır, biri uyuşmazsa dosya reddedilir.
  Anlık görüntü dilden bağımsızdır (iki dilin slug kolonları birlikte gelir), bu yüzden dil anahtarı yoktur.
- **Sessiz hata yok:** bozuk, uyuşmayan ya da yazılamayan dosya `uyari` günlüğü yazar ve canlı okunur; okuma hatası aynen yükselir (kilit bırakılır, yarım dosya yazılmaz, derleme eskisi gibi düşer).
  Kimlik ve dizin ortamda yoksa (`next start`, `next dev`, testler) paylaşım kapalıdır ve davranış §5.5 ile aynıdır.
- **Ölçüm (26 Aralık 2026, canlı PostgREST, anon anahtar, sayfa 500 satır, ham bayt):** süreç başına 7 istek ve ≈2,46 MB (`katalog_kategori` 1 istek 31.938 B; `katalog_ust_aile` 1, 3.649 B; `katalog_aile` liste 1;
  `aile-agir` 1, 1.072.437 B; `katalog_model` özet 3 istek, 1.342.751 B). Önce istek sayısı 7 × (okuyan süreç sayısı); sonra 7 (süreç sayısından bağımsız). Süreç sayısı `next build` çalışmasına ve CPU'ya bağlıdır, ölçülmedi.
- **Kapı:** `lib/services/katalog/derleme-paylasim.test.ts` (eşzamanlı işçiler tek okuma, ikinci süreç sıfır istek, kimlik/kiracı/kaynak/tablo uyuşmazlığı reddi, bozuk dosya uyarısı, kilit ömrü ve zaman aşımı, atomik yazma, kaynak bekçisi) ve
  `lib/supabase/derleme-kimligi.test.ts` (kimlik yalnız `next build`te, ezilmez, her derlemede yeni). Mutasyonla kırmızı doğrulandı: kimlik, kiracı, `wx` kilidi, atomik rename, sarma ve `next.config.ts` çağrısı.

### 5.7 Çalışma anında çok modelli sayfa galerisini TOPLU okur (ALT-460 madde 5, 28 Aralık 2026)

- **Kural:** bir sayfanın BİRDEN ÇOK modelinin galerisi (tür sayfası fotoğraflı her model, seri sayfası serinin fotoğraflı modelleri) model başına `modelGorselleriYukle` ile okunmaz; `modelGalerileriYukle(ids)` tek `in(model_id)` okumasıyla (`topluModelGorselleri`, sayfalı, 500'lük aralık) alınır. Sayfa kodu `lib/katalog/sayfa/galeri-oku.ts` `galerileriOku` üzerinden gider (yükleyici tanımlı değilse eski model başına yol: testlerin sahteleri). Tek modelin okuması (model sayfası, ana sayfa şeridi, kasa) `modelGorselleriYukle` kalır.
- **Neden (ölçüm, OPS 27 Aralık 2026, kullanım sayfası saatlik API isteği):** 07-10 UTC ve 16-19 UTC saatlerinde saatte 600-900 `katalog_model` ve 500-900 `katalog_model_gorsel` isteği; parkta sıfır. Sebep deploy: yeni sitenin veri önbelleği ve ISR'si imajın içindedir (kalıcı birim yok, `Dockerfile`), her yayın onları sıfırlar; 27 Aralık'ta `yayin-imaji` en az 98 koşu. Her yayından sonra `yeni-site-canli` (Playwright, canlıya GET) soğuk tür/seri/model sayfalarını açar ve tür sayfası fotoğraflı her model için ayrı galeri okuması atar (`tur-sayfasi-yukle.ts`). Saatlik dağılımın kaynağı olarak testin kendi isteğini ayıran erişim günlüğü görülmedi: bu bir ÇIKARIMDIR, kesin değildir.
- **Tazelik AYNEN:** parça girdisi içindeki her modelin `gorsel(model)` etiketini ve geniş `gorsel` etiketini (iki dil) taşır; bir modelin galeri olayı yalnız o modelin parçasını düşürür (kapı: `yukleyici.tazeleme.test.ts`). Bayatlık sözü `modelGorselleriYukle` ile aynıdır (webhook birincil, 24 saat emniyet). Parça en çok 50 model (`GALERI_TOPLU_AZAMI`): 50 × 2 dil + 2 geniş = 102 etiket, Next'in 128 etiket sınırının altında (aşan etiket SESSİZCE yok sayılır, bu yüzden sınır testle korunur).
- **Karar kaydı (OPS, 28 Aralık 2026):** kalıcı önbellek birimi REDDEDİLDİ (yeniden başlatmada `revalidateTag` durumu bellekte, 24 saate kadar bayat veri tazelik sözünü bozar); model sayfalarını derlemede üretmek REDDEDİLDİ (günde 150 MB sınırın içinde, derleme uzamaya değmez).
- **Kapı:** `model.test.ts` (`topluModelGorselleri`: tek okuma, `modelGorselleri` ile aynı sonuç, 1000 satır sınırı), `yukleyici.tazeleme.test.ts` (tek modelli parça etiketleri, 120 model = 3 parça, bir olay bir parçayı düşürür), `galeri-oku.test.ts`, `guvenlik.test.ts` (from() zincir sayısı 60).

### 5.8 Çalışma anında bir türün serilerinin modelleri TOPLU okunur (ALT-460 madde 5 ikinci PR, 28 Aralık 2026)

- **Kural:** ürün türü sayfası her seri için ayrı `aileModelleriYukle` + `aileModelSiralariYukle` okumaz; `seriModelleriTopluYukle(aileIdleri)` serilerin modellerini ve `sira` değerlerini tek `in(aile_id)` okumasıyla (`topluAileModelleri`, sayfalı, 500'lük aralık, `sku, id` sırası) alır. Sayfa kodu `TurYukleyicileri.seriModelleriToplu` tanımlıysa onu kullanır (tanımsızsa eski seri başına yol: testlerin sahteleri). Tek serinin okuması (seri sayfası, kasa, ana sayfa, karşılaştır) `aileModelleriYukle` kalır.
- **Neden:** §5.7'nin aynı soğuk sayfa yolu: tür sayfası seri sayısının İKİ KATI okuma (`katalog_model` model listesi + sıra) atıyordu; kaynak ölçümü §5.7'dedir. Sayfa çıktısı değişmez: her serinin model listesi ve sıra haritası tek tek okumayla BİREBİR aynıdır (kapı: `model.test.ts`).
- **Tazelik AYNEN:** parça girdisi `aileModelleriYukle` ile AYNI `liste(urun)` etiketini (iki dil) taşır; bir model olayı parçayı düşürür, 24 saat emniyeti geçerlidir (kapı: `yukleyici.tazeleme.test.ts`). Parça en çok 50 seri (`SERI_TOPLU_AZAMI`); parça kimliği sıralı seri kimlik kümesidir.
- **Kapı:** `model.test.ts` (`topluAileModelleri`), `yukleyici.tazeleme.test.ts` (parça etiketi ve olayı), `yukleyici.test.ts` (sarmal sayımı), `guvenlik.test.ts` (from() zincir sayısı 61), `index.test.ts`.

### 5.9 Hesapla fan veri seti: süreç içi son-iyi-değer katmanı (URN-436, 31 Aralık 2026)

- **Sorun (ölçüm, OPS günlüğü 31 Aralık):** `hesapla-fan-veri-seti` Next veri önbelleği girdisi, tazeleme çağrısı olmadan ısıtmadan 4 dk sonra tr ve en için bulunamadı (tr 5,8 sn soğuk okuma, ziyaretçi bekledi). Elenen: webhook (günlükte satır yok), boyut (362 KB), yeniden başlama (uptime 237 sn), bellekten atım (yerel deney: Next `FileSystemCache` atılan girdiyi diskten geri okur; Dockerfile `.next/cache` yazılabilir). Asıl sebep ayrışmadı (kalan: etiket bayatlığı, soft etiketler).
- **Kural:** değer ayrıca süreç içinde (`globalThis`, `lib/katalog/sayfa/fan-veri-bellegi.ts`, anahtar kiracı+dil, en çok 8 girdi) tutulur; ziyaretçi soğuk okumayı yalnız süreçte hiç değer yokken bekler. Tazelik **zaman damgasıyla** ölçülür: değer, veritabanından okunduğu anı taşır (Next girdisinin içinde); webhook anından önce okunmuş değer bayattır. Bu yüzden `max` profilde Next'in sunduğu eski girdi "taze" diye saklanmaz.
- **Profil kuralı:** `max` (içerik): eski değer sunulur, yenileme arkada tek uçuşla (eski kalma süresi = yenileme süresi, ~2-6 sn; Next eskiyi sunarsa 1 sn aralıkla yeniden dener). `anlik` (yayın durumu): eski değer ASLA sunulmaz, okuma taze değeri bekler (§ profil tablosu: ilk ziyaretçi eskiyi görmez); Next önbelleği üzerinden en çok 2 deneme, hâlâ eski dönüyorsa SON deneme önbelleği atlayıp veritabanından doğrudan okur (`dogrudan`); o okuma da düşerse fırlatır (uç 503 verir), eski değer ne sunulur ne uyarıyla verilir. Isıtma bekleyen yenileme `anlik` gelince düşerse eski değer yalnız hâlâ kabul edilirse döner. Isıtma isteği bayat değeri beklemeden dönmez.
- **Eski kalma sınırı:** veri setinde FİYAT YOKTUR. Veritabanı kesintisinde `max` profilde en çok 24 saat (Next emniyet kemeriyle aynı); `anlik` profilde eski sunulmaz, ziyaretçi 503 görür.
- **Zenginleştirme ısıtması (URN-441):** öneri satırlarının model + galeri okumaları SKU başına önbelleklenir; açılış ısıtması (`instrumentation.ts`) her dilin veri setinden hemen sonra o dilin sayfa varsayılan sorgularını sırayla çağırır (`acilisIsitmaSorgulari`: `BAS` ve her mekânın ilk durumu, sayfanın kendi `fanSorgusu` işlevinden; elle liste yok, varsayılan değişince ısıtma da değişir), böylece ilk ziyaretçi isteğinde `zenginlestirme` soğuk kalmaz (ölçüm 31 Aralık: 3,7 sn). Webhook sonrası ısıtma yalnız veri setini tazeler.
- **Kapı:** `fan-veri-bellegi.test.ts` (ilk okuma, tek uçuş, max eski sunma + SWR eski girdi, düşürme-okuma yarışı, anlik bekleme, uçuştaki eski okumanın saklanmaması, ısıtma bekleme, kiracı anahtarı, girdi sınırı), `app/api/webhook/supabase/route.test.ts` (profile göre düşürme).

---

> v1.0 · 2026-08-15 · Bu cetvelin doğuş sebebi ölçülmüş bir olaydır, teorik bir tercih değil:
> fiyatlar yazıldı, sayfa değişmedi, sebebi görünmedi çünkü kuralı yazan bir yer yoktu.
