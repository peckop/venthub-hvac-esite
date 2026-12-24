# Yeni site (vitrin + panel/ERP) ortak temel planı

Kart: ALT-260 (ALTYAPI) · Emir: OPS-180 (10 Aralık 2026) · Durum: **PLAN — kod yok, OPS onayı bekliyor**
**Revizyon 15 Aralık 2026 (ALT-316, Recep kararı OPS üzerinden; OPS-754):** önce vitrin, sonra panel/ERP. Dalgalar
vitrin (V1-V4) ve panel (P1-P4) hatlarına ayrıldı (§4), başlama şartları yeniden yazıldı (§8), ALT-315'in içerik
paneli ekranları yerleşti. Eski "Dalga 1-4" numaraları emekli.
**Ek 16 Aralık 2026 (ALT-322, OPS-763):** §12 prototip → yeni site geçiş tablosu (30 vitrin ekranı ve kabuk; her
eksik satırın kartı ya da "KART YOK" işareti).
Yazan: ALTYAPI · Tarih: 2026-12-10 · Çürütme: §11 · **OPS onayı 10 Aralık; K20 aynı depo, K18 departmanlar yazar,
K2 Yol A. Dalga 0 kartı ALT-261.**

**Yöneten cetveller:** `docs/standards/erp-workspace-design-standard.md` (tek kabuk, paket ≠ rol, görünürlük sunucuda),
`docs/standards/rendering-cache-standard.md` (tazeleme yolu), `docs/standards/quote-standard.md` (teklif durum makinesi,
v2 ERP semantiği), `docs/standards/rls-yetki-karari-standard.md` (karar yardımcısı, bayat token),
`docs/standards/migration-safety-standard.md`, `docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md` (karar 413
şeması, devir), `docs/plans/gecis-gunu-kitabi-2026-12-14.md` (G günü şartları),
`docs/defter/yeni-site-gecis.md` (süreç defteri). **Yeni sitenin ortak temeli için cetvel yok**; bu plan geçici cetvel
işlevi görür, kalıcı cetvel `docs/standards/yeni-site-standard.md` Dalga 0'ın teslimidir (§2.13).

**Önceki çalışma (beş yer arandı):** Kanban OPS-180 (şart notları, 6 kabul ölçütü), ALT-259 (geçiş kitabı, PR 2855),
OPS-647/OPS-668 (sunucu, kod bitene kadar bekliyor); git: M1/M2 katalog tabloları (PR 2807/2816); docs/plans:
`yeni-site-gecis-tek-resim-2026-11-01.md` (10 sözleşme, 99 şart), `yeni-site-katalog-sema-taslak-2026-11-01.md`,
`rec357-faz2-pim-kalici-hat.md`; KTL-129 planı (413 tabloları + tek giriş RPC'si); sage: ALTYAPI dersleri (worktree
`node_modules`, migration = prod). Linear arşivinde bu konuda yeni kayıt yok (donuk).

## 0. Bu plan neyi karara bağlar, neyi bağlamaz

Bağlar: uygulamanın nerede ve hangi sürümle kurulacağı, iki kabuk, tasarım sistemi ve sözlüklerin koda geçiş yolu,
adres ve rota tablosu, servis katmanı, yetki, şema taslağı (migration **yazılmadı**), sayfaların departman ve dalgalara
bölüşümü, her dalganın kapısı, taşımayı bekleten kararlar ve OPS-180 şartlarının dalga karşılığı.

Bağlamaz: ürün ve fiyat kararları (Recep), sunucu siparişi (OPS-668), G günü tarihi (geçiş kitabı §1 şartları).

Süre sayıları **tahmindir, ölçülmedi**; Dalga 0'ın ilk günü sonunda yeniden yazılır.

## 1. Ölçülen girdiler (10 Aralık 2026)

| Ölçüm | Sonuç | Kaynak |
|---|---|---|
| Çalışan ekran | 77: Satış 14, Cari 15, Stok 7, Servis 12, Vitrin 29 | VRP-16 dökümü §1 |
| Tasarım sistemi | `bundle.js` 2,43 MB, **derlenmiş** (4378 `createElement`, 0 JSX); manifestte 155 bileşen; manifestteki kaynak yolları (`components/button/Button.jsx` …) **diskte yok** | prototip `panel/ds/designsystem_4f7164/` |
| DS kopyaları | vitrin ↔ panel 34 dosyanın 33'ü aynı; fark yalnız `bundle.js` (3,6 KB). "Vitrin DS kopyası eski" iddiası doğrulanmadı | sha256 |
| Token | DS `tokens.css` 113 değişken (HSL 35, HEX 8); panel `tokens/*.css` 20 dosya, 299 ad; mevcut `src/index.css` ile ad örtüşmesi 31/113 | metin sayımı |
| Sözlük | panel TR 9958 / EN 9960 yaprak; vitrin TR 9685 / EN 9686; TR→EN eksik 0; ortak 9625, aynı anahtarda farklı değer TR 11 / EN 24; vitrine özgü 60, panele özgü 333 | JSON ayrıştırma |
| Rol ve yetki | prototip `moduller.js`: 7 rol (canlıdaki `user_profiles_role_check` ile **aynı** küme), yetki modül×eylem `{g,e,d,s}`; firma özel rolü localStorage `vh-roller` | `moduller.js`, canlı CHECK |
| Belge çekirdeği | `belge.js` 955 satır; durum makinesi veri tablosu (`DURUM`, satır 27-69), 8 tür, 31 eylem bloğu; eylem alanları id, hedef, yetki, ana, neden, tehlike, onayYolu | panel kopyası |
| Adres | `vitrin/assets/veri/adres.json`: kategori 33, aile 104, model 1165, uygulama 15, marka 7, rehber 5, sabit 22, yönlendirme 2396, çakışma 0; kural `/tr/urunler/<slug>` ↔ `/en/products/<slug>`. `katalog.js:189` yorumu eski şemayı (`/tr/kategori`, `/tr/urun`) anlatıyor: **bayat yorum**, 2 Kasım kararıyla adres.json geçerli | adres.json, katalog.js |
| Canlı şema | public 88 tablo, 69'unda `tenant_id` (ilk ölçüm 71 dedi, ikinci ölçüm 69; `payment_transactions`, `site_settings`, `user_projects`, `project_items`, `contact_messages` tenant'sız); önerilen 35 ERP tablosunun hiçbiri ad olarak yok; M1/M2 ile 17 `katalog_*` tablo + 10 RPC canlıda, hepsi `tenant_id`'li | information_schema, pg_proc |
| Canlı rol dağılımı | `user_profiles` 3 satır (super_admin 2, user 1) | SELECT count |
| Migration | 278 dosya, son damga 20261208120000 | depo |
| Paketler (kök) | next 15.5.29, react ~19.2.9, **zod ^4.6.6**, eslint-plugin-react-hooks ^7.1.1, @sentry/nextjs ^11.12.0, vitest ^4.1.12 | `package.json` |
| Next güncel | 16.5.1 (npm); React 19.3.1 | `npm view` |

Ek ölçümler (çürütme turu): DS `tokens.json` diskte (17 KB, 110 token); `venthub_quotes` 1 satır, 9 durum,
`trg_quote_items_durum_kilidi` var; `inventory_movements.product_id` NOT NULL ve `products`'a RESTRICT FK, `depo_id`
yok; `products` 442 satır, `katalog_model` 0 satır; M1'de `katalog_model_stok` var; prototip `DURUM`'unda 77 eylemin
34'ü `hedef:null`, üç geri kenar ve bir kendine kenar var; Edge'de `zod` içe aktaran 1 dosya var.

Ölçülmeyen: prototip vitrin kopyasının sepet deposu (prototipte anahtar yok; sepet canlıda `venthub-cart` + sunucu sepeti),
`user_projects` / `site_settings` / `order_attachments` kolon anlamları; yerel prototip kopyası s-77..79 farklarını
içermiyor (VRP-16 özeti satır 3).

## 2. Ortak temel (Dalga 0 — ALTYAPI tek elden)

### 2.1 Nerede: bu depo, ayrı uygulama klasörü (ALT-259 önerisinden sapma)

**Öneri: aynı depoda pnpm çalışma alanı, `apps/site/` (kendi `package.json`, `tsconfig`, ESLint, Vitest, Dockerfile).**
ALT-259 §8 ayrı depo önermişti. **YÖNTEM sapması: ayrı depo yerine aynı depo, çünkü** üç ölçülmüş şey ayrı depoyu
pahalı yapıyor:

1. **Veritabanı tek.** Migration'lar `supabase/migrations/`'ta ve `supabase-migrate.yml` birleşmede prod'a uygular
   (kural 13). İki depo aynı veritabanına migration yazarsa sıra ve damga çakışması kapısız kalır.
2. **Filo altyapısı bu depoda:** kancalar, skill'ler, Kanban betikleri, `CLAUDE.md` kuralları, conformance kapıları.
   Ayrı depo bunların kopyasını ister ya da onlarsız başlar.
3. **Edge sözleşmeleri** (`src/lib/sozlesme/edgeSozlesmeleri.ts`, #2178) ve şema tipleri (`database.types.ts`) tek
   kaynaktan paylaşılır; ayrı depoda kopya olur ve sessizce ayrışır.

ALT-259'un ayrı depo gerekçesi (eski CI kapıları ve 15.5 kilidi yeni siteyi bağlamasın) çalışma alanıyla da karşılanır,
**ama bedeli çürütmede ölçüldü ve küçük değil**: kök kapıların hiçbiri `apps/`'i tanımıyor ve canlı sitenin derlemesi
yeni uygulamayı yutar. Next 15.5 ile 16'nın aynı kilitte durması sorun değil (npm kaydı: `next@16.5.1` peer `react ^19`,
`@sentry/nextjs@11.12.0` peer `next ^16`, `sharp` override uyumlu).

**Dalga 0'ın ilk PR'ı (yeni uygulamadan ÖNCE, canlı derlemeyi koruyan ayırma):**

