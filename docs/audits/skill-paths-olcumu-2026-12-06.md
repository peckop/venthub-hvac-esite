# Yola bağlı skill (`paths`) ölçümü — 2026-12-06

Kart: YTN-68 (YETENEK panosu). Emir: OPS-604. Yazan: YETENEK.

## KAYNAK / CETVEL

- Önceki karar: 394 (19 Ekim, kazanç küçük ölçüldü, uygulanmadı); `claude-code-yerlesik-ozellikler-2026-10-19.md` satır 192.
- Önceki ölçüm: OPS-176 (5 Aralık): `paths` kullanımı 0. Yük farkı ve davranış ölçülmemişti.
- Bütçe kapısı: `src/__tests__/conformance/skill-yuku-butcesi.test.ts` (oturuma giren alan: `name` + `description` + `argument-hint`).
- Belge: code.claude.com/docs/en/skills (frontmatter tablosu, "Skill paths don't match"). Belge `paths`'li skill'in açılış listesine girip girmediğini, adla çağrıyı ve alt ajan ön yüklemesini **yazmıyor**; bu yüzden davranış deneyle ölçüldü.

## 1. Davranış deneyi (Claude Code 2.1.323, Haiku 4.5, `claude -p`)

Geçici bir git deposunda iki skill: `yolsuz-deneme` (paths yok) ve `yollu-deneme` (`paths: "alt/**"`). Her koşu ayrı oturum; ölçüm oturum dökümündeki `skill_listing` ekinden okundu (modelin kendi beyanı değil).

| Koşu | İstem | `yollu-deneme` açılış listesinde mi | Sonra listeye girdi mi | Gövde yüklendi mi |
|---|---|---|---|---|
| 1 | araç yok | Hayır | — | — |
| 2 | `alt/dosya.txt` oku | Hayır | **Evet** (ikinci `skill_listing` eki, `isInitial: false`, yalnız açıklama) | Hayır |
| 3 | kökteki `kok.txt` oku | Hayır | Hayır | — |
| 4 | "yollu-deneme'yi Skill aracıyla çağır" | Hayır | Hayır | **Hayır**: model skill'i göremedi, yanlış skill'i (`yolsuz-deneme`) çağırdı |
| 5 | kullanıcı `/yollu-deneme` yazdı | Hayır | Hayır | **Hayır**: "bu oturumda yok" cevabı |

**Sonuç:** `paths` açılış yükünü gerçekten düşürüyor (skill listeye hiç girmiyor). Ama eşleşen bir dosyaya Read/Edit/Write ile dokunulana kadar skill **ne modelce ne de kullanıcının eğik çizgi çağrısıyla** bulunuyor. Dokunulunca yalnız açıklaması listeye ekleniyor; gövde normal çağrıyla gelir.

## 2. Yük ölçümü (`.claude/skills`, 79 skill)

Oturum listesine giren toplam (ad + açıklama + argument-hint): **27 008 bayt** (~7 bin belirteç). Bugün `paths` kullanan skill: 0.

En ağır 10 skill ve yola bağlanabilirliği:

