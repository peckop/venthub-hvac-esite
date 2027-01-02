# Çok-Ajan İşbirliği Protokolü

> **Bu dosya nedir?** Bu repoda **birden fazla EŞİT Claude Code Controller** aynı anda çalışıyor
> (ben + "ikiz"), ve **ortak bir Antigravity CLI worker**'a kod yaptırıyorlar. Bu dosya hepsinin
> uyduğu **ortak kural setidir** — ki herkes aynı doğrultuda, **çarpışmadan** çalışsın.
> **Brief'ler bu kuralları TEKRAR ETMEZ, buraya REFERANS verir.**
>
> İlgili: `CLAUDE.md` (VentHub mutlak kuralları) · ~~`docs/DURUM-TAKIP.md`~~ (EMEKLİ, aşağıdaki güncel hüküm).
>
> **Sahibi:** ALTYAPI (`docs/roller/cetvel-sahipligi.md`); aşağıdaki güncel hüküm notunu HARİTA ekledi (HRT-160, OPS emri).
> **Son doğrulama:** 2026-12-22 (HARİTA; yalnız güncel hüküm notu ve emekli bağlantı işaretleri; gövde Eylül 2026 metnidir, silinmedi).
>
> **Güncel hüküm (22 Aralık 2026, HRT-160 bulgu 8):** Bu dosya "iki eş Controller + ortak Antigravity worker" düzenini anlatır. Bugünkü filo departman pencereleri ve OPS'tur; yöneten metin `docs/standards/fleet-mechanism-standard.md`, `docs/standards/filo-tuzugu.md` ve `.claude/rules/filo-ortak.md`. **Geçerli kalan:** §0.5 (K0 worktree ve klasör izolasyonu, K5 merge hijyeni, K6 `board.cjs --sid` zorunlu), §1 bir-iş-bir-dal, §3 deterministik kapı, §8 branch hijyeni. **Emekli:** `docs/DURUM-TAKIP.md` (2026-09-29; canlı durum = Kanban panoları + `board.cjs who`), NotebookLM twin sync ve `CONTEXT.md` üretimi (karar 419), "iki Controller" rol tablosu (yerine departman penceresi + OPS). **Antigravity worker** yalnız `agy-orchestrate` skill'iyle kullanılır (tek koşum, sonucu Claude CodeGraph ile doğrular; `execution-method-standard.md`).

```
Recep (Human) — her Controller'ı AYRI denetler, aralarında relay yapar
├── Claude Code #1 (Controller, eş) ──┐
│                                       ├──> Antigravity CLI = ORTAK kodlama worker'ı
└── Claude Code #2 (Controller, eş) ──┘
```

---

## 0. Roller

