# VentHub Ürün Veritabanı Şeması Standardı (Cetvel) — v1.0

> **Bu dosya nedir?** "Ürün veritabanı şeması ve ilişkileri nasıl tasarlanmalıdır?" sorusunun **karar veren tek doğruluk kaynağı (SSOT).**
> Ürün ekosisteminin (product_families, products, categories, pricing, technical_specs) veritabanı şeması kuralları bu belgede tanımlanmıştır. Herhangi bir çelişki durumunda bu cetvel kazanır.
>
> **Dünya Referansları:** [Medusa.js v2](https://docs.medusajs.com), [Shopify Admin API](https://shopify.dev/docs/api/admin-graphql), [Saleor EAV](https://docs.saleor.io), [SAP Commerce (Hybris) Europe1](https://help.sap.com), [Odoo Pricelists](https://www.odoo.com/documentation/17.0/applications/sales/sales/products_prices/prices/pricing.html).

---

## 1. İlkeler (Aksiyomlar)

*   **Aksiyom 1: Aile-Varyant Ayrımı (Split-Model):** Basit veya varyasyonlu tüm ürünler parent-child ilişkisiyle modellenir. Parent genel özellikleri ve çevirileri tutarken, child envanter ve fiziksel özellikleri tutar. (Referans: Odoo `product.template` -> `product.product`, SAP `Product` -> `VariantProduct` [PS-014], [PS-040]).
*   **Aksiyom 2: Tenant İzolasyonu ve Sızdırmazlık:** SaaS modelinde her veri satırı ve Storage dosyası doğrulanabilir bir tenant kimliğine (`tenant_id`) bağlı olmalıdır. RLS politikaları, tenant sınırı dışına veri sızmasını veritabanı motoru düzeyinde engeller. (Referans: Citus Data Multi-Tenant Architecture [PS-001], [PS-020]).
*   **Aksiyom 3: Sıfır-EAV JSONB Yapısı:** Dinamik teknik özellikler (debi, basınç, voltaj vb.) için performans düşüren EAV (Entity-Attribute-Value) tabloları yerine, PostgreSQL'in native `jsonb_path_ops` indeksli JSONB alanı kullanılmalıdır. (Referans: Medusa v2 `metadata` JSONB [PS-033], [PS-034]).
*   **Aksiyom 4: JSONB i18n İzolasyonu (Aksiyom 5 Paritesi):** Çeviri verileri ilişkisel veritabanı JOIN maliyetlerinden kaçınmak için `i18n-localization-standard.md` Aksiyom 5'e uygun olarak JSONB nesneleri (`technical_specs.metadata->lang`) içinde saklanmalıdır. İlişkisel çeviri tabloları yasaktır. (Referans: Medusa v2 localized JSON [PS-016]).
*   **Aksiyom 5: SEO Link ve URL Kararlılığı:** Ürün URL yapısı kategorilerden ve varyant parametrelerinden bağımsız olarak düz (flat) ve değişmez olmalıdır. Arama motorları için varyantlar tek bir parent URL altında canonicalize edilmelidir. (Referans: Shopify Canonical URL [PS-039], [PS-043]).

---

## 2. Tablo Yapısı Kuralları

### 2.1 Ürün Ailesi (`product_families`) — Parent
Kataloğun temel şablonunu oluşturur. Varyasyonu olmayan ürünler dahil tüm sistem bu tabloda bir kayda sahip olmalıdır.
*   **Saklanan Alanlar:** `id` (UUID), `tenant_id`, `name`, `slug`, `brand_id` (normalizasyon zorunludur, serbest metin yasaktır [PS-030]), `description`, `is_description_manual` [PS-006], `created_at`, `updated_at`, `deleted_at`.
*   **Açıklama Kalite Kuralı (Description Quality - [PS-006]):** Ürün açıklamalarının (`description`) kategori trigger'larından veya statik şablonlardan otomatik üretilmiş sahte içerik (`"{product_name} - Smart category mapping"` gibi) barındırması kesinlikle yasaktır. Otomatik şablon üretimi kullanılacaksa, teknik parametreler (örn: `technical_specs` içinden debi vb.) dinamik olarak enjekte edilmeli ve her açıklama en az 50 karakter uzunluğunda olmalıdır.
*   **Manuel Kilit Mekanizması:** Tabloda `is_description_manual BOOLEAN DEFAULT false` kolonu bulunmalı, insan eliyle yapılan güncellemelerde bu alan `true` set edilerek otomatik şablon güncellemelerine karşı kilitlenmelidir.
*   **Sayfalama Sınırları (Pagination - [PS-040]):** Ürün listeleme ve arama API'lerinde sayfalama (pagination) düz varyant satırları (`products`) yerine strictly parent `product_families` üzerinden yapılmalıdır. Bu, frontend'deki seri gruplamalarında sayfa başına kart sayısının düzensizleşmesini (PS-040) ve kümülatif düzen kaymasını (CLS) engeller.

### 2.2 Ürün Varyantı (`products` / `product_variants`) — Child
Satışa konu olan somut SKU'dur. Stok ve lojistik bu tablodaki kayıtlarla yönetilir.
*   **Saklanan Alanlar:** `id` (UUID), `tenant_id`, `family_id` (FK -> `product_families`), `sku`, `model_code` [PS-028], `barcode`, `purchase_price` [PS-011], `purchase_currency` [PS-010], `status` (active, draft, archived), `technical_specs` (JSONB), `weight_kg`, `width_mm`, `height_mm`, `depth_mm` [PS-013].
*   **Over-fetching Önleme (Over-fetching - [PS-041]):** Liste sayfaları API response'larında varyantların tüm teknik detayları ve `technical_specs` JSONB kolonu çekilmemei (over-fetching engellenmeli), bu veriler yalnızca Ürün Detay Sayfası (PDP) seviyesinde lazy-load edilmelidir. Liste kartları için parent düzeyinde `min_price` ve `featured_image` gibi agregasyon verileri döndürülmelidir.
*   **Önbellek Sınırları (Cache Isolation - [PS-042]):** Sık değişen stok ve fiyat güncellemelerinin, statik ürün ailesi keşif önbelleğini (`products-discovery-${tenantId}`) çökertmesini (cache thrashing) engellemek için, yapısal ürün katalog verileri ile stok/fiyat verilerinin önbellek etiketleri (`variant-stock-${variantId}`) birbirinden izole edilmeli, stok hareketleri keşif önbelleğini tetiklememelidir.


### 2.3 Kategori Hiyerarşisi (`categories`)
Kategoriler sınırsız derinlikte hiyerarşiyi destekleyen rekürsif self-referential `parent_id` yapısında olmalıdır [PS-038].
*   **Silme Politikası:** Bir üst kategori silindiğinde alt kategorileri silinmemei (`ON DELETE RESTRICT` [PS-037]), ürünlerin kategori referansı boşa düşürülmemelidir.
*   **Seviye Kontrolü:** Kategori seviyeleri (`level`) parent-child zincirine göre veritabanı triggerı veya check constraint ile otomatik doğrulanmalıdır [PS-036].

### 2.4 Fiyat Listeleri (`product_prices` + `price_lists`)
`pricing-standard.md` ile uyumlu olarak fiyatlar doğrudan products tablosunda değil, segment ve miktar kırılımlarını destekleyen alt tablolarda tutulmalıdır [PS-015].
*   **İlişkiler:** `price_lists` (B2B tier, organizasyon eşleşmesi) -> `product_prices` (fiyat satırı).
*   **Alanlar:** `price_amount`, `currency` (ISO), `min_quantity` (kademeli B2B fiyatları için) [PS-015].

### 2.5 Ürün Görselleri (`product_images` & Storage)
Ürün görsel takibinde çift başlılık (hem products.image_url hem de product_images tablosunun kullanılması) yasaktır [PS-022].
*   Tüm görseller `product_images` tablosunda `(product_id, storage_path, sort_order)` ilişkisiyle tutulmalıdır.
*   Görsellerin fiziki dosyaları Supabase Storage üzerinde `product-images/[tenant_id]/[file_path]` path kuralına göre izole edilmelidir.

### 2.6 Teknik Özellikler (`technical_specs` JSONB)
HVAC parametreleri (debi, statik basınç vb.) JSONB formatında saklanır. 
*   **Bütünlük:** Her bir teknik anahtar (key) tip kontrolünden geçirilmeli, boş veya tutarsız anahtar adlandırmalarından (`air_flow` vs `airflow_capacity`) kaçınılmalıdır [PS-033], [PS-034].

---

## 3. Kolon Zorunlulukları

Her tablo için minimum zorunlu kolon setleri ve nullability kuralları:

| Tablo | Kolon | Tip | Özellik | Gerekçe |
| :--- | :--- | :--- | :--- | :--- |
| **Tüm Tablolar** | `tenant_id` | `uuid` | `NOT NULL`, `DEFAULT (SELECT public.jwt_tenant_id())` | SaaS izolasyon güvencesi [PS-001]. |
| **product_families** | `slug` | `text` | `NOT NULL`, `UNIQUE` | URL çözümü ve SEO stabilitesi [PS-031]. |
| **product_families** | `is_description_manual` | `boolean` | `NOT NULL`, `DEFAULT false` | Açıklama kalite trigger kilidi [PS-006]. |
| **products** | `sku` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (sku ~ '^[A-Z0-9-]+$')` | Standartlaştırılmış B2B envanter kodu [PS-035]. |
| **products** | `purchase_price` | `numeric(12,4)`| `NOT NULL`, `DEFAULT 0.0000` | Cost-plus fiyat hesaplamasının doğruluğu [PS-011]. |
| **products** | `purchase_currency`| `varchar(3)` | `NOT NULL`, `DEFAULT 'TRY'` | Kur çevrimlerinin taban para birimi [PS-010]. |
| **categories** | `parent_id` | `uuid` | `NULLABLE`, `ON DELETE RESTRICT` | Ağaç yapısının bütünlüğü, yetim kategori oluşumunu engelleme [PS-037]. |

---

## 4. FK ve CASCADE Kuralları

İlişkisel bütünlük ve kazara veri kaybı risklerini (data loss) engellemek için şu kurallar geçerlidir:
*   **Denetim İzi Koruması:** `inventory_movements` tablosunun `product_id` ilişkisinde `ON DELETE CASCADE` kullanımı yasaktır [PS-005]. Ürün silindiğinde envanter hareket geçmişi silinmemeli, yerine `ON DELETE RESTRICT` veya yumuşak silme (soft delete) kullanılmalıdır.
*   **Katalog Güvenliği:** `categories.parent_id` ilişkisi `ON DELETE RESTRICT` olmalıdır [PS-037]. Bir kategori silinmeden önce alt kategorileri başka bir düğüme taşınmalı veya silinmelidir.
*   **Bayi ve Fiyat Güvenliği:** Fiyat listeleri (`price_lists`) silindiğinde tarihsel sipariş snaphot'ları etkilenmemeli, ödeme ve sipariş kayıtları kendi içlerinde donmuş fiyat snapshot'ları (`product_price_snapshot`) barındırmalıdır [PS-045].

---

## 5. Tenant İzolasyonu (SaaS)

*   **İndeksleme:** `tenant_id` kolonu üzerinde `B-Tree` indeks tanımlanması zorunludur.
*   **RLS Politika Şablonu:** Row Level Security (RLS) politikalarında helper fonksiyon çağrıları, her satır için fonksiyonun tekrar çalışmasını engellemek üzere bir scalar alt sorgu (scalar subquery / InitPlan) ile sarmalanmalıdır [PS-020].

```sql
-- Doğru RLS Politika Yapısı (InitPlan kullanan)
CREATE POLICY product_tenant_isolation_policy ON public.products
  FOR ALL
  TO authenticated
  USING (tenant_id = (SELECT public.jwt_tenant_id()));
```

---

## 6. i18n (Çok Dil)

*   **İlişkisel Tablo Yasaktır:** Çeviriler için `product_translations` gibi ek tablolar açılmayacaktır.
*   **JSONB i18n Deseni:** Ürün tanımı, pazarlama metinleri ve teknik özellikler dil anahtarlarına bölünmüş JSONB alanlarında tutulmalıdır.
```json
{
  "name": {
    "tr": "Punto Mex Aksiyel Fan",
    "en": "Punto Mex Axial Fan"
  },
  "technical_specs": {
    "airflow_capacity": {
      "value": 90,
      "unit": "m³/h"
    }
  }
}
```

---

## 7. SEO ve URL Yapısı

*   **Flat URL Yönlendirmesi:** Ürün sayfası URL'si kategori yollarını içermemeli, doğrudan `/products/[family-slug]` formatında olmalıdır. Bu, URL stabilitesini korur [PS-039].
*   **Canonical URL Kuralı:** Varyant sayfaları (Örn: `/products/punto-mex?size=100`) her zaman ana aile sayfasına (`/products/punto-mex`) canonical etiketi ile bağlanmalıdır [PS-043].
*   **JSON-LD Schema Yapısı:** Ürün detay sayfalarında, ailenin tüm varyantları görünür fiyatlıysa `ProductGroup` structured data standardı uygulanmalıdır (teklif kipli/fiyatsız/karışık ailede `CollectionPage` + `ItemList`: `urun-yapisal-veri-standard.md` §2, URN-138). JSON-LD içinde veritabanı UUID'leri sızdırılmamalı, public URI slug'ları kullanılmalı ve `"isPartOf": { "@id": "${site_url}/#website" }` ilişkisi bulunmalıdır.

---

## 8. Trigger ve Audit Kuralları

*   **Zaman Damgaları:** Ürünler (`products`) ve ürün aileleri (`product_families`) tablolarında `updated_at` kolonunu güncelleyen standard `BEFORE UPDATE` triggerı bulunması zorunludur [PS-002].
*   **Yumuşak Silme (Soft Delete):** Ürün silme işlemleri fiziki delete yerine `deleted_at timestamp` kolonu güncellenerek soft delete olarak yapılmalıdır [PS-012].
*   **Sitemap ve Keşif:** Sitemap üreticileri ve statik sayfa oluşturucular (SSG) sadece `deleted_at IS NULL` olan ve canonical ana sayfaları listeleyecek şekilde yapılandırılmalıdır [PS-043].

---

## 9. İndeksleme Stratejisi

*   **JSONB Sorgu İndeksi:** `technical_specs` kolonu üzerinde containment (`@>`) sorgularını hızlandırmak için standard GIN indeksi yerine %30-50 daha az yer kaplayan ve daha hızlı yazılan `jsonb_path_ops` GIN indeksi kurulmalıdır [PS-034].
```sql
CREATE INDEX idx_products_tech_specs_path ON public.products USING gin (technical_specs jsonb_path_ops);
```
*   **Metin Arama İndeksi:** Türkçe full-text search için JSONB cast içeren FTS indeksleri kurulmalı, ancak arama fonksiyonlarının döndürdüğü kolon listesi (Örn: `is_fuzzy_match`) ile TypeScript tipleri (`database.types.ts`) tam uyumlu olmalıdır.

---

## 10. Güvenlik

*   **SECURITY INVOKER Varsayımı:** RLS politikalarında ve kullanıcı sorgularında tetiklenen tüm yardımcı veritabanı fonksiyonları (örn: `jwt_tenant_id`), yetki yükseltme açıklarını (privilege escalation) engellemek için `SECURITY INVOKER` olarak tanımlanmalıdır [PS-003], [PS-004].
*   **Constraint Uyumsuzlukları:** Güvenlik rolleri veritabanı constraint kuralları ile 100% eşleşmelidir. Örneğin `user_profiles_role_check` tablosu `'super_admin'` (alt çizgili) kuralını korurken, yardımcı fonksiyonlar `'superadmin'` (alt çizgisiz) araması yapmamalıdır; bu durum admin yetkilendirmesini tamamen kilitler [PS-046].
*   **Edge Function CORS Standardizasyonu ([PS-044]):** Deno Edge Function'larda tekil dosyada çift CORS bildiriminden kaynaklanan syntax/derleme hatalarını (PS-044) ve kod tekrarlarını engellemek için, CORS tanımları `supabase/functions/_shared/cors.ts` altında merkezi bir middleware (`withCors` yüksek dereceli fonksiyonu) veya tekil `getCorsHeaders(req)` helper'ı ile yönetilmelidir. Her handler içinde yerel olarak `const cors = ...` veya `const corsHeaders = ...` redeklare edilmesi yasaktır.
*   **Storage Bucket İzolasyonu:** storage.objects RLS kuralları dosya yolunun ilk klasörünü regex ile UUID formatında doğrulamalı ve aktif tenant ile eşleştirmelidir.
```sql
CREATE POLICY storage_tenant_isolation ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'product-images' AND split_part(name, '/', 1)::uuid = (SELECT public.jwt_tenant_id()));
```

---

## 11. Ürün KİMLİĞİ — müşteriye hangi ad gösterilir

> **Bekçi:** `src/__tests__/conformance/product-identity-resolver.test.ts` (INV-PRODUCT-IDENTITY)
> **Çözücü:** `src/utils/productHelpers.ts` — `getProductDisplayName` / `getProductModelLabel`

### 11.1 Kanonik kimlik = `products.name`

Müşteri **aynı ürünün iki farklı adını görmemeli**. Ölçüm (2026-08-19, prod, 374 ürün):
**374/374 üründe `products.name` aile adından FARKLI.** Ürün detay sayfası yalnız aile
adını yazdığı için müşteri satın aldığı şeyin adını **ilk kez sepette** görüyordu.

Kanonik kimlik satın alınan satırın adıdır: `products.name`. Sipariş kalemi anlık
görüntüsü, e-posta ve fatura zaten bunu yazar.

**Aile adı + model birleştirilerek ÜÇÜNCÜ bir ad üretilmez.** Bu, anlık görüntü
yazarını (Edge fonksiyonu) ve katalog verisini de değiştirmeyi gerektirir; kimlik
bütünlüğü için yanlış yöndür. Aile adı **seri etiketi** olarak ayrıca gösterilebilir.

### 11.2 Beş yüzey TEK çözücüden beslenir

| Yüzey | Ne gösterir |
|---|---|
| Ürün detay (PDP) | `getProductDisplayName` + seri etiketi olarak aile adı |
| Sepet | aynı çözücü |
| Sipariş özeti / hesap | `product_name_snapshot` (yazıldığı an çözücüyle aynı değer) |
| E-posta | aynı snapshot |
| Yönetim listeleri | aynı çözücü |

Yüzeyin kendi başına ad kurması (`family.name`, `sku`, birleştirme) **yasaktır** —
kuralın kaç yerde yaşadığını saymadan "düzelttim" demek bu depoda tekrar eden hatadır.

### 11.3 ⚠️ HAM SKU MÜŞTERİYE GÖSTERİLMEZ (bugün "çalışıyor" görünen kural)

Yüzeyde `model_code || sku` biçiminde bir yedek vardı. Ölçüm: **374/374 üründe
`model_code` DOLU, sıfırında boş** — yani o yedek **bugün hiç çalışmıyor**.

Bu, kuralı gereksiz yapmaz; **tam tersine** tehlikeli yapan şeydir. Katalog hattına
`model_code`'suz tek bir ürün girdiği an müşteri iç kod (`NIC-11942` gibi) görür ve
hiçbir kapı bunu görmez. **Latent bir açık, kapalı bir açık değildir** — aynı hafta
kapatılan `is_admin_user` içindeki ulaşılamaz `user_metadata` dalıyla aynı sınıf.

Kural: `model_code` yoksa **etiket hiç gösterilmez**. `sku`'ya düşmek yasaktır.

### 11.4 Ayırt edicilik neden ada bırakılamaz

Ölçüm: **74 satırda ad, aile içinde başka bir üyeyle çakışıyor.** Yani ad tek başına
"hangi modeli aldım" sorusunu cevaplamıyor; `model_code` etiketi süs değil, kimliğin
parçasıdır.

> **2026-10-05 ÖLÇÜM NOTU (URN-32/33, canlı SELECT, 442 ürün):** yukarıdaki "74" bugün
> **YENİDEN ÜRETİLEMİYOR.** Aile içinde `lower(btrim(name))` çakışması **0 grup / 0 satır**; tüm
> katalogda çakışan ad **0**; aile içinde çakışan `model_code` **0**. `products.name` üzerinde
> UNIQUE kısıt ya da UNIQUE indeks de **YOK** (`pg_constraint`/`pg_indexes`: 0) — yani ad
> tekilliği şemada zorunlu değil, yalnız bugünkü veride tutuyor. Çelişkinin kaynağı ya 74'ün
> başka bir tanımla (ör. aile adıyla ya da ek/sonek ayıklanmış adla) ölçülmüş olması ya da
> sonradan katalogda adların ayrıştırılmasıdır; **hangisi olduğunu ölçemedim** (ilk ölçümün
> sorgusu cetvelde yazılı değil). Sonuç: §11.4'ün "ad tek başına yetmez" hükmü bu cetvelde
> **veriyle desteklenmiyor**; hüküm, ad tekilliğinin zorunlu olmamasından (gelecekte çakışma
> girebilir) ve §11.4.2'den (kodsuz ürün) türer. Bir yüzey "ürün adları DB'de tekildir" diye
> gerekçelendirilemez; model kodu gösterimi (`getProductModelLabel`) bu yüzden sürer.

### 11.4.1 Veri tarafı borcu (açık)

Bu cetvel yüzeyi bağlar; **veriyi bağlamaz.** `products.model_code` bugün 374/374 dolu
ama bunu zorlayan bir kısıt YOK. Sahibi: katalog hattı.
Bu madde, kuralın **ölçülemez tarafını** adıyla yazar — kapının kapsamını abartmamak için.

> ⛔**2026-09-09 DÜZELTMESİ — bu maddenin eski çözüm önerisi YANLIŞTI.**
> Burada *"doğru kalıcı çözüm katalog alımında **zorunlu alan** ya da DB kısıtıdır"*
> yazıyordu. **Sahada tam tersi oldu:** alım sözleşmesi `model_code`'u zorunlu
> saydığı için, kaynağında kodu olmayan beş ürüne araç **ardışık kod ÜRETTİ**
> (`16076`–`16080`), hiçbir kapı görmedi ve kod **müşteriye kadar gitti**.
> ⭐**Kaçış valfi olmayan zorunlu alan, boşluğu uydurmayla doldurur.**
> Doğru çözüm §11.4.2'dedir: kod **yoksa boş kalır**, kimlik başka yerden kurulur.

### 11.4.2 KODSUZ ÜRÜNÜN KİMLİĞİ (2026-09-09, ölçüme dayalı)

Kaynakta `model_code` **bulunmayan** ürün gerçektir ve reddedilemez — ölçüldü: AVenS
kataloğunda **34 kodsuz ürün** (s.26 CA IL 5, s.42 STORM 13, s.43 JET 14).

**Kural:**
```
model_code  : kaynakta yoksa NULL kalır · confidence = missing · KOD ÜRETİLMEZ
sku         : ad, kodsuz küme içinde TEKİL ise      → <ÖNEK>-<ad>
              ad ÇAKIŞIYORSA                        → <ÖNEK>-<ad>-<ayırt edici alanlar>