| Sıra | Skill | Liste baytı | Tetik dosya mı, iş mi | Yola bağlanabilir mi |
|---|---|---|---|---|
| 1 | maestro | 1 169 | İş türü (çok dosyalı göç) | Hayır |
| 2 | plan-challenger | 1 082 | İş türü (plan çürütme) | Hayır |
| 3 | qa | 948 | İş türü (tarayıcı testi) | Hayır |
| 4 | office-hours | 846 | İş türü (fikir tartışması) | Hayır |
| 5 | venthub-20-eksen-denetimi | 823 | İş türü (denetim) | Hayır |
| 6 | llm-council | 814 | İş türü (konsey) | Hayır |
| 7 | agy-orchestrate | 771 | İş türü (dış ajan filosu) | Hayır |
| 8 | task-observer | 747 | Oturum boyu gözlem | Hayır |
| 9 | video-kaynak | 659 | İş türü (kaynak bulma) | Hayır |
| 10 | i18n-conventions | 528 | Dosya (`src/i18n/**`, JSX) | Sınırda |
| | **Toplam** | **8 387** (listenin %31'i) | | 1 sınırda, 9 hayır |

En ağır 10 skill'in dokuzu bir dosyayla değil bir cümleyle tetikleniyor ("planı çürüt", "qa yap", "konseye sor"). Bunlara yol deseni verilirse koşu 4 ve 5'teki gibi **hiç bulunamazlar**; emirdeki "gereken yerde yüklenmeyen yetenek kabul edilmez" sınırı doğrudan çiğnenir.

Yola gerçekten bağlı olan skill'ler ağır listede değil, hafif uçta:

| Skill | Liste baytı | Önerilebilecek desen |
|---|---|---|
| i18n-conventions | 528 | `src/i18n/**`, `src/**/*.tsx` |
| venthub-architecture | 425 | `src/app/**`, `src/views/**`, `src/components/**` |
| database-migrations | 317 | `supabase/migrations/**` |
| payments-webhooks | 275 | `supabase/functions/**`, `src/lib/services/**` |
| supabase | 259 | `src/lib/**`, `supabase/**` |
| threejs-webgl-performance | 240 | `src/components/products/3d/**` |
| create-migration | 238 | `supabase/migrations/**` |
| supabase-security | 229 | `supabase/migrations/**`, `middleware.ts` |
| react-modern | 149 | `src/**/*.tsx` |
| typescript-strict | 147 | `src/**/*.ts`, `src/**/*.tsx` |
| **Toplam** | **2 807** (listenin %10,4'ü, ~750 belirteç) | |

## 3. Kazanç ve bedel

- **Kazanç üst sınırı:** pencere başına açılışta ~2,8 KB (~750 belirteç). Kod penceresinde (ADMIN, ÜRÜN, EDGE vb.) ilk `src/` dosyası okununca bu skill'ler zaten listeye geri girer; kazanç fiilen yalnız kod okumayan pencerelerde (OPS, YETENEK, BLOG, HARİTA, MEVZUAT) kalır. 1M bağlamda bu %0,08'dir. Liste bütçesi kesmesi 1 Ekim sayımında Sonnet'te yoktu (54 proje skill'inden 0 açıklamasız, `skill-listesi-say.cjs`); bugün yeniden sayılmadı. Kesme yoksa bu kazanç kırpılan bir açıklamayı da kurtarmıyor.
- **Bedel (ölçüldü):** eşleşen dosyaya dokunulmadan skill çağrılamıyor. Somut kırılma örnekleri:
  - `create-migration`: "migration yaz" denince yeni dosya henüz yok; mevcut bir migration okunmadan skill görünmez, tam gerektiği anda kaybolur.
  - `payments-webhooks`, `supabase-security`: plan ya da inceleme aşamasında (dosyaya dokunmadan) çağrılamaz.
  - Alt ajanda eşleşme alt ajanın çalışma dizinine kayıyor (belge); worktree'deki çalışan ajanlarda desenin tutup tutmadığı ayrıca ölçülmeli.
  - Kullanıcının eğik çizgiyle çağırması da düşüyor (koşu 5).

## Hüküm

**Dur.** Emrin koşulu ("kazanç küçük çıkarsa dur ve yaz") gerçekleşti: en ağır 10 skill'in 9'u yola bağlanamaz; bağlanabilenlerin toplamı açılışın %10'u, belirteç olarak ~750, ve onlarda da "dosyaya dokunmadan çağrılamaz" kırılması ölçüldü. Karar 394'ün "kazanç küçük" sonucu bu kez sayı ve davranış deneyiyle doğrulandı. Hiçbir skill değiştirilmedi.

Yeniden açılma koşulu: Claude Code `paths`'li skill'i adla ya da eğik çizgiyle çağrılabilir hâle getirirse (sürüm notu) ya da liste bütçesi kesmesi Sonnet/Opus'ta yeniden görünürse bu ölçüm tekrarlanır.

Deney betiği depo dışında tutuldu (geçici dizin); tekrar için: iki skill'li boş depo, `claude -p --session-id <uuid>`, dökümde `skill_listing` eklerini say.
