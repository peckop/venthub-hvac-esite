# OPS-180 §10 — Sıfırdan katalog şeması (tasarım belgesi; M1 ve M2 olarak uygulandı)

> **DURUM: UYGULANDI (M1 ve M2), 10 Aralık 2026'da güncellendi (ALT-262).** Bu belgenin şeması iki migration olarak
> birleşti ve canlı veritabanına uygulandı: `supabase/migrations/20261208090000_katalog_tablolari_m1.sql` (PR 2807,
> tablolar, yazma kapalı, tenant NOT NULL) ve `supabase/migrations/20261208120000_katalog_yukle_m2.sql` (PR 2816,
> `katalog_yukle`/`katalog_onizle` yazma kapısı). Şemanın bugünkü hâli için migration dosyaları ve şema tabanı
> esastır; bu belge tasarım gerekçesi olarak durur, şemayla çelişirse migration kazanır. Yazma kolunun açılması ayrı
> karardır (KATALOG). Aşağıdaki "dosya ve migration yok" ifadeleri 8 Aralık öncesi durumu anlatır.
>
> **Eski durum satırı: TASLAK** (1 Kasım 2026; 8 Aralık 2026'da karar 413 uygulamasıyla güncellendi, aşağıdaki "Değişiklik 8 Aralık 2026" bloğuna bakın). Ana belge: [yeni-site-gecis-tek-resim-2026-11-01.md](yeni-site-gecis-tek-resim-2026-11-01.md) §10. Kaynak: OPS ortak notu. Dosya ve migration yok; her migration Recep onayıyla (kural 13).

## Değişiklik 8 Aralık 2026
Bu taslak 8 Aralık 2026'da karar 413'ün uygulaması olarak üç çelişkiyi kapatacak şekilde güncellendi. Kaynak: Kanban ALT-245 ve OPS-180. Değişen her yerin yanında "(8 Aralık 2026, karar 413 ile değişti: ...)" işareti durur. Bu güncelleme yalnız belgedir; migration yazılmadı ve canlı veritabanına yazım yapılmadı.

Üç çelişki ve kapanışı:
1. **Yazma yolu.** §0 yönetici kullanıcıya tablolara doğrudan yazma politikası veriyordu, §4 ise doğrulamanın tek kapısının `katalog_yukle` olduğunu söylüyordu; doğrudan yazan kullanıcı doğrulama kapısını atlayabilirdi. Kapanış: K1.
2. **Kiracı.** §0 `tenant_id` için `DEFAULT jwt_tenant_id()` yazıyordu; betik ve servis çağrısında JWT olmadığından kiracı boş ya da yanlış kalırdı ve kural 12 sabit kiracıyı zaten yasaklar. §4 upsert'te kiracının nereden geleceğini söylemiyordu. Kapanış: K2.
3. **Sıra ve izlenebilirlik.** M1 satırı doğrulama tetiğini tablolarla birlikte kuruyordu, tetiğin çağırdığı `katalog_satir_dogrula` ise M2'de doğuyordu. Ayrıca `denetim_izi_yaz` bugün yalnız `auth.uid()` yazdığı için servis çağrısında `actor` NULL kalıyor ve panel ile betik yazımı denetim satırında ayırt edilemiyordu. Kapanış: K3 ve çağıran ayrımı (§4.1).

OPS kararları (8 Aralık 2026):
- **K1.** Katalog tablolarında doğrudan yazma politikası yoktur; tablolarda yalnız okuma politikası kalır. INSERT, UPDATE ve DELETE yetkileri `anon` ve `authenticated` rollerinden açıkça REVOKE edilir. Yazma yalnız `katalog_yukle` (SECURITY DEFINER) içinden olur.
- **K2.** `tenant_id` DEFAULT'u kalkar; `tenant_id` NOT NULL olur ve `katalog_yukle` ile `katalog_onizle`'ye `p_tenant_id` parametresiyle gelir. RPC kiracının `tenants` tablosunda var olduğunu denetler, yoksa reddeder. Sabit kiracı yoktur (kural 12).
- **K3.** Migration ikiye ayrılır. M1: tablolar, kısıtlar, okuma politikaları, REVOKE. M2: `katalog_satir_dogrula`, `katalog_onizle`, `katalog_yukle` ve çağıran ayrımı. İkisi de ayrı sahip onayıyla birleşir (kural 13).
- Çağıran ayrımı ve kolon sahiplik testi önerisi de aynı kararın parçasıdır (§4.1 ve §4.2).

Bu güncellemede karara bağlanmamış noktalar "Açık nokta" olarak işaretlendi (§0 ve §4.1); uydurma karar yazılmadı.

Plan ajanı, 1 Kasım ~18:25. Kaynak: Venthub New veri dosyaları (yerel önizleme kopyası, assets/veri/*) + src/types/database.types.ts. Bu bölüm taslağın §8'ini ("yerinde sıkılaştırma", GEÇERSİZ) yerine geçer. Çerçeve: katalog tarafı yeni tablolarla sıfırdan; admin, sepet, ödeme, teklif, fiyat motoru korunur ve yeni tablolara bağlanır.

## 0. Her tabloda ortak
- `id uuid PK`, `tenant_id uuid NOT NULL REFERENCES tenants` (DEFAULT yok) + indeks, `created_at`, `updated_at` (tetik). (8 Aralık 2026, karar 413 ile değişti: `DEFAULT jwt_tenant_id()` kaldırıldı; kiracı `katalog_yukle` ve `katalog_onizle`'ye `p_tenant_id` ile gelir, RPC `tenants` tablosunda varlığını denetler, yoksa reddeder; sabit kiracı yoktur, kural 12.)
- `durum IN ('taslak','yayinda','arsiv')`, fiziksel silme yok; `kaynak text`.
- RLS okuma: anon/authenticated yalnız kendi kiracısının `yayinda` satırları (okuma politikası değişmedi; `tenant_id = jwt_tenant_id()` koşulu okuma için kalır). Bu bölümdeki (§1) hiçbir tabloda doğrudan yazma politikası yoktur: INSERT, UPDATE ve DELETE yetkileri `anon` ve `authenticated` rollerinden açıkça REVOKE edilir; yazma yalnız `katalog_yukle` (SECURITY DEFINER) içinden gider. (8 Aralık 2026, karar 413 ile değişti: önceki satır `tenant_id = jwt_tenant_id() AND is_admin_user()` ile doğrudan yazma veriyordu; bu, doğrulama kapısını atlatabilirdi.) **Açık nokta:** yönetici panelinin `taslak` ve `arsiv` satırlarını nasıl okuyacağı bu kararda yazılı değil; karar gelmeden okuma politikası yeniden tasarlanmadı.
- `denetim_izi_yaz` tetiği → admin_audit_log (kural 11). (8 Aralık 2026, karar 413 ile değişti: M2'de tetik çağıran kaynağı da yazar, bkz. §4.1.)
- Vitrinde görünen her tabloda `handle_supabase_webhook()` tetiği + route.ts handler dalı + INV-RENDER-2 satırı. (16 Aralık 2026, ALT-313 P3 ile değişti: katalog tablolarında tetik satır başı istek atmaz, tazeleme kuyruğuna yazar; bkz. §6 "M3 sapması".)
- Slug deseni `^[a-z0-9]+(-[a-z0-9]+)*$`.

## 1. Yeni katalog tabloları
| Tablo | Amaç | Ana kolonlar | Kural |
|---|---|---|---|
| katalog_kategori | 3 kademe (karar 410) | ust_id, kademe, kod (kanonik EN), slug_tr/en, ad_tr/en, kisa_ad_tr/en, ikon, gorsel_yol, aciklama_tr/en, kart_kolonlari[], sira | kademe 1-3, üst+1, döngü yok; (tenant,kod),(tenant,slug_tr),(tenant,slug_en) tekil → karar 407 tek segment adres |
| katalog_kategori_sss | Grup SSS | kategori_id, sira, soru/cevap tr/en | yayında iki dil dolu |
| katalog_marka | Marka | kod, ad, slug, logo_yol, foto_yollari[], mensei_tr/en, kurulus_yili, merkez, grup, web_url, yetkili_distributor, sira | web_url https |
| katalog_aile | Seri (vitrin birimi) | marka_id, kategori_id (yaprak), seri_kodu, ad/kisa_ad/slug/aciklama tr/en, kapak_gorsel_yol, sira | kategori yaprak olmalı (tetik) |
| katalog_model | SKU | aile_id, sku, model_kodu, ad/kisa_aciklama/slug tr/en, teknik jsonb, teklif_modu (vars. true), kdv_orani (vars. 20) | sku `^[A-Z0-9-]+$` tekil; teknik anahtarları katalog_ozellik'te; satıştaysa geçerli standart fiyat şart |
| katalog_model_stok | Yalnız yönetici | model_id PK, stok_adedi, dusuk_stok_esigi, depo_yeri, barkod | anon/authenticated GRANT yok; vitrin yalnız RPC'den `stokta bool` |
| katalog_model_gorsel | Galeri | model_id, yol, sira, alt_tr/en | yol ilk parçası = tenant_id; Storage dosyası yerinde kalır |
| katalog_model_kademe | Ses ve eğri (hız kademesi) | kademe_no, guc_w, akim_a, devir_dk, debi_m3h, basinc_pa, ses_lp_dba, egri_pq/pw, ses_lw/lp jsonb, kalite | eğri [x,y] x artan; kaynak zorunlu |
| katalog_ozellik (+_deger, +_grup) | Özellik sözlüğü | anahtar, etiket_tr/en, grup, birim, sira, bicim | grup listesi; kullanımdaki anahtar silinmez |
| uygulama_alani, uygulama_kumesi, uygulama_bolumu, uygulama_bolum_kalemi, katalog_aile_uygulama, uygulama_mahal, uygulama_mahal_parca | Uygulama alanları, bölümler, mahaller | uygulama-alani.json yapısı | kalem aile_id o kategoride olmalı |
| icerik_yazi, icerik_yazi_aile | Rehber/blog | kod, tur, raf, slug/baslik/ozet tr/en, govde/sss/vurgu jsonb, kaynaklar[], yayin_tarihi, okuma_dk | jsonb dizi CHECK |
| icerik_yasal | Yasal metinler | kod (9 anahtar), baslik/govde tr/en, surum, yururluk | onay kaydı sürüme bağlı |
| vitrin_ayari | Kiracı başına tek satır | garanti_yil, stok_gosterimi (sor/goster/gizle), sirket jsonb, yasal_deger jsonb, satis_kipi, sosyal jsonb (KTL-151: dizi, en çok 12 öğe `{ad, url}`, url https) | garanti 0-10; sosyal öğeleri ad+url, url https |

Kapsam dışı: il listesi (kod sabiti), birim.json, urun-secici.json, mutfak-havalandirma-dw172.json (kodda kalır; dal kimlikleri yayın testiyle katalog_kategori.kod'a karşı denetlenir).

Venthub New alan eşlemesi: katalog.kok/dal/aile/urun → kategori/aile/model/gorsel/fiyat/stok/kademe; kart-dili → kisa_ad + kart_kolonlari; ozellik-sozlugu → ozellik tabloları; lineo-quiet-veri → model_kademe (VRT-<anahtar>); marka-bilgi + logolar → marka (marka fotoğrafı kaynakta yok); uygulama-alani, seri-uygulama-etiket, teklif-sektor-eslem → uygulama tabloları; grup-sss → kategori_sss; rehber.json + makale-*.json → icerik_yazi; yasal-icerik → icerik_yasal + vitrin_ayari; katalog.js kiraci.guven → vitrin_ayari + yetkili_distributor. eskiSlug → adres_yonlendirme. Sayaçlar saklanmaz, görünümden türetilir. Model kodu JSON'da yok, bugünkü products.model_code'dan sku ile alınır.

## 2. Fiyat (karar 412)
- katalog_fiyat_listesi: kod (standart/bayi/kurumsal), segment, para_birimi, geçerlilik, aktif.
- katalog_model_fiyat: model_id, liste_id, net (>0), kdv_orani, brut GENERATED (net×(1+kdv/100)), gecerli_bas/bit, turetilmis; tekil (model, liste, para birimi, gecerli_bas). JSON'daki [101680.55, 122016.66] tam ×1,20. Anon/authenticated için GRANT ve SELECT politikası YOK.
- Teklif modu model düzeyinde; aile, tüm modelleri teklif modundaysa teklif modunda (görünümde türetilir). Satıştaki modelin son standart fiyatı silinemez.
- Görünür fiyatın tek yolu `vitrin_fiyat(uuid[])` (SECURITY DEFINER, en çok 100 kimlik): teklif modu / yayında değil / satış kipi kapalı ise net ve brüt NULL. Anon → standart liste; oturumlu → organizations.tier_level. Yalnız PDP, JSON-LD Offer, sepet, checkout kullanır; quoteModeHesapla sadeleşir.
- Listeleyen RPC'ler fiyat döndürmez. Bekçi testi INV-FIYAT-SIZINTI-3: pg_proc'ta izin listesi dışı katalog_model_fiyat başvurusu ve anon/authenticated SELECT hakkı kırmızı.
- Fiyat motoru (pricing_rule, pricing_policy, product_costs, computePriceFromRule) korunur, FK'leri döner, katalog_model_fiyat'ı yazar.

## 3. Korunan iş tablolarının yeniden bağlanması
- venthub_order_items → katalog_model RESTRICT + product_snapshot jsonb (sku, model kodu, adlar, aile/marka, görsel, teknik özet, liste, net, KDV, brüt); ikiz eski kolonlar tablo boşken düşer.
- venthub_quote_items → RESTRICT + sku ve snapshot eklenir.
- cart_items → model CASCADE, price_list → katalog_fiyat_listesi; snapshot yok, fiyat checkout'ta sunucuda yeniden okunur; teklif modundaki model sepete girmez.
- inventory_movements, purchase_order_items/goods_receipts, product_costs, pricing_rule/policy, project_items (tenant_id eklenir), wizard_selections, product_authorities, product_search_index, search_reindex_queue, category_mapping_rules → yeni tablolar. inventory_summary/velocity, reserved_orders görünümleri yeniden yazılır.
- Yeniden yazılacak RPC'ler: get_family_detail, get_product_families_enriched, get_category_counts, get_display_prices/display_price* (→ vitrin_fiyat), fts_search_products, arama_*, get_search_suggestions, admin_search_products, create_quote_with_items, process_order_stock_reduction/restore, process_goods_receipt, url_takma_ad_coz.
- Test verisi temizliği (devirde, tek migration): sipariş/ödeme/iade/kargo/teklif/sepet/proje tabloları önce depo dışına dökülür (kişisel veri), sonra bağımlılık sırasıyla TRUNCATE, sayaçlar sıfırlanır; durum makineleri ve ödeme defteri kuralları değişmez.

## 4. Doğrulama kapısı ve önizleme (karar 413)
İmzalar (8 Aralık 2026, karar 413 ile değişti: `p_tenant_id` eklendi, `katalog_yukle`'ye `p_kaynak` eklendi; önceki imzalarda kiracı hiç yoktu):
- `katalog_satir_dogrula(tablo text, satir jsonb)` tek doğruluk kaynağı: zorunlu alan, desen, FK, yaprak kategori, teknik anahtar/tip, kademe, slug tekilliği; yayında ise EN ad/slug, görsel, satıştaysa fiyat (uygulama etiketi şartı 15 Aralık 2026'da KTL-148 ile KALDIRILDI: prototipte yok, etiketsiz seri ürün ağacında görünür, yalnız uygulama sayfasında listelenmez; migration 20261215120100). Kiracı satırın kendi `tenant_id` alanından okunur (NOT NULL olduğu için her satırda vardır).
- Her katalog tablosunda BEFORE INSERT/UPDATE tetiği bu fonksiyonu çağırır (service_role da atlayamaz); basit kurallar ayrıca CHECK. (8 Aralık 2026, karar 413 ile değişti: tetik fonksiyonu çağırdığı için M1'de değil M2'de kurulur, bkz. §6.)
- `katalog_onizle(p_tenant_id uuid, p_tablo text, p_satirlar jsonb)`: yazmaz; satır başına ekle/güncelle/değişmez + hatalar + fark, parti içi ve DB çakışması. `p_tenant_id` `tenants` tablosunda yoksa reddeder.
- `katalog_yukle(p_tenant_id uuid, p_tablo text, p_satirlar jsonb, p_kaynak text, p_kuru_kosu boolean DEFAULT true)`: SECURITY DEFINER; tek hata → hiçbir satır yazılmaz; upsert (`p_tenant_id`, sku|kod). `p_tenant_id` `tenants` tablosunda yoksa reddeder. Panel formu, panel CSV, katalog betiği ve UnoPIM paketi aynı RPC'den yazar. (8 Aralık 2026, karar 413 ile değişti: önceki metin "UnoPIM yok" diyordu; `unopim_paketi` artık geçerli çağıran kaynaktır.)

### 4.1 Çağıran ayrımı (M2)
(8 Aralık 2026, karar 413 ile eklendi.)
- `katalog_yukle` girişte `p_kaynak` alır; değer kapalı liste: `'panel'` | `'katalog_betigi'` | `'unopim_paketi'`. Başka değer reddedilir.
- RPC `set_config('katalog.cagiran', p_kaynak, true)` ile değeri işlem-yerel yazar (üçüncü parametre `true`: işlem bitince kaybolur).
- Mevcut denetim tetiği `public.denetim_izi_yaz` (`supabase/migrations/20260909071451_denetim_izi_dml_tetikleri.sql`) bugün `auth.uid()` yazıyor; service_role bağlamında `actor` NULL kalıyor. M2'de tetik `current_setting('katalog.cagiran', true)` değerini `admin_audit_log`'a eklenecek yeni bir kolona (`cagiran_kaynak`) yazar; `auth.uid()` varsa `actor` ayrıca dolar. Tetiğin fail-closed davranışı korunur: denetim satırı yazılamazsa işlem geri alınır.
- Bu desen depoda üretimde yeni; gölge DB'de üç kolla sınanır: (1) panel çağrısı, (2) servis çağrısı, (3) etiketsiz ya da doğrudan yazmanın reddi.
- M2 eski site çalışırken canlı bir fonksiyonu (`denetim_izi_yaz`) ve bir tabloyu (`admin_audit_log`) değiştirir; diğer tabloların denetim satırlarında `cagiran_kaynak` NULL kalır. Geri alma bu yüzden yalnız DROP değildir (bkz. §6).
- **Açık nokta (yetki):** `p_tenant_id` çağıranın kiracısıyla nasıl eşleşecek (panel çağrısında `jwt_tenant_id()` eşitliği ve `is_admin_user()`, servis çağrısında service_role) ve bu denetim RPC içinde nerede yapılacak, kararda yazılı değil. Eski yazma politikası bu denetimi taşıyordu; politika kalktığı için M2 planında açıkça yazılmalı, aksi hâlde SECURITY DEFINER bir RPC başka kiracıya yazdırabilir (kural 12).
- **Açık nokta (ret yeri):** etiketsiz ya da doğrudan yazmanın hangi tetikte (doğrulama mı, denetim mi) reddedileceği kararda yazılı değil; M2 planında seçilir.
- Gölgede `auth.uid()` NULL döner (create-migration becerisi, 25 Eylül 2026 ölçümü); panel kolunda `actor`'ın dolduğunu göstermek için oturum claim'inin ayarlanması gerekebilir, bu henüz ölçülmedi.

### 4.2 Kolon sahiplik testi (INV-PIM-KOLON-1 önerisi)
(8 Aralık 2026, karar 413 ile eklendi; öneridir, test henüz yok.)
- Test, KATALOG departmanının yazacağı `docs/standards/pim-hatti-standard.md` cetveline bağlanır; cetvel henüz yok ve yazımı bu önerinin ön koşuludur (kural 1: cetvel yoksa yazımı işin kapsamındadır).
- Denetlenen dört şey: (1) her `katalog_*` kolonunun cetvelde tam bir satırı vardır; (2) UnoPIM sahipli kolonlar `katalog_yukle` alan listesindedir; (3) site ya da sistem sahipli kolonlar o listede yoktur; (4) `tenant_id` her tabloda NOT NULL'dır.

## 5. Veri yükleme sırası
1. Sözlükler (özellik, marka, kategori + karar 410 ara kademesi).
2. Seri ve modeller: katalog-2026-10-04.json (bugün 441 model, 40 aile) kuru koşu → rapor Recep'e → yazım. 1.000+ model Design İçerik paketinden, aynı şemada gelmeli.
3. Ses/eğri, uygulama alanları, SSS, yazılar, yasal metinler, vitrin_ayari.
4. Eskiden yalnız: görsel yolları (sku eşlemesi, dosya taşınmaz), model kodu, stok (Soru 2), maliyet ve fiyat yapılandırması, price_lists. Fiyatlar kopyalanmaz, motor yeniden üretir; eski/yeni fark sıfır olmalı. Eski adresler adres_yonlendirme'ye (eskiSlug, product_families.slug, products.slug + /urun/<slug>-p-<sku>, categories slug'ları, url_takma_adlari zinciri düzleştirilmiş) → tek 308.
5. Webhook tetikleri toplu yüklemeden SONRA kurulur.

## 6. Geçiş sırası (her migration = prod, her biri Recep onayıyla; kural 13, kod önce)
(8 Aralık 2026, karar 413 ile değişti: M1 ve M2 içerikleri yeniden yazıldı. Önceki M1 satırı doğrulama tetiğini tablolarla birlikte kuruyordu; tetik M2'deki fonksiyonu çağırdığından sıra çelişiyordu, tetikler M2'ye alındı. M1 ve M2 ayrı PR'dır, her biri ayrı sahip onayıyla birleşir ve birleşince prod'a otomatik uygulanır. Vitrin RPC'leri ve `vitrin_fiyat` karar 413'te ayrılmadığı için önceki gibi M2'de bırakıldı; ayrı bir migration'a bölünmesi OPS kararıdır.)
| Adım | İçerik | Eski site | Geri alma |
|---|---|---|---|
| M1 (sahip onayı, kural 13) | Yeni tablolar, `tenant_id NOT NULL` (DEFAULT yok), kısıtlar (CHECK, FK), `updated_at` tetiği, yalnız okuma politikaları, `anon` ve `authenticated`'dan INSERT/UPDATE/DELETE REVOKE; veri yok, yazan fonksiyon yok | Çalışır | DROP |
| M2 (sahip onayı, kural 13; M1'den sonra) | `katalog_satir_dogrula`, `katalog_onizle`, `katalog_yukle` (`p_tenant_id`, `p_kaynak`); katalog tablolarına doğrulama tetiklerinin bağlanması; çağıran ayrımı: `denetim_izi_yaz` değişikliği + `admin_audit_log.cagiran_kaynak` kolonu (§4.1); vitrin RPC'leri + vitrin_fiyat | Çalışır | Yeni fonksiyonlar ve tetikler DROP; `denetim_izi_yaz` önceki gövdesine döner; `cagiran_kaynak` kolonu DROP |
| Yükleme | §5, kuru koşu + onay | Çalışır | TRUNCATE |
| M3 | Webhook tetikleri (handler önce deploy, INV-RENDER-2). **Sapma (ALT-313 P3, 16 Aralık 2026):** satır başı `handle_supabase_webhook` isteği yerine tazeleme kuyruğu + toplu `BATCH` isteği, aşağıdaki nota bakın | Çalışır | Geri alma dosyası (`scripts/db/geri-alma/20261216110000_katalog_tazeleme_kuyrugu.geri-al.sql`) |
| Önizleme | Yeni site yeni tablolardan; anon fiyat sızıntısı curl ile ölçülür | Çalışır | — |
| M4 yayın günü | Eski katalog salt okunur + satış kapalı → test verisi dökülüp TRUNCATE → 14 FK ve RPC'ler döner → yeni site deploy → iyzico duman testi | Kapanır | Ters migration + eski build; pencere kısa |
| M5 (haftalar sonra) | Eski katalog tabloları dökülüp DROP | — | Yalnız dökümden |

**M3 sapması (ALT-313 P3, 16 Aralık 2026; Recep onaylı 15 Aralık, OPS-752).** §0 ve M3 satırındaki "satır başı `handle_supabase_webhook` isteği" uygulanmadı: 1306 satırlık bir toplu yazım 1306 ayrı istek (ve bir istek fırtınası) demekti, ayrıca `handle_supabase_webhook` hedef adresi eski siteye sabittir. Yerine (`20261216110000_katalog_tazeleme_kuyrugu.sql`): 24 tabloda satır tetiği → `katalog_tazeleme_kuyrugu` (tekil `(tenant_id, tablo, kayit_id)`, surum sayacı; art arda yazımlar tek satırda birleşir); pg_cron işi (dakikada bir, karar 53) kuyruk geneli 60 sn sessiz kalınca (en çok 10 dk beklemeyle) bekleyen satırları ≤100 olay ve ≤200 KB'lık parçalara bölüp Vault'taki adres ve sırla imzalı `BATCH` isteği olarak yeni sitenin tazeleme ucuna gönderir; sonuç olay başınadır (silme gönderilen SURUMA bağlı). Kapsam: `esleme.ts` 28 tablo − `site_settings` − tüketicisiz 3 tablo (`katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok`) = 24; eşlik kapısı INV-YENI-SITE-TAZELEME-10 (`apps/site/lib/tazeleme/katalog-tetik.eslik.test.ts`), davranış kapısı INV-KATALOG-TAZELEME-PG-1. Bilinen sınırlar (migration başlığında adıyla): adres kümesi DB'den değil `adres.json` tohumundan gelir, kuyruk VAR OLAN sayfayı tazeler, JSON'da adresi olmayan yeni ürün yeni derleme ister (Recep kararı B(i)); uçuştaki satıra A→B→C ardışık yazım gelirse birleşik olay (eski=A, yeni=C) ara adres B'yi örtmez; tetik fail-closed'dır (kuyruk yazımı patlarsa katalog yazımı da geri alınır); TRUNCATE kapsanmaz.

## 7. Recep'e açık sorular (OPS-180 ADIM 2'de sorulacak)
1. Tablo adları Türkçe mi İngilizce mi? Önerim Türkçe.
2. products.stock_qty (373 model > 0) gerçek stok mu? Önerim sayımla doğrulanıp açılış hareketi.
3. purchase_orders / goods_receipts test mi? Testse temizlensin.
4. Yeni modelde teklif modu varsayılan açık mı (fiyat girilip kapatılmadıkça satış kapalı)? Önerim evet.
5. Hangi markaların yetkili distribütörüyüz? Liste gelene kadar hepsi false.
6. Sipariş/teklif numara sayaçları sıfırlansın mı? Önerim evet.
7. Dil alanları sabit _tr/_en kolon mu, jsonb mi? Önerim sabit kolon (üçüncü dil planı yoksa).
8. 1.000+ model hangi dosyada, hangi biçimde gelecek? Önerim katalog-2026-10-04 şeması; Lineo alt seri kolonu da birlikte.
