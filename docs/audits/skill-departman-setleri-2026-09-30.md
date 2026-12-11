# Departman × çalışan türü skill setleri (SKILL_ATAMASI taslağı, 2026-09-30)

Kimin için: HARİTA'nın çalışan tanımı üreticisi (girdi) ve OPS (onay). Yazan: YETENEK. Bu belge hüküm değil öneridir: her departman kendi bölümünü okuyup "bu set işime yarar mı" diye cevaplayacak.

## 1. Bu belge ne

Müdür modelinde (execution-method-standard §10) bir departman penceresi işi dört tür çalışana böler: Araştırmacı, Uygulayıcı, Çürütücü, Doğrulayıcı. Çalışanlar küçük pencereli modellerle (Haiku, Sonnet 200K) açılıyor ve ölçtüğümüz kadarıyla orada skill listesi kırpılıyor: adı görünüyor, açıklaması görünmüyor. Bu belge her departman ve her çalışan türü için hangi skill'lerin çalışanın tanımına doğrudan yüklenmesini (ön yükleme) önerdiğimi, hangilerinin gerektiğinde adıyla çağrılmasını önerdiğimi ve hangilerinin neden bekletildiğini yazar.

## 2. Nasıl seçtim (kurallar)

1. **Ücretsiz sınıf.** Yalnız SKILL.md'si okunup ücretsiz çıkanlar girdi. Ücretli ve belirsiz olanlar (Bright Data, Codex, Sentry, NotebookLM) sonraya bırakıldı.
2. **Ön yükleme sınırı.** Bir sette en çok 8 skill ve toplam 35 KB. Ön yükleme skill gövdesini çalışanın bağlamına koyar; 35 KB kabaca 9 bin jeton, 200K pencerenin yüzde 4,5'u (bayt/4 tahmini, jeton olarak ölçülmedi). Tek başına 20 KB'ı aşan skill ön yüklenmez.
3. **Ağır denetim skill'leri yalnız Doğrulayıcı ve Çürütücü türünde.** Uygulayıcıya ve Araştırmacıya yalnız işini kısa yoldan anlatan skill'ler girer.
4. **Kapı eylemi yapan skill çalışana verilmez.** ship, land-and-deploy, git-commit, qa, gstack-qa kendi commit'ini ya da birleştirmesini yapar; §10.4'e göre birleştirme, canlıya yazma ve ayar müdürün işi.
5. **Orkestrasyon skill'leri çalışana verilmez.** multi-agent, maestro, llm-council, agy-orchestrate çalışanı yöneten müdürün ve ekip liderinin aracı; çalışan tek parça iş yapar.
6. **Bilinen kusuru olan skill'de kusur yazılır.** Kusuru işi yanıltacak olanlar (diff-review: işlenmiş dalda boş dönüyor) set dışında bekler; zararsız olanlar (plan-challenger, verify-before-done atıfları) sette kalır, kusur satırda yazılı.
7. **Aynı işe talip skill'lerden biri yan yana koşum olmadan seçilmez.** Dört denetim skill'i, careful/freeze/guard üçlüsü "bekleyen" tablosunda durur.
8. **Kaynak işareti.** Skill adının yanındaki "y" harfi: departman kendi raporunda o skill'i anmadı, ben SKILL.md okumasından ekledim. İşaretsiz olanı departman kendisi andı.

## 3. Bu belgenin dayandığı ölçümler

| Ölçüm | Sonuç |
|---|---|
| Listede açıklamasız skill, 1M pencere (`claude-sonnet-5-5[1m]`, bütçe ayarı 0,02) | 0 / 138 |
| Aynı ölçüm, Haiku 4.5 (200K) | 103 / 138 açıklamasız (proje skill'lerinin 30 / 42'si) |
| Aynı ölçüm, Sonnet 5.5 200K | 113 / 138 açıklamasız (proje skill'lerinin 37 / 42'si) |
| ⭐KESİN sayım, 10-01 (oturum dökümündeki `skill_listing` eki satır satır; `scripts/hijyen/skill-listesi-say.cjs`; yukarıdaki üç satır modelin kendi sayımıydı) | Haiku 4.5 (200K): 159 skill, 128 açıklamasız, **proje 32 / 45 açıklamasız (%71)**. Sonnet 5.5 düz ve [1m]: 159 skill, 3 açıklamasız, **proje 0 / 45 açıklamasız** |
| Listede açıklaması görünmeyen skill'i adıyla çağırma (`Skill(skill="verify-before-done")`), Haiku 200K ve Sonnet 200K, yeni süreç | İkisinde de başarılı: araç çağrısı yapıldı, "Launching skill" döndü |
| Ad çakışması | `supabase` (proje 19K, eklenti 13K) ve `scrape` (kullanıcı 26K, Bright Data 5K); `skills:` alanının hangisini çözdüğü ölçülmedi |

Sonuç: çalışan bir skill'i adıyla çağırabiliyor, ama ne zaman çağıracağını bilmesi gerekiyor. Bu yüzden iki katman var: **ön yükle** (kısa ve kritik, çalışan hiç karar vermeden bilir) ve **adıyla çağır** (ağır ya da nadir, çalışanın görevinde adı geçmeli). Ön yüklemenin çalışanın davranışını gerçekten değiştirip değiştirmediği ölçülmedi, §8'deki ölçüm bunun için.

**Kural (OPS hükmü, 10-01): Haiku (200K) çalışana skill'e bağlı iş verilmez; verilecekse skill adı müdürün görev metninde AÇIKÇA yazılır ya da `skills:` ile ön yüklenir.** Sonnet çalışanlarda proje skill'leri tam görünür.

## 4. Setler

Sütunlar: **Ön yükle** = çalışan tanımının `skills:` alanına girer (toplam KB altta). **Adıyla çağır** = ön yüklenmez, görev metninde adı geçer. **Bekleyen** = şimdilik verilmiyor, nedeni yazılı. Boş satır: o türe skill önerilmiyor.

### ADMIN

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y), venthub-architecture (6,5K, y) | 11,9K | codebase-navigation (9,0K, y), web-platform-baseline (10,5K, y) | — |
| Uygulayıcı | i18n-conventions (14,2K), venthub-architecture (6,5K, y), vercel-composition-patterns (4,8K, y) | 11,3K | create-migration (6,3K), vercel-react-best-practices (9,1K, y), ui-ux-pro-max (13,6K), testing (12,2K, y), debugging (13,0K, y), react-modern (11,0K, y), typescript-strict (10,0K, y), observability (8,6K, y), api-design (10,0K, y) | — |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K) | 0,0K | chimera (12,9K, y), bug-hunter (12,3K, y), security-scanner (8,5K, y), data-governance (9,3K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K, y), web-design-guidelines (4K, y), webapp-testing (3,9K, y), accessibility (14,5K, y) | 34,9K | code-review (9,6K, y) | diff-review: REC-514 kapanınca eklenir (ADMIN doğrulayıcı "evet") |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **vercel-react-best-practices** — UYARI: server-cache-lru (istekler-arası önbellek) kural 12 tenant+lang anahtar şartıyla çelişebilir.
- **ui-ux-pro-max** — UYARI: jenerik stil reçetesi, ikinci bir design-system/MASTER.md kaynağı açar.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.
- **web-design-guidelines** — UYARI: her incelemede GitHub raw URL'den uzak kural metni çeker.
- **webapp-testing** — UYARI: örnekler npm run dev; VentHub pnpm kullanır.
- **accessibility** — not: SKILL.md düzeltme akışı tarif ediyor; Doğrulayıcı yalnız ölçer, düzeltmez (§10.3)