ayırt edici : MOTOR · kW · RPM · DEBİ · HAVA DEBİSİ · HIZ ANAHTARI
              tablonun KENDİ başlığından okunur, sabit liste varsayılmaz
⛔AĞIRLIK ayırt edici DEĞİLDİR — `weight_kg` olarak taşınır, kimliğe girmez
```

**Niçin ad tek başına yetmiyor:** s.42'de `STORM 10` **dört ayrı ürün, dört ayrı fiyat**
(628/655/628/640); ayıran şey motor gerilimi, güç ve devir.

**Niçin AĞIRLIK dışlandı — "en küçük küme" ölçütü yanlış cevap verir:** ağırlık s.42'de
13/13, s.43'te 14/14 tekil, yani matematiksel olarak *tek başına yeterli*. Ama ölçüm
değeridir: bir sonraki baskıda `2.70` → `2.75` olursa **ürün kimliğini kaybeder.**
⭐**Tekillik gereklidir, yeterli değildir; alanın ANLAMI da ölçüte girer.**

**Ölçüm (34 kodsuz ürün):** 34 tekil SKU · çakışma **0** · ayırt edici yalnız 24 üründe
gerekti. `VRT-CA-IL-4020-ES-RECT` biçimi korunur.
**Ayırt ediciliğin sınırı:** s.43'te `MOTOR+RPM` yetmiyor (14'ten 12 tekil); `MOTOR+kW`
yetiyor — üçlü keyfî değil, en dar güvenli küme.

**Yükleyici tarafı — ölçüldü, sessiz kayıp YOK:** `kademe2-load/load.mjs:187` aynı SKU'yu
görünce hata yazar, `:274` yüklemenin tamamını iptal eder (fail-closed). Yani ayırt edici
alanlar taşınmadan **AVenS partisinin hiçbir satırı inmez** — bu kural yüklemenin
**ön koşuludur**, iyileştirme değil.

Ölçüm belgesi: `docs/audits/rec146-kodsuz-urun-cikarim-yolu-2026-09-09.md`
Kapı: `<ingestor>/scripts/kaynak_dizini/csv_kaynak_kapisi.py` **EKSEN 4** + sabotaj sınavı.

## 11.5 MODEL KATMANI — seri / model / varyant (T138-VH, Recep onayi 2026-08-21)

`product_families` iki rol tasir; ayrim **`parent_family_id`** kolonundadir:

| parent_family_id | Rol | Vitrin karsiligi | Ornek |
|---|---|---|---|
| NULL | **SERI** | landing sayfasi (tanitim + model kartlari + karsilastirma tablosu) | Lineo Quiet |
| NOT NULL | **MODEL** | vitrin KARTI + urun sayfasi (fiyat, spec, sepet) | Lineo 100 Quiet |

**Varyant** ayri satir DEGILDIR-kart degildir: `products` satiridir ve model sayfasi icinde
`?sku=` ile secilir (standart/ES, faz, ATEX). Kural degismedi (Aksiyom-3 Sifir-EAV).

Kurallar:
1. **Hiyerarsi TEK SEVIYE**: seri -> model. Modelin altina model asilamaz (DB trigger
   `product_families_single_level`), satir kendi ebeveyni olamaz (check constraint).
2. **Kart = satin alinan birim = MODEL.** Piyasa olcumu (avensair, seat-ventilation.fr,
   vortice.com, danfoss.com): alici kapasiteyi arar ("JET 20"), seriyi degil.
3. **Model turetme SALT ADLA yapilamaz.** Bazi ailelerde varyant ekseni adda degil kodda
   (M4/T4 faz-kutup) veya `technical_specs`'tedir. Kural: **cap/debi degisiyorsa MODEL,
   faz/guc/donanim degisiyorsa VARYANT**; her aile icin dry-run raporu insan onayina sunulur.
   (Olcum 2026-08-21: salt-ad kurali 374 urunu 276 aileye bolerek "kart=urun"e dejenere etti.)
4. **1:1 aileler mesrudur**: Nicotra/Danfoss/aksiyel gibi yerlerde model = SKU olabilir;
   kaynak siteler de boyle gosterir. Orada seri landing tasiyici gorevi gorur.
5. **Eski seri slug'i KORUNUR** — seri satiri silinmez, landing olur (aksi halde eski URL
   404 verir; olculdu, T141 ajan-2 K1/K3). Varyant slug'lari 308 ile MODEL sayfasina gider.
6. **SEO kapisi:** her model sayfasinin OZGUN aciklamasi olmali; varyant ayri sayfa degil
   (`?sku=` + canonical = model sayfasi, INV-CANONICAL-2).

Veri gecisi: `t138-model-split.mjs` (eski site `products`; KTL-306 dalga 1 ile depodan kaldirildi, gecmis: git, yazim kaydi D5 belgesi:
`docs/audits/ktl306-d5-betik-akibet-2026-12-24.md`) + plan `docs/plans/t138-model-katmani-plani-2026-08-21.md`.

### 11.5.1 Seri kodu etikettir, anahtar değildir (KTL-113, OPS hükmü 14 Eylül 2026)

`product_families.series_code` (paket kolonu `seri_kodu`) gösterim etiketidir ve **tekil değildir**: ölçümde
LINEO, CIL ve RADON kodlarının her biri iki ayrı ailede geçti. Aile eşlemesi **aile adresiyle** (`aile_slug`)
yapılır; hiçbir yükleyici ya da fark betiği seri koduyla aile eşleştirmez.

### 11.5.2 Fiyat kaynağı: iki sistemdeki alan adları (KTL-113)

Aynı belgeden (AVenS fiyat listesi 2026) okunan kaynak bilgisinin adları:

| Katalog paketi (`fiyatlar.csv`) | UnoPIM özelliği |
|---|---|
| `fiyat_kaynak_sayfa` | `list_price_source_page` |
| (kolon yok; belge adı betikte sabit, `FIYAT_BELGESI`) | `list_price_source_doc` |
| `kaynak_fiyat_eur` | `list_price_eur` |

İki sistemdeki **değerlerin eşitliği ölçülmedi**; bu tablo yalnız ad eşlemesidir. `kaynak_fiyat_eur`
paket betiğinde alış maliyeti sayılır ve paket dışına verilmez (`scripts/icerik-hatti/katalog-paket-uret.mjs`).

## 11.6 BİRİM SÖZLEŞMESİ — `technical_specs` (T140-VH, 2026-08-21)

**Kural: alan adı birimi TAAHHÜT eder.** `technical_specs` anahtarı bir SI birim soneki
taşıyorsa (`_w`, `_v`, `_a`, `_hz`, `_pa`, `_kg`, `_mm`, `_m3h`, `_ls`, `_pct`, `_c`),
o alandaki değer **o birimde ve sayı olarak** yazılır.

- ❌ Aynı alanda **çift birim yasak** (kW ile W, m³/h ile L/s). Birim dönüşümü **yükleme
  anında** yapılır; okuma tarafı dönüşüm varsayamaz.
- ❌ Birim **metne gömülmez**: `"380 V"` değil `380`. Metne gömülü değer sıralanamaz,
  filtrelenemez, karşılaştırılamaz.
- ❌ Bir alan **iki bilgi taşımaz**: gerilimle fazı aynı alana koymak (`"three-phase 400V"`)
  ikisini de kullanılamaz hâle getirir; faz AYRI alandır.
- Birim soneki olmayan anahtar (`motor_type`, `ip_rating`, `atex_marking`…) serbest metindir
  ve bu maddenin kapsamı dışındadır.

**Niçin bu kadar sert:** ölçüm (2026-08-21) `max_absorbed_power_w` alanının SEAT'te 0,06–7,5
(kW), Vortice'te 4–10230 (W) değer taşıdığını gösterdi. Yanlış birim **boş alandan
tehlikelidir**: boş alan görünür, yanlış birim *dolu ve makul* görünür. Karşılaştırma,
sıralama, filtreleme ve hesaplayıcı yüzeylerinin hepsi bu alanda yanlış sonuç verir ve
**hiçbiri kırmızı vermez**.

**Bekçi:** `scripts/db/checks/catalog-integrity.mjs` → `spec-unit` (alan adının ima ettiği
birimle bağdaşmayan değer) ve `spec-type` (birimli alanda metin). Circir kuralı geçerlidir:
bilinen ihlaller `catalog-integrity-baseline.json`'da **gerekçeli** durur, taban yalnız
küçülür; taban dışındaki her yeni ihlal kırmızıdır.

**⚠️ Kural yazmadan önce ölç — iki yanlış-kırmızı adayı elendi:**
`blade_diameter_mm` 3000–7000 **gerçek** veridir (NORDIK HVLS tavan fanları 3–7 **metre**
kanatlı), `frequency_hz = 0` ise 5 V'luk DC cihazlarda (BRA.VO S1–S4) anlamlıdır. "Şüpheli
büyük/küçük sayı" biçiminde genel bir eşik kuralı bu 11 doğru satırı kırmızı yapardı.
Bu yüzden kapsam **kesin olarak ölçülebilen** iki sınıfla sınırlı tutuldu.

## 11.7 SEMANTİK SÖZLEŞMESİ — alan adı neyi ölçtüğünü de söyler (T140-VH, 2026-08-21)

§11.6 alan adının **birimini** bağlar. Bu madde **neyi ölçtüğünü** bağlar. İkisi ayrı
sözleşmedir ve ikincisi olmadan birincisi yetmez: doğru birimde ama **yanlış büyüklüğü**
ölçen bir değer de "dolu ama yanlış"tır.

**Nereden çıktı (ölçüm, 2026-08-21):** SEAT teknik föylerinde debi/basınç değerleri devir
başına **nominal bir çalışma noktası**dır — fan eğrisi üzerinde bir nokta, serbest hava
maksimumu değil. Bu değeri `max_delivery_m3h` alanına yazmak, birim hatasını kapatırken
**semantik hata** üretirdi.

### Ön ek → anlam

| Ön ek / son ek | Anlamı | Örnek |
|---|---|---|
| `max_…` | Üreticinin verdiği çalışma aralığının **üst** sınırı (serbest hava / kapalı kanal ucu) | `max_delivery_m3h` |
| `min_…` | Aynı aralığın **alt** sınırı. Kaynak aralık veriyorsa **çift olarak** yazılır | `min_delivery_m3h` |
| `nominal_…` | Eğri üzerinde **belirli bir çalışma noktası** (devir + karşı basınç ile tanımlı) | `nominal_delivery_m3h` |
| ölçüt son eki | Aynı büyüklüğün birden çok ölçütü varsa ölçüt **ADA girer** | `noise_lpa_3m_db` |

- ❌ Aralığı **tek alana** sıkıştırmak yasak: `min_`/`max_` çifti yazılır. Yalnız üst değeri
  yazıp aralık olduğunu gizlemek, kullanıcıya "bu fan hep bu debiyi verir" der.
- ❌ Nominal noktayı `max_` alanına yazmak yasak.
- ❌ Ölçütü ada koymadan dB yazmak yasak (aşağıya bak).

### Ses: ölçüt ADA girer

Kaynaklar iki ayrı büyüklük veriyor: **LpA** (belirli mesafede ses *basıncı*) ve **LwA**
(ses *gücü*). Aralarında tipik olarak 15–20 dB fark var. Ölçüm: mevcut `noise_level_db_a`
alanı Vortice'te 142 kayıtta dolu ve 25–79,5 aralığında (ortalama 50,5) — bu **LpA** ile
uyumlu, ama alan adı bunu **söylemiyor**. SEAT'e LwA yazsaydık aynı alanda iki farklı
büyüklük bulunurdu ve karşılaştırma sessizce anlamsızlaşırdı.

**Kural:** yeni yazımlarda ölçüt ada girer — `noise_lpa_3m_db`. Mesafe de ada girer, çünkü
ses basıncı mesafeye bağlıdır. Eski `noise_level_db_a` alanı **legacy**'dir; taşınana kadar
"ölçütü belirsiz" sayılır ve yeni marka verisi oraya yazılmaz.

Ses **gücü** başlıkları (`LwA`, "sound power level") katalog etiket sözlüğünde
(`scripts/icerik-hatti/alan-etiket-sozlugu.json`) hiçbir ses alanına eşlenmez (KTL-113): eşlenirse güç
değeri basınç alanının kanıtı sayılır.

### Gerilim: bir alan bir bilgi

Yıldız-üçgen motorlar kaynakta `400/690` gibi **çift gerilim** taşır. Bu tek bir sayı alanına
sığmaz ve `"400/690"` yazmak §11.6'yı ihlal eder.

**Kural:** `voltage_v` = **çalışma gerilimi** (tek sayı, ör. `400`) · `wiring` = bağlantı
tipi (`'star-delta'`, `'direct'`) · `voltage_alt_v` = varsa ikinci gerilim (`690`) ·
`phase` = `1` veya `3`. Faz bilgisi **asla** gerilim alanına gömülmez.

**Bekçi:** §11.6'nın `spec-type` değişmezi metne gömülü değeri zaten yakalıyor; `min_`/`max_`
çiftinin tutarlılığı (`min ≤ max`) ve `nominal_` değerinin aralık içinde kalması, veri
yazımı yapan betiğin ön koşuludur (`scripts/db/product-data/*`), tek tek satırda doğrulanır.

### Motor gücü: "izinli tavan" ile "emilen güç" ayrı alanlardır

**Nereden çıktı (ölçüm, 2026-09-07 · REC-172 Faz 2):** kayış tahrikli gövde katalogları
(Nicotra ADH/AT/RDH) motorun **izinli anma gücü tavanını** verir — gövdeye takılabilecek en
büyük motor. Bu, fanın o noktada **çektiği** güç değildir. Değer `max_absorbed_power_w`
alanına zorlanınca **22 satır** çürüdü: alan "emilen güç" diyor, kaynak "takılabilir en büyük
motor" diyor. İkisi aynı kutuda toplanırsa "hangi fan daha az elektrik yakar" sorusu sessizce
anlamsızlaşır.

**Kural (Recep kararı K9, 2026-09-07):**

| Alan | Anlamı | Kaynak tipik ifadesi |
|---|---|---|
| `permissible_motor_power_w` | Gövdenin **izin verdiği** motor anma gücü tavanı | "max. permissible motor power" |
| `max_absorbed_power_w` | Fanın çalışma noktasında **çektiği** güç | "max. absorbed power / power consumption" |
| `rated_power_w` | Motorun **anma mil gücü** (etiket değeri) | "motor power (kW)" |

- ❌ İzinli tavanı `max_absorbed_power_w`'a yazmak yasak.
- ⚠**Legacy borç (ölçüldü, bu cetvel değişikliğinin getirdiği değil):** SEAT'te **39**,
  STORM'da **29** `max_absorbed_power_w` değeri kaynağın *"Motor Power (kW)"* sütunundan
  geliyor — doğru karşılığı `rated_power_w`. Alan adı göçü listesine yazıldı.
  AVenS hücreli aspiratörlerde de aynı borç var (ölçüldü 2026-12-07, KTL-115): HF/FW'de **6**,
  HF/S'de **7** üründe `max_absorbed_power_w` değeri model adındaki motor gücü (fiyat listesi s.28,
  ör. "1,1KW"). Değerler Design ile eşit; yalnız alan adı yanlış. Toplu çözüm ayrı karardır.

### Akım: "anma akımı" ile "en yüksek akım" ayrı alanlardır (REC-172, 2026-09-23)

Bu satır yazılana kadar akım için cetvel satırı **yoktu**; kaynaklar iki ayrı büyüklük veriyor.

| Alan | Anlamı | Kaynak tipik ifadesi |
|---|---|---|
| `absorbed_current_a` | Motorun **anma yükünde çektiği** akım | "Rated I (A)" (Casals) |
| `max_current_a` | Kaynağın verdiği **en yüksek** akım | "I max. (400V)" (Vortice föyü), "maks. akım" (AVenS) |

- Kaynak birden çok gerilim sütunu veriyorsa (`230 V` · `400 V`), yazılan akım **`voltage_v` ile
  aynı gerilimin** sütunudur; diğer sütun yazılmaz.
- ❌ İkisini tek alanda toplamak yasak; ölçüt ADA girer (ses ve güçle aynı ilke).
- `alan-etiket-sozlugu.json`'daki "rated current" → `rated_output_current_a` eşlemesi bu kaynaklar
  için yanlıştır (sürücü çıkış akımı başka büyüklük); sözlük düzeltmesi ayrı iş (REC-172 yorumu).

### Devir: `rpm_max` — sabit devirli AC motorda anma devri (TEAMÜL İSTİSNASI)

Canlıda tek devir anahtarı `rpm_max`'tir (229 ürün). Sabit devirli asenkron (AC) motorda kaynağın
verdiği **anma devri** `rpm_max`'e yazılır. Bu **fiziksel bir gerekçe değil, teamül istisnasıdır**:
asenkron motorda anma devri tam yükteki devirdir; yük azaldıkça devir senkron devire yaklaşır ve
anma devrini aşar (4 kutup: senkron 1500 > anma 1400-1475). Yani anma devri üst sınır **değildir**;
`rpm_max` bu motor tipinde §11.7'nin "üst sınır" anlamına **açık istisna** olarak anma devrini taşır.
- `nominal_rpm` göçünün adayıdır; **başka alana emsal olmaz**.
- Fan ve motor devri kaynakta farklı verilmişse (ör. kayış tahrik ya da çelişik föy) **yazılmaz**.

### Frekans, yalıtım sınıfı, sıcaklık (REC-172 tur 2, 2026-09-23)

Bu satırlar yazılana kadar dört alanın anlamı cetvelde **yoktu**; canlıda 193 / 231 / 20 / 3 üründe dolu
olmalarına rağmen. Tur 2 çıkarımı (`<ingestor>/venthub/icerik-hatti/rec172/tur2/OZET.md`) kaynak ifadelerini
aşağıdaki gibi eşledi; kural o eşlemeyi bağlar.

| Alan | Anlamı | Kaynak tipik ifadesi | Yazılmaz |
|---|---|---|---|
| `frequency_hz` | Şebeke frekansı, **tek sayı** | "230V 50Hz", "1~ 50" | "50/60 Hz" çift frekans (tek sayıya sıkışmaz; kural gelene kadar boş) · kaynak basmıyorsa "Avrupa'da 50 Hz" çıkarımı |
| `insulation_class` | Motor sargısının **ısıl** yalıtım sınıfı (IEC 60085), biçim `Class F` | "insulation class F", "thermal class F" | motorsuz gövdede (motoru anlatan cümle ürünü anlatmaz) |
| `max_ambient_temp_c` | Motorun/ünitenin bulunduğu **ortamın** üst sıcaklığı | "ambient 60ºC", "ortam sıcaklığı" | taşınan havanın sıcaklığı ("transported air", "(°C)/air") |
| `min_` / `max_operating_temperature_c` | Kaynağın **çalışma sıcaklığı aralığı** — hava mı ortam mı olduğunu söylemeyen | "working temperature −20…60ºC", "Operating Temperature Range" | aralığın tek ucu, öbür uç kaynakta varken (§11.7 çift kuralı) |
| `electrical_protection_class` | **Elektrik koruma sınıfı** (IEC 61140: topraklama gerekir mi), küme `Class I` · `Class II` · `Class III` | "Electrical insulation class: II (earthing not required)", "Class II insulation" | ısıl sınıf harfi (B, F, H) — o `insulation_class` |
| `motor_efficiency_class` | Motor **verim sınıfı** (IEC 60034-30-1), küme `IE1` … `IE5` | "IE3 motor", "IE4 motors for 75 kW or higher" | kaynağın güç eşiği ürünün motor gücünü kapsamıyorsa |

- Kaynağın "insulation class" kelimesi iki ayrı büyüklük için kullanılıyor: harf (F, B) = ısıl sınıf,
  Roma rakamı (I, II) = koruma sınıfı. Alan **değerin biçimine göre** seçilir, kelimeye göre değil.
- Küme dışı değer (ör. `IE6`, `Class IV`) yazılmaz; yazım betiği girdiyi kümeye karşı denetler
  (`<ingestor>/venthub/icerik-hatti/rec172/tur2/duzeltme-uret.py`).
- ⚠**Açık iki anlam çakışması (ölçüldü, bu satırın getirdiği değil):**
  - `insulation_class` Vortice'te **82 üründe** `Class I` / `Class II` taşıyor — koruma sınıfı, ısıl sınıf
    değil. Onarım: değer `electrical_protection_class`'a taşınır (OPS hükmü 2026-09-23: müşteriye görünen yanlış
    bilgi = onarım; canlı yazım Recep'in toplu onayıyla, URUN'un vitrin etiketinden sonra).
  - `max_ambient_temp_c`'de HEATMASTER **10 üründe** değer "(°C)/air", yani taşınan hava; SLIMROOF **9 üründe**
    değer bir aralığın üst ucu, alt uç yazılmamış.
- Taşınan hava sıcaklığı için alan **yok**; kaynaklar 171 üründe veriyor (tur 2 `belirsiz.csv`). Alan açılana
  kadar hiçbir alana yazılmaz.

### Basınç: "toplam" ile "statik" ayrı alanlardır

**Nereden çıktı (ölçüm, 2026-09-07):** Nicotra katalogları fan eğrisini **toplam basınç**
(p_F) olarak veriyor; statik basınç bundan **türetilir** (p_sF = p_F − p_d2). "Statik"
niteliği hiçbir kaynaktan gelmiyordu — dönüşüm yapılmadan `max_static_pressure_pa` alanına
yazılmıştı (**8 satır**).

**Kural (Recep kararı K10, 2026-09-07):** kaynak toplam basınç veriyorsa
`max_total_pressure_pa` yazılır. **Statiğe çevrilmez** — dinamik bileşen (p_d2) çıkış kesitine
ve debiye bağlıdır; kesit bilinmeden yapılan dönüşüm uydurmadır.

| Alan | Anlamı |
|---|---|
| `max_total_pressure_pa` | Eğrinin verdiği **toplam** basınç (p_F) |
| `max_static_pressure_pa` | **Statik** basınç (p_sF) — yalnız kaynak açıkça statik diyorsa |
| `max_pressure_pa` | Basınç türü **belirtilmemiş** en yüksek basınç: kaynak ne statik ne toplam diyor |

Türü yazmayan başlık ("max pressure", "basınç", "pressione", birim sütunu) `max_pressure_pa`'ya
gider; statik alana yalnız "static pressure", "pressione statica" ya da "statik basınç" yazan kaynak
girer. **Ölçüm (2026-11-30, KTL-112):** statik alanda duran 744 üründen 534'ünün kaynak sayfasında
tür yazmıyordu.

### ATEX: işaretleme KODU ile kurulum BÖLGESİ aynı alana girmez

**Nereden çıktı (ölçüm, 2026-09-07):** canlıda `atex_marking` **14 Vortice ürününde**
ekipman-grubu işaretlemesi taşıyor (`II 2G/D h T3/125°C X Gb/Db`). Yüklenmek istenen JET/SEAT
verisi ise **kurulum bölgesi beyanı** (`Zone II, Category 3G`). İkisi de "II" ile başlıyor ama
baştaki "II" birinde **ekipman grubu**, diğerinde **bölge**. Aynı alanda toplanırsa alan iki
anlam taşır — §11'in ses ve gerilim bölümlerinde kapatılan kusurun aynısı.

**Kural (Recep kararı K11-a, 2026-09-07): İKİ AYRI ALAN.**

| Alan | Anlamı | Kaynak tipik ifadesi | Örnek |
|---|---|---|---|
| `atex_marking` | Ekipman **grubu/kategorisi** işaretlemesi — ürünün üstündeki damga | "ATEX marking" | `II 2G/D h T3/125°C X Gb/Db` |
| `atex_zone` | Ürünün kurulabileceği **kullanım bölgesi** beyanı | "suitable for Zone …" | `Zone 2, Category 3G, Directive 94/9/CE` |

- ❌ Bölge beyanını `atex_marking`'e yazmak yasak (ve tersi).
- `atex_zone`'da bölge **0/1/2 (gaz) ya da 20/21/22 (toz)** sayısıdır; `II` ekipman grubudur
  (yerüstü) ve yalnız `atex_marking`'te geçer. *(2026-09-23 düzeltmesi, REC-172 plan v5.1: bu
  maddenin ilk örneği `Zone II, …` idi ve "baştaki II `atex_zone`'da bölge numarası" diyordu —
  ikisi de yanlıştı. K11-a'nın kararı, yani iki ayrı alan, değişmedi; yalnız örnek ve açıklama.)*
- **`atex_zone` kanonik biçimi:** `Zone <n>[, Category <k>][, Directive <d>]` — kaynağın verdiği
  kadarı yazılır, eksik parça **türetilmez** (ör. föy yalnız bölge veriyorsa `Zone 2`; kategori
  EPL'den ya da gaz grubundan çıkarılmaz). Canlıda 12 satır (`Zone 2, Category 3G, Directive
  94/9/CE`) bu biçimdedir; 7 satır `Zone II, …` biçim ihlalidir → ayrı düzeltme işi (REC-172 yorumu).
- **`atex_marking`:** föyde kategori öneki (`II 2G` / `II 3G`) yoksa **eklenmez**. Fan ve motor
  ayrı işaretliyse tek değerde ikisi: `Fan: Ex h IIB T3 Gc · Motor: Ex ec IIC T3 Gc`.
- ATEX bilgisi teknik tabloda **kod olarak** yaşar; ürün açıklamasındaki **cümle** ayrı
  yüzeydir ve bu alanların yerine geçmez (K11).

**Uygulandı:** 19 satır (JET 7 + SEAT 12) `atex_zone`'a taşındı ve yükleme listesine girdi.

### Türetilen değer: kaynak basılıysa KAYNAK kazanır (OPS hükmü, 2026-09-23)

**Nereden çıktı (PIM §1 fark 2, 2026-09-23):** Punto Evo Flexo'da `max_delivery_ls` kaynakta **48,6**
basılı (katalog tek ondalık); m³/h'den türetme 175 / 3,6 = **48,61**. İki yol aynı büyüklüğü farklı
hassasiyette veriyor ve fark ölçümü bunu "çelişki" sayıyordu.

**Kural:**
- Kaynak değeri **basılıysa** o yazılır; türetme (`max_delivery_ls = m³/h ÷ 3,6`, `rated_power_w = kW × 1000` vb.)
  **yalnız kaynakta o alan yoksa** yapılır ve satırda `kaynak=türetildi` işaretlenir.
- Kaynak değer ile türetilen/bizdeki değer arasındaki **fark kıyası, kaynağın ondalık hassasiyetinde**
  yapılır: kaynak 48,6 (1 ondalık) ise bizdeki değer 1 ondalığa yuvarlanıp kıyaslanır (48,61 → 48,6 = aynı).
  Kaynak hassasiyetinin ötesindeki basamak farkı çelişki değildir.
- ❌ Basılı kaynak değeri, türetmeyle "daha hassas" diye ezmek yasak — kanıtı olan değer kaynaktakidir.

### Sayısal alanda birim, DEĞERE gömülmez

**Ölçüm (2026-09-07, 375 ürün):** canlının teamülü sayıdır — `int` 2990 hücre, `float` 639.
Buna karşın **38 hücre** sayısal anahtarda birimi değerin içinde taşıyor
(`max_delivery_m3h = "6530 m³/h"`, `voltage_v = "220 V"`). Birim **alan adında** yaşar
(§11.6); değere gömülünce her aritmetik, sıralama ve filtre sessizce bozulur.

**Kural:** sayısal son ekli (`_w`, `_pa`, `_m3h`, `_kg`, `_mm`, `_v`, `_a`, `_hz`) her alan
sayı tutar. Metin değer yazan betik **kırmızı verir**. Mevcut 38 hücre ayrı onarım kalemidir.

### Enerji etiketi ve ürün bilgi föyü: yasal alanlar (REC-392, 2026-09-25)

**Nereden çıktı:** MEVZUAT şeridi (REC-392) konut tipi ısı geri kazanım cihazlarının fiyatla
satıldığını, ama AB 1254/2014'ün (TR karşılığı SGM-2021/19) istediği enerji sınıfı ve ürün bilgi
föyünün sitede olmadığını buldu. Yükümlülük satıcıdadır. Bu alanlar **yasal beyan**dır; teknik
özellik gibi "yaklaşık doğru" olamaz. Bu yüzden kural diğer satırlardan serttir.

**Yer:** `technical_specs` (JSONB). Yeni tablo kolonu **yok**, migration gerekmez. Anahtarlar
1254/2014 Ek IV föy alanlarının birebir karşılığıdır ve **hepsi `erp_` önekini taşır.**

**Önek neden zorunlu (ölçüm, 2026-09-25):** föyün "maksimum debi" ve "ısıl verim"i, yönetmeliğin
tanımladığı **referans koşulda** ölçülür; katalogdaki `max_delivery_m3h` / `thermal_efficiency_pct`
ise üreticinin genel tanıtım değeridir. 11 üründe 20 hücre farklı çıktı (ör. VORT HRW 30 MONO EVO:
katalog 38 m³/h · %90, föy 35 m³/h · %89). Aynı anahtara yazmak §11.7'nin yasakladığı semantik
çakışmadır: ya yasal beyan ya tanıtım değeri sessizce kaybolur. Önek ayrıca vitrinin föyü **ayrı
blok** olarak gösterebilmesini sağlar.

| Anahtar | Föy alanı | Tip / birim |
|---|---|---|
| `erp_sec_class_average` | SEC sınıfı, ortalama iklim | metin: `A+`, `A`, `B`… |
| `erp_sec_average_kwh_m2a` · `erp_sec_cold_kwh_m2a` · `erp_sec_warm_kwh_m2a` | Özgül enerji tüketimi (SEC), üç iklim | sayı, kWh/(m²·yıl) — negatif olağandır |
| `erp_ventilation_unit_type` | Tip: konut tek yönlü / çift yönlü | `UVU` · `BVU` |
| `erp_drive_type` | Sürücü tipi (çok kademeli / değişken hız) | metin, kaynaktaki ifade (`VM`, `VSD`) |
| `erp_heat_recovery_type` | Isı geri kazanım tipi | metin, kaynaktaki ifade |
| `erp_thermal_efficiency_pct` | Referans debide ısıl verim | sayı, % |
| `erp_max_delivery_m3h` | Föyün maksimum debisi | sayı, m³/h |
| `erp_power_at_max_delivery_w` | Maksimum debide elektrik güç girişi | sayı, W |
| `erp_noise_lwa_db` | Ses gücü seviyesi LWA (LpA ile karıştırılmaz, §11.7) | sayı, dB(A) |
| `erp_reference_delivery_m3s` · `erp_reference_pressure_pa` | Referans debi ve referans basınç farkı | sayı |
| `erp_spi_w_m3h` | Özgül güç girişi | sayı, W/(m³/h) |
| `erp_control_factor` | Kontrol faktörü | sayı |
| `erp_leakage_internal_pct` · `erp_leakage_external_pct` | İç / dış kaçak oranı | sayı, % — UVU'da kaynak "NA" diyorsa anahtar YAZILMAZ |
| `erp_aec_kwh` · `erp_ahs_average_kwh` | Yıllık elektrik tüketimi, yıllık tasarruf edilen ısıtma (ortalama iklim) | sayı, kWh |
| `erp_eprel_registration` | EPREL kayıt numarası | metin; yalnız üretici verdiyse |

**Kurallar:**
- ⛔ **Kaynaksız değer yazılmaz, çift bağımsız doğrulama şart.** İki ayrı çıkarım (metin yolu +
  tablo yolu) aynı değeri vermiyorsa değer yazılmaz, AVenS/Vortice soru paketine gider.
- ⛔ **Paylaşımlı sütun aktarılmaz.** Kaynak föyü iki koda tek sütun veriyorsa ("12106 / 10911"),
  üretici ayrı föy ya da açık beyan vermeden ikinci koda değer yazılmaz.
- Değer **kaynaktaki ondalıkla** yazılır; yuvarlanmaz, "düzeltilmez" (-44,5 kaynaksa -44.5).
- **Etiket görseli ve föy belgesi veri değildir, dosyadır.** Mesafeli satışta etiketin fiyatın yanında
  gösterilmesi ve föyün erişilebilir olması gerekir; bu dosyalar üreticiden (EPREL) alınır ve
  görsel/belge katmanında durur. Bu anahtarlar dosyanın yerini tutmaz.

### `erp_compliant`: yalnız kaynaklı, kapsam dışında hiç (REC-392 ek kapsam, Ops hükmü 2026-09-25)

**Ölçüm (2026-09-25, katalog paketi):** 22 ailede 187 değer (true 159 · false 28), **187'sinin
kaynak belgesi boş.** NORDIK HVLS'te "Evet"in belgede dayanağı yok; duman tahliye fanlarında
dayanak motor tüzüğü (2019/1781), fan tüzüğü değil (AB 2024/1834 Md.1(3) duman tahliye ve hava
sirkülasyon fanlarını kapsam dışı sayar); ATEX ailesinde "Hayır" uyumsuzluk gibi okunuyor.

**Kural:**
- Değer yalnız üretici belgesinde **hangi tüzüğe** uyduğu yazılıysa girer; alıntı ve sayfa zorunlu.
- Kaynak bulunamazsa anahtar **silinir** — tahminle `true`/`false` yazılmaz.
- Tüzüğün kapsamı dışındaki ailede (duman tahliye, HVLS, ATEX, frekans konvertörü…) anahtar **hiç
  bulunmaz**; `false` "uyumsuz" diye okunur ve yanlıştır.

## 12. Referanslar

1.  **Medusa.js v2 Pricing & Attribute Architecture:** [medusajs.com/docs/modules/pricing](https://docs.medusajs.com) (Multi-currency PriceSets and Rule Engines).
2.  **Shopify Admin API Product/Variant Option Limits:** [shopify.dev/docs/api/admin-graphql/latest/queries/product](https://shopify.dev/docs/api/admin-graphql) (Standardization of selected options).
3.  **Saleor Typed Dynamic Attributes EAV Model:** [saleor.io/docs/developer/attributes](https://docs.saleor.io) (Django strict attributes structure).
4.  **SAP Commerce Cloud (Hybris) Europe1 Price Engine:** [help.sap.com/hybris-europe1-pricing](https://help.sap.com) (Specificity priority ladder and user price groups).
5.  **Odoo Pricelist Margin Formulas:** [odoo.com/documentation/applications/sales](https://www.odoo.com) (Cost-plus margin matrix calculation).
6.  **Google Search Central - Product Variants Guidelines:** [google.com/search/docs/appearance/structured-data/product-variants](https://developers.google.com/search/docs/appearance/structured-data/product-variants) (Duplicate content mitigation).
7.  **Schema.org ProductGroup Standard Specs:** [schema.org/ProductGroup](https://schema.org/ProductGroup) (Parent-child variant markup structure).
8.  **Supabase Edge Functions CORS Documentation:** [supabase.com/docs/guides/functions/cors](https://supabase.com/docs/guides/functions/cors) (Centralized CORS handling and dynamic origin validation).