| Yer | Bugün | Değişiklik |
|---|---|---|
| `tsconfig.json:31-46` | `include: **/*.ts(x)`, `apps` dışlanmıyor | `exclude`'a `"apps"` (kanca istisnası yalnız bu biçimi geçirir, PR 2865 / OPS-682) |
| `Dockerfile:23-26, 42` | `COPY . .` + `next build` | `.dockerignore`'a `apps/`; canlı imaj Next 16'yı kurmaz |
| `eslint.config.cjs:124` | ignore listesinde `apps/**` yok | eklenir; `apps/site` kendi ESLint'ini taşır |
| `vitest.config.ts:78` | `include` yok, `@` → `src` | `include` **eklenmez** (eklense `supabase/functions` 16, `tests/e2e` 13, `e2e/` 1 test sessizce düşer, INV-TEST-KOSU-1); yalnız `exclude`'a `apps/**`; `apps/site` kendi Vitest'i |
| `test-kosu-kapsami.test.ts:96` | dışlama `VITEST_DISI` tablosunda istenir | `apps/**` satırı gerekçesiyle |
| `test-sec.cjs:131` | `KOD_YUZEYLERI`'nde `apps/` yok | eklenir; `test:ilgili` yeni uygulamayı seçer |
| `ci.yml:295` | zorunlu `ci` kök `tsc` | kök iş aynen; yeni uygulama için **her PR'da koşan tek iş**, içeride değişen dosyaya bakar (`paths:` filtresi YOK: zorunlu yapılınca ilgisiz PR'ı kilitler, zorunlu olmayınca kanıt değildir) |
| `pnpm-workspace.yaml` | **zaten var** (22 override) | `packages: ['.', 'apps/*']` eklenir; kök `package.json`'daki `pnpm` alanı kasıtlı boş kalır (INV-DEP-KARAR-1) |
| `.github/dependabot.yml` | yalnız `/` | `/apps/site` dizini |
| `yayin-imaji.yml` (PR süzgeci) | `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `apps/**` süzgeçte yok | üçü eklenir: kilide `apps/site` girdiren PR canlı imajı PR'da derler (`--frozen-lockfile` + `.dockerignore`'lanmış `apps/` ilk kez master'da sınanmasın) |
| Şema tipi | `tip-drift.mjs:52` ve `supabase:gen` yalnız `src/types/database.types.ts` | tek dosya kalır; `apps/site` tsconfig yol takma adıyla (`@db/*` → `../../src/types/*`) okur, kopya yok |

Ayırma PR'ı `.github/workflows` ve `Dockerfile`'a dokunduğu için kanca/ayar etkili PR sayılır: değişikliği yazmamış
denetçi alt ajan tam farkı okur, birleştirmeyi ALTYAPI yapar (filo kuralı), hüküm PR'a yazılır.
Sabotaj kanıtı: `apps/site`'a bilerek tip hatası konur; kök `ci` yeşil, yeni iş kırmızı kalmalı. Tersi de: kök `src`'ye
tip hatası, yeni iş yeşil, kök kırmızı. İkisi PR'a yazılmadan ayırma bitti sayılmaz.

**İki uygulama, bir alan adı (G'den yeni panel tamamlanana kadar):** eski admin ekranları (§4 E6) eski uygulamada
kalırsa ters vekil (Coolify Traefik) yol bazlı böler: `/admin/**` ve eski admin API'leri eski uygulamaya, kalan her şey
yeni uygulamaya. Supabase oturum çerezi aynı alan adında paylaşılır. **Bilinen bedeller (çürütme N3):** iki Next
uygulaması aynı alanda `/_next/static` ve `/_next/image` yollarında çakışır; Next multi-zones gereği varsayılan
olmayan uygulamaya (eski admin) `assetPrefix` verilir, yani **eski uygulama yeniden derlenir ve canlı imaj değişir**.
`src/app/auth/{callback,signout}` ve `sb-claims-cache` çerezi (`middleware.ts:261-278`) yeni uygulamada karşılık
ister. Geçiş kitabı (satır 24) tek imaj varsayıyor; K16 seçilirse kitap iki imaja göre güncellenir. Bu topoloji
ölçülmedi; Dalga 0'da önizleme alt alanında denenir ve sonucu K16 Recep'e sunulmadan önce yazılır.

G günü ve sonrası: eski vitrin `src/` altından silinir (karar 413 mekanik temizlik), korunan arka uç kalır. `apps/site`
kalıcı yerdir; köke taşıma ayrı karardır ve gerekmez.

### 2.2 Sürümler

| Paket | Sürüm | Not |
|---|---|---|
| next | 16.5.x | `middleware.ts` → `proxy.ts` (16 adlandırması; `proxy` Node çalışma zamanında, Edge yok); `revalidateTag` iki argüman (§2.11) |
| react / react-dom | 19.2.x (kökle aynı) | 19.3 Dalga 0'da ayrıca denenmez |
| typescript | 5.7 strict | `any` yasak |
| zod | 4.x | kökte zaten 4.6.6: OPS-180 şart 2'nin paket yarısı karşılanmış; Edge'de `zod` içe aktaran 1 dosya, §7 |
| eslint-plugin-react-hooks | 7.x, derleyici kuralları **error** | ALT-110; tek sürüm |
| @sentry/nextjs | 11.x | ALT-46 değerlendirmesi Dalga 0'da |
| tailwind | Dalga 0'da ölçülür: 3.4 (kökle aynı) ya da 4 | tokens CSS değişkeni olduğu için ikisi de çalışır; karar tek satırla yazılır |
| vitest + testing-library + axe | kökle aynı sürümler | a11y kapısı |

`cacheComponents` **kapalı** başlar: rendering-cache cetveli bugün PPR'sız ISR + etiketle tazeleme üzerine yazılı;
açmak cetvel değişikliğidir ve ayrı karta gider.

### 2.3 Klasör yapısı

```
apps/site/
  app/[lang]/(vitrin)/...      # SiteShell altındaki vitrin rotaları
  app/[lang]/(panel)/panel/... # Panel kabuğu altındaki ERP rotaları (noindex, oturum zorunlu)
  app/api/webhook/supabase/route.ts  # mevcut imzalı tazeleme ucu, AYNI YOLLA taşınır (§2.11)
  proxy.ts                     # dil öneki, eski adres 308'leri (DB sorgusu YOK, kural 12; Node çalışma zamanı)
  components/ds/               # tasarım sistemi bileşenleri (§2.5)
  components/kabuk/            # SiteShell, PanelShell
  lib/services/                # DI'lı servisler (ilk parametre supabase)
  lib/alan/                    # belge, cari, stok kuralları (saf TS, DB'siz test)
  lib/rota/                    # rota tablosu, adres üretimi
  lib/yetki/                   # rol, paket, modül görünürlüğü (sunucu)
  lib/odeme/                   # buildPaymentRequest ve ödeme istemci kolu
  i18n/sozluk/{tr,en}.json     # birleşik sözlük
  styles/tokens/*.css          # DS + panel token'ları
```

### 2.4 İki kabuk

- **SiteShell** (vitrin): `app/[lang]/(vitrin)/layout.tsx`. Üst menü, alt bar, sepet çekmecesi, çerez bandı (axe 0),
  dil seçici. RSC; etkileşimli uçlar ayrı istemci bileşeni. `useSearchParams` kullanan her uç kendi `<Suspense>`'ıyla
  sarılır, sayfa kökü sarılmaz (kural 5).
- **Panel kabuğu** (ERP, üst menülü): `app/[lang]/(panel)/panel/layout.tsx`. ERP cetveli kural 2.1-2.3: krom tek
  yerde (menü, kırıntı, komut paleti, bildirim, tema). Görünür modül listesi **sunucuda** hesaplanır (kural 4.3);
  istemciye tam liste gitmez. Paket (kiracıda modül var mı) ve rol (kullanıcı ne yapar) ayrı (kural 4.1).
- İki kabuk aynı token ve DS bileşenlerini kullanır; birbirinin içine girmez.

### 2.5 Tasarım sistemi: kaynak yok, derlenmiş paket var (EN BÜYÜK RİSK)

Prototipte 155 bileşenin JSX kaynağı yok; yalnız derlenmiş `bundle.js` var. Manifest kaynak yollarını ve özetlerini
(151 `sourceHashes`) taşıyor, yani kaynaklar Design tarafında bir yerde üretilmiş.

**Sonuç (K2, 10 Aralık): Yol A.** Vitrin-ERP 138 `.jsx` kaynağı verdi, 137'si pakete birebir eşleşti (ayrıntı K2).
**Yol A: kaynak diskte, yol bu (10 Aralık, OPS-679/OPS-680, VRP-21):** çalışma makinesinin Belgeler klasöründe `venthub-ds-kaynak-2026-12-10/` (depo dışı; tam yol OPS kaydında,
zip sha256 `0f6d10ca534bf750…`, açılmışı `acik/`). Ölçüldü: 409 dosya; 155 bileşen 138 `.jsx`'te (hepsi
`acik/tasarim-sistemi/components/`), 122 `d.ts`, 20 token CSS, `tokens.json`, `_ds_manifest.json`; kaynak = paket 138/138
(`components/data/DataTable.jsx` içinde `sagSutun` düzeltmesi var). Denetim aracı `acik/araclar/kaynak-paket-denetimi.js`.
⚠ DataTable düzeltmesi yalnız arşivde; canlı tasarım sistemine yayın izni reddedildiği için canlıda eski hâli duruyor.
Sayfa dalgaları (§4, V1'den başlayarak) kaynağı **arşivden** alır, canlı DS'den değil.
**Yol A: kaynakları Vitrin-ERP sohbetinden almak.** OPS köprüsüyle (ERP/vitrin ekran işi o sohbete gider)
`components/**/*.jsx` dışa aktarımı istenir (`tokens.json` zaten diskte); özetler manifestteki `sourceHashes` ile eşleşmeli.
Design projesi 14 Aralık'ta kapanıyor (OPS-228): **bu istek Dalga 0'dan önce, 14 Aralık'tan önce yapılmalı.**
Kaynak gelirse dönüşüm mekaniktir: JSX → TSX, prop tipleri, token sınıfları, `'use client'` yalnız etkileşimli
bileşenlerde. maestro dalgasına uygun (155 dosya, aynı kalıp).

**Yol B (yedek): derlenmiş paketten geri kurmak.** 4378 `createElement` çağrısı okunup TSX olarak yeniden yazılır.
Çalışır ama yargı ister ve yavaştır; tahmin Yol A'nın kabaca üç katı. Görsel karşılaştırma kapısı (§5) zorunlu olur.

İki yolda da sıra: önce `shell` (21), `button` (5), `form` (15), `surface` (11), `navigation` (9), `data` (18) grupları
(sayfaların hepsi bunlara dayanıyor), sonra `erp` (24), `listing` (17), `product` (8), `home` (8), `cover`, `content`,
`photo`, `family`, `hierarchy`.

### 2.6 Token'lar

DS `tokens.css` (113) + panel `tokens/*.css` (299 ad) `apps/site/styles/tokens/` altına **olduğu gibi** alınır;
HEX ile yazılmış 8 renk HSL'e çevrilir (kural 8). Tailwind teması bu değişkenlere bağlanır; keyfi değer yasağı ESLint
kuralıyla korunur. Mevcut `src/design-system/tokens.js` yeni siteye taşınmaz (ölçek sabitleri, DS ile ad örtüşmesi 0).

### 2.7 i18n: sözlük birleşimi

Kaynak sırası: panel sözlükleri esas (9958 TR), vitrine özgü 60 anahtar eklenir. Aynı anahtarda farklı değer
(TR 11, EN 24) **kör birleştirilmez**: liste çıkarılır, her biri için vitrin metni mi panel metni mi kararı Ürün
(vitrin) ve Admin (panel) departmanına gider; karar gelene kadar o anahtarlar kırmızı test olarak bekler.
Sonuç tek `tr.json` + `en.json`. Kapı: anahtar kümeleri eşit (parite), boş değer yok, kullanılmayan anahtar sayımı.
TR=EN aynı metinli 131-133 anahtar çeviri kalitesi için ayrı listedir, kapı değildir. URL'ler rota tablosundan
gelir; elle `/tr/` yazmak yasak (kural 7).

### 2.8 Adres ve rota tablosu

`adres.json` (vitrin kopyası) **tohumdur**; canlı kaynak veritabanıdır (OPS kararı 10 Aralık). Dalga 0'da:

1. `lib/rota/`: adres kuralı (`/tr/urunler/<slug>`, `/en/products/<slug>`, `/tr/uygulama-alanlari/<slug>`,
   `/en/applications/<slug>`, `/tr/bilgi-merkezi/<slug>` ↔ `/en/knowledge-hub/<slug>`, öneksiz sabitler) tek modülde; sayfa ve bağlantı üretimi buradan.
2. Rota çözümü veritabanından (`katalog_*` slug kolonları); `adres.json` yalnız tohum yüklemesi ve eşlik testi için.
3. Eşlik testi: tohumdaki her adres rota modülünde aynı hedefe çözülür (1165 model, 104 aile, 33 kategori, 15 uygulama).
4. Çakışma kapısı: iki kayıt aynı adresi üretirse kırmızı (bugün 0). **Bekleten karar:** döküm §4'teki "farklı önekte
   aynı son parçalı adresler" maddesi bu kapının kuralını belirler (§6).
5. Eski → yeni 308: `adres.json` içindeki 2396 yönlendirme + URN-157 tablosu; `proxy.ts` statik haritadan okur,
   DB sorgusu yok. Kapı: eski adres → yeni 200 tek sıçrama (en çok 2, SEO-119 YONLENDIRME-ZINCIRI). ALT-177 bu işi taşır.

### 2.9 Servis katmanı ve alan kuralları

- `lib/services/*`: her fonksiyon ilk parametre `supabase: SupabaseClient<Database>` (kural 2); RSC'de tekrar eden
  okumalar `React.cache()` ile (kural 6). İstemci fabrikası mevcut `src/lib/supabase/` deseninin kopyası.
- `lib/alan/belge.ts`: prototip `DURUM` veri tablosu TS'e alınır (tür → durum → izinli eylemler). SQL tetiği bundan
  **üretilmez** (çürütme E7): üretilen SQL değişmez migration'a donar ve her tablo değişikliği ayrı Recep onaylı PR olur.
  Depodaki yöntem korunur: SQL elle yazılır, **ayna testi** TS tablosu ile DB'deki geçiş listesini karşılaştırır
  (emsal `quote-machine-ssot.test.ts`, `quotes_v1.sql:108-125`).
- Prototipteki 77 eylemin 34'ü durum değiştirmez (`hedef:null`: yazdır, gönder, kopyala gibi); bunlar durum makinesi
  değil ayrı eylem sözleşmesi olarak yazılır. Üç geri kenar (`onay_bekliyor→taslak` iki türde, `faturalandi→sevk_edildi`)
  ve bir kendine kenar kural 11'in "yalnız ileri" tanımıyla çelişir: her biri ya iptal/iade belgesiyle (yeni kayıt,
  ileri durum) karşılanır ya da sahip kararıyla istisna yazılır (K17).
- `lib/alan/cari.ts`, `stok.ts` (stok miktarı = hareket toplamı − rezervasyon), `kur.ts`, `numara.ts`
  (tür + yıl sayaç; sayaç DB'de).
- Prototip davranışı birim testle sabitlenir: prototipteki fonksiyonlar (ör. `gecikti()`, teklif gönder/kabul
  koruyucuları `belge.js:578`, `siparise` `:594`) aynı girdilerle aynı sonucu vermeli.

### 2.10 Yetki

- Kimlik: Supabase Auth; rol `app_metadata.user_role` (custom access token hook, `user_profiles.role` kaynağı).
  `raw_user_meta_data` ile yetki kararı yasak (kural 12). Prototip 7 rol = canlı 7 rol: eşleme birebir.
- Hook bugün JWT'ye yalnız `user_profiles.role` ve `tenant_id` yazıyor; profili olmayan kullanıcıya varsayılan kiracı
  UUID'si basıyor (`20260602080000_security_hardening_fixes.sql:56-57`). Modül×eylem izni JWT'ye **girmez** (token'daki
  rol bayat kalır, `rls-yetki-karari-standard.md` §9).
- Modül×eylem izni (`{g,e,d,s}`) **tek kaynak DB'de**: prototipin istediği adlarla `tenant_roles` + `role_permissions`
  (`moduller.js:42`). Sistem rollerinin varsayılan satırları tohumla gelir; firma özel rolü (prototipte `vh-roller`)
  aynı tabloda. RLS ve RPC izni SECURITY DEFINER karar yardımcısından okur (yardımcı kendi tablosunu RLS'siz okur,
  54001 özyinelemesi yok, cetvel §1.1). Arayüz aynı yardımcının sonucunu sunucuda alır; TS'te ikinci matris yok.
  Böylece **UI izni ⊆ DB izni** (ERP kural 4.4) yapı gereği sağlanır; kapı testi her panel eylemini yardımcıya sorar.
- Panel rotaları `(panel)` grubunda sunucuda oturum + rol kontrolü; `user` rolü panelsiz (prototipte `PANELSIZ`).
- Paket: kiracı başına açık modül listesi (`tenant_modules`, §3); paket dışı modülün rotası 404 (ERP kural 4.2).
- Tenant: vitrin render yolunda `headers()` okunmaz (okumak statik sayfayı sessizce dinamik yapar,
  `rendering-cache-standard.md:35-44`); vitrin sabit `DEFAULT_TENANT_ID` ile render edilir (Faz 2 park). Panel
  dinamiktir; tenant JWT'deki `tenant_id`'den gelir. `proxy.ts` DB sorgusu yapmaz. Kural 12'deki "Edge Config"
  Vercel'e özgü, Coolify'da yok: Faz 2 açılırsa tenant çözümü ayrı karar.

### 2.11 Önbellek ve tazeleme

- Vitrin sayfaları statik + etiketle tazeleme; etiket anahtarında `lang` ve `tenantId` (kural 12).
- **Uç yeniden yazılmaz, taşınır.** DB tetiği bugün imzalı (`webhook_secret_to_vault`) ve mevcut
  `src/app/api/webhook/supabase/route.ts` (936 satır) imzayı `<zaman damgası>.<gövde>` olarak doğruluyor
  (`route.ts:338-341`); ALT-76 şartı uçta zaten karşılanıyor. Geçiş kitabı satır 79 hedefin `/api/webhook/supabase`
  olarak değişmediğini yazar: yeni sitede bu yol aynı adla bulunmazsa tetik 404 alır ve vitrin sessizce bayatlar.
  Yeni uygulamaya **aynı yol** ve imza doğrulaması taşınır; değişen yalnız etiket → sayfa eşlemesi (yeni rota tablosu).
  Mevcut `route.tags.test` (U12-a..s) yeni eşlemeyle yeniden yazılır.
- **`revalidateTag` profili:** Next 16'da `revalidateTag(t, 'max')` bayat içeriği sunarak arkada tazeler. Fiyat, satış
  kipi ve yayın durumu değişiminde ilk ziyaretçi eski HTML'i görmemeli (karar 412): bu etiketlerde `{ expire: 0 }`,
  içerik etiketlerinde `'max'`. Etiket yalnız onu tüketen önbellekli okuma varsa iş görür (`rendering-cache-standard.md:141`):
  her etiket için tüketen okuma eşlik testinde aranır.
- Rendering-cache cetvelinin "statik sayfada görünen her tablonun tetiği ve handler dalı olmalı" kuralı yeni sitenin
  tablolarıyla (`katalog_*`) yeniden tablolanır; eşlik testi: sayfa → okuduğu tablo → tetik → etiket → sayfa.
  Katalog tablolarının tetikleri katalog şema taslağı §6'daki webhook tetiği migration'ındadır (§3).

### 2.12 CI, dağıtım

- `.github/workflows/yeni-site.yml`: her PR'da koşar, içeride `apps/site/**`, `src/types/database.types.ts` ve
  paylaşılan sözleşme dosyaları değişmediyse hızlı çıkar (§2.1); tip,
  lint, birim + a11y test, i18n parite, rota eşlik, sözleşme testleri, imaj (GHCR). `permissions:` bloğunda
  `contents: read` (CLAUDE.md notu); self-hosted runner yok.
- Önizleme: Coolify'da ayrı uygulama, geçici alt alan, `noindex` + `X-Robots-Tag`. Mevcut canlı site etkilenmez.
- Bellek: `pnpm install` ağır komuttur; durum satırında BELLEK uyarısı varken başlatılmaz (filo kuralı).
  Bugün uyarı var (%87-89). Dalga 0'ın ilk adımı uyarı kalkınca ya da OPS onayıyla koşar.

### 2.13 Dalga 0 teslimi ve süresi

Teslim: çalışan ve önizlemeye dağıtılan boş uygulama (iki kabuk, oturum ve rol kapısı, dil öneki, rota modülü,
birleşik sözlük, token'lar, tazeleme ucu, CI), `docs/standards/yeni-site-standard.md` (bu planın kalıcı cetveli,
docs/README haritasına satırıyla), V1 kartları (§4). **Tahmin** (ölçülmedi) **6 iş günü**: ALT-259 §8'in boş iskelet
tahmini 4 gündü; üstüne kök ayırma PR'ı (§2.1, en az on yer), rota modülü, sözlük birleşimi ve tazeleme ucunun
taşınması geliyor.

## 3. Şema taslağı (migration yazılmadı; her biri ayrı PR, Recep onayıyla birleşir — kural 13)

Kurallar (bütün yeni tablolarda): `tenant_id uuid not null` (DEFAULT yok, karar 413), RLS açık + **kolon grant'leri**,
yeni fonksiyonda açık `revoke … from public, anon`, yalnız SECURITY DEFINER'ın yazdığı tablolarda restrictive
yasak politikası (ALT-173), durum kolonu monoton tetikli (SQL elle, TS ile ayna testi, §2.9), olay tabloları
yalnız ekleme, para `numeric(18,4)` + para birimi kolonu, CHECK kısıtları `NOT VALID` kalıbıyla (INV-MIGRATION-3),
damga 14 hane. Her migration'dan sonra tip dosyası **aynı saatte** (`migration-safety-standard.md:123`, INV-TIP-DRIFT-1)
ve şema tabanı aynı gün (INV-TABAN-TAZE-1). **`tenant_id`'siz canlı tablo yeniden kullanılmaz** (kural 12, OPS-180
şart 4): `payment_transactions`, `site_settings`, `user_projects`, `project_items` yalnız okunur ya da yeni tabloya
kaynak alanıyla bağlanır.

**Teklif ve sipariş iki tabloya bölünmez (çürütme E2).** `quote-standard.md` v2 zaten ERP semantiği taşıyor (satıcının
açtığı taslak, revizyon zinciri `venthub_quotes` içinde) ve prototip `belge.js:148` durumlarını bu cetvele eşliyor
(`gonderildi`↔`quoted`, `siparise_dondu`↔`converted` …); yalnız `onay_bekliyor` ve `kismi_siparis` ERP'ye özgü.
Öneri (K1): teklif ve sipariş **mevcut** `venthub_quotes` / `venthub_orders` tablolarında kalır ve genişletilir
(cari bağı, ERP alanları, iki yeni durum cetvel değişikliğiyle); `belge` yalnız irsaliye, fatura, alış, satınalma,
mal kabul ve servis için. Böylece tek durum makinesi ve tek kalem kilidi (`trg_quote_items_durum_kilidi`) kalır.

**Stok ve ürün anahtarı karar 413 taslağına uyar (çürütme E3).** Katalog şema taslağı §3: `inventory_movements`
eski `products`'a bağlı kalır (product_id NOT NULL, RESTRICT FK, `depo_id` yok), yeni stok modeli yeni katalog
tablolarına (`katalog_model`, `katalog_model_stok` M1'de var) bağlanır; sipariş ve teklif kalemleri devir
migration'ında `katalog_model`'e döner. Bu plan o kararı değiştirmez.

**Stokun tek kaynağı (ikinci çürütme E3):** M1'deki `katalog_model_stok.stok_adedi` (`check >= 0`, `depo_yeri` metin)
ile §2.9'daki "stok = hareket toplamı − rezervasyon" iki kaynak olamaz. Öneri: kaynak hareket tablosudur
(`stok_hareket`); `katalog_model_stok.stok_adedi` vitrin için türetilmiş özettir ve yalnız hareket tetiğiyle yazılır
(elle yazma REVOKE). Site siparişindeki stok düşme/geri alma (`process_order_stock_reduction` / `_restore`) ERP-2'de
`stok_hareket`'e hareket yazacak biçime alınır; sahibi Satış (sipariş akışı) ile ALTYAPI (migration). Bu kural ERP-2'den
önce `yeni-site-standard.md`'ye yazılır; panel dalgası P2 (§4) bu kapanmadan başlamaz (K19).

| Grup | Tablo | Canlıda karşılık (ölçüldü) | Öneri |
|---|---|---|---|
| Teklif, sipariş | (yeni tablo yok) | `venthub_quotes`, `venthub_orders` (+ items) | **Genişlet** (K1); cetvel `quote-standard.md` |
| Belge | `belge`, `belge_satir`, `belge_olay`, `belge_bag`, `belge_sayac` | `order_invoices` kısmi | Yeni; yalnız irsaliye, fatura, alış, satınalma, mal kabul, servis; `belge_bag` teklif/sipariş satırına kaynak bağı |
| Cari | `cari`, `cari_yetkili`, `cari_adres`, `cari_banka`, `cari_teminat`, `cari_dosya` | yok (`suppliers` kısmi, `user_addresses` kısmi) | Yeni; site müşterisi ↔ cari bağı `cari.kullanici_id` (boş olabilir) |
| Proje ve yer | `proje`, `yer` (ağaç) | `user_projects`, `project_items` (tenant'sız) | Yeni; müşteri projesi kaynak alanıyla bağlanır |
| Aktivite, fırsat | `aktivite`, `aktivite_bag`, `firsat` | yok | Yeni |
| Ön muhasebe | `tahsilat`, `odeme`, `kasa_banka_hesap`, `virman`, `banka_ekstre_satir`, `cek_senet`, `cek_senet_hareket`, `mutabakat`, `odeme_sozu`, `kur_degerleme`, `masraf_fisi`, `gelen_efatura` | `payment_transactions` (tenant'sız), `currency_rates` | Yeni; site ödemesi `tahsilat`a kaynak alanıyla bağlanır; kur `currency_rates`'ten okunur |
| Stok | `depo`, `stok_hareket`, `stok_rezervasyon`, `stok_sayim` | `inventory_movements` (eski `products`'a bağlı), `katalog_model_stok` (M1) | Yeni, `katalog_model`'e bağlı; `inventory_movements` devirde emekli (taslak §3) |
| Teklif ürünü (katalog dışı kalem) | (yeni tablo yok) | `venthub_quote_items`, `products` (`status='draft'`) | **Genişlet** (K1; cetvel `quote-standard.md` §3.2): katalog dışı kalem serbest metin ya da ayrı tablo değil, pasif ürün kaydıdır (`products.status='draft'`); kalem ona bağlanır, `teklif_urunu` tablosu YOKTUR. Düzeltme: OPS izni, 14 Aralık 2026 (STS-3) |
| Servis | `servis_kadro`, `cihaz` | yok | Yeni; `cihaz` kalıcı kimlik, park irsaliye + servis belgesinden |
| Servis iş emri alanları | `belge` (tür = servis): `plan_tarih`, **`plan_saat`** (başlama saati, `time`, Europe/Istanbul yerel saat), **`sure_saat`** (süre, saat, `numeric(5,2)`) | yok | Vitrin-ERP s-81 Servis zaman çizelgesi (prototipte `planSaat`, `sure`; yerel kopya s-81'i içermiyor, §8(b)); ERP-3'te; **tür-koşullu CHECK** (`tur <> 'servis' or (sure_saat is null or sure_saat > 0)`, diğer türlerde iki alan boş) `NOT VALID` kalıbıyla; PanelPlanlama (P4) okur |
| Ayar ve yetki | `tenant_roles`, `role_permissions`, `tenant_modules`, `firma_ayar`, `kullanici_tercih` | `tenants`, `site_settings` (tenant'sız), `user_profiles` | Yeni (adlar prototipin istediği gibi, `moduller.js:42`); `site_settings` okunur, yeniden kullanılmaz |
| Katalog | 17 `katalog_*` (M1) + `katalog_yukle` (M2) | **canlıda var**, `katalog_model` 0 satır | Yeniden kullanılır; PanelUrun bunlara `katalog_yukle` ile yazar (karar 413) |

**Migration adları** katalog taslağının M3-M5'iyle (webhook tetikleri, yayın günü devri, RPC'ler) çakışmasın diye
**ERP-n** adıyla anılır. Her biri ayrı PR, ayrı Recep sözü; önce `create-migration` akışı ve plan-challenger, gölge
DB'de tetik/DEFINER davranışı:

| Ad | İçerik | Gerektiği dalga (§4 adlarıyla; birleşmesi o işin başından önce) |
|---|---|---|
| ERP-0 | iletişim formu RPC'si (uzunluk + hız sınırı, ALT-173) ve `contact_messages.tenant_id`; site haritası tetiği (SEO-68) **M3'e taşındı** (OPS kararı, 12 Aralık 2026: `handle_supabase_webhook` adresi eski siteyi gösteriyor, katalog taslağı tetiği handler ve toplu yükleme sonrasına bağlıyor) | V2'deki Iletisim formu (yalnız form gönderimi; V2'nin okuma sayfaları beklemez) |
| Katalog M3 (taslak §6) ve ALT-313 tazeleme tetiği | katalog tablolarının imzalı webhook tetikleri; `katalog_model` durum/adres değişince site haritası etiketi (SEO-68, ERP-0'dan taşındı) ve webhook adresinin yeni siteye geçişi aynı migration'da | V1'in **yayına (G) çıkma** şartı; V1'in başlama şartı değil (vitrin okuma sayfaları bu migration'ı beklemeden yazılır, OPS-754) |
| İçerik (ALT-315) | sayfa ve menü tabloları, zamanlı yayın işi, imzalı önizleme bağlantısı, `role_permissions`'a içerik yetkisi, içerik denetim günlüğü; satırları ve şeması ALT-315 bu tabloya yazar | P1 (içerik paneli) ve V2'deki Sayfa rotası |
| ERP-1 | yetki (`tenant_roles`, `role_permissions`, `tenant_modules`, karar yardımcısı), cari, proje/yer, ayar/tercih | P1 (panel yetkisi) |
| ERP-2 | stok (depo, hareket, rezervasyon, sayım), teklif/sipariş genişletmesi (katalog dışı kalem = pasif ürün kaydı, ayrı tablo yok; `quote-standard.md` §3.2, K1) | P2 (PanelStok, PanelTeklif) ve V3'teki TeklifFormu, TeklifOnayYeni |
| ERP-3 | belge (irsaliye…servis), ön muhasebe, gelen_efatura, aktivite, fırsat | P3 |
| ERP-4 | servis kadro, cihaz | P4 |
| Katalog M4 (taslak §6, devir) | 14 FK'nin `katalog_model`'e dönüşü, eski katalog tablolarının emekliliği | G günü (geçiş kitabı §4); G-1..G+1 migration dondurması geçerli |

## 4. Sayfa bölüşümü (82 ekran; aynı anda en çok 4 departman)

**Sayfaları departmanlar yazar (K18 kararı, 10 Aralık).** Ürün, Tasarım, Admin ve Satış alt ajan ve maestro
dalgalarıyla yazar; her departman kendi PR'ını §5 kapısından geçirip birleştirir. **Vitrin-ERP** şartname, kaynak
(DS arşivi, prototip) ve kural sınamalarının (ör. `sinama_s11.py`) sahibidir; biten ekranı prototiple karşılaştırır
(§5.8'in insan yarısı) ve bulguyu OPS üzerinden sahibe verir. ALTYAPI ortak kalıbı, migration'ları ve kapıyı taşır.

**Yöntem notu (22 Aralık 2026, HRT-160):** sayfa yapım yöntemi (şartname, tüm satırlar kod, tek yan yana kabul ölçümü; ölçümü TASARIM yapar) `docs/standards/yeni-site-sayfa-yapim-standard.md` cetvelidir ve bu bölümdeki "Vitrin-ERP karşılaştırır" anlatımından önce gelir.

**Deneme:** bir modülde Vitrin-ERP'nin kodu PR ile yazması ölçülecek; modülü OPS seçip bildirir. O modülde
ikinci çürütmenin beş maddesi geçerlidir: sohbetin çalışma süresi, PR bazında kapı, yol kapısı (dış yazarın PR'ı
`supabase/migrations/**`, `.github/**`, `Dockerfile`, kök ayarlara dokunamaz; migration'lar yalnız ALTYAPI'nin ERP-n
PR'larında, kural 13), yazma yolu ve kimlik (bir erişim belirteci gerekirse hesap ve izin kararı Recep'in),
birleştirme sahibi (deneme modülünde sahip departman okur ve birleştirir). Ölçü: aynı dalgadaki departman modülüyle
süre, kapı kırmızısı sayısı ve prototip fark sayısı karşılaştırılır.

Departmanlar: **Ürün** (vitrin sayfaları), **Tasarım** (bileşen ve görünüş), **Admin** (panel/ERP), **Satış** (teklif,
sepet, ödeme). ALTYAPI her dalganın ortak kapısını koşar ve dalgalar arası birleştirmeyi yapar; sayfa yazmaz.
Muhasebe Admin'in ön muhasebe ekranlarında kural sahibi olarak okur (KDV, e-fatura); EDGE korunan Edge Function'ların
zod 4 geçişini yapar. Yöntem: dalga içi aynı kalıp sayfalar maestro, alan mantığı incremental-implementation.

**Sıra kararı (15 Aralık 2026, Recep kararı OPS üzerinden, ALT-316; OPS-754): önce vitrin, sonra panel/ERP.**
Gerekçe: ERP'nin zemini ürün ve katalog altyapısıdır, ürün verisi zaten canlıya yazılıyor. Bu yüzden dalgalar iki
hatta ayrıldı. **Vitrin hattı (V1-V4)** katalog okuma ve vitrin sayfalarıdır, ERP migration'larına bağlı değildir.
**Panel hattı (P1-P4)** kiracı paneli ve ERP ekranlarıdır, her biri §3'teki ERP migration'ına bağlıdır. 10 Aralık
sürümündeki "Dalga 1-4" numaraları emekli: aynı anlamı taşıyan eski bir cümle görülürse bu tablo kazanır.
Panel hattının UI'sız hazırlığı (alan mantığı, eşlik testleri, migration taslakları) vitrin dalgalarıyla aynı anda
yürüyebilir, ama sayfa ve ekran yazımında kapasite çatışırsa öncelik vitrindir. **"Önce vitrin" yalnız sayfa sırasıdır;
Supabase şeması (ERP migration'ları dahil) vitrinin arkasına itilmez:** ERP'yi de kapsayacak biçimde, vitrinle aynı anda
paralel şeritte kurulur; sırası vitrinin ihtiyacına göre belirlenir, her migration yine Recep sözüyle birleşir
(Recep kararı OPS üzerinden, 15 Aralık 2026).

| Dalga | Ürün | Tasarım | Admin | Satış |
|---|---|---|---|---|
| **0** (ALTYAPI tek; yapıldı, ALT-261) | — | (Yol A: kaynak arşivi diskte) | — | — |
| **V1** katalog vitrini (11 ekran) | Katalog okuma servisleri ve RSC yükleyicileri (`katalog_*`, gölge DB'de `adres.json` tohumuyla), fiyat süzgeci (`vitrin_fiyat`); ekranlar: AnaSayfa, Urunler, UrunGrubu, UrunTuru, Aile, Urun, Markalar, Marka, Arama, UygulamaAlanlari, UygulamaAlani (11) | DS çekirdek grupları (shell, button, form, surface, navigation, data) + vitrinin istediği gruplar (listing, product, home, cover, family, hierarchy, photo) + iki kabuğun görünüşü + çerez bandı | Panel hattı hazırlığı, UI'sız: `lib/alan/belge.ts`, `cari.ts`, `stok.ts` + prototip eşlik testleri | UI'sız: 10 sözleşme testinin eksik yarısı (ödeme gövdesi, misafir teklif, kupon, hesabım servisleri), `lib/odeme/` |
| **V2** içerik ve kurumsal (11 ekran) | BilgiMerkezi, Yazi, Belgeler, KatalogIcerik, Hesapla, Metin (yasal metinler, hakkımızda), Destek, Durum, Iletisim, Karsilastir (10) + Sayfa (`?sayfa=` yayın rotası, ALT-315; sahibi Ürün önerisi, ALT-315 ölçer) (1) | content grubu, telefon kabuğu | — | — |
| **V3** hesap ve işlem vitrini (8 ekran) | Giris, SifreYenile, Hesap, HesapIadeServis (4) | 27 e-posta şablonu (motor nokta yolunu çözmeli, OPS-334) | — | Sepet, Odeme (2); TeklifFormu, TeklifOnayYeni (2; ERP-2'nin teklif genişletmesi birleşince, K1) |
| **V4** vitrin yayın hazırlığı | JSON-LD, site haritası (sayfalı), `llms.txt` üretimi, 308 listesi (URN-157 ile), canlı kapı LANG ve YONLENDIRME-ZINCIRI | Vitrin ekranlarında prototiple görsel karşılaştırma turu | — | — |
| **P1** içerik paneli (4 ekran) | — | erp grubu | PanelYazi, PanelGorsel, PanelMenu, PanelSayfa (4; ALT-315; sahiplik ve şema ALT-315'te kesinleşir) | — |
| **P2** panel çekirdeği (13 ekran) | — | 16 belge şablonu (PDF) | PanelCariler, PanelCari, PanelKisiler, PanelCariAyar, PanelUrunler, PanelUrun, PanelTeknik, PanelStok (8) | PanelTeklif, PanelTeklifler, PanelTalepler, PanelTeklifUrunleri, PanelTeklifAyar (5) |
| **P3** panel işlem ekranları (18 ekran) | — | — | PanelEkstre, PanelMutabakat, PanelTahsilat, PanelCekSenet, PanelHesaplar, PanelMasraf, PanelButce, PanelMuAyar, PanelMuRapor, PanelGelenEfatura, PanelKdvHazirlik (11; Muhasebe okur) | PanelSevkiyat, PanelFiyatlar, PanelSatisOzet, PanelTakip, PanelBayiAyar, PanelBayiBasvuru, PanelFirsatlar (7) |
| **P4** panel kalan (17 ekran) | — | Panel ekranlarında prototiple görsel karşılaştırma turu | PanelServisAyar, PanelPlanlama, PanelCihazlar, PanelProje, PanelProjeler, PanelMasa, PanelKullanicilar, PanelAktar, PanelAktarim, MagazaAyar, TemaSec, YonetimSozluk, PanelSaAyar, PanelSaOneri, PanelSaTeklif (15) | PanelEsitleme, PanelOrtakListe (2) + satış kipi tek anahtar uçtan uca |

**Ekran bazında prototip karşılığı, eksikler ve kartları: §12** (ALT-322, 16 Aralık).

Sayım: vitrin 11+11+8 = 30 (10 Aralık'taki 29 + ALT-315'in Sayfa rotası); panel 4+13+18+17 = 52 (10 Aralık'taki 48 +
ALT-315'in dört panel ekranı); toplam 82 (10 Aralık'ta 77). Satış paneli 5+7+2 = 14; Cari 4+11 = 15; Stok 4+3 = 7; Servis 12.
Dalga 0'da ALTYAPI test için çıplak bir oturum formu kurar; görünüşlü Giris V3'te gelir. Panel oturumu Giris'e
dayandığı için P1, V3'teki Giris'ten sonra başlar.

**Dört departman sınırı sayfa yazan departmanlar içindir** (Ürün, Tasarım, Admin, Satış). ALTYAPI'nin kapı, birleştirme
ve migration işi; Katalog'un veri kartları (§7, V1 ile aynı haftalar) ve EDGE'nin Edge Function işi sayfa yazmaz; aynı haftada
koşarlar. OPS bunu sınırın ihlali sayarsa Katalog kartları Dalga 0'a, EDGE işi V4'e kaydırılır.

**G'den sonra site siparişlerini kim yönetir (çürütme E6).** Eski admin 26 sayfadır (siparişler, iadeler, kuponlar,
kullanıcılar dahil) ve geçiş kitabı G günü "admin paneli, sipariş listesi"ni doğrular; 77 ekranda bunların karşılığı
yok (`site-siparisler` sayfasız). Öneri (K16): G'de eski admin eski uygulamada, aynı alan adında `/admin` yolunda kalır
(§2.1 iki uygulama topolojisi); yeni panelde karşılıkları Vitrin-ERP sohbetinin tasarımıyla ayrı iş olarak gelir. Eski
uygulama yalnız admin için yaşar; vitrin sayfaları eski uygulamadan silinir (Dalga 6).
Taşınmayan: eski paneldeki 21 "-yeni" kalıp ekranı, `nasil-teklif`. Planlı ama sayfasız 12 menü maddesi
(`modul-plan.js`) bu planın dışında; menüde "yakında" değil, paket dışı gibi **yok** sayılır.

**Dalga 5 (G öncesi kapanış, ALTYAPI + GEO-SEO):** hız ve mobil ölçüm (SEO-7, REC-398, OPS-18), Google kuralları
denetimi (REC-461), K1-K12 (OPS-56), gözlem ve yayın eki (observability), geçiş kitabı §1 şartları.
**Dalga 6 (G sonrası):** eski vitrin kodu ve testlerinin mekanik silinmesi (karar 413), kullanılmayan admin
ekranlarının `admin_audit_log` sorgusuyla bulunması.
- **Sahibi:** ALTYAPI (silme PR'ları, derleyici hatasıyla test temizliği); Ürün silinen sayfa listesini okur.
- **Süre:** geri dönüş penceresi kapanınca başlar, çünkü geçiş kitabı §6 durum A'nın geri dönüşü eski vitrin koduna
  dayanır ve §7 eski sunucuyu 14 gün tutar. Başlangıç G+14, bitiş **en geç G+21** (5 iş günü).
- **Bitiş ölçüsü:** (1) `src/app/[lang]` altında, eski admin dışında `page.tsx` sayısı 0; (2) `src/views` altındaki
  vitrin klasörleri (`category`, `knowledge`, `checkout`, `calculators`, `legal`, `support` ve benzerleri) 0 dosya;
  (3) silinen koda import eden test 0 (kök `tsc` yeşil); (4) kök CI yeşil. Sayım komutu `yeni-site-standard.md`'ye
  yazılır, kartın kanıt komutu olur.

**Eski testler ne olur (sınıflandırma).** Ölçüm 10 Aralık, `git ls-files` ile `*.test|spec.*`: **982 dosya** (OPS'un
ölçümü 981; fark bu dalın tabanındaki bir dosya). Yalnız yol ve metin taraması yapıldı, test koşulmadı (BELLEK uyarısı).

| Grup | Ne olur | Ayırma kuralı | Sayı (10 Ara) |
|---|---|---|---|
| A. Eski vitrin ve sayfa testi | **silinir**, Dalga 6 (G+14..G+21) | silinecek koda (`src/views` admin dışı, `src/components` admin dışı, `src/app` admin ve api dışı) import eden ya da o yolları dosya olarak okuyan test | kesin 85: views 27, components 28, app 28, `src/__tests__` kökünde rehber 2. Belirsiz: e2e 20 (`tests/e2e` 18, `tests/smoke` 1, `e2e/` 1; çoğu vitrin akışı, ölçülmedi) |
| A2. Amacı kalan, yolu değişen | **yeni sitede yeniden yazılır**, eskisi silinir | vitrin yüzeyini tarayan ama bir kuralı koruyan conformance testi (tek resim §7 listesi: `payment-render-surface`, `render-price-surface`, `rsc-yuku-fiyat-sizintisi`, `storefront-fiyat-sizintisi`, `auth-account-surface`, `rota-dili-dil-degistirici`, `legal-consent-gate`, i18n dead-key listesi ve benzerleri) | ölçülmedi tam; vitrin yolunu anan conformance 115 dosyanın içinde, doğrudan vitrin kalıbı geçen 44 |
| A3. Eski admin testi | **K16 kapanışında silinir** (en geç G+30), eski admin `/admin`'de yaşadığı sürece kalır | `src/views/admin`, `src/components/admin`, `src/app/admin` ve `src/app/api`, eski `middleware` | 42: views/admin 17, components/admin 14, app admin+api 7, middleware 4 |
| B. Arka uç, servis, sözleşme, migration, conformance | **kalır** | `src/lib`, `src/utils`, `src/hooks`, `src/i18n`, `src/data`, `src/config`, `supabase/functions`; vitrin yolu anmayan conformance | kesin 417 conformance + 16 Edge; `src/lib` ve yardımcılar 182 (içlerinde yalnız eski vitrinin kullandığı kanca ve sözlük testleri var; kaç tane olduğu ölçülmedi, betik ayırır) |
| C. Filo araç testi | **kalır** | `scripts/**`, `.claude/**` | 105 |

Toplam: 85 + 20 + 42 + 115 + 417 + 16 + 182 + 105 = 982 (A2 sayısı 115'in içinden betikle çıkar; 115 dosyanın kalanı
admin yolu anan B ya da A3'tür).

**Sayım elle yapılmaz.** Dalga 6'dan önce (en geç G günü) ALTYAPI `scripts/ci/test-siniflandir.cjs` yazar. Betik
(1) silinecek dosya kümesini bitiş ölçüsündeki klasörlerden üretir; (2) her testin import grafiğini (TS derleyici API'si)
ve dosya yolu metnini (`readFileSync` ile okunan yollar) çıkarır; (3) A, A2, A3, B, C'ye atar ve JSON + özet sayım
basar; (4) iki kurala uymayan test "belirsiz" olarak listelenir ve tek tek kararı sahibine gider. A2 listesi
tek resim §7'yle karşılaştırılır. Betiğin çıktısı Dalga 6 kartının kanıtıdır; silme PR'ı yalnız betiğin A listesini
siler. Karar 413'ün "derleyici hatasıyla bul" kuralı ikinci kanıttır: silmeden sonra kök `tsc` hatası veren test A'da
değilse betik yanlıştır.

Süre (**tahmin, ölçülmedi**): her V ve P dalgası 5 iş günü (10 Aralık tahmininin aynısı, yeni sıraya taşındı;
DS Yol A çıktığı için Yol B katlaması düştü). Vitrin hattı ERP migration'larını beklemez. Panel dalgalarının (P1-P4)
başlaması §3'teki ERP migration'larının Recep sözüyle birleşmesine bağlıdır; söz gecikirse o departman UI'sız işe
(servis, test) kayar, panel takvimi kayar, vitrin takvimi kaymaz.

## 5. Dalga kapısı (her sayfa PR'ında CI koşar; dalga sonunda ALTYAPI toplu sonucu okur; geçmeyen birleşmez)

**Koşu yeri (ikinci çürütme E8):** yerelde `next build` ve tam test yasak olduğu için kapılar CI'da koşar.
`yeni-site.yml` iki işten oluşur: (a) hızlı iş — tip, lint, birim test, i18n parite, rota eşliği, sözleşme testleri;
(b) tarayıcı işi — `next build` (HTML dosya sayımı, madde 5), gölge DB'yi kurup tohumlar (`golge-kur.mjs`, madde 4),
uygulamayı başlatır, `@axe-core/playwright` (madde 2), sunucu HTML kelime sayımı ve piksel fark (madde 8). İki iş
de PR başına koşar; dalga sonu "kapı" bu işlerin dalgadaki bütün PR'larda yeşil olması ve ALTYAPI'nin fark listesini
okumasıdır. Dalga 0 teslimi bu iki işin çalıştığını sabotajla gösterir (bilerek kontrastsız düğme → (b) kırmızı).

1. Tip denetimi, lint (react-hooks 7 error, keyfi Tailwind değeri yok, `any` yok), birim testler (değişen alan).
2. a11y: değişen her sayfada axe 0 ihlal (tavan yok), **gerçek tarayıcıda** `@axe-core/playwright` ile (bağımlılık
   kökte var). jsdom'daki axe `color-contrast` kuralını koşmaz (`marka-palet-tokenlari.test.ts:22`); kontrast
   (çerez bandı dahil) yalnız tarayıcı koşusunda ölçülür.
3. i18n parite: TR ve EN anahtar kümeleri eşit, boş değer yok, sayfada sabit metin yok (jsx-no-literals).
4. Rota: yeni sayfanın adresi rota modülünden; tohum eşliği ve çakışma kapısı yeşil. Eşlik **gölge DB'de**
   (`scripts/db/golge-kur.mjs`) `adres.json` tohumu yüklenmiş `katalog_*` üzerinde koşar; canlıda `katalog_model`
   0 satır olduğu için canlıya karşı koşan eşlik boş yeşil verir ve kabul edilmez. Tohumda satır sayısı 0 ise kırmızı.
5. Sunucu HTML'i: rendering-cache cetvelinin ölçütüyle (`rendering-cache-standard.md:44-56`): statik olması gereken
   sayfa derlemede HTML dosyası üretmeli (dinamik sayfada kelime sayısı da geçer, tek başına kanıt değildir); ayrıca
   sunucu HTML'inde prototipteki aynı ekranın kelime sayısının en az %80'i, tek H1, kategori adı sunucuda (URN-102,
   REC-99). Suspense sınırı yalnız uçta.
6. Fiyat sızıntısı: teklif kipindeki ürünün fiyatı hiçbir anon yükte yok (RSC yükü + RPC dönüşü taraması, karar 412).
7. Sözleşme testleri (10 sözleşme) yeşil; tazeleme eşlik testi yeşil.
8. Görsel karşılaştırma: Playwright ekran görüntüsü, 1440 ve 390 piksel genişlik, prototip ekranı ile yeni sayfa;
   iki taraf **aynı sabit veriyle** (gölge DB tohumu = prototipin `assets/veri/` verisi). Piksel fark eşiği Dalga 0'da
   üç örnek ekranda ölçülerek sabitlenir ve cetvele yazılır; eşik üstü fark listesi Tasarım'a. Prototip kaynağı
   yerel kopya `C:/tmp/ops653/site/` (s-77..79 farkları indirilmeden önce eksik) → 14 Aralık'tan önce güncellenip
   depo dışı kalıcı yere alınır (Design kapanıyor).
9. Yetki: yeni panel eylemlerinin her biri için UI izni ⊆ DB izni testi.
10. Migration içeren PR ayrı ve Recep sözüyle birleşir; kapı bunu birleştirmenin şartı saymaz, engel sayar.

## 6. Taşımayı bekleten kararlar

| No | Karar | Kimin | Tuttuğu dalga | Önerim |
|---|---|---|---|---|
| K1 | Teklif ve sipariş nerede: mevcut `venthub_quotes`/`venthub_orders` genişletilir mi, yoksa ERP `belge`'ye mi | Recep (OPS üzerinden); `quote-standard.md` sahibi okur | ERP-2, P2 (Satış ve Admin) ve V3 (TeklifFormu) | **Mevcut tablolar genişletilir**; `belge` yalnız irsaliye, fatura, alış, satınalma, mal kabul, servis. `onay_bekliyor` ve `kismi_siparis` `quote-standard.md` değişikliğiyle eklenir (§3) |
| K2 | Tasarım sistemi kaynağı: Yol A (sohbetten JSX) mı Yol B (paketten geri kurma) mı | OPS (Vitrin-ERP) | V1 Tasarım | **Sonuç: Yol A** (VRP-20). 155 bileşen, 138 `.jsx`, kaynaksız 0, 122 `d.ts`, 20 token dosyası + `tokens.json` + manifest; arşiv 480 dosya, canlı DS'den sha256 ile alındı. 138 kaynak yeniden derlenip pakete karşı denendi: 137 aynı; `components/data/DataTable.jsx` (`sagSutun` yalnız pakette) VRP-21'de düzeltildi, arşiv yeniden üretildi (OPS-680): 409 dosya (480 VRP-20 sayımıydı), kaynak = paket 138/138. **Şart kapandı:** arşiv diskte, yol §2.5'te |
| K3 | Farklı önekte aynı son parçalı adresler (döküm §4) | Recep | Dalga 0 rota çakışma kuralı | Önek farklıysa izinli, aynı önek altında yasak |
| K4 | E4 telefon teklif formu tam mı sade mi | Recep | V3 Satış (TeklifFormu) | — |
| K5 | Sevkiyat A/B/C | Recep | P3 Satış (PanelSevkiyat) | — |
| K6 | Belge şablonları ve e-postalar telefonda ölçeklensin mi | Recep | Tasarım V3 (e-posta) ve P2 (belge şablonu) | — |
| K7 | Teklif ayarları etiketi | Recep | P2 Satış (PanelTeklifAyar) | — |
| K8 | KDV "Varsayımlar" bölümü | Recep + Muhasebe | P3 Admin (PanelKdvHazirlik) | — |
| K9 | Alan sözlüğü ekranı üst menüye | Recep | P4 Admin (YonetimSozluk); kabuk menüsü veri olduğu için Dalga 0'ı tutmaz | — |
| K10 | Belge-Kabugu boş | Tasarım/sohbet | Tasarım P2 | — |
| K11 | s11 sınama beklentisi | Vitrin-ERP (OPS-681) | Admin P3 (Cari ekranları) | **Netleşti:** Cari'deki `arac/sinama_s11.py`; üç beklentisi prototiple tutmuyor, VRP-21'de düzeltiliyor. Düzeltilmiş betik Cari ekranlarının davranış eşlik testine girdi olur |
| K12 | Aynı anahtarda farklı sözlük değeri (TR 11, EN 24) | Ürün + Admin | Dalga 0 parite kapısı (o anahtarlar beklemede) | — |
| K13 | Admin moderator/viewer rol içeriği (HRT-90) | Recep | Dalga 0 yetki matrisi (rol adları belli, izinler değil) | Varsayılan: viewer salt okur, moderator içerik |
| K14 | `product_costs` (maliyet) yeni şemada nerede | Recep | P2 Admin (PanelUrun) | — |
| K15 | Tailwind 3.4 mü 4 mü | ALTYAPI | Dalga 0 | ölçülüp tek satır |
| K16 | G'de eski admin (sipariş, iade, kupon, kullanıcı) eski uygulamada `/admin` yolunda **geçici** yaşar mı | Recep | G günü; Dalga 0 topoloji denemesi | Yaşar, ama tarihli. **Kapanış şartı:** yeni paneldeki dört karşılık (Siparişler, İadeler, Kuponlar, Kullanıcılar) Admin P4'e eklenir; tasarımları Vitrin-ERP'den OPS ister (prototipte yok). **Kapanış ölçüsü:** dört ekran yeni panelde kabul edilmiş ve ters vekil günlüğünde `/admin/**` isteği 7 gün boyunca 0; o gün eski uygulama kapanır, en geç G+30. K16 "hayır" çıkarsa dört ekran G'nin şartı olur (geçiş kitabı §1) |
| K18 | Sayfaları kim yazar (OPS-672) | Recep | V1-V4, P1-P4 | **Karar 10 Aralık: departmanlar yazar**; Vitrin-ERP şartname, kaynak ve kural sınamalarının sahibi, biten ekranı prototiple karşılaştırır; bir modülde Vitrin-ERP'nin PR ile yazması deneme olarak ölçülür (§4) |
| K20 | Depo (OPS-678) | Recep | Dalga 0 | **Karar 10 Aralık: aynı depo, `apps/site`** (§2.1) |
| K19 | Stokun tek kaynağı: hareket tablosu, `katalog_model_stok` türetilmiş özet (§3) | ALTYAPI + Satış (OPS onayı) | P2 | Hareket tablosu kaynak |
| K17 | Prototipteki üç geri kenar (`onay_bekliyor→taslak` iki türde, `faturalandi→sevk_edildi`) | Recep + Muhasebe | ERP-2, ERP-3 | Geri kenar yerine iptal/iade kaydı (kural 11); istisna gerekiyorsa yazılı |
| Kapalı | 21-ekran (taşınmaz), OPS-671 (VRP-17'de verildi) | — | — | — |

## 7. OPS-180 şartlarının dalga karşılığı

**Kabul ölçütleri (6):**

| Şart | Dalga | Nasıl |
|---|---|---|
| 1 react-hooks 7 derleyici kuralları error, tek sürüm (ALT-110) | 0 | `apps/site` ESLint ilk günden; kapı §5.1 |
| 2 zod 4; korunan arka uç aynı turda; vite/vitest/happy-dom/fallow güncel | 0 (yeni uygulama) + G öncesi (EDGE) | Kökte zod 4.6.6 ölçüldü; Edge'de `zod` içe aktaran 1 dosya var, EDGE kartında G öncesi; form/teklif/ödeme webhook'un kalanı doğrulamayı başka yolla yapıyor, Dalga 0'da listelenir |
| 3 teklif kipinde fiyat hiçbir açık yükte yok (karar 412) | V1 (veri: `vitrin_fiyat` RPC) + her dalga kapısı §5.6 | Bekçi, dosya listesi değil yük taraması |
| 4 doğrulama yeni tablolarda + her satırda tenant (karar 413) | P1-P4 (ERP-1..4) | `katalog_*` zaten öyle (17/17 `tenant_id`); ERP tabloları aynı kural |
| 5 mekanik test temizliği + `admin_audit_log` ile kullanılmayan ekran | 6 | G sonrası, derleyici hatası ile |
| 6 göç ve yayın skill sırası | tümü | refactor-planner = bu plan + Dalga 0 kartları; database-migrations göç bölümü = ERP-1..4 ve katalog M4 devri; incremental-implementation = alan mantığı; maestro = V ve P dalgalarının sayfa ve DS işi; observability yayın eki = Dalga 5 |

**Notlardaki şartlar:**

| Şart | Dalga | Sahip |
|---|---|---|
| Önbellek tazeleme tetiği baştan HMAC + replay (ALT-76) | 0 | ALTYAPI: mevcut imzalı uç aynı yolla taşınır (§2.11); katalog tetikleri katalog M3'te |
| Yalnız DEFINER'ın yazdığı tablolarda restrictive RLS + izin listesi bekçi testi (ALT-173) | P1 | ALTYAPI (ERP-1 ile) |
| İletişim formu sunucu tarafı uzunluk ve hız sınırı (ALT-173) | V2 öncesi (ERP-0 RPC + migration, ALTYAPI) + V2 (form, Ürün) | bugün `ContactPage.tsx` tabloya doğrudan yazıyor; sınır sunucu tarafında, sayfa işiyle çözülmez |
| Kupon reddinde `reason` sözlükten (ALT-126) | V3 | Satış (Sepet/Odeme) |
| `buildPaymentRequest` → `lib/odeme` | V1 (UI'sız) | Satış |
| Edge sözleşme testleri (#2178) yeni sitenin şeması | 0 (içe alma) + V1 (eksik yarı, UI'sız) | ALTYAPI, Satış |
| Çerez bandı kontrastı (axe 0, OPS-233) | V1 | Tasarım |
| Sentry 11 (ALT-46) | 0 | ALTYAPI |
| 3DS penceresini kapatan müşteriye telafi yolu | V3 | Satış (Recep kararı tek resim §4) |
| EN yasal metin "resmi olmayan çeviri" uyarısı | V2 | Ürün |
| Ses değeri seri başına tek eksen (OPS-632) | V1 | Ürün (Urun, Aile) |
| Aramada sayısal süzgeç ("125 mm fan" kırmızı testle başlar, URN-172) | V1 | Ürün (Arama) |
| Ürün asistanı (OPS-287, cetvel `urun-asistani-standard.md`) | V4 | Ürün |
| Rehber tarihi sayfada yok, `lastmod` kalır (BLG-87) | V2 | Ürün (Yazi) |
| İlgili rehberler konuya göre | V2 | Ürün |
| Ürün durumu değişince site haritası tazelenir (SEO-68) | V1 yayın şartı (tetik, katalog M3 / ALT-313) + V4 (harita) | ALTYAPI, Ürün |
| `llms.txt` sayıları üretilir (SEO-120) | V4 | Ürün |

**Tek resim belgesindeki 10 sözleşme (§4 dalga adlarıyla):** 1 tazeleme yolu → Dalga 0 + V1 (yeni rota tablosuyla
yeniden kurulur); 2 proxy ve 308 → Dalga 0 + V4; 3 ödeme isteği → V1 (lib/odeme, UI'sız) + V3 (Odeme); 4 kupon → V1
(test) + V3; 5 teklif isteği → V1 (test) + V3 (TeklifFormu); 6 satış kipi / fiyat → V1 + P4 (tek anahtar); 7 katalog
okuma RPC'leri → V1 (yeni `katalog_*` üzerinden); 8 bağlam sağlayıcıları → 0 (Auth, I18n, Supabase) + V3 (Cart);
9 hesabım servisleri → V1 (test) + V3 (Hesap); 10 sözlük anahtarları → 0 (parite kapısı).

**1 Kasım'daki 83 ihtiyaç (OPS-196):** satır satır doğrulama her dalganın sahibinin kartındadır; burada kümeler:

| Dalga | Sahip | Kartlar |
|---|---|---|
| 0 | ALTYAPI | REC-373, I18-6, SEO-63, SEO-14, REC-208, URN-52, SEO-13, REC-498, URN-14, OPS-52, ALT-40, ALT-9, HRT-56, REC-99, OPS-126, URN-65 |
| V1 | ALTYAPI + Katalog (veri) | REC-406, URN-50, URN-118, URN-100, REC-284, URN-144, KTL-63, KTL-3, REC-95, URN-41 (karar), URN-70, STS-3 |
| V1 | Tasarım | TSR-12 |
| V1 (giriş ve karşılaştırma kartları V2/V3'te) | Ürün | URN-59, URN-102, URN-109, URN-131, URN-62, URN-136, URN-61, REC-494, URN-22, OPS-128, TSR-14, TSR-16, REC-202, URN-132, URN-75, URN-79, URN-80, URN-26, URN-28, URN-29, URN-30, URN-47, REC-123, REC-346, URN-68, REC-171, REC-198, URN-66, URN-67, URN-93, REC-283, I18-4 |
| V2 | Ürün | URN-110, URN-23, REC-508, URN-113, URN-16, SEO-8, OPS-80, OPS-73, OPS-86, OPS-35 |
| V3 | Satış | REC-116, REC-224, REC-47, URN-56 |
| 5 | ALTYAPI + GEO-SEO | SEO-7, REC-398, OPS-18, REC-461, OPS-56, HRT-30, OPS-160 (Recep kararı) |
| park | — | OPS-32 (Recep ileride) |

Sayım: 16 + 12 + 1 + 32 + 10 + 4 + 7 + 1 = 83 (OPS-180 notundaki listeyle birebir).

## 8. İlk dalganın başlama şartı

**14 Aralık'tan önce (Design kapanıyor; Dalga 0'ı beklemez):** (a) K2: DS kaynakları (`components/**/*.jsx`) Vitrin-ERP
sohbetinden **alınmış** ya da alınamayacağı netleşip Yol B kararı verilmiş olur; "istek gönderildi" yetmez. (b) Prototip
yerel kopyası s-77..81 farklarıyla (s-81 Servis zaman çizelgesi dahil) güncellenip depo dışı kalıcı yere alınmış olur.

**Dalga 0 başlar:** (1) OPS bu planı onaylar; (2) K20 (depo) kararı verilmiştir; (3) BELLEK uyarısı yoktur ya da OPS `pnpm install` için onay verir.
Dalga 0'ın ilk PR'ı kök ayırmadır (§2.1) ve sabotaj kanıtı olmadan yeni uygulama kodu yazılmaz.

**V1 başlar (vitrin hattı):** Dalga 0 teslimi önizlemede açılıyor ve CI'da yeşil; `yeni-site-standard.md` birleşmiş;
K2 sonucu belli; K3 ve K12 kararları verilmiş; V1 kartları sahiplerinin panosunda açık (her kartta YÖNTEM ve
KAYNAK/CETVEL satırı). **ERP migration şartı yoktur** (Recep kararı, OPS-754): vitrin okuma sayfaları `katalog_*`
tablolarını ve tohumu okur. Katalog M3 ve ALT-313 tazeleme tetiği V1'in başlama şartı değil, **yayına (G) çıkma**
şartıdır: tetik yoksa katalog verisi değişir, yeni sitenin sayfası değişmez.

**V2 ve V3 başlar:** V1 ile aynı şartlar; kapasite izin verdikçe V1'le örtüşebilir. Tek tek bağlı olanlar: Iletisim
formunun gönderimi ERP-0'a, Sayfa rotası ALT-315 içerik migration'ına, Giris auth geri dönüşüne (`yeni-site-standard.md`
Y9), TeklifFormu ve TeklifOnayYeni ERP-2'nin teklif genişletmesine (K1) bağlıdır; bunlar dışındaki ekranlar beklemez.

**Şema şeridi (paralel):** §3'teki ERP ve katalog migration'ları vitrin dalgalarını beklemez; onlarla aynı anda yazılır,
gölge DB ve CI'da sınanır, Recep sözüyle birleşir; tasarımları baştan ERP'yi kapsar. Aşağıdaki P şartları ekranların
başlama şartıdır, migration yazımının değil.

**P1 başlar (panel hattı):** ERP-1 ve ALT-315 içerik migration'ı Recep sözüyle birleşmiş, tip dosyası aynı saatte
yenilenmiş; K13 (yetki içeriği) verilmiş; V3'teki Giris yayında.
**P2 başlar:** ERP-1 ve ERP-2 Recep sözüyle birleşmiş, tip dosyası aynı saatte yenilenmiş; K1 ve K19 stok kuralı
`yeni-site-standard.md`'de. **P3:** ERP-3 birleşmiş. **P4:** ERP-4 birleşmiş.

## 9. Riskler ve ölçülmeyenler

- DS kaynağı (§2.5): Yol B'ye düşmek takvimi en çok kaydıran tek kalem.
- Kök ayırmanın (§2.1) derleme kolu ölçülmedi: `tsc`, `eslint`, `next build` bu turda koşulmadı (bellek uyarısı);
  "build tsconfig'e göre tip denetler" bilgisi `ci.yml:287` yorumuna ve Next davranışına dayanıyor. `knip`'in çalışma
  alanını nasıl gördüğü ölçülmedi. İki uygulama tek alan adı topolojisi (K16) ölçülmedi.
- `user_projects`, `site_settings`, `order_attachments` kolonları okunmadı; ERP-1 öncesi okunur.
- Prototipte sepet deposu yok; sepet canlıdaki sunucu sepeti sözleşmesiyle kurulur (sözleşme 8).
- Prototip vitrin `belge.js`/`katalog.js` kopyaları panelden farklı (6 dosya); panel çekirdeği esas (OPS kararı),
  vitrine özgü davranış V1'de Ürün tarafından listelenir.
- Süreler ölçülmedi; hepsi tahmindir.

## 10. Geri alma

Plan aşamasında geri alınacak bir şey yok. Uygulamada: `apps/site` canlı siteye dokunmaz, önizleme ayrı uygulamadır;
migration'lar ayrı PR ve Recep sözüyle; G günü geri dönüşü geçiş kitabı §6.

## 11. Çürütme

(Bu bölüm 10 Aralık okumasının kaydıdır; içindeki "Dalga 1-4" numaraları eski sıradır, güncel sıra §4'tedir.)

Plan-challenger (altyapi-curutucu, planı yazmamış) 10 Aralık okuması: hüküm **BLOK**, 8 engelleyici. Hepsi bu sürümde
işlendi:

| No | Bulgu | Düzeltme |
|---|---|---|
| E1 | Kök kapılar (`tsconfig`, Dockerfile, ESLint, Vitest, test seçici, `ci`) `apps/`'i tanımıyor; canlı derleme yeni uygulamayı yutar; `pnpm-workspace.yaml` zaten var; şema tipinin paylaşım yolu yok | §2.1 ayırma tablosu, her PR'da koşan tek iş, sabotaj kanıtı, `@db` takma adı |
| E2 | K1 teklifi iki tabloya bölüyordu; `quote-standard.md` v2 zaten ERP semantiği taşıyor | §3 ve K1: teklif/sipariş mevcut tablolarda genişler |
| E3 | Stok kararı karar 413 taslağıyla çelişiyordu; M numaraları çakışıyordu | §3: taslak kararı korundu, ERP-n adları, devir satırı |
| E4 | Yeni tazeleme ucu mevcut imzalı ucu yeniden yazıyordu ve yolu değişince tetik 404 alırdı; `revalidateTag 'max'` fiyatta bayat sunar; vitrinde `headers()` statikliği bozar | §2.11 uç aynı yolla taşınır, `{expire:0}`; §2.10 vitrinde sabit tenant |
| E5 | Yetki matrisi iki kaynaktı, JWT'ye girmiyordu, özyineleme ve bayat token anılmamıştı; tenant'sız tablolar yeniden kullanılıyordu | §2.10 DB tek kaynak + karar yardımcısı; §3 tenant'sız tablo yeniden kullanılmaz |
| E6 | G sonrası sipariş/iade/kupon/kullanıcı yönetimi 77 ekranda yoktu | §4 ve K16: eski admin `/admin` yolunda yaşar |
| E7 | Durum tablosundan SQL üretimi uygulanamaz (`hedef:null`, geri kenarlar) | §2.9 ayna testi; K17 |
| E8 | jsdom axe kontrastı ölçmez; tohum eşliği canlıda boş yeşil verir; kelime sayısı kanıt değil; görsel kapı tanımsız | §5.2, §5.4, §5.5, §5.8 |

Notlar da işlendi: Giris/SifreYenile Dalga 2'ye alındı, ERP migration'ları dalgalara yerleşti, dört departman sınırının
kapsamı yazıldı, sayılar (69 tablo, `tokens.json`, Edge'de 1 `zod` dosyası, "aynı saatte") düzeltildi, ALT-173 iletişim
sınırı sunucu işine alındı, §8 başlama şartı sıkılaştırıldı, Dalga 0 tahmini 6 güne çıktı.

**İkinci okuma (10 Aralık, aynı çürütücü sınıfı, yeni oturum):** hüküm KOŞULLU. E2, E4, E5, E7 kapandı; E1, E3, E6, E8
kısmen. Düzeltmenin açtığı dört yeni engelleyici ve K18'in beş boşluğu bu sürümde işlendi:

| No | Bulgu | Düzeltme |
|---|---|---|
| N1 | Kök Vitest'e `include` eklemek 30 testi (Edge 16, e2e 14) sessizce düşürür | §2.1: yalnız `exclude: apps/**` |
| N2 | `yayin-imaji.yml` PR süzgecinde kilit, workspace ve `apps/**` yok; ayırma PR'ının birleştirme sahibi yazılmamış | §2.1 tablo satırı + denetçi/birleştirme satırı |
| N3 | İki uygulama topolojisinde `/_next` çakışması (`assetPrefix`, eski imaj yeniden derlenir), auth uçları ve `sb-claims-cache` | §2.1 bedeller; K16 Dalga 0 denemesinden sonra sunulur |
| N4 | Dalga 1'in migration'ları (iletişim RPC'si, SEO-68 tetiği) sıra tablosunda yoktu | §3 ERP-0 |
| E3 kalanı | `katalog_model_stok` ile hareket toplamı iki stok kaynağı | §3 tek kaynak kuralı, K19 |
| E8 kalanı | kapıların koşu yeri tanımsızdı | §5 koşu yeri (CI'da iki iş) |
| K18 | süre, PR bazında kapı, migration yol kapısı, yazma kimliği, birleştirme sahibi | §4 beş madde |

Ayrıca hook atfı satır 56-57'ye, prototip güncelleme kapsamı s-81'e düzeltildi; servis alanlarına tür-koşullu CHECK ve
saat dilimi eklendi. Çürütücünün önerisiyle üçüncü okuma yapılmadı; N3 ölçümü Dalga 0 topoloji denemesine bağlı.

## 12. Prototip → yeni site geçiş tablosu (ALT-322, OPS-763; 16 Aralık 2026)

**Yöntem notu (22 Aralık 2026, HRT-160):** bu bölümün sayfa başına geçiş yöntemi için `docs/standards/yeni-site-sayfa-yapim-standard.md` geçerlidir (şartname önce, kabul ölçümü tek ve TASARIM'da); geçiş tablosu ve günlük sayım bu cetvele göre okunur (tablo ALTYAPI'da güncelleniyor).

**Geçiş yöntemi (Recep onayı OPS üzerinden, 16 Aralık 2026; OPS-763).** Bu beş madde §12'nin kuralıdır:

1. **Tek kaynak prototiptir.** Yeni sitede prototipte olmayan bir şey bulunmaz, prototipte olan hiçbir şey eksik
   kalmaz. Recep'e görünüş sorusu gitmez.
2. **Her sayfa ve her davranış tek tek karşılaştırılır.** Bir ekranın satırı, o ekranın bütün davranışları
   karşılaştırılmadan "var" olmaz.
3. **Her fark bir karttır.** Kartın sorumlusu ve teslim zamanı tabloda sütun olarak durur. Kartı olmayan fark
   "KART YOK" diye işaretlenir ve OPS sahibine açtırır.
4. **Kart ancak kanıtla kapanır.** Prototip ve yeni site masaüstünde (1366 px) ve telefonda (375 px) yan yana açılır,
   aynı göründüğü kanıtlanır ve kanıt satırı karta yazılır. Kanıtsız kart kapanmaz.
5. **Tablo her gün güncellenir.** Günlük kapanan ve kalan fark sayısı OPS'a bildirilir.

**Ölçüm kaynağı.** Durum sütunu üç kaynaktan gelir. Canlı ölçüm 16 Aralık'ta `yeni.venthub.com.tr` üzerinde yalnız GET
ile yapıldı (ALT-317 menü ölçümü): `/tr` 200, `/tr/urunler` 200, `/tr/hesap` 200; `/tr/markalar`, `/tr/uygulama-alanlari`,
`/tr/bilgi-merkezi`, `/tr/belgeler`, `/tr/destek`, `/tr/hakkimizda`, `/tr/hesapla`, `/tr/iletisim` ve dört `/tr/yasal/*`
404 verdi. Kabuk farkları TSR-133 ölçümünden (Tasarım, 32 madde) alındı, katalog sayfa farkları Ürün'ün URN-214…URN-232
fark kartlarından. Rotaların varlığı master'daki `apps/site/app/[lang]/(vitrin)` ağacından okundu: kök sayfa, `[bolum]`
(yalnız ürünler kökü), `[bolum]/[slug]` (kategori, üst aile, seri, model, uygulama alanı) ve `hesap`.

**Teslim sütunu.** Kartın teslim tarihi kart sahibinin yazdığı tarihtir. 16 Aralık'ta tablodaki URN ve TSR
kartlarının hiçbirinde teslim tarihi yoktu; bu satırlarda "yazılmadı" görünür ve günlük güncellemede (madde 5) dolar.

Durum kelimeleri: **var** (yeni sitede prototiple aynı) · **farklı** (sayfa var, prototiple fark var) · **eksik** (yeni
sitede yok) · **dalga sonra** (§4'te daha sonraki dalgada, henüz başlamadı).

### 12.1 Kabuk (`Main.dc.html`; sahip Tasarım, ölçüm TSR-133)

| Madde (TSR-133 no) | Prototipte davranış | Yeni sitede | Kart | Teslim |
|---|---|---|---|---|
| 1 | Duyuru şeridi | eksik | TSR-141 | yazılmadı |
| 2, 3, 5 | Başlıkta arama; telefonda geri oku, arama, kaydırınca foto ve ad | eksik | TSR-134 | yazılmadı |
| 4 | Görsel logo | eksik (logo dosyası depoda yok) | TSR-135 | yazılmadı |
| 6 | Telefon alt gezinmesinde Ara, WhatsApp ve simgeler | eksik | TSR-138 | yazılmadı |
| 7, 8, 9 | Ürünler mega menüsü, menüde ürün grupları, "Bize ulaşın", "Teklif iste", logo | eksik | TSR-136 (bağlama); menü verisi URN-213 (Ürün) | yazılmadı |
| 10, 11 | Teklif çekmecesi ve "Bize ulaşın" alt sayfası | eksik (bugün 404) | TSR-137 | yazılmadı |
| 13, 14, 15, 16 | Telefonda alt bilgi, marka sütunu, site haritası, başa dön | eksik | TSR-139 | yazılmadı |
| 17, 18 | Çerez bandının metni ve düzeni | farklı | TSR-140 | yazılmadı |
| 22, 23 | Sol kategori ağacı, bölüm sekme şeridi | eksik | TSR-142 | yazılmadı |
| 28, 29 (kabuk yarısı) | Kart tıklamasında seri paneli (masaüstü), uzun basmada önizleme (telefon) | eksik | TSR-143 (sayfa yarısı URN-219) | yazılmadı |
| 12, 19, 20, 21, 24-27, 30-32 | Sayfa içeriği farkları | — | Ürün kartları, §12.2 | — |
| ölçülüp aynı çıkanlar | Masaüstü başlık 74 px, gezinme, yapışkanlık, 40 px kenar, düğmeler, yazı tipi, telefon alt çubuğu, menü çerçevesi, alt bilgi rengi ve 4 sütun | var | — | — |

### 12.2 Vitrin ekranları (30)

**Tablo tarihi: 2026-12-22** (ALT-368; ölçüm 22 Aralık 2026, yeni.venthub.com.tr üzerinde yalnız GET, ekran başına bir istek, yönlendirme izlenmedi). Bu tarih Pazartesi, Çarşamba ve Cuma açılışında `kart-durum.cjs --yaz` ile birlikte yenilenir (`docs/roller/ALTYAPI-kurallar.md` madde 7); 2 günden eskiyse tablo bayattır (Cuma tarihli tablo Pazartesi 3 günlük olur: bilinen sınır; bayat tabloyu otomatik gösteren bir satır yok, bağ yalnız bu yenileme adımıdır).

**Sütunların kaynağı.** Adres ve durum: canlı GET (adres `apps/site/lib/rota/tohum/adres.json`, katalog ekranlarında canlıdan bilinen bir örnek). Şartname: OPS ortak not klasöründeki `sartname-*.md` (yoksa YOK). Şartname kartı: TSR panosunda şartnameyi yazan kart ("bulunamadı": başlığında ekran adı geçen kart panoda bulunamadı, kart olmayabilir ya da başka başlıkla açılmış olabilir). Kod kartı: Kanban kart sütunu, 22 Aralık okuması. Kabul durumu: ölçülmedi (kabul dosyası yok ya da açık satır sayısı yazılı değil) / fark var (dosyada yazılı açık satır sayısıyla) / KABUL fark 0 (bugün hiçbir ekran yok). Son kabul turu: OPS ortak not klasöründeki `kabul-*.md` dosyalarında yazılı tarih ve açık satır sayısı; dosyada sayı yazmıyorsa "sayı ölçülmedi" (ben saymadım). Eksik olan: yalnız ölçülen HTTP durumu ve kabul dosyasındaki açık satırlar; bir sayfanın içeriğinin prototiple eşitliği ölçülmedi.

| # | Ekran | Yeni sitede adres ve durum | Şartname (dosya) | Şartname kartı | Kod kartı (Kanban) | Kabul durumu | Son kabul turu (tarih, açık) | Eksik olan |
|---|---|---|---|---|---|---|---|---|
| 1 | Ana sayfa (`AnaSayfa`) | `/tr` 200, `/en` 200 | `sartname-AN-ana-sayfa.md` | bulunamadı (TSR-150 ortak şartname kartı) | URN-212, 229, 230, 231, 232 (Backlog) | fark var (10) | 21-22 Ara: `kabul-TSR149` 10 fark; `kabul-okuma-AN-2` açık sayı ölçülmedi | açık sayı ölçülmedi |
| 2 | Arama | `/tr/arama` 200 | `sartname-AR-arama.md` | bulunamadı | URN-203 (Backlog); ALT-320 (Done) | ölçülmedi | 22 Ara: `kabul-GR-AR` AR toplam 39 satır; durum harfleri (E/F/Y/Ö) dosyada açıklanmamış, açık sayı ölçülmedi | açık sayı ölçülmedi |
| 3 | Giriş | `/tr/auth/login` 404 | YOK | TSR-199 (Backlog) | URN-235 (Backlog) | ölçülmedi | yok | sayfa yok |
| 4 | Şifre yenile | `/tr/auth/reset-password` 404 | YOK | TSR-199 (Backlog) | URN-236 (Backlog) | ölçülmedi | yok | sayfa yok |
| 5 | Hesap | `/tr/hesap` 200, `/en/account` 200, `/en/hesap` 404 | YOK | TSR-199 (Backlog) | URN-237 (Backlog); ALT-320 (Done) | ölçülmedi | yok | içerik ölçülmedi |
| 6 | Hesap iade ve servis | tohum adres tablosunda adres YOK | YOK | bulunamadı | URN-238 (Backlog) | ölçülmedi | yok | adres ve sayfa yok |
| 7 | Ürünler kökü | `/tr/urunler` 200 | `sartname-UK-urunler-koku.md` | bulunamadı | URN-189, 214, 215, 216 (Backlog) | ölçülmedi | yok (kabul dosyası yok) | son tur yok |
| 8 | Ürün grubu | `/tr/urunler/konut-havalandirma-urunleri` 200 | `sartname-GR-urun-grubu.md` | TSR-150 (Backlog) | URN-219 (Backlog) | ölçülmedi | 22 Ara: `kabul-GR-AR` GR toplam 75 satır, açık sayı ölçülmedi | açık sayı ölçülmedi |
| 9 | Ürün türü | `/tr/urunler/banyo-fanlari` 200 | `sartname-TR-urun-turu.md` | TSR-150 (Backlog) | URN-220 (Backlog) | fark var (TR-21..29 açık) | 22 Ara: `kabul-okuma-AN-TK-AR-MK-TR-EK` TR-21..29 açık | açık sayı ölçülmedi |
| 10 | Aile ve seri | `/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari` 200; `/tr/urunler/vortice-lineo-serisi` 200 | `sartname-SR-seri-sayfasi.md` (aile için ayrı şartname YOK) | TSR-150 (Backlog) | URN-223, 224, 225 (Backlog) | ölçülmedi | 22 Ara: `kabul-okuma-SR-2`, `SR-3` | açık sayı ölçülmedi |
| 11 | Model | `/tr/urunler/vortice-lineo-100-quiet-…-vrt-17160` 200 | `sartname-MD-model-sayfasi.md` | TSR-150 (Backlog) | URN-226, 227 (Backlog) | fark var (13) | 22 Ara 07:21: `kabul-okuma-MD-GR` 57 satır: uyumlu 32, fark 13, bilinçli 6, veri 2; `MD-2` 10:01 | fark 13 satır |
| 12 | Karşılaştır | `/tr/karsilastir` 200 | `sartname-KS-karsilastir.md` | bulunamadı | URN-210 (Backlog) | fark var (6) | 22 Ara: `kabul-kalan-2440afae4` KS 6 açık/kısmi | 6 satır |
| 13 | Markalar | `/tr/markalar` 200 | `sartname-MK-markalar.md` | bulunamadı | URN-202 (Backlog) | fark var (8) | 21 Ara: `kabul-MK-markalar` 8 fark | 8 fark |
| 14 | Marka sayfası | `/tr/markalar/vortice` 200 | hazır (OPS 22 Ara); dosya adı ölçülmedi | TSR-197 (şartname hazır, OPS 22 Ara; kart Backlog) | URN-202 (Backlog; OPS 22 Ara: kodlanıyor) | ölçülmedi | yok | kod bekleniyor (URN-202) |
| 15 | Bilgi merkezi | `/tr/bilgi-merkezi` 200 | `sartname-BM-bilgi-merkezi.md` | TSR-169 (Done) | URN-204 (Backlog) | fark var (3) | 22 Ara: `kabul-kalan-2440afae4` BM 3 açık | 3 satır |
| 16 | Rehber yazısı | `/tr/bilgi-merkezi/isi-geri-kazanim-cihazi-nedir-nasil-secilir` 200 | `sartname-BM-bilgi-merkezi.md` (aynı) | TSR-169 (Done) | URN-204 (Backlog) | fark var (3, BM ile ortak) | aynı tur | BM ile ortak |
| 17 | Belgeler | `/tr/belgeler` 200 | `sartname-BL-belgeler.md` | TSR-156 (Backlog) | URN-205 (Backlog); kapak kökü ALT-367 (PR #3306) | ölçülmedi | 22 Ara 07:05: `kabul-okuma-BL-DS-IL-SR`, BL-5/14/36/42/48/49 ölçülemedi | açık sayı ölçülmedi; 42 kartın kapağı #3306 birleşip dağıtılana dek boş (ölçüm dağıtımdan sonra) |
| 18 | Katalog içindekiler | tohum adres tablosunda adres YOK | YOK | YOK | URN-205 (Backlog) | ölçülmedi | yok | adres ve sayfa yok |
| 19 | Uygulama alanları | `/tr/uygulama-alanlari` 200 | `sartname-UA-uygulama-alanlari.md` | TSR-167 (Done) | URN-233 (Backlog) | fark var (3) | 22 Ara: `kabul-kalan-2440afae4` UA 3 açık | 3 satır |
| 20 | Uygulama alanı | `/tr/uygulama-alanlari/banyo-havalandirmasi` 200 | `sartname-UA-uygulama-alanlari.md` (aynı) | TSR-167 (Done) | URN-234 (Backlog) | fark var (3, UA ile ortak) | aynı tur | UA ile ortak |
| 21 | Hesapla | `/tr/hesapla` 200 | `sartname-HS-hesapla.md` | TSR-166 (Done) | URN-206 (Backlog) | fark var (7) | 22 Ara: `kabul-kalan-2440afae4` HS 7 açık, 4'ü ölçülemedi | 7 satır |
| 22 | Metin (hakkımızda, yasal) | `/tr/hakkimizda` 200; dört yasal adres ölçülmedi | YOK | TSR-199 (Backlog) | URN-208 (Backlog) | ölçülmedi | yok | şartname yok; yasal adresler ölçülmedi |
| 23 | Yayın rotası (`?sayfa=`) | tohum adres tablosunda adres YOK | YOK | YOK | URN-211 (Backlog) | ölçülmedi | yok | adres ve şartname yok |
| 24 | Destek | `/tr/destek` 200 | `sartname-DS-destek.md` | TSR-162 (Done) | URN-241 (Backlog); URN-209 iptal (mükerrer, 20 Ara) | ölçülmedi | 22 Ara 07:05: `kabul-okuma-BL-DS-IL-SR`, DS-4/5/47/57 ölçülemedi | açık sayı ölçülmedi |
| 25 | Durum ekranları (404, hata) | `/tr/durum-olcum-yok-xyz` 404 (kasıtlı yok adres) | `sartname-EK1-cerez-en-yukleniyor-hata.md` | bulunamadı | URN-209 iptal (mükerrer); yerine kart ölçülmedi | ölçülmedi | 22 Ara: `kabul-okuma-AN-TK-AR-MK-TR-EK` EK1 bölümü | açık sayı ölçülmedi; 404 sayfasında kabuk var mı ölçülmedi |
| 26 | İletişim | `/tr/iletisim` 200 | `sartname-IL-iletisim.md` | TSR-155 (Backlog) | URN-240 (Backlog); URN-207 iptal (20 Ara) | ölçülmedi | 22 Ara: `kabul-okuma-BL-DS-IL-SR` | açık sayı ölçülmedi |
| 27 | Teklif formu | `/tr/teklif-iste` 200 | `sartname-TK-teklif-iste.md` | bulunamadı | OPS-764 (Backlog); URN-261 (Backlog) | ölçülmedi | 22 Ara: `kabul-okuma-AN-TK-AR-MK-TR-EK` TK bölümü | açık sayı ölçülmedi |
| 28 | Teklif onayı | `/tr/teklif/ORNEK` 404 (gerçek teklif numarasıyla ölçülmedi) | YOK | TSR-200 (Backlog) | OPS-764 (Backlog) | ölçülmedi | yok | ölçülmedi |
| 29 | Ödeme | `/tr/odeme` 404 | YOK | YOK | OPS-764 (Backlog) | ölçülmedi | yok | sayfa yok |
| 30 | Sepet | `/tr/sepet` 404 | YOK | YOK | OPS-764 (Backlog) | ölçülmedi | yok | sayfa yok |

**16 Aralık tablosuna göre değişenler (22 Aralık ölçümü).** Markalar, bilgi merkezi, belgeler, uygulama alanları, hesapla, hakkımızda, destek ve iletişim 16 Aralık'ta 404'tü, şimdi 200 veriyor. `/en/account` 404 iken 200, `/en/hesap` 200 iken 404 oldu (ALT-320 Done). Ürün'ün URN-207 ve URN-209 kartları 20 Aralık'ta mükerrer diye iptal edildi, iş URN-240 ve URN-241'e taşındı. Yeni kartlar: TSR-197 (tek marka şartnamesi), ALT-367 (belge kapak kökü), ALT-366 (uydurma model adreslerinin önbellek ölçümü). Giriş ve şifre yenileme adresleri tohum tablosunda var, canlıda 404.

**Ölçülmeyenler.** Her ekranın EN adresi (yalnız ana sayfa, ürünler, markalar, bilgi merkezi, destek, hesap ölçüldü), dört yasal adres, telefon genişliği, oturumlu sayfaların giriş sonrası hâli, ekranların prototiple içerik eşitliği, kabul dosyalarındaki satır sayılarının bağımsız sayımı. Bu satırların Kanban durumları 22 Aralık'ta panodan okundu; panoda açılan yeni kart bu tabloda yoksa tablo bayattır.

Tüm katalog sayfalarında ortak olan farklar (7-11. satırlar) ayrı kartlardadır: URN-215 ürün bulucu, URN-217 kartlarda
model sayısı ve seri kartı alanları, URN-218 başlık bölgesi (h1, ekmek kırıntısı, PageCover, tanım), URN-221
karşılaştırma tabloları, URN-222 SSS ve NextSteps, URN-228 telefon kipi (karo ve raf, CLS ölçümüyle).

### 12.3 Kartı olmayan satırlar

16 Aralık itibarıyla kartı olmayan satır yok. Ürün'ün bütün satırları kartlıdır: V1 URN-233 ve URN-234, V2
URN-204…URN-211, V3 URN-235…URN-238. Satış'ın dört ekranı (TeklifFormu, TeklifOnayYeni, Odeme, Sepet) OPS-764
kartında bekler; Satış penceresi açılınca kendi panosunda kart açılır ve tablo o numarayla güncellenir.

**Kanıt bağı:** ALT-317'nin canlı menü testi (INV-YENI-SITE-MENU-1) bu tablodaki 404 satırlarını her yayından sonra
ölçer. ALT-326 ile menü hedefi 404 verirken test, adres `apps/site/e2e/bekleyen-menu.ts`'te bir Ürün kartına bağlı ve
kart açıksa ve durum 404 ya da 410 ise yeşildir ve adresi her koşuda "bilinen bekleyen sayfa" diye basar; kartı Done olan,
listede olmayan, 404/410 dışı bir durum veren (5xx, 401, 403, 429) ya da listede olup artık AÇILAN adres kırmızıdır
(kurallar `docs/standards/yeni-site-standard.md` Y24). Sayfanın yayına çıktığının kanıtı adresin listeden çıkması
ve testin o adres için 2xx görmesidir; listede kalan ve açılan adres "listeden çıkar" diye kırmızı verir.