### ALTYAPI

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K), investigate (6K, y) | 6,0K | fallow (16,4K), research-web (7,3K, y), codebase-navigation (9,0K, y), tech-stack (9,4K, y) | — |
| Uygulayıcı | create-migration (6,3K), testing (12,2K, y) | 12,2K | debugging (13,0K, y), node-modern (10,3K, y), observability (8,6K, y), tech-stack (9,4K, y), database-migrations (6,8K, y), calisma-kopyasi-sil (6,5K) | — |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K) | 0,0K | chimera (12,9K, y), bug-hunter (12,3K, y), security-scanner (8,5K, y), data-governance (9,3K, y), database-migrations (6,8K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), code-review (9,6K, y) | 9,6K | — | venthub-enterprise-audit: dört denetim skill'i aynı işe talip; yan yana koşum yapılmadan biri seçilmez; venthub-auditor: aynı kıyas; venthub-20-eksen-denetimi: aynı kıyas; venthub-global-rontgen: aynı kıyas; ayrıca bayat yol/araç adları; diff-review: REC-514 kapanınca eklenir |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **fallow** — not: yalnız rapor modunda kullan; fix --yes package.json yazar, kurulum önerisi npm install -g (proje pnpm)
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### ARAC

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y), investigate (6K) | 5,4K | research-web (7,3K, y), codebase-navigation (9,0K, y), tech-stack (9,4K, y) | — |
| Uygulayıcı | — | — | mcp-builder (9,1K, y) | wrongstack-kanban: müdür düzeyi: çalışan başka pencereye yazmaz, kartı müdür yönetir (§10.4, belge §6); wrongstack-mailbox-mcp: müdür düzeyi: pencereler arası posta çalışanın işi değil; örnek yapılandırmada --admin ve mcp_use var (§10.4); guard: careful, freeze, guard üçlüsü kıyas bekliyor; careful: aynı kıyas; freeze: aynı kıyas |
| Çürütücü | plan-challenger (14,6K), chimera (12,9K, y) | 12,9K | bug-hunter (12,3K, y), security-scanner (8,5K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), code-review (9,6K, y) | 9,6K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### BLOG

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | research-web (7,3K, y) | 7,3K | — | — |
| Uygulayıcı | — | — | diagram (16K), write-seo-geo-content (21,9K, y), rehber-yayin (6,6K) | — |
| Çürütücü | plan-challenger (14,6K) | 14,6K | — | — |
| Doğrulayıcı | verify-before-done (12,5K) | 10,3K | write-seo-geo-content (24,2K, y) | — |

Bu bölümdeki skill'lerde dikkat:

- **diagram** — UYARI: ./diagrams/ repo köküne yazar, docs/README haritasında yeri yok.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### EDGE

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y), investigate (6K, y) | 11,4K | codebase-navigation (9,0K, y) | — |
| Uygulayıcı | create-migration (6,3K), testing (12,2K, y) | 12,2K | supabase (18,8K), debugging (13,0K, y), typescript-strict (10,0K, y), node-modern (10,3K, y), observability (8,6K, y), api-design (10,0K, y), payments-webhooks (6,6K, y), database-migrations (6,8K, y) | — |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K, y) | 14,4K | chimera (12,9K, y), bug-hunter (12,3K, y), security-scanner (8,5K, y), data-governance (9,3K, y), database-migrations (6,8K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), code-review (9,6K, y) | 9,6K | payments-webhooks (6,6K, y) | venthub-global-rontgen: bayat yol ve araç adları (src/app/products/[slug] yok, npm run build), edge fonksiyonlarına dair tek madde var; bağımsız doğrulayıcı UYMAZ dedi; diff-review: REC-514 kapanınca eklenir (edge için D11 yanlış alarmı düzelmeli) |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **supabase** — ad çakışması: proje supabase (19K) ile eklenti supabase:supabase (13K); alanın hangisini çözdüğü ölçülmedi · UYARI: statik client örneği PPR'a atıf yapıyor, projede PPR kullanılmıyor.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### GEO-SEO

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K), search-console (12,5K) | 0,0K | research-web (7,3K, y), web-platform-baseline (10,5K, y), geo-fundamentals (7K, y), write-seo-geo-content (24,2K, y), seo-olcum (4,2K) | — |
| Uygulayıcı | — | — | web-performance (6,4K, y), geo-fundamentals (7K, y), dizin-takip (6,8K) | — |
| Çürütücü | plan-challenger (14,6K), chimera (12,9K, y) | 12,9K | bug-hunter (12,3K, y), write-seo-geo-content (24,2K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), code-review (9,6K, y) | 9,6K | accessibility (14,5K, y), web-performance (6,4K, y) | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **search-console** — UYARI: OAuth "oob" akışı Google'da kapatılmış olabilir (doğrulanmadı); açıklamadaki Core Web Vitals gövdede yok.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.
- **accessibility** — not: SKILL.md düzeltme akışı tarif ediyor; Doğrulayıcı yalnız ölçer, düzeltmez (§10.3)

### HARITA

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K) | 0,0K | graphify (43,1K), codebase-navigation (9,0K, y) | — |
| Uygulayıcı | — | — | — | document-generate: commit ve push adımı var, sabit Co-Authored-By yazıyor, docs/ harita cetvelini atlıyor; uyarlanmadan verilmez; document-release: commit ve push yapıyor, VERSION ve TODOS.md varsayıyor, CLAUDE.md düzenliyor; uyarlanmadan verilmez |
| Çürütücü | plan-challenger (14,6K) | 14,6K | — | — |
| Doğrulayıcı | verify-before-done (12,5K) | 10,3K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### I18N

I18N'in rapor dosyası yok; set yalnız SKILL.md okumasına dayanıyor. Departman penceresi açılınca kendi ekini yazacak.

