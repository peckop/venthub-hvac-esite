# CLAUDE.md — VentHub HVAC

> Her oturumda otomatik yüklenir; **kısa ve yüksek sinyalli** tutulur. Tarihçe ve "niçin" anlatıları: `docs/archive/claude-md-2026-12-22.md` (önceki tam metin).
> Kapsamlı harita → **`docs/README.md`** (tek giriş haritası). `CONTEXT.md` emekli. Milestone/DI → `PROJECT.md` · Üretilmiş master MD'ler → `docs/`

## İki uygulama: hangi kural hangisinde

HVAC (iklimlendirme/havalandırma) e-ticaret platformu; birincil dil Türkçe, ikincil İngilizce. Faz 1 bitti; Faz 2 (White-Label/multi-tenant) **PARK'ta** (REC-88: öncelik kendi şirket + tek operatör; kural 12 yine geçerli). Depoda iki uygulama yaşar, kural ve araç adı hangisine ait olduğuna göre okunur:

| | ESKİ SİTE (canlı) | YENİ SİTE |
|---|---|---|
| Kod | `src/`, `supabase/` | `apps/site` (@venthub/site, pnpm çalışma alanı üyesi) |
| Yığın | Next 15.5, React 19 (Compiler), Tailwind 3.4, R3F + Drei, Framer Motion; **PPR KULLANILMIYOR** (`next.config.mjs`'te `experimental.ppr` yok) | Next 16.5, React 19.2, Tailwind 3.4 (3D ve Framer yok) |
| Adres | `venthub.com.tr` (kanonik, www'suz; `www` → apex 308) | önizleme `yeni.venthub.com.tr` (Coolify `venthub-yeni-site`) |
| Kaynak | mevcut kod | prototip **Venthub New** (Design); canlı site ve eski kod görünüş ve ürün verisi için kaynak değildir, vitrin ve panelde iş mantığı oradan uyarlanır (tablo: `yeni-site-standard.md` Y28); ürün verisi: UnoPIM (eski canlı veri ve eski katalog baskısı kaynak değildir) |
| Cetvel | bu dosya + `docs/standards/` | `docs/standards/yeni-site-standard.md` (ALTYAPI) + `yeni-site-sayfa-yapim-standard.md` (TASARIM) |

Ortak: veritabanı, Edge Functions ve migration'lar (`supabase/`), pnpm, GHCR imajı + DigitalOcean + Coolify barındırma (Vercel yalnız geri dönüş, kırmızısı sorun değil; `docs/plans/tasima-do-coolify-2026-11-15.md`). Eski vitrin kodu geçişten sonra silinir; o zamana dek eski sitede yalnız bugün zarar veren sorun, yeni siteye aynen taşınan iş ve rehber/arama görünürlüğü işi yapılır (karar 412; süreç: `docs/defter/yeni-site-gecis.md`).

**Yeni sitede sayfa yapımı:** şartname (prototipten, satır numaralı) → tüm satırlar kod → tek yan yana kabul ölçümü (1366 ve 375; ölçümü TASARIM yapar); şartnamesiz sayfaya kod yazılmaz, PR gövdesinde `Şartname: <kart> · satırlar: n-m`. Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md`.

**Kural kapsamı:** 1-6 ve 10-14 iki uygulamada geçerli; 7 ve 8 de geçerli, yalnız araç adı ayrı (kuralda yazılı); yalnız 9 (3D) eski sitede (yeni sitede 3D kodu yok).

## Komutlar

```bash
pnpm dev            # eski site geliştirme sunucusu (Next.js)
pnpm build          # eski site production build
pnpm test           # Vitest (watch); pnpm test -- --run tek sefer
pnpm lint           # ESLint
pnpm type-check     # tsc --noEmit
pnpm knip           # kullanılmayan kod/bağımlılık
pnpm supabase:gen   # DB tiplerini src/types/database.types.ts'e üret
pnpm --filter @venthub/site <dev|build|test|type-check>   # yeni site (apps/site)
```

## Dizin Yapısı & "Yeni dosya nereye?"

```
src/  (eski site)
├── app/         # App Router rotaları (/[lang]/...) — page.tsx = RSC
├── views/       # Sayfa görünümleri (admin/, account/, calculators/, category/, checkout/, knowledge/, legal/, support/)
├── components/  # Yeniden kullanılabilir UI (products/3d/ = Three.js, admin/, ui/, navigation/...)
├── lib/         # İş mantığı; lib/services/ = DI'lı servis katmanı, lib/supabase/ = client fabrikaları
├── hooks/ · i18n/ (SSOT: dictionaries/tr.ts, en.ts) · design-system/ (tokens.js) · types/ · utils/ · contexts/ · config/ · providers/
apps/site/  (yeni site)
├── app/[lang]/(vitrin) · (panel)   # iki kabuk: vitrin ve panel/ERP
├── components/  # ds/ (tasarım sistemi), kabuk/, hesap/
├── lib/         # rota/ (adres), services/ (DI), alan/ (belge, cari, stok), katalog/, teklif/, odeme/, tazeleme/, yetki/, yonlendirme/
├── i18n/sozluk/ (üretilmiş) · styles/tokens/ (üretilmiş) · e2e/ · proxy.ts
supabase/  functions/ (Edge, Deno/TS) · migrations/
```

Karar (eski site): rota → `src/app/` · sayfa görünümü → `src/views/` · tekrar kullanılır UI → `src/components/` · veri/servis → `src/lib/services/` (DI) · hook → `src/hooks/`. Yeni sitede dosya sahipliği `docs/roller/DEPARTMAN-HARITASI.md`'dedir (Y1). DB değişikliği → `supabase/migrations/` (`YYYYMMDDHHMMSS_description.sql`, damga **14 hane**; 8 haneli `YYYYMMDD_` INV-MIGRATION-2 kapısında KIRMIZI verir).

## Mutlak Kurallar (ihlal etme)

1. **No-Plan-No-Code:** Değişiklikten önce plan çıkar, onay al. Plan, **kendisini hangi cetvelin yönettiğini** söyler: `docs/standards/` altından bir dosya adı ya da açıkça "cetvel yok". "Cetvel yok" geçerli bir cevap ama **bedava değil**: iş, cetveli yazmayı da kapsar. **İş emri de aynı kurala tabidir:** Kanban'da açılan her kartın açıklamasında zorunlu **KAYNAK/CETVEL bloğu** bulunur (yöneten cetvel dosya adları + karne/ölçüm tazeliği; cetvel yoksa "cetvel yok — yazımı bu işin kapsamında"). Emri açan (orkestratör dahil) önce `docs/README.md` haritasında "bu konuda mevcut cetvel var mı" diye ARAR. (Linear iş kaydı olarak emekli, karar 324; iş kaydı = Kanban.)
2. **Dependency Injection:** Tüm `lib/services/*` fonksiyonları ilk parametre olarak `supabase: SupabaseClient<Database>` alır; modül düzeyinde statik client importu yok (ESLint `no-restricted-imports` + AST testi zorlar). Yeni sitede de geçerli; kapı (lint/AST testi) henüz yok (Y16).
3. **Tip güvenliği:** `any` yasak, strict TypeScript.
4. **RSC öncelikli:** `page.tsx` varsayılan Server Component; `'use client'` yalnız etkileşimli uç bileşenlerde. Ana rotalarda `ssr: false` yasak.
5. **Suspense sınırı:** `useSearchParams` kullanan her bileşen `<Suspense fallback={<Skeleton/>}>` ile sarılır. **Sınır yalnız o uç bileşeni sarar, sayfayı değil** (sayfa köküne konan sınır sunucu gövdesini boşaltır).
6. **React.cache():** RSC ağacında tekrarlanabilen Supabase sorguları `React.cache()` ile tekilleştirilir.
7. **i18n:** Kullanıcıya görünen metin sözlükten gelir; DB çevirileri JSONB (`metadata->>lang`); manuel `/tr/` ekleme yasak. Eski site: `useLocalizedRoutes`, sözlük `src/i18n/dictionaries/tr.ts` + `en.ts`. Yeni site: yalnız `apps/site/lib/rota/` (`rotaAdresi`, `adresUret`) ve üretilmiş `apps/site/i18n/sozluk/` (elle düzenlenmez, `apps/site/scripts/sozluk-birlestir.mjs` üretir). **Kategori slug:** kanonik = EN (`categories.slug`); görünen URL dile göre `metadata.slug={tr,en}` (`getLocalizedCategorySlug`); kategori ADI daima `getCategoryDisplayName`, ham `c.name`/`c.slug` render YASAK (`docs/plans/slug-localization-2026-08-10.md`).
8. **Design token:** Arbitrary Tailwind değeri yasak (`w-[92vw]` vb.). Renkler HEX değil CSS custom property (HSL); a11y için `focus-visible:`. Eski site: SSOT `src/design-system/tokens.js`. Yeni site: `apps/site/styles/tokens/` üretilmiştir (`apps/site/scripts/token-kopyala.mjs`, kaynak arşiv), elle düzenlenmez (Y15).
9. **3D (eski site):** Yalnız R3F + Drei (saf Three.js DOM yasak); gölge `'percentage'` (`PCFSoftShadowMap` yasak); GLB/GLTF CDN'leri `next.config.mjs` CSP `connect-src` whitelist'inde (`raw.githubusercontent.com`, `raw.githack.com`), kaldırma.
10. **Performans:** Below-the-fold ağır bileşenlerde `.content-auto` (content-visibility); `<Image/>` width/height zorunlu (CLS). İki uygulamada geçerli; yeni sitede next/image kullanılıyor, kapı yeni-site-standard.md'de yazılı değil.
11. **Güvenlik/Webhook:** Webhook'lar HMAC-SHA256 + replay guard (timestamp/idempotency). Sipariş/iade durumları **monoton** (yalnız ileri). Admin işlemleri `admin_audit_log`.
12. **SaaS / Multi-tenant:** Tüm okuma/yazma, Edge API ve Realtime kanalları **tenant-scoped** (data bleeding = felaket). Yetki kararları `app_metadata` üzerinden (asla `raw_user_meta_data`). `unstable_cache`/`revalidateTag` anahtarlarına `lang` **ve** `tenantId` dahil. `middleware.ts` (eski) ve `proxy.ts` (yeni) DB sorgusu **yasak** (tenant çözümü header/Edge Config ile).
13. **Migration = prod:** migration içeren dal master'a merge edilince `supabase-migrate.yml` prod DB'ye **OTOMATİK uygular**. Migration'lı PR'ı yalnız kullanıcı onayıyla merge et; "sadece komutla uygulanacaksa" migration'ı merge ETME.
14. **Tam iş:** Testi/kapıyı sonraki işe bırakma, hata yollarını (ağ yok, veri boş, yetki yok) kodla birlikte yaz, iki çözüm arasındaki fark **yalnız satır sayısıysa** tam olanı seç. Kapsam dışı yalnız gerçekten ilgisiz iş; o **ayrı kayıt** olarak açılır ve numarası raporda geçer. Kural kapsam hakkındadır, yetki hakkında değil: hiçbir kapıyı (özellikle kural 13) gevşetmez. Cetvel: `docs/standards/execution-method-standard.md` §8.

> Kuralların tam listesi (31 madde, gerekçeli) → `docs/standards/gelistirme-kurallari-tam-liste.md`. Her kural ilgili rolün kurallar dosyasında (`docs/roller/<ROL>-kurallar.md`) özetlenir; sayım testi `INV-ROL-1` hiçbir kuralın düşmediğini ölçer.

## Nereye bakılır

**Bilmiyorsan önce `docs/README.md`:** "haritaların haritası" (kod → CodeGraph; kod + veritabanı → graphify + şema grafı; metin arama → WrongStack dizini; dosya dersi → sage; geçmiş karar → Kanban + Kararlar arşivi; iş durumu → Kanban; tazelik → durum satırları) ve "hangi soru → hangi cetvel". Yeni cetvel oraya satırı eklenmeden bitmiş sayılmaz. Belge bayatlığı her mesajdaki `BELGE` satırında (`docs/standards/belge-yonetimi-standard.md`).

- **Kod yapısı / "ne çağırıyor, neyi etkiler"** → önce **CodeGraph** (AST grafiği, kesin); grep'ten önce.
- **"Katalog PDF'inde ne yazıyor"** → **KAYNAK DİZİNİ** (`<venthub-pdf-ingestor>/kaynak-dizini/sayfalar.jsonl`, hash'li, deterministik); PDF doğrudan taranmaz, dizinde yoksa önce dizine eklenir (`<ingestor>/scripts/kaynak_dizini/cikar.py`, tazelik `tazelik.py`). Cetvel: `catalog-ingestion-standard.md` §6.3.
- **Kural / niçin / mimari karar** → `docs/README.md`, `docs/standards/` cetvelleri, Kanban + Linear Kararlar arşivi. NotebookLM emekli (karar 419): defterler salt okunur arşiv.
- **Çelişirse kod kazanır.** Arşiv ve snapshot'lar drift eder; kod yapısı için CodeGraph/gerçek kaynak.

## Doküman Haritası

- `docs/README.md` tek giriş haritası. `docs/standards/` cetveller, `docs/audits/` ölçümler, `docs/plans/` yol haritası, `docs/archive/` emekli belgeler (CONTEXT.md, DURUM-TAKIP.md dahil).
- `docs/standards/collaboration-protocol.md` çok-ajan işbirliği (şerit sahipliği, worktree izolasyonu, bir-iş-bir-dal). Canlı durum = Kanban panoları + claim panosu (`board.cjs who`).
- `docs/standards/execution-method-standard.md` iş hangi yöntemle koşar; emirde `YÖNTEM:` satırı (öneri; sapma yazılır).
- `docs/standards/rendering-cache-standard.md` hangi sayfa nasıl üretilir, veri değişince ne tazelenir, fiyat hangi yüzeyde görünür (statik vitrinde görünen her tablonun DB tetiği + webhook dalı olmalı).
- Katalog → ticaret hattı: `docs/plans/catalog-commerce-pipeline-master-2026-06-20.md` + `docs/standards/{catalog-ingestion,csv-import-export,pricing,product-schema,category-taxonomy}-standard.md`; veri deposu kardeş depo `venthub-pdf-ingestor`.
- `PROJECT.md` DI/güvenlik milestone kayıtları · `RECOMMENDATIONS.md` · `CHANGELOG.md` · `docs/` kökündeki master MD'ler **üretilmiştir**, elle düzenleme.
- `.claude/skills/` (Claude Code) ve `.agent/skills/` (Antigravity/worker) **İKİSİ DE AKTİF ve KASITLI** (çift ağaç); birleştirme/silme ÖNERME.

## Notlar

- **Lokal `deno check`:** daima `--node-modules-dir=none` ile koş (`auto` pnpm node_modules yerleşimini BOZAR; onarım `pnpm install`). CI etkilenmez.
- **Repo PUBLIC** (2026-08-15'ten beri; `docs/audits/secret-exposure-audit-2026-08-15.md`). (1) Geçmiş dahil her şey herkese açık: yeni bir sır commit'lenirse geri dönüşü YOK, görünürlükten önce betiği koş. (2) **self-hosted runner KULLANMA** (fork PR'ı yabancı kodu makinede çalıştırır). (3) `permissions:` bloğu yazıyorsan `contents: read` yine ZORUNLU (varsayılanlar düşer, checkout "Repository not found" verir).
- **Worktree `node_modules` (karar 88):** her worktree **kendi** kurulumunu yapar: `pnpm install --frozen-lockfile --prefer-offline` (`--offline` DEĞİL; eksik paketi `--prefer-offline` indirir). Ana depoya **junction/symlink ile paylaşım YASAK** (`git worktree remove` bağlantıdan geçip ana deponun node_modules'unu siler). Eski bağlantı varsa önce YALNIZ bağlantı kaldırılır (`cmd //c "rmdir <yol>"`, `/s` YOK); `silme-baglanti-kapisi` kancası dışa giden bağlantıda özyinelemeli silmeyi durdurur.
- **Git kancaları:** `pre-commit` bloklamaz (hızlı, çevrimdışı, uyarı-only: companion dosyası var mı). Companion üretimi `post-commit`te arka planda (log: `.git/orion-doc.log`).
- **CONTEXT.md emekli**: yönlendirme sayfası olarak duruyor; yeniden doldurma.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

> **NOT (2026-09-16, sahip kararı):** bu bölüm **aracın yazdığı hâliyle** duruyor ve **hiçbir fiil yasak değil**; kullanımla ölçülecek (REC-313: `query` 5 soruda 2 yanlış 2 eksik, tek koşum, eğilim değil). `graphify-out/` üretilmiş artefakttır (`.gitignore`): her makinede bir kez `graphify extract . --code-only` koşulur, yoksa kancalar sessiz kalır (fail-open). ⚠`affected` **parantez gerektirir**: `productRoute` → "No unique node match", `productRoute()` → doğru cevap.