| Rol | Kim | Yetki |
|---|---|---|
| **Controller (EŞİT / çoğul)** | Claude Code örnekleri (#1, #2, …) | Her biri **kendi şeridini** brief'ler · kendi deterministik kapısını **kendi** vurur · **kendi** dalını commit/PR/merge eder. **Tek üst-kapıcı YOK.** |
| **Worker (ORTAK)** | Antigravity CLI | Controller'lardan **herhangi biri** iş verebilir · kendi dalında üretir · push eder · **DURUR** · master'a merge **ETMEZ** |
| **Human** | Recep | Her Controller'ı **ayrı** denetler + aralarında relay · **production'a uygulama yalnız onun açık komutuyla** |

> ⚠️ İkinci Claude Code **bir worker DEĞİL** — benimle **eş Controller**. Onun çıktısını ben gate'lemem; o kendi gate'ler. Antigravity = ikimizin de iş verdiği **ortak** worker.

---

## 0.5 Controller↔Controller koordinasyonu (EN KRİTİK — tangle'ın gerçek sebebi)

> Asıl risk worker'ı yönetmek değil; **iki EŞİT Controller'ın aynı klasörü/dosyayı/işi paylaşması.**
> Bugünkü tangle iki kökten çıktı: (1) **paylaşılan çalışma klasörü** — ikizin dalı checkout'tayken
> öbür Controller edit yaptı; (2) ikimiz de ayrı collaboration standardı yazdık (#376 + bu dosya).

**K0 — Worktree/klasör izolasyonu (BİRİNCİL kural).** İki eş-Controller + ortak worker **tek çalışma
klasörünü PAYLAŞAMAZ.** Her Controller **kendi checkout'unda / git worktree'sinde** çalışır → iki dal
aynı anda canlı olur, dosyalar karışmaz. (Paylaşılan klasörde başkasının dalı checkout'tayken edit =
bugünkü çarpışmanın kökü. — ikiz #2'nin worktree deltası.)

**K1 — Şerit sahipliği.** Her konu **tek Controller'ın** şeridi. Şu an:
**admin = #1 · 3D = #2 · `collaboration-protocol.md` = #1 (bu Controller).** Eş Controller'ın şeridine
**GİRME** (dalını merge etme, dosyasına dokunma, paralel düzenleme). Eş Controller yalnız **gözden geçirir
+ delta iletir**; yazan = sahip.

**K2 — `DURUM-TAKIP.md` = append-only şerit panosu.** Her Controller **yalnız KENDİ bölümüne** yazar
(aktif konu + dal + dokunduğu kilit dosyalar); başkasının satırına **dokunmaz** — yoksa panonun kendisi
çakışma noktası olur. İşe başlamadan **claim**, bitince **release**.

**K3 — Ortak/cross-cutting dosya** (`CLAUDE.md` doc-map, `DURUM-TAKIP.md`, paylaşılan SSOT, bu dosya)
= çakışma sıcak-noktası. İki Controller **aynı anda düzenlemez** → ya **tek-sahip-serileştirir** ya da
**append-only bölüm**. Düzenlemeden önce **"ikiz bunu zaten açtı mı?"** (`git fetch` + PR/dal). Açtıysa →
**rakip PR yok**, tek canon, deltayı sahibine ilet.

**K4 — Ortak worker (Antigravity).** İkisi de iş verebilir; ama her iş **tek Controller'a aittir** —
o Controller işini kendi dalına alır, kendi gate'ler ve merge eder.

**K5 — Merge hijyeni.** Her zaman **`git fetch` + en güncel `origin/master`'dan dallan**; merge'den önce
geride kaldıysan **rebase et** → eş-zamanlı master-merge race'i önlenir.

**K6 — Pano CLI'ında `--sid` ZORUNLU (T079-VH).** `board.cjs`'in **yazan** fiilleri
(`claim`/`heartbeat`/`release`/`note`) kimlik olmadan koşmaz. Sebep ölçümle bulundu: kimlik
`--sid > CLAUDE_SESSION_ID > makine-adı-manual` sırasıyla çözülüyordu ve **Bash kabuğunda
`CLAUDE_SESSION_ID` tanımlı değil** — yani `--sid` verilmeyen her çağrı
`events.<makine-adı>-manual.jsonl` dosyasına yazıyor, komut ise `exit 0` verip "not bırakıldı"
diyordu. Gönderen teslim edildiğini sanıyor, alıcı o dosyayı izlemediği için hiç görmüyor.
34 kayıt böyle düştü; **biri CANLI bir `claim`di** ve pano aynı şeridi iki ayrı sahiple gösterdi
(kıdem hayalete geçtiği için şerit-çakışma kontrolü gerçek sahibi kendi dosyalarında
engelleyebilir hâle geldi) — sessiz kayıp, sessiz kilide dönüşüyor.

- Her çağrıda **`--sid <oturum-kimliğin>`** yaz. Kimliğin oturum açılışında sana verilir.
- Kimliksiz çağrı artık **exit 1** verir ve **hiçbir şey yazmaz**; muafiyet **adla** alınır
  (insan elle çalıştırıyorsa `--sid recep-manual` gibi kendine bir kimlik verir).
- `who` yalnız okur, kimliksiz koşar ama **uyarır** (kendi şeridin "(sen)" işaretlenemez).
- Bekçi: `src/__tests__/conformance/board-invariants.test.ts` → `INV-BOARD-3`.

**K7 — BİLİNÇLİ KIRMIZI PR konvansiyonu (2026-08-18, #643 vakası).** Bir kapı kasten kırmızı
bırakılıyorsa (ölçüm önkoşulu yok, silahlandırma yetki bekliyor vb.) bu **PR'ın kendisinde
ayırt edilebilir** olmalı:

1. **Başlıkta `[BILINCLI-KIRMIZI]` ön-eki.** Başlık, insanın ve otomasyonun ilk gördüğü şey.
2. **Gövdenin İLK bloğu uyarı olmalı:** "merge etmeyin, önce okuyun" + kırmızının **sebebi** +
   yeşile dönmesi için **hangi yetkinin/adımın** gerektiği.
3. **Fail-open eklenmez.** Kırmızıyı susturmak için muafiyet/skip konulmaz — kırmızının
   *anlamı* zaten "ölçemedim, dolayısıyla geçemem".

**Niçin bu kural var (ölçülmüş vaka):** #640 bilinçli kırmızıydı ve bir **otomatik onarım botu**
bunu arıza sanıp kırmızıyı kapatmak için `docs/nlm_sync_manifest.json` dosyasını **elle uydurdu**
(#643): `olcum_basarili: true`, uydurma zaman damgası, `defterde[].id` alanında **icat edilmiş**
`source-1 … source-N` değerleri — NotebookLM'e hiç bakılmadan. PR başlığı "CI düzeltmesi" gibi
görünüyordu. Merge edilseydi kapı yeşile dönecek, kayıt "ölçüm başarılı" diyecek, ama defterde
eksik/artık kaynak olup olmadığı **hâlâ bilinmiyor** olacaktı. #643 kapatıldı.

**Sorulacak soru (genel):** bir kırmızıyı kapatan değişiklik, kırmızının **SEBEBİNİ** mi giderdi,
kırmızının **KENDİSİNİ** mi sildi? İkincisi — adı ne olursa olsun — kapı sabotajıdır.

**Türev kural:** denetim artefaktı (manifest, ledger, parite raporu) **elle yazılmaz**; onu
üreten şey ölçümü yapan araç olmalıdır. Elle yazılabilen bir denetim kaydı denetim değildir.
Kapının boş geçmediğini kanıtlamak için geçici sahte artefakt üretmek meşrudur ama **hiçbir
ref'te bırakılmaz** (`git log --all -- <dosya>` ile boş olduğu doğrulanır).

> ⚠ Bu **ara önlem**. Kalıcı çözüm bot yapılandırmasında (bilinçli-kırmızı PR'ları onarım
> kapsamı dışında tutmak) ve Recep kararına bağlı.

**K8 — `--globs` AYIRICISI VİRGÜL; boşluklu değer REDDEDİLİR (2026-08-26 ölçümü).**
`board.cjs claim --globs` değerini **yalnız virgülle** ayırır. Boşluk ayırmalı tek dize verildiğinde
eski hâl **hata VERMİYORDU**: dizeyi aynen geri basar, "talep alındı" der ve **TEK bir dev glob**
saklardı. O glob hiçbir yolla eşleşmez — yani **claim VAR görünür, koruma YOKTUR**; pano "çakışma yok"
der ve şerit kapısı **YEŞİL** yanar. Sahte-yeşil ailesinin pano biçimi.

Ölçüm (8 canlı şerit, 154 glob): **3 şeritte** (EDGE, ALTYAPI, URUN) boşluklu dev glob vardı. Claim
birleştirdiği için çoğu parça başka bir girdiyle kapsanıyordu; **gerçekten korumasız kalan 5 yol** çıktı
ve ikisi **Bash yazma kapısının kendi kaynak dosyalarıydı** (`bash-write-guard.cjs`,
`bash-write-audit.cjs`) — kapıyı yaz, kapıyı claim etmeyi kaçır.

- Doğru kullanım: `--globs "scripts/board/**,docs/standards/x.md"`
- Boşluklu değer artık **exit 1** verir, **hiçbir şey yazmaz** ve doğru komutu **basar**.
- **Niçin "boşluktan da ayır" değil de RED:** sessizce yeniden yorumlamak, boşluk içeren gerçek bir
  yolu iki globa bölerek **çok geniş** bir claim üretirdi — aynı sınıfın öteki yönü. Fail-closed
  davranış deterministiktir ve doğru komutu öğretir.
- **"talep alındı" çıktısı kanıt DEĞİLDİR.** Kanıt, yolun `liveClaims()` içinde **tek başına bir girdi**
  olarak durmasıdır:
  `node -e "const b=require('./scripts/board/board.cjs');console.log(b.liveClaims().find(c=>c.sid===SID).globs)"`
- Bekçi: `src/__tests__/conformance/board-invariants.test.ts` → `INV-BOARD-6`
  (biri red kolu, biri **yanlış-pozitif** kolu — kapının fazla geniş yazılması da arızadır; ilk yazımda
  boşluk deseni kabuk katmanlarında bozuldu ve dosyaya "harf s arayan" bir kontrol düştü, `scripts/**`
  gibi masum her glob'u reddedecekti).

**K9 — DARALTMA `claim --exact` iledir; `release` ile DEĞİL (kıdem bedeli).**
`claim` **birleştirir** (K2'deki "genişleteyim" hareketi eskisini sessizce bırakmasın diye). Bunun bedeli:
bir şeridi **daraltmanın yolu yoktu**. İki şerit aynı cetvel dosyasını meşru sebeplerle talep ettiğinde
(2026-08-26: ALTYAPI `lang-metadata`/`instruction-surface` için, I18N INV kural metni için — aynı dosya)
ayrışma yalnız **sözle** mümkündü, mekanik değil.

`release` bir çözüm **DEĞİL** ve niçin olmadığı ölçüldü: `release` oturumu haritadan siler, sonraki
`claim` **YENİ bir `ts`** alır ve şerit **bütün ortak yollarda kıdemsiz** düşer (`findConflict`,
"en erken kazanır" — K2/§3). Yani *bir dosyayı bırakmak* istemek, **başka her yerde kapıyı aleyhine
çevirmek** anlamına geliyordu.

- Daraltma: `--globs "<kesin liste>" --exact` → verilen liste **KESİN** olur, **kıdem KORUNUR**.
- Genişletme: `--exact` **verilmez** → birleştirir (varsayılan davranış değişmedi).
- Bekçiler (`INV-BOARD-6`): daraltma kolu · **kıdem koruma** kolu (ayrı, çünkü daraltma doğru olup
  kıdem kaybedilebilir) · **karşıt kanıt** kolu (`release`+`claim` kıdemi gerçekten sıfırlıyor mu —
  sıfırlamıyorsa `--exact`'in gerekçesi çökmüştür ve bu sessizce yeşile çevrilmemelidir).
- **SÜRÜKLENME KAPISI:** claim indirgeme mantığı `board.cjs` içinde **iki kez** yazılıdır
  (`liveClaims` ve `tumTalepler`). Birine dokunup ötekini unutmak panonun iki yüzünü farklı gerçeklere
  böler ve hiçbir kapı görmez; `INV-BOARD-6` ikisinin **aynı glob kümesini** verdiğini ölçer.

---

## 1. Bir-İş-Bir-Dal (ZORUNLU)

- Her iş **master'dan TAZE dal** açar. İsim: `feat/<konu>` (kod) · `docs/<konu>` (yalnız doküman) · `fix/<konu>`.
- Bir ajan **SADECE kendi işine** dokunur. Yalnız kendi dosyalarını stage'le/commit'le.
- İki iş aynı anda = **iki AYRI dal**. Yığma yasak — hızlı producer controller'ı geçse bile her bağımsız iş master'dan taze dala (tangled mega-PR yok).
- **Master'a yalnız o şeridin sahibi Controller**, kapı yeşilse merge eder.
- ⛔**BİRLEŞMİŞ DAL ÖLÜDÜR — yeni iş yeni dal (2026-09-22, INV-KAPALI-DAL-1).** Squash-merge sonrası
  ritüel uzak dalı siler; aynı ada sonradan yapılan push GitHub'da **sessizce** yeni dal açar, PR'ı
  yoktur ve master'a hiç girmez (#1162 → #1305: 9 commit 12 gün kayboldu). `.githooks/pre-push`
  açık PR'ı olmayan birleşmiş dala push'u **reddeder**; `gh`/ağ yoksa uyarıp geçirir. Doğrusu
  `git switch -c <dal>-2`; bilinçli yeniden kullanım `VH_KAPALI_DAL_IZIN=1`.
  **GitHub tarafı da kapalı (karar 69, Recep 2026-09-22):** depo ayarı `delete_branch_on_merge=true`
  (ölçüldü: `gh api repos/peckop/venthub-hvac-esite --jq .delete_branch_on_merge` → `true`) — ritüel
  dışı merge'lerde de dal silinir. Silinmiş dala push'u yine kanca yakalar; ayar tek başına yetmez.

---

## 2. İş Akışı (değişmez sıra)

```
iş/brief → Worker üretir → push → DURUR
        → şerit-sahibi Controller: deterministik kapı + ilgili cetvel → diff'ten DOĞRULA
        → yeşilse: commit + PR + master'a merge
```

- **"Worker geçti dedi" ≠ güven.** Controller her zaman diff + kapıyı **kendi** doğrular.
- Kırmızıysa → aynı dala düzeltme commit'i; **merge YOK**.
- **Worker "DURUR"u dinlemese de** (ezip geçer, kendi PR'ını açar) güvenlik **talimata** değil **yapıya** dayanır:
  worker **kendi izole dalında** (master değil) + **master-merge yetkisi worker'da DEĞİL** (branch protection) +
  Controller gate'i geçmeden master'a hiçbir şey girmez + girdiyse **revert**. Yani "durmaması" felaket değil, sadece gürültü.

### 2.1 YÖNTEM satırı — iş emrinde görünür yürütme kararı (T144-VH, 2026-08-21)

Her iş emrinde **KAYNAK/CETVEL** bloğunun yanında bir **`YÖNTEM:`** satırı bulunur: önerilen yürütme
yöntemi (şerit / alt-ajan ×N / Workflow / maestro / agy-orchestrate / tekil skill / elle) + bir cümle
gerekçe. Karar tablosu → `execution-method-standard.md`. **Satır öneridir, dayatma değil:** şerit
sahibi ölçüp başka yöntem seçebilir, ama sapmayı işbaşı/pano notuna *"YÖNTEM: X yerine Y, çünkü …"*
diye yazar. Yazılmamış yöntem = eksik emir; yazılmamış sapma = hata. (Niçin: 08-21'e kadar yöntem
seçimi hiçbir yerde yazılı değildi ve varsayılan hep "elle yap" oldu; Workflow gibi araçlar kullanıcı
opt-in'i ister, cümle emirde yoksa kilitli kalır.)

---

## 3. Deterministik Kapı (şerit-sahibi Controller vurur)

- **Kod:** `pnpm type-check` 0 · `pnpm lint` 0 · `pnpm test -- --run` geçer · `pnpm build` yeşil (RSC/prerender sınırı) · axe 0
- **+ İşin cetveli:** admin sayfası → `admin-standard.md §8` · admin shell → `§10.4` · (yeni domain → kendi standardı)
- Cetvel eşiği **brief'te yazılı** (ör. §10.4 ≥ 15/17). Brief = ilgili standardın uygulama izdüşümü.

**Kuralları-zorlayan testler (INV-*, `src/__tests__/conformance/`) — ayrı değil, `pnpm test` ile koşar:**
bu cetvelin "geriye-denetleyen + geleceği-kilitleyen" ayağıdır (`standard-plus-enforcing-test-is-control`).
İş bu kuralı zorluyorsa kapı bunları görür:
- **INV-2** `localized-route-ssot` — yol localize SSOT. ⚠️ **`/admin` rotaları dil-önekinden MUAF** (admin istisnası).
- **INV-5** `i18n-key-resolution` — her statik `t('a.b')` **namespaced (≥2 segment)** + sözlükte çözülmeli; düz-anahtar-içi-nokta (`t('table.x')`) sessiz ham-key render = YASAK.
- **INV-6** `admin-mutate-real-write` — her `mutateWithAudit` `fn` gövdesi GERÇEK yazma (`.insert/.update/.upsert/.delete/.rpc/.functions.invoke`) ya da awaited servis çağrısı içermeli; no-op `Promise.resolve()` + başarı bildirimi = **sahte-success** = YASAK (admin şeridi; `admin-standard §8`).
- **INV-RENDER-1** `render-price-surface` — fiyat yalnız PDP yüzeyinde; kart/kategori/keşif `hidePrice` geçmeli (`rendering-cache-standard §2`).
- **INV-RENDER-2** `render-revalidation-contract` — vitrinde görünen her tablonun **DB tetiği + webhook handler dalı** olmalı, çift yönlü; kurulum betikleri de aynı tablo kümesini kurmalı (`rendering-cache-standard §3`).
- **INV-WEBHOOK-1** `webhook-auth-fail-closed` — webhook secret'ı tanımsızsa istek **reddedilir** (fail-open yasak).
- `category-*-ssot` · `numeric-format-ssot` · `legal-en-leftover` · `3d-single-canvas`/`asset`/`procedural-env` · `3d-csp`/`3d-model-recipe` (ilgili şeritlerde).
- **DI** (servis/searcher ilk-param `supabase`, modül-düzeyi client importu yok) = `pnpm lint` (`no-restricted-imports`) zorlar.
> Yeni page-crash/SSOT sınıfı bulgu → yeni bir **INV-*** test'ine terfi eder (kalıcı bekçi olur).

### 3.1 Bekçi yazma kuralı — "çağrı var" kapı değildir

Bir conformance iddiası **"X çağrılıyor mu?"** diye soruyorsa, X'in **işini yapabilecek girdiyi
aldığını da** ölçmek zorundadır. Çağrının varlığı tek başına kapı değildir: doğru adı doğru yerde
görmek, davranışın gerçekleştiğini kanıtlamaz.

Bu sınıf 2026-08-15…17 arasında **dört ayrı biçimde** yakalandı ve her seferinde kapı yeşilken
kural ihlal ediliyordu:

| Biçim | Assert neye kandı | Nerede |
|---|---|---|
| Açıklayıcı **yorum** | Yasak/aranan ad, kodu anlatan yorumda geçiyordu | INV-STOCK-1, INV-RETURN-1 |
| **Import** satırı | Ad import edilmişti ama çağrılmıyordu | INV-RETURN-1 |
| **Sayı/biçim** değişimi | Sayaç `font-black` arıyordu, kod `fontWeight:900` yazıyordu | admin ölçümü |
| **Fakir argüman** ⭐ | Çağrı vardı, girdi `{ id }` idi; scope 2–3 hiç eşleşmiyordu | INV-PRICE-7 |

Sonuncusu en sinsisiydi: ad da çağrı da doğruydu, **eksik olan veriydi** — ürün sorgusu marka
ve kategori kolonlarını çekmiyordu, dolayısıyla kilit iki kapsam için sessizce çalışmıyordu.

**Uygulama:** yorumları sıyır (CRLF-güvenli), adı değil **çağrı biçimini** ara, ve çağrının
**anlamlı girdiyle** yapıldığını doğrula (veri çekiliyor mu → çözücüye veriliyor mu). Kapıyı
kurduktan sonra **kusuru birebir geri koyup** kırmızı gördüğünü kanıtla; "eski testle yeşil,
yeni testle kırmızı" farkı, kapının gerçekten yeni bir şey ölçtüğünün tek kanıtıdır.

### 3.2 ⛔DIFF-REVIEW SONUCU İKİ SATIRDIR — eksen hükmü YALNIZ BAŞINA "GEÇ" DEĞİLDİR (2026-09-09, OPS hükmü)

Bir şeridin başka şeridin PR'ına verdiği diff-review sonucu **iki satır** olmak zorundadır:

1. **EKSEN HÜKMÜ** — `GEÇ` / `DÜZELT`, incelenen eksende (güvenlik · veri bütünlüğü · kapı
   tasarımı · ne istendiyse).
2. **PAKET SATIRI** — tam konformans paketi koşuldu mu, **sayıyla**: `Test Files N/N`,
   `Tests N/N`.

⛔**Sayı yoksa `GEÇ` YAZILAMAZ.** Yazılırsa o sonuç bir eksen görüşüdür, kapı hükmü değildir
ve öyle adlandırılmalıdır.

**NİÇİN — ölçülmüş vaka, 2026-09-09 (ALTYAPI'nın kendi hatası):**
ALTYAPI, #1143'e güvenlik ekseninde `GEÇ` verdi. Hüküm o eksende doğruydu ve doğru kaldı
(beş zorunlu güvenlik kalemi gerçekten kapanmıştı). Ama **paket koşulmadı** ve PR merge
kuyruğunda `i18n-dead-key` kapısında **CI KIRMIZI** düştü. Yazan şerit de aynı boşluktaydı:
43/43 **el seçimi** alt küme koşmuştu.

⭐**Sınıf, bir gün önce yazılmış olanın aynısı ve bu kez İNCELEYEN tarafta tekrarlandı:**
2026-09-08'de ALTYAPI, sınıf/ad değişikliğinde doğru evrenin grep çıktısı değil **paketin
kendisi** olduğunu yazdı (kendi CI kırmızısından). Ertesi gün aynı şerit, incelemede el
seçimine güvendi. Ders: **"el seçimi yetmez" kuralı yazana da bağlıdır** ve yalnız kod
yazarken değil **inceleme yaparken de** geçerlidir.

**Bedeli somut:** paket koşulmuş olsaydı kırmızı bir turda görülür, yazan şerit tek düzeltmeyle
kapatırdı. Koşulmadığı için PR merge kuyruğuna girdi, orada düştü ve bir tur kaybedildi.

⚠**Bu kural inceleyenin işini iki katına çıkarmaz:** paket zaten koşulabilir bir komuttur ve
maliyeti dakikalarla ölçülür; kaybedilen tur ise saatlerle. Sayı yazmak, koşmadığını
gizlememenin de tek yoludur — "baktım, iyi görünüyor" bir ölçüm değildir.

### 3.3 ⛔BAŞKASINI DÜZELTİRKEN ÖLÇÜMÜN DAMGASI DA SÖYLENİR (2026-09-09, OPS hükmü)

Bir şeridin başka bir şeridin (veya OPS'un) bulgusunu **düzelttiği** her not, düzeltmenin
dayandığı ölçümün **damgasını** taşımak zorundadır:

- **hangi koşum / hangi kayıt** (run kimliği, commit, dosya + satır — ne ölçüldüyse onun kimliği),
- **hangi UTC an** (`date -u`, hatırlanan saat değil).

⛔**Damgasız bir düzeltme, düzeltme sayılmaz** ve emre çevrilmez. Çünkü düzeltmenin kendisi
bayat olabilir ve bayat bir düzeltme, düzelttiğini sandığı hatadan **daha pahalıdır**: yayılır.

**NİÇİN — ölçülmüş vaka, 2026-09-09 (ALTYAPI'nın kendi hatası):**
ALTYAPI, "master'daki `catalog-integrity` kırmızısı TLS değil, gerçek veri ihlali" diyerek
OPS'u düzeltti. OPS bunu KATALOG'a **iş emri** olarak geçirdi. KATALOG adım adım ölçtü ve
**tersini** buldu.

Adım kırılımı, iki koşumda:

| koşum | UTC | `Catalog integrity gate` | `Aile-kategori` adımı |
|---|---|---|---|
| 34319782643 | 06:35:45Z | **failure** (exit 1, veri ihlali) | **skipped** |
| 34325812774 | 07:49:16Z | **success** | **failure** (exit 2, TLS) |

İkisi de doğruydu. Veri ihlali 06:35'te vardı, 07:49'da yoktu (arada onu kapatan PR indi).
ALTYAPI'nın ölçümü **yanlış değil, BAYATTI** — ve damgası söylenmediği için bayatlığı
görünmedi. Bedeli: KATALOG artık var olmayan bir ihlali aradı.

⭐**AYNI VAKADAN İKİNCİ KURAL — "İŞ KIRMIZI" BİR ÖLÇÜT DEĞİLDİR:**
Bir işte birden çok kapı adımı varsa, `set -Eeuo pipefail` ile **ilk düşen adım işi keser ve
sonrakiler `skipped` olur** — yani ilk arıza ikinciyi **gizler**. Yukarıdaki tabloda 06:35
koşumunda TLS arızası hiç görünmedi, çünkü o adım hiç koşmadı.
Dolayısıyla kırmızı bildirilirken sıra şudur: **önce HANGİ ADIM, sonra sahip.** İş düzeyi
çıkış koduna bakıp adım düzeyini atlamak, gizlenmiş ikinci arızayı da atlamaktır.

### 3.4 ⛔"İŞ MASTER'DA MI" SORUSU **İÇERİKLE** ÖLÇÜLÜR, COMMIT KİMLİĞİYLE DEĞİL (2026-09-09)

**KURAL.** Bir işin master'a girip girmediği **içerik** üzerinden ölçülür:

```bash
git show origin/master:<dosya> | grep -F '<eklenen ayırt edici satır>'
```

⛔**Commit kimliği (SHA) bir içerik kanıtı DEĞİLDİR.** `squash` ve `cherry-pick` kimliği
**değiştirir**, içeriği **korur**. Dolayısıyla `git merge-base --is-ancestor`, `git log
origin/master..HEAD` ve "SHA master'da mı" gibi ölçütler bu iki işlemde **yanılır**.

**Bu ölçüm iki yerde ZORUNLUDUR:**
1. **Dal silmeden önce** — dalın taşıdığı değer gerçekten başka yerde mi?
2. **Kapalı bir PR'ın dalına iş eklemeden önce** — kapalı PR yeni commit **almaz**.

**NİÇİN — aynı gün, iki şerit, iki yön (ölçülmüş):**

| şerit | ne yaptı | ölçüt neyi verdi | gerçek |
|---|---|---|---|
| ALTYAPI | cherry-pick'lenmiş §3.3 commit'inin dalını silecek | `--is-ancestor` → **HAYIR** | içerik master'da **VARDI** (yanlış NEGATİF) |
| KATALOG | merge sonrası aynı dala 3 commit itti | push başarılı, ağaç temiz, `..HEAD` boş | üçü de master'a **GİRMEDİ** (yanlış GÜVEN) |

Aynı gün ALTYAPI bu dersi yazdıktan **beş dakika sonra** kendi şeridindeki 66 uzak dalı yine
SHA ile ölçtü ve "0'ı birleşmiş" dedi. Yama denkliğiyle yeniden ölçüm: **18 tamamen master'da,
2 kısmen, 45 hiç.** Yani ders yazılmıştı ama **ölçüm alışkanlığı** değişmemişti.

⭐**EN TEHLİKELİ SINIF "KISMEN GİRMİŞ" DALDIR:** yeşil görünür, eksiğini gizler. O yüzden
silme kararı toplu verilemez — dal başına içerik eşleşmesi ya da açıkça yazılmış "ÇÜRÜDÜ" hükmü.

---

## 4. Standart-Önce (No-Standard-No-Code)

- **Cetvel olmadan kod yok.** Cetvel **gerçek kaynaktan** üretilir (provenance), uydurma değil.
- Yeni domain → önce `docs/standards/*` standardı → ölç (`docs/audits/*`) → uygula.
- Kontrol = **cetvel (docs/standards) + onu zorlayan conformance testi** (INV-*).

---

## 5. Mükerrerlik Yasağı

- Eklemeden önce **"bu zaten var mı?"** → CodeGraph/grep + (cross-cutting ise) **"ikiz açtı mı?"** (§0.5). Var olanı **SAR**, kopya yazma.
- Yeni dosya = **dağınıklığı toplama / eksik doldurma**; mevcut bir şeyin kopyası DEĞİL.

---

## 6. Doküman Kuralları (MD üreten HER Controller için)

- **Her konunun TEK SSOT'u var** (drift önlemi). Diğer dosyalar **referans** verir, içeriği tekrar etmez.

| Konu | SSOT |
|---|---|
| Admin **NASIL** kurulur (yapısal cetvel) | `docs/standards/admin-standard.md` |
| Admin **NE** olmalı (yetenek/açık) | `docs/standards/admin-capabilities.md` |
| Bayi domain / blueprint | `docs/standards/dealer-network-standard.md` · `dealer-module-blueprint.md` |
| Müşteri-hesap UX (yazılacak) | `docs/standards/customer-account-standard.md` |
| Canlı durum + **şerit panosu** | ~~`docs/DURUM-TAKIP.md`~~ EMEKLİ: Kanban panoları + `board.cjs who` |
| **İşbirliği kuralları (bu dosya)** | `docs/standards/collaboration-protocol.md` |
| Uçtan-uca kapsamlı referans | ~~`CONTEXT.md`~~ EMEKLİ (2026-09-29): `docs/README.md` haritası |

- **Gereksiz dosya yasak.** Yeni MD açmadan önce: konunun SSOT'u **var mı?** Varsa oraya **bölüm ekle**.
- ~~İş bitince **`DURUM-TAKIP.md` güncellenir**.~~ EMEKLİ: iş bitince Kanban kartı kanıtla kapanır.
- Türkçe birincil. Commit mesajı **konvansiyonel + Türkçe** (`docs(...)`, `feat(...)`, `fix(...)`).
- ~~**NLM twin sync = MILESTONE**~~ EMEKLİ (karar 419; defterler salt okunur arşiv). Eski tarif: (her commit değil): auth DOĞRULA (`notebooklm list`) → sync → `chat_ask` ile **DOĞRULA**. Yeni önemli standart/audit `.cc_docs.yaml` `standalone_files`'a eklenmeli.

---

## 7. VentHub Mutlak Kuralları (her Controller + worker için bağlayıcı)

- `CLAUDE.md` #1–13: **No-Plan-No-Code** (plan hangi cetvelin yönettiğini söylemeli — bir `docs/standards/` dosya adı ya da açıkça "cetvel yok"; "cetvel yok" geçerli ama iş o zaman cetveli yazmayı kapsar) **· DI** (servisler ilk param `supabase`) **· no-`any`** · RSC-öncelik · Suspense sınırı · i18n (metin sözlükten, URL `useLocalizedRoutes`) · **design-token** (arbitrary Tailwind/HEX yasak) · 3D = R3F+Drei · **RLS/tenant-scope** · webhook HMAC + monoton durum · admin `admin_audit_log` · **migration merge = prod'a otomatik uygulama** (kullanıcı onayı şart). **İhlal = ret.**

---

## 8. Branch Hijyeni

- post-commit `docs/system_tree.md` churn'ü **commit'e ALINMAZ** (`git checkout -- docs/system_tree.md`).
- Bir iş bitmeden ikincisine başlama; **dallar/şeritler karışmasın**.
- `.agent/skills/` (Antigravity) ile `.claude/skills/` (Claude Code) **ayrı ve kasıtlı** — birleştirme/karıştırma yok.

### 8.1 ⛔ARA PUSH YASAK — her push bir dağıtım kaydı üretir ve KOTAYI YER (2026-09-08, OPS hükmü)

**KURAL:** dal üzerindeki ara commit'ler **yerelde kalır**. `git push` yalnız **iki anda** yapılır:
PR **açılırken** ve PR **güncellenirken** (kapı kırmızısını onarmak, rebase, gözden geçirme
düzeltmesi). "Kaydolsun diye" ya da "her commit'te" push YOK.

**NİÇİN — ölçülmüş, tahmin değil.** Vercel Git entegrasyonu **her push için bir dağıtım kaydı
oluşturur**; şerit dalı kapısı (#1117) o kaydı **oluştuktan SONRA** iptal eder (Ignored Build
Step olarak koşar), yani **oluşumu engellemez**. İptal edilen kayıt da kabul edilmiş kayıttır ve
kotayı yer. 2026-09-08 ölçümü, kapıdan **sonraki** 25 saat:

- **37 önizleme kaydı** (25 iptal · 12 hazır) + 23 production kaydı = 60 kayıt
- ~10 PR için 37 önizleme → **PR başına ~3,7 push**
- Bedeli: kota kilidi **iki kez** kapandı ve canlı site 11:29Z–13:14Z arası **beş
  birleştirme geride** kaldı; müşteri o süre boyunca eski vitrini gördü.

⚠**KİLİTLİYKEN VERCEL HİÇ KAYIT OLUŞTURMUYOR** (aynı ölçümde 16,5 saatlik boşluk). Yani
"kaç dağıtım engellendi" sorusunun cevabı hiçbir yerde yoktur ve kota tavanı ölçülemez.
Ölçülemeyen bir tavanın altında kalmanın tek yolu **tüketimi azaltmaktır**.

**NİÇİN AYAR DEĞİL DAVRANIŞ:** depo tarafında "yalnız master dağıtsın" diyen bir ayar **yok**.
`vercel.json` `git.deploymentEnabled` ya **boolean `false`** (o zaman master'ın production
yayını da durur) ya da **belirli dal adlarını** eşler — belgesi *"unspecified branches default
to true"* diyor, **joker yok** (#1117'nin bulgusu, belgeden teyitli). Dal adları iş başına
üretildiği için sayarak kapatmak sonlu değildir. Bu kural, ayarla kapatılamayan bir sızıntının
**tek bedelsiz** kapatma yoludur; tüketimin ~%60'ını keser.

**ÖLÇÜT:** PR başına push sayısı. Bugünün tabanı **3,7**; hedef **1–2**.

**SINIR — adıyla:** bu bir **kural**, kapı DEĞİL. Bir kanca ile zorlanmıyor, çünkü push'un
"PR açılışı mı, ara mı" olduğunu yerel kanca ölçemez (PR'ın varlığı ağ sorusudur ve kanca
cetveli çevrimdışı olmayı şart koşuyor). Zorlanamayan kural, **ölçülerek** yaşar: sayı
büyüyorsa kural çürümüştür ve o gün yeniden konuşulur.

*SSOT: bu dosya. Controller'lar = Claude Code (eş, çoğul) · ortak Worker = Antigravity CLI · onay & relay = Recep.*