İstisna: plan-challenger — SKILL.md Başlık 5 (i18n paritesi, design token) I18N planlarına uyuyor; eşleme dosyasında I18N için yazılı değildi, doğrulayıcıdan geçmedi.

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y) | 5,4K | codebase-navigation (9,0K, y), web-platform-baseline (10,5K, y) | — |
| Uygulayıcı | i18n-conventions (14,2K, y), testing (12,2K, y) | 26,4K | debugging (13,0K, y) | — |
| Çürütücü | plan-challenger (14,6K, y), chimera (12,9K, y) | 27,5K | bug-hunter (12,3K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K, y), i18n-conventions (14,2K, y) | 26,7K | code-review (9,6K; 35 KB bütçesi için ön yüklenmez, görev metninde adı yazılır, YTN-18) | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### KATALOG

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K) | 0,0K | research-web (7,3K, y), codebase-navigation (9,0K, y) | pdf: K15: PDF doğrudan açılmaz, önce KAYNAK DİZİNİ; verilirse çalışan kural 15'i çiğneyebilir |
| Uygulayıcı | — | — | xlsx (8,5K), supabase (18,8K) | — |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K) | 0,0K | chimera (12,9K, y), bug-hunter (12,3K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), code-review (9,6K, y) | 9,6K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **xlsx** — not: açıklaması database pipeline ve tek başına betik için tetiklenmesin diyor; teslimatın elektronik tablo olduğu işlerde kullan
- **supabase** — ad çakışması: proje supabase (19K) ile eklenti supabase:supabase (13K); alanın hangisini çözdüğü ölçülmedi · UYARI: statik client örneği PPR'a atıf yapıyor, projede PPR kullanılmıyor.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### MEVZUAT

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | pdf (8,2K), research-web (7,3K, y) | 7,3K | — | notebook-navigator: ücret sınıfı belirsiz (NotebookLM Google hesabı); ücretli ve belirsiz olanlar sonraya bırakılıyor |
| Uygulayıcı | — | — | — | — |
| Çürütücü | plan-challenger (14,6K) | 14,6K | — | — |
| Doğrulayıcı | verify-before-done (12,5K) | 10,3K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **pdf** — UYARI: KATALOG kuralı PDF'i doğrudan taramayı yasaklar, önce KAYNAK DİZİNİ.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### OPS

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y) | 5,4K | codebase-navigation (9,0K, y) | — |
| Uygulayıcı | — | — | — | to-issues: D2: yerel task.md yazıyor, Linear kaydı açmıyor |
| Çürütücü | plan-challenger (14,6K) | 14,6K | — | llm-council: orkestrasyon skill'i; müdür ve ekip lideri kullanır, çalışana verilmez (kural 5); prd-complexity-audit: NotebookLM ikizi ve çok-ajanlı Workflow bağımlılığı; müdür düzeyi |
| Doğrulayıcı | verify-before-done (12,5K) | 10,3K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

### SATIS

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K, y) | 5,4K | research-web (7,3K, y), codebase-navigation (9,0K, y) | supabase-postgres-best-practices: supabase eklentisi bu makinede etkin değil, skill çözülmüyor (YTN-8, 10-01); projeye alınırsa ya da eklenti açılırsa eklenir |
| Uygulayıcı | create-migration (6,3K), testing (12,2K, y) | 12,2K | supabase (18,8K), debugging (13,0K, y), typescript-strict (10,0K, y), api-design (10,0K, y), payments-webhooks (6,6K, y) | supabase-postgres-best-practices: aynı neden (YTN-8, 10-01) |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K) | 0,0K | chimera (12,9K, y), bug-hunter (12,3K, y), security-scanner (8,5K, y), data-governance (9,3K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K, y), webapp-testing (3,9K), code-review (9,6K, y) | 22,1K | payments-webhooks (6,6K, y) | diff-review: REC-514 kapanınca eklenir (SATIS doğrulayıcı listesinde) |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **supabase** — ad çakışması: proje supabase (19K) ile eklenti supabase:supabase (13K); alanın hangisini çözdüğü ölçülmedi · UYARI: statik client örneği PPR'a atıf yapıyor, projede PPR kullanılmıyor.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.
- **webapp-testing** — UYARI: örnekler npm run dev; VentHub pnpm kullanır.

### TASARIM

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | venthub-tasarim-dili (11,4K) | 0,0K | web-platform-baseline (10,5K, y) | — (browse çıkarıldı: filo kuralı tarayıcı yalnız claude-in-chrome, OPS onayı 20 Kasım, YTN-59) |
| Uygulayıcı | typography (7,3K), venthub-tasarim-dili (11,4K), react-modern (11,0K, y) | 11,0K | ui-ux-pro-max (13,6K, y), design-dna (8,3K, y) | — |
| Çürütücü | plan-challenger (14,6K), web-design-guidelines (4K) | 18,6K | — | — |
| Doğrulayıcı | verify-before-done (12,5K), accessibility (14,5K), webapp-testing (3,9K, y) | 3,9K | panel-gezinme (14,5K), site-gorsel-inceleme (20,6K), site-yolculuk-denetimi (19,8K) | — |

Bu bölümdeki skill'lerde dikkat:

- **browse** — UYARI: Windows'ta Aside yok, bun ile yerel tarayıcı derlemesi ister; ~/.gstack telemetri.
- **ui-ux-pro-max** — UYARI: jenerik stil reçetesi, ikinci bir design-system/MASTER.md kaynağı açar.
- **design-dna** — UYARI: üretim aşaması serbest HEX/CSS HTML yazar, kural 8 ile çelişir.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **web-design-guidelines** — UYARI: her incelemede GitHub raw URL'den uzak kural metni çeker.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.
- **accessibility** — not: SKILL.md düzeltme akışı tarif ediyor; Doğrulayıcı yalnız ölçer, düzeltmez (§10.3)
- **webapp-testing** — UYARI: örnekler npm run dev; VentHub pnpm kullanır.
- **panel-gezinme** — YTN-55 (13 Kasım 2026): Design Venthub New kiracı panelini yalnız claude-in-chrome ile gezer; Doğrulayıcı panel turunda adıyla çağırır, tuzak listesini TASARIM besler.
- **site-gorsel-inceleme** — YTN-58 (20 Kasım 2026, OPS-340): önizleme sitesinin ve panelinin şablonlarını yalnız claude-in-chrome ile gezip görsel tasarım ve UI/UX bulgularını 1-5 puanla raporlar; salt rapor (düzeltme, commit ve Design'a yazma yok). Doğrulayıcı görsel inceleme turunda adıyla çağırır; bakış listesini TASARIM besler. gstack design-review ve qa-only'den yalnız denetim maddeleri alındı.
- **site-yolculuk-denetimi** — TSR-45 (25 Kasım 2026, OPS emri): önizleme sitesinde sekiz sabit müşteri yolculuğunu (ana sayfadan modele, arama, Hesapla, föy/CAD, karşılaştırma, teklif formu, sepetten ödemeye) yalnız claude-in-chrome ile yürütür; tamam/yarım/terk, tık sayısı ve takılmayı NN/g 10 sezgisiyle zip × senaryo tablosuna yazar. Gönder ve Öde'ye basılmaz. Doğrulayıcı yolculuk turunda adıyla çağırır; senaryo listesini TASARIM besler.

### URUN

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | codegraph (5,4K), investigate (6K, y), venthub-architecture (6,5K, y) | 12,5K | codebase-navigation (9,0K, y), web-platform-baseline (10,5K, y) | — |
| Uygulayıcı | i18n-conventions (14,2K), venthub-tasarim-dili (11,4K), venthub-architecture (6,5K, y) | 6,5K | vercel-composition-patterns (4,8K, y), vercel-react-best-practices (9,1K, y), threejs-webgl-performance (22,4K, y), testing (12,2K, y), debugging (13,0K, y), react-modern (11,0K, y), typescript-strict (10,0K, y), observability (8,6K, y) | — |
| Çürütücü | plan-challenger (14,6K), supabase-security (14,4K) | 0,0K | chimera (12,9K, y), bug-hunter (12,3K, y) | — |
| Doğrulayıcı | verify-before-done (12,5K), accessibility (14,5K), web-design-guidelines (4K, y), webapp-testing (3,9K) | 4,0K | canary (52K, y), benchmark (28,6K, y), code-review (9,6K, y), web-performance (6,4K, y) | diff-review: REC-514 kapanınca eklenir (URUN doğrulayıcı "evet") |

Bu bölümdeki skill'lerde dikkat:

- **codegraph** — not: kod tarafı olmayan departmanlarda kısmen uyar (HARITA: yalnız scripts/belge)
- **vercel-react-best-practices** — UYARI: server-cache-lru (istekler-arası önbellek) kural 12 tenant+lang anahtar şartıyla çelişebilir.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **supabase-security** — not: migration YAZIM kılavuzu; RLS çürütmesini plan-challenger da kapsıyor, departmanın yetkisine göre değerlendir · UYARI: ön koşulda GEMINI.md, "Kural 25" gibi bayat numara atfı.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.
- **accessibility** — not: SKILL.md düzeltme akışı tarif ediyor; Doğrulayıcı yalnız ölçer, düzeltmez (§10.3)
- **web-design-guidelines** — UYARI: her incelemede GitHub raw URL'den uzak kural metni çeker.
- **webapp-testing** — UYARI: örnekler npm run dev; VentHub pnpm kullanır.
- **canary** — UYARI: raporları repo içi .gstack/canary-reports'a yazar.
- **benchmark** — UYARI: raporu repo içi .gstack/benchmark-reports'a yazar, kendi telemetrisi var.

### YETENEK

| Tür | Ön yükle | Toplam | Adıyla çağır | Bekleyen (neden) |
|---|---|---|---|---|
| Araştırmacı | — | — | find-skills (7,4K), task-observer (7,4K, y), research-web (7,3K, y) | — |
| Uygulayıcı | — | — | skill-creator (32,4K) | skills-creator: D9 kapanınca eklenir (.agent ağacına yazıyor) |
| Çürütücü | plan-challenger (14,6K) | 14,6K | — | — |
| Doğrulayıcı | verify-before-done (12,5K) | 10,3K | — | — |

Bu bölümdeki skill'lerde dikkat:

- **find-skills** — UYARI: "npx skills add -g -y" onaysız global kurulum önerir.
- **task-observer** — UYARI: kendi durum katmanı (docs/skill-gozlemleri/, son-inceleme.txt) getirir; "OPS-AUDIT şeridi" adı bayat.
- **plan-challenger** — kusur: D7: cetvel olarak emekli CONTEXT.md ve 31 madde diyor, olmayan codegraph_impact aracını anıyor (33 kullanımda işledi) · UYARI: cetvel olarak emekli CONTEXT.md §14'e atıf var.
- **verify-before-done** — kusur: D8: kapsam listesi depoda olmayan testing/debugging/git-flow skill'lerine gönderiyor (zararsız) · UYARI: "Skills in scope" testing/debugging/git-flow adları bu depoda yok.

## 5. Bekleyenler ve bilinen kusurlar

| Skill | Kusur ya da engel | Kapanış yolu |
|---|---|---|
| diff-review | Yalnız çalışma ağacındaki `git diff HEAD`'e bakıyor; işlenmiş dalda boş dönüyor. `.md`, `.json`, `.yml` dosyalarını hiç taramıyor. Edge fonksiyonlarındaki meşru `SUPABASE_SERVICE_ROLE_KEY` kullanımını engelleyici hata sayıyor. SKILL.md'deki `useSearchParams` kuralı betikte yok. | REC-514 (D1, D10, D11), sabotaj testiyle kanıtlı düzeltme |
| plan-challenger | Cetvel olarak emekli CONTEXT.md ve "31 madde" diyor; olmayan `codegraph_impact` aracını anıyor. 45 günde 33 kez kullanıldı ve işledi. | D7, REC-514 kuyruğu, ayrı PR |
| verify-before-done | Kapsam listesi depoda olmayan üç skill'e (testing, debugging, git-flow) gönderiyor. **KAPANDI (WrongStack alımı 2. paket: testing, debugging, git-flow depoya geldi).** | D8, REC-519 alma adımı |
| skills-creator | Yeni skill'i `.agent/skills` altına yazıyor. | D9, REC-514 kuyruğu |
| Denetim dörtlüsü (venthub-enterprise-audit, venthub-auditor, venthub-20-eksen-denetimi, venthub-global-rontgen) | Aynı işe talip; "aynı iş" yan yana koşumla kanıtlanmadan biri seçilmez. global-rontgen'de ayrıca bayat yol ve araç adları var. | Yan yana koşum (ayrı iş, ALTYAPI ile) |
| careful, freeze, guard | Üçlü aynı kanca alanında; kıyas bekliyor. | ARAÇ ile yan yana koşum |
| document-generate, document-release | Commit ve push yapıyor, CLAUDE.md düzenliyor. HARİTA yazma alanı. | Uyarlama, HARİTA ile |

## 6. WrongStack skill'lerinin bağlanması (YTN-11, 2026-10-03)

Ölçüm (OPS, 10-03): 10-01'de alınan 15 WrongStack skill'inden 14'ü hiçbir çalışan tanımında yoktu (yalnız verify-before-done 15 tanımda); son 10 günde oturum dökümlerinde Skill çağrısı verify-before-done 3, code-review 1, kalan 13 skill 0. Kök: bu belgenin setleri skill'ler gelmeden ÖNCE yazılmıştı, eski §6 yalnız öneri tablosuydu ve hiçbir mekanik onu sete çevirmedi. PR 3'ün dokuz skill'i (security-scanner, typescript-strict, codebase-navigation, react-modern, data-governance, api-design, observability, node-modern, web-platform-baseline) aynı sebeple bağsızdı; onlar da burada. Boyutlar diskteki SKILL.md'dir (eski tablodaki tahminler küçüktü; uyarlama ekleriyle code-review 9,0K, bug-hunter 18,0K oldu).

**Karar kuralı:** ön yükleme her açılışta çalışanın bağlamına girer, bu yüzden yalnız o türün hemen her işinde lazım olan ve setin 35 KB bütçesine sığan skill ön yüklenir; koşullu ya da sığmayan skill çalışan tanımının gövdesindeki "adıyla çağır" satırına girer. Müdür düzeyi skill çalışana verilmez (set kuralları 4 ve 5, §10.4). Hangisinin gerçekten kullanıldığı 8 Ekim denemesinde ölçülür (§8.1); kullanılmayan çıkarılır.

### 6.1 Çalışan setlerine girenler (15 skill)

| Skill | Tür | Ön yükle (departman) | Adıyla çağır (departman) | Neden |
|---|---|---|---|---|
| code-review (9,6K) | Doğrulayıcı | ALTYAPI, ARAC, EDGE, GEO-SEO, I18N, KATALOG, SATIS | ADMIN, URUN | Bağımsız ikinci okuma (diff, doğruluk, güvenlik); verify-before-done iddiaları ölçer, code-review kodu okur. ADMIN ve URUN setleri 31 KB dolu, orada adıyla çağır. |
| chimera (12,9K) | Çürütücü | ARAC, GEO-SEO, I18N | ADMIN, ALTYAPI, EDGE, KATALOG, SATIS, URUN | Değişikliği şiddet sıralı hata raporuna çevirir (plan-challenger planı, chimera diff'i çürütür). Çürütücü setleri supabase-security ile dolu olan altı departmanda adıyla çağır. |
| bug-hunter (12,3K) | Çürütücü | — | ADMIN, ALTYAPI, ARAC, EDGE, GEO-SEO, I18N, KATALOG, SATIS, URUN | 18,0K: plan-challenger ile birlikte 35 KB bütçeye ancak sığıyor ve her çürütme kusur avı değil; hepsinde adıyla çağır. |
| security-scanner (8,5K) | Çürütücü | — | ADMIN, ALTYAPI, ARAC, EDGE, SATIS | Sır, enjeksiyon, bağımlılık açığı taraması; koşullu iş, çürütücü setleri dolu: adıyla çağır. |
| data-governance (9,3K) | Çürütücü | — | ADMIN, ALTYAPI, EDGE, SATIS | KVKK, saklama, RLS sahipliği; yalnız veri dokunan işte: adıyla çağır. |
| testing (12,2K) | Uygulayıcı | ALTYAPI, EDGE, I18N, SATIS | ADMIN, URUN | Her kod değişikliğinde (önce kırmızı, eşik düşürme ve skip yasak): odası olan dört departmanda ön yükle, ADMIN ve URUN dolu: adıyla çağır. |
| debugging (13,0K) | Uygulayıcı | — | ADMIN, ALTYAPI, EDGE, I18N, SATIS, URUN | Yalnız "nedeni bilinmeyen bozukluk" işinde, her görevde değil: adıyla çağır. |
| react-modern (11,0K) | Uygulayıcı | TASARIM | ADMIN, URUN | TASARIM uygulayıcı React yazar ve odası var: ön yükle; URUN ve ADMIN dolu: adıyla çağır. |
| typescript-strict (10,0K) | Uygulayıcı | — | ADMIN, EDGE, SATIS, URUN | Depo zaten `any` yasağı ve tip kapısıyla korunuyor; tip hatası işinde adıyla çağır. |
| node-modern (10,3K) | Uygulayıcı | — | ALTYAPI, EDGE | Betik/CJS işinde; bizde CommonJS korunur: adıyla çağır. |
| observability (8,6K) | Uygulayıcı | — | ADMIN, ALTYAPI, EDGE, URUN | Log, Sentry, izleme işi koşullu: adıyla çağır. |
| api-design (10,0K) | Uygulayıcı | — | ADMIN, EDGE, SATIS | Yeni endpoint ve hata sözleşmesi işi koşullu: adıyla çağır. |
| research-web (7,3K) | Araştırmacı | BLOG, MEVZUAT | ALTYAPI, ARAC, GEO-SEO, KATALOG, SATIS, YETENEK | 18,2K (20K sınırına yakın). MEVZUAT ve BLOG'da işin kendisi web araştırması: ön yükle (BLOG araştırmacısı bu yüzden yeni dosya). Diğerlerinde adıyla çağır. |
| codebase-navigation (9,0K) | Araştırmacı | — | ADMIN, ALTYAPI, ARAC, EDGE, HARITA, I18N, KATALOG, OPS, SATIS, URUN | codegraph skill'i zaten ön yüklü ve aynı işe talip; yan yana koşum olmadan ön yüklenmez (set kuralı 7): adıyla çağır. |
| web-platform-baseline (10,5K) | Araştırmacı | — | ADMIN, GEO-SEO, I18N, TASARIM, URUN | Tarayıcı desteği ve modern CSS sorusu koşullu: adıyla çağır. |

`verify-before-done` değişmedi: 15 doğrulayıcı tanımında ön yüklü; "depoda olmayan üç skill'e gönderiyor" kusuru kapandı (testing, debugging, git-flow depoda).

### 6.2 Müdür çekirdeği (çalışan tanımına girmez)

Bunlar departman penceresinin (müdürün) kendi aracıdır; `Skill` aracıyla adıyla çağrılır, `.claude/agents` tanımlarına yazılmaz. Liste makine okur: JSON `mudurCekirdegi` alanı. **`skill-bagli.test.ts` her `.claude/skills` klasörünün ya bir sette ya bu listede olmasını ister**; yeni skill gelince bağsız kalamaz.

| Skill | Departman müdürleri | Ne için |
|---|---|---|
| wrongstack-kanban (24,9K) | HEPSİ (15 departman) | Kart açma, havuzdan iş alma, kanıt komutuyla Done müdürün işi (karar 219); çalışan başka pencereye yazmaz (§10.4). |
| wrongstack-mailbox-mcp (10,5K) | HEPSİ (15 departman) | Kapalı pencereye mesaj müdürün işi; açık pencereye SendMessage. Örnek yapılandırmada --admin ve mcp_use var (§10.4). |
| multi-agent (19,9K) | HEPSİ (15 departman) | İşi çalışanlara bölme, görev metni, sonuç birleştirme: çalışanı yöneten müdürün aracı (set kuralı 5). |
| prompt-engineering (9,4K) | YETENEK, ARAC, HARITA, OPS | Görev metni, ajan tanımı ve skill açıklaması yazarken; çalışan metin yazmaz, müdür yazar. |
| git-flow (9,7K) | HEPSİ (15 departman) | Commit, PR, rebase, geri alma: kapı eylemi müdürün (set kuralı 4); çalışan commit atmaz. |
| refactor-planner (17,1K) | ADMIN, ALTYAPI, ARAC, EDGE, HARITA, I18N, KATALOG, SATIS, URUN | Çok dosyalı yeniden düzenleme planı (plan yazar, uygulamaz): müdür planlar, uygulayıcı dar dosya kümesini yazar. |
| sdd (10,8K) | ADMIN, ALTYAPI, ARAC, EDGE, HARITA, I18N, KATALOG, SATIS, URUN, OPS | Spec ve görev grafiği: planlama müdür düzeyinde; çalışana hazır kabul ölçütüyle bölünmüş iş gider. |
| mnemosyne (13,7K) | ARAC | Sage hafıza bakımı (ARC-23): silme/arşiv yalnız öneri olarak dosyalanır; bakımı ARAÇ müdürü başlatır, sonucu OPS onaylar. |
| maestro (12,8K) | ADMIN, ALTYAPI, ARAC, EDGE, HARITA, I18N, KATALOG, SATIS, URUN | Bölünebilir büyük değişiklik dalgaları: orkestrasyon, ekip lideri düzeyi (set kuralı 5). |
| agy-orchestrate (12,9K) | ALTYAPI, ARAC, HARITA | Geniş tarama için agy filosu: orkestrasyon, ekip lideri düzeyi (set kuralı 5). |
| git-commit (5,0K) | HEPSİ (15 departman) | Commit atar: kapı eylemi (set kuralı 4). |
| qa (12,6K) | URUN, ADMIN, TASARIM, GEO-SEO | Gerçek tarayıcıda gezip hata düzeltir ve commit atar: kapı eylemi (set kuralı 4). |
| mutasyon-testi (11,8K) | ADMIN, ALTYAPI, ARAC, EDGE, I18N, KATALOG, SATIS, URUN | Mutasyon doğrulayıcısı yazma istisnasıdır (§10.3) ve doğrulayıcı tanımında Write kapalı; ayrı çalışan türü kararına kadar müdür adıyla çağırır (§9 soru 3). |
| notebooklm-sync (11,5K) | HARITA, OPS | Milestone/manuel senkron; NotebookLM kimlik doğrulama gerektirir. |
| orion-cli (9,7K) | HARITA | Doküman hattı komutları (tree, şema üretimi). |
| office-hours (11,4K) | OPS | Fikir/özellik önerisi plandan önce: karar öncesi tartışma, çalışan işi değil. |
| to-prd (3,0K) | OPS | Konuşmayı PRD’ye çevirir: müdür/OPS düzeyi. |
| video-kaynak (4,8K) | OPS | Video bulup NotebookLM’e kaynak ekler: seçimi Recep yapar, çalışan işi değil. |
| calisma-kopyasi-sil (6,5K) | HEPSİ (15 departman) | Çalışma kopyası (worktree, C:/tmp/vh-*) silme akışı (YTN-27, ALTYAPI bilgi paketi): envanter, sahiplik, silme kapısı, ilan, güvenli silme sırası. ALTYAPI uygulayıcı adıyla çağırır (YTN-59). Kuralı yeniden yazmaz, `agac-silme-kapisi.cjs` ve fleet-mechanism-standard madde 30'a işaret eder; yalnız kendi departmanının kopyası, başkasınınki OPS'a liste. Müdür çalıştırır, çalışana ön yüklenmez. |
| ce-uygunluk-dosyasi (6,4K) | MEVZUAT | Firma ürünü için CE uygunluk dosyası taslağı (YTN-26, MVZ-2): girdi özeti, rejim doğrulaması, beyan taslağı, risk çerçevesi, eksik belge listesi. MEVZUAT'ın uygulayıcısı yok; iş müdür penceresinde yürür, çalışana ön yüklenmez. `pdf` girdi (araştırmacıda ön yüklü), `docx` çıktı tarafı (depo dışı kullanıcı skill'i). |

| dizin-takip (6,8K) | GEO-SEO | Yayın sonrası dizin isteği (YTN-41, SEO-84): adres × motor karar tablosu, kota ve kayıt disiplini; müdür çalıştırır, GEO-SEO uygulayıcı adıyla çağırır (YTN-59), ön yüklenmez. |
| design-pencere (9,1K) | OPS | OPS'un Claude Design sohbetini Chrome'dan yönetmesi (YTN-67, OPS-588): sekme, rapor okuma, gönderme, donma, Resume, yeni sohbet devri, yasaklar. Müdür çalıştırır, ön yüklenmez. |
| seo-olcum (4,2K) | GEO-SEO | Arama görünürlüğü ölçümü (YTN-41): SERP, sıra, Trends, rakip kıyası Y2.4; ölçmeden hüküm yok. Müdür çalıştırır, GEO-SEO araştırmacı adıyla çağırır (YTN-59), ön yüklenmez. |
Hiçbir departmana bağlanmayanlar (eski not): docker-deploy, plugin-author, audit-log (bu depoda skill klasörü yok); alınamayan: auto-review (çalıştıracak ana program yok).

## 6.3 İlk dalga (YTN-18, OPS onayı 12 Ekim 2026)

REC-515 aday tablosundan (`docs/audits/skills-dis-tarama-2026-10.md`) OPS onayıyla kurulan altı skill. Hepsi **adıyla çağır** olarak bağlandı
(ön yükleme yok, 35 KB tavanı değişmedi); ön yüklemeye girecek olan, kullanım ölçümü sonrası ayrıca karar ister.

| Skill | Kaynak (lisans) | KB | Bağlandığı setler |
|---|---|---|---|
| web-performance | WrongStack 1.1.0 (MIT) | 6,4 | GEO-SEO/uygulayici, GEO-SEO/dogrulayici, URUN/dogrulayici |
| geo-fundamentals | vudovn/ag-kit (MIT) | 7 | GEO-SEO/uygulayici, GEO-SEO/arastirmaci |
| write-seo-geo-content | onvoyage-ai/gtm-engineer-skills (MIT) | 24,2 | BLOG/uygulayici, GEO-SEO/arastirmaci ve GEO-SEO/curutucu adıyla çağır (YTN-24, OPS onayı 1 Kasım: "İçerik denetimi: E-E-A-T farkı ve anlamsal boşluk" bölümü GEO-SEO denetiminde okunur; ajan tanımı bağını HARİTA HRT-89 ile üretir) |
| tech-stack | WrongStack 1.1.0 (MIT) | 9,4 | ALTYAPI/arastirmaci, ALTYAPI/uygulayici, ARAC/arastirmaci |
| payments-webhooks | WrongStack 1.1.0 (MIT) | 6,6 | SATIS/uygulayici, SATIS/dogrulayici, EDGE/uygulayici, EDGE/dogrulayici |
| database-migrations | WrongStack 1.1.0 (MIT) | 6,8 | ALTYAPI/uygulayici, ALTYAPI/curutucu, EDGE/uygulayici, EDGE/curutucu |

Bağlar çalışan tanımına yalnız "adıyla çağır" notu olarak yansır; GEO-SEO ve BLOG uygulayıcı satırları `uret: false` kaldığı için (HRT-23 karar bekliyor) dosya üretmez.
## 7. Üretici girdisi

Makine okuyan kaynak: `docs/audits/skill-departman-setleri-2026-09-30.json`. HARİTA'nın kart üreticisi her `uret: true` satırı için `.claude/agents/<dept>-<tur>.md` dosyasını üretir; `skills:` alanına `onYukle[].ad` girer. Bu belge ile JSON aynı betikten çıktı, elle düzenlenmez; değişiklik betikte yapılır.

- Satır sayısı: 60 (15 departman × 4 tür). Üretilecek ajan dosyası: 51 (YTN-11 ile 50 → 51: BLOG araştırmacısı research-web ile eklendi). Ön yüklenecek skill olmayan satırlarda `uret: false`, dosya üretilmez. JSON ayrıca `mudurCekirdegi` listesini taşır (§6.2); üretici onu okumaz, `skill-bagli.test.ts` okur.
- `adiylaCagir` ve `bekleyen` alanları `skills:` alanına GİRMEZ. `adiylaCagir` çalışanın görev metnine ya da ajan tanımının gövdesine yazılacak (§9 soru 1).
- `kaynak: "yetenek"` = departman raporunda anılmayan, YETENEK'in eklediği skill. Departman bölümünü okurken bunlara özellikle bakacak.
- `adiylaCagir[].uyari` dolu ise ad çakışması var; o ad `skills:` alanına yazılmaz.

## 8. Ölçüm planı: ön yükleme çalışanı gerçekten değiştiriyor mu

> **Mekanik kısım ÖLÇÜLDÜ (YTN-8, 2026-10-01): `docs/audits/skill-calisan-yukleme-olcumu-2026-10-01.md`.** Aşağıdaki plan "davranışı değiştiriyor mu" kısmı içindir; o hâlâ koşulmadı.

Model kararını (toplama Haiku, yargı Sonnet 5.5) besleyecek sayı budur. Yöntem, işi yapmamış bir ölçücüyle:

1. Aynı dört görev metni (biri her tür için), ön yüklemeli ve ön yüklemesiz iki tanımla, Haiku ve Sonnet 5.5 200K'da beşer kez koşulur.
2. Ölçülen: çalışanın ilk beş araç çağrısı içinde ön yüklü skill'in adımlarına uyup uymadığı (görev metnine skill adı yazılmadan), skill'siz koşumun aynı adımı kendiliğinden yapma oranı.
3. Çıktı: tür başına "ön yükleme davranışı değiştirdi / değiştirmedi" sayısı ve jeton maliyeti. Değiştirmediği yerde ön yükleme kaldırılır, yük azalır.
4. Ön yükleme mekaniğinin kendisi (alan geçerli mi, gövde bağlama giriyor mu) ARAÇ'ın mekanik doğrulamasında.

## 9. Açık sorular

1. **Adıyla çağır katmanı nerede yaşayacak?** Önerim: ajan tanımının gövdesinde tek satır ("Gerektiğinde şu skill'leri Skill aracıyla çağır: …"). OPS "gövde boş" demişti; gövde boş kalırsa müdür her görev metnine adı yazmak zorunda. Karar HARİTA ve OPS'ta.
2. **Ad çakışması.** ÖLÇÜLDÜ (YTN-8, 10-01): aynı ad kullanıcı ve proje düzeyinde varsa `skills:` **kullanıcı düzeyinin** gövdesini yükler (kanarya `scrape`: gelen metin kullanıcı düzeyindeki gstack skill'iydi). `supabase` için proje/eklenti çakışması eklenti etkin olmadığından ölçülemedi. Çözülene kadar ikisi de ön yüklenmiyor; bugün projenin hiçbir skill adı kullanıcı düzeyiyle çakışmıyor.
3. **Mutasyon testi skill'i (REC-535, depoda).** Doğrulayıcının yazma istisnasıdır (§10.3) ama doğrulayıcı tanımlarında `disallowedTools: Edit, Write` var; ayrı bir "mutasyon doğrulayıcısı" türü ya da istisna kararı verilene kadar `mudurCekirdegi` listesinde, müdür adıyla çağırır (YTN-11).
4. **Çalışan modeli.** Bu tasarım 200K çalışan için kurulu. Model Recep'le konuşuluyor; Haiku'da ön yüklemenin işe yaradığı §8 ölçümüyle görülecek.
5. **Departman doğrulaması.** Her departman kendi bölümünü okuyup "işime yarar mı, yarıyorsa neden anmadım" diye cevaplayacak (SORU-neden-onermedin.md). Cevaplar setleri ve skill açıklamalarını düzeltir.

## 10. Doğrulama kaydı

Bu belge yazıldıktan sonra işi yapmamış bağımsız bir doğrulayıcıya (salt-okuma) verildi; SKILL.md dosyalarını kendisi açıp ölçtü. Sonuç: **32 iddia doğrulandı, 4 çelişti, 0 desteksiz, 0 ölçülemedi**; uyum hükmü 14 yerleşimde 6 UYAR, 6 KISMEN, 2 UYMAZ. Beş kusur iddiasının (§5) beşi doğru çıktı; 12 boyut ve 6 toplam sayısı doğru çıktı; ad çakışması yalnız `supabase` ve `scrape`, ikisi de ön yüklemede yok.

Çelişen dört kalem ve yapılan düzeltme:

- **llm-council** OPS Çürütücü setinde "adıyla çağır" idi; kural 5'e aykırı (orkestrasyon çalışana verilmez). Bekleyene alındı.
- **wrongstack-kanban ve wrongstack-mailbox-mcp** ARAÇ Uygulayıcı setinde ön yüklemeydi; §6 ve §10.4 ile çelişiyor (çalışan başka pencereye yazmaz). Bekleyene alındı, ARAÇ Uygulayıcı'nın ön yüklemesi boşaldı.
- **fallow** ALTYAPI Uygulayıcı setinde ön yüklemeydi; category audit, `fix --yes` package.json yazıyor. Araştırmacı setinde "adıyla çağır"a taşındı, rapor modu notuyla.
- **prd-complexity-audit** OPS Çürütücü setinde "adıyla çağır" idi; NotebookLM ikizi ve çok-ajanlı Workflow'a bağlı. Bekleyene alındı.

"Kısmen" ve "uymaz" hükümlerinin işlenişi: EDGE Doğrulayıcı venthub-global-rontgen (bayat yollar) bekleyene; KATALOG Uygulayıcı xlsx (açıklaması pipeline betikleri için tetiklenmesin diyor) ön yüklemeden "adıyla çağır"a; accessibility, supabase-security, codegraph ve fallow için ilgili bölümlerde "dikkat" notu.

## 11. Yeni site Dalga 1 setleri (YTN-69, OPS emri 11 Aralık 2026)

Kaynak: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §2, §4, §5; `execution-method-standard.md` §10. Dalga 1'in işi (plan §4): ÜRÜN katalog okuma servisleri, RSC yükleyicileri, fiyat süzgeci; TASARIM DS çekirdek grupları ve çerez bandı (kontrast); ADMIN `lib/alan` belge/cari/stok ve prototip eşlik testleri; SATIŞ sözleşme testlerinin eksik yarısı ve `lib/odeme`. Dalga 1'de sayfa (UI) yazılmıyor; migration yalnız ALTYAPI'nın ERP PR'larında.

Yorum (OPS'a bildirildi): emirdeki "her rol tdd + testing" ön yükleme bütçesine (35 KB, en fazla 8) her çalışan türünde sığmaz. Uygulayıcıda tdd + testing ön yüklü (kodu yazan tür), doğrulayıcıda testing ön yüklü (test çıktısını okur), araştırmacı ve çürütücüde testing adıyla çağır. kb değerleri bu turda diskten ölçüldü (KiB, 1 ondalık).

| Dept | Tür | Önce (ön yükleme) | Dalga 1 ön yükleme | KB | Adıyla çağır |
|---|---|---|---|---|---|
| ADMIN | araştırmacı | codegraph, venthub-architecture | codegraph | 5,4 | codebase-navigation, web-platform-baseline, testing |
| ADMIN | uygulayıcı | i18n-conventions, venthub-architecture, vercel-composition-patterns | tdd, testing, typescript-strict | 31,1 | vercel-react-best-practices, ui-ux-pro-max, debugging, react-modern, observability, api-design, incremental-implementation, i18n-conventions, vercel-composition-patterns |
| ADMIN | çürütücü | plan-challenger, supabase-security | aynı | 31,8 | chimera, bug-hunter, security-scanner, data-governance, testing |
| ADMIN | doğrulayıcı | verify-before-done, web-design-guidelines, webapp-testing, accessibility | verify-before-done, testing | 30,4 | code-review, web-design-guidelines, webapp-testing, accessibility |
| SATIŞ | araştırmacı | codegraph | codegraph | 5,4 | research-web, codebase-navigation, testing |
| SATIŞ | uygulayıcı | create-migration, testing | tdd, testing, payments-webhooks | 29,9 | supabase, debugging, typescript-strict, api-design, incremental-implementation |
| SATIŞ | çürütücü | plan-challenger, supabase-security | aynı | 31,8 | chimera, bug-hunter, security-scanner, data-governance, testing, payments-webhooks |
| SATIŞ | doğrulayıcı | verify-before-done, webapp-testing, code-review | verify-before-done, testing | 30,4 | payments-webhooks, webapp-testing, code-review |
| ÜRÜN | araştırmacı | codegraph, investigate, venthub-architecture | codegraph, investigate | 11,4 | codebase-navigation, web-platform-baseline, testing |
| ÜRÜN | uygulayıcı | i18n-conventions, venthub-tasarim-dili, venthub-architecture | tdd, testing, react-modern | 33,5 | vercel-composition-patterns, vercel-react-best-practices, threejs-webgl-performance, debugging, typescript-strict, observability, incremental-implementation, i18n-conventions, venthub-tasarim-dili |
| ÜRÜN | çürütücü | plan-challenger, supabase-security | aynı | 31,8 | chimera, bug-hunter, testing |
| ÜRÜN | doğrulayıcı | verify-before-done, accessibility, web-design-guidelines, webapp-testing | verify-before-done, testing | 30,4 | code-review, web-performance, accessibility, web-design-guidelines, webapp-testing |
| TASARIM | araştırmacı | venthub-tasarim-dili | aynı | 11,3 | web-platform-baseline, testing |
| TASARIM | uygulayıcı | typography, venthub-tasarim-dili, react-modern | tdd, testing, venthub-tasarim-dili | 32,2 | ui-ux-pro-max, design-dna, incremental-implementation, typography, react-modern, typescript-strict |
| TASARIM | çürütücü | plan-challenger, web-design-guidelines | aynı | 21,6 | testing, accessibility |
| TASARIM | doğrulayıcı | verify-before-done, accessibility, webapp-testing | testing, accessibility | 31,9 | panel-gezinme, site-gorsel-inceleme, site-yolculuk-denetimi, verify-before-done, webapp-testing |

Gerekçeler:

- **testing, tdd:** plan §5'in kapıları (tip, axe, i18n parite, rota, sunucu HTML, fiyat sızıntısı, sözleşme testleri, görsel karşılaştırma, yetki, migration) test önce yazılan işle kapanır.
- **typescript-strict (ADMIN):** belge/cari/stok alan kodu saf TypeScript; any yasağı plan §2.2.
- **payments-webhooks (SATIŞ):** `lib/odeme` ve ödeme gövdesi sözleşmesi; HMAC, idempotency, tekilleştirme kuralları doğrudan uyuyor.
- **react-modern (ÜRÜN):** RSC yükleyicileri; React 19 ve RSC sınırı kuralları uyuyor (dosyadaki token yolu bayat, aşağıda).
- **accessibility (TASARIM doğrulayıcı):** çerez bandı kontrastı ve DS a11y, axe kapısı §5.2.
- **Ön yüklemeden adıyla çağıra inenler:** i18n-conventions, web-design-guidelines, accessibility (TASARIM dışı), vercel-composition-patterns, typography, code-review, webapp-testing. Dalga 1'de sayfa yazılmıyor; Dalga 2 başında yeniden bütçelenir.
- **Dört rolden tamamen çıkanlar:** venthub-architecture (eski `src/components`, `src/views`, `src/lib/services` yapısını anlatıyor; yeni site `apps/site`), create-migration (Dalga 1'de migration yalnız ALTYAPI'nın, kural 13), canary ve benchmark (yayın sonrası izleme; Dalga 1 kapıları CI'da).

Bütçe: hepsi 35 KB altında, en fazla 3 skill. Bu turda ölçülen eski durum: ADMIN ve ÜRÜN doğrulayıcı setleri diskte 35,6 KB ile tavanı aşıyordu (JSON 34,9 yazıyordu); SATIŞ uygulayıcı, SATIŞ doğrulayıcı ve TASARIM doğrulayıcının toplamKB alanı onYukle toplamıyla tutmuyordu. Üretici (`scripts/belge/ajan-tanimi-uret.cjs`) bütçeyi JSON'daki kb'den okuyor, diskten değil; bu ayrı iş olarak OPS'a önerildi.

tdd kullanıcı düzeyi skill'dir (`~/.claude/skills/tdd`, `~/.agents/skills/tdd` bağı; proje ağacında yok): `KULLANICI_DUZEYI` ve `DIS_BAGIMLILIK` tablosuna eklendi. Alt ajana ön yüklendiği canlı **ölçülemedi** (11 Aralık, `claude -p` oturumunun süresi dolmuştu); ilk Dalga 1 uygulayıcı çağrısında doğrulanır. tdd metni CONTEXT.md'yi (emekli) ve projede olmayan `codebase-design` skill'ini anıyor; müdür, test sınırlarını (plan §5.7) görev metninde verir.

Bayat yol uyarısı (içerik değişmedi, skill-creator ile ayrı iş): i18n-conventions (`src/i18n/dictionaries/*.ts`; yeni site tek `tr.json`/`en.json`, plan §2.7), venthub-tasarim-dili ve react-modern (`src/design-system/tokens.js`; yeni site `apps/site/styles/tokens/`, §2.6), supabase-security (`middleware.ts`, Edge; yeni site `proxy.ts`, Node, §2.10). Kurallar geçerli, dosya yolları değil.

Eksik skill adayları (yazımı yalnız skill-creator ile, ayrı kart):

| Ad | Gerekçe | Plan |
|---|---|---|
| yeni-site-kapilari | §5'in on kapısını tek kontrol listesinde toplar; dört rolün doğrulayıcısına ön yük adayı | §5 |
| yeni-site-sozlesme-testi | ödeme gövdesi, misafir teklif, kupon, hesabım sözleşme testleri ve tazeleme eşliği | §5.7 |
| gorsel-karsilastirma | 1440/390 ekran görüntüsü, sabit veri, piksel eşiği; webapp-testing piksel farkı yapmıyor | §5.8 |
| fiyat-sizinti-kapisi | teklif kipinde fiyatın anonim RSC yükünde ve RPC'de olmadığını tarar | §5.6 |
| i18n-parite (ya da i18n-conventions güncellemesi) | tr.json/en.json anahtar eşitliği, boş değer, sabit metin | §5.3, §2.7 |

Rol kartı Yetenek satırı HARİTA'nın (`scripts/belge/rol-karti-uret.cjs`); bu tabloyla uyumlu tutulması HARİTA'ya iletildi.

