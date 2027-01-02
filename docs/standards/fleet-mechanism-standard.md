# Filo Mekanizması — Cetvel v2.0

> **v2.0 (2026-09-14, REC-328, Recep kararı — kendi sözü "1"): FİLO DOĞRUDAN MESAJLA ÇALIŞIR.**
> **Zorlayan kapı:** `INV-MECH-1` → `src/__tests__/conformance/fleet-mechanism-integrity.test.ts`
> **İlk yazım:** 2026-08-20 (v1.0) · **Ölçüm sahibi:** ALTYAPI · **Kayıt:** T115-VH → REC-328

## 0. YÜRÜRLÜKTEKİ MODEL — bunu oku, aşağısı büyük ölçüde tarihseldir

| Katman | v1.0 (2026-08-20 → 09-14) | **v2.0 — YÜRÜRLÜKTE** |
|---|---|---|
| Haberleşme | pano notu + gözcü (Monitor) okur | **`SendMessage` doğrudan; iş bitince sonucu işi veren pencereye gönderen kendisi yazar** (`notify_when_idle` masaüstü oturumlarında abonelik kurmuyor; açılış FİLO satırı PR 2756, ARC-348) |
| Emir | pano notu / sıralı emir | **Kanban kartı** (karar 219) — Recep sözü **önce karta** (tırnak + pencere + saat), sonra şeride emir |
| Pano | not kutusu **ve** canlılık | **yalnız `claim` (dosya sahipliği) + canlılık** |
| Uyanma | cron + tur-sonu `ScheduleWakeup` | eski üçlü **EMEKLİ** · uyandırma = mesaj. ⚠**Karar 53 (2026-09-19):** cron / zamanlayıcı / loop genel olarak yasak **değil** — dönemsel bir karardı; gerekiyorsa **önce Recep'le konuşulur** |
| Kanıt ritüeli | `mechanism-setup.cjs plan → prob → dogrula` | **YOK.** Betik **EMEKLİ**, çağrılmaz |

**Niçin değişti — ölçüldü 2026-09-14, üç kalem:**

1. Gözcü bugüne kadar **tek bir not yakalamadı**. Pano `SES` sütunu iki şerit için de
   **~2700 dk (45 saat)** sessizdi; bekçiliği yapılan kanal fiilen kullanılmıyordu.
2. Lider oturumun `TARAMA` katmanı **asılmış**, `TESLIM` kanıtı **6955 dk (~4,8 gün)** bayattı —
   ve filo o süre boyunca **kayıpsız** çalıştı. Bütün emirler `SendMessage` ile gitti.
3. ALTYAPI gözcüsü **kapatıldıktan sonra** pano `who` canlılığı **0 dk** kaldı: canlılık
   **claim atışından** gelir, gözcüden değil (⚠2026-09-30'dan beri canlılığın **gerçek kaynağı** `claude agents --json`'dır; bkz. §35). Üçlünün koruduğu sanılan şey zaten başka
   yerden geliyordu.

Buna karşılık maliyeti **her turda bir uyarı satırı** ve **her açılışta bir kurulum ritüeliydi**.
Hiçbir şey yakalamayan bir uyarı, üçüncü günde bakılmayan bir uyarıdır — bu, "yeşil kapı
bakmadığı şeyi kanıtlamaz" dersinin aynadaki hâli: **kırmızı da bakmadığı şeyi kanıtlamaz.**

**v1.0'dan GEÇERLİ KALANLAR** (silinmedi, çünkü hâlâ ölçülmüş gerçek):

- **§9 kanca yazım kuralları** tamamen geçerli: `cwd` kök değildir · `venthub-sid` kimliği ·
  `git status -uall` · `windowsHide: true` · kanıtın taşıyıcısı sorusu.
- **Teslimat katmanında YEŞİL YOKTUR** (REC-287). Artık o katmanı ölçmüyoruz, ama ilke
  duruyor: bir kanıtın sınıfı, dayandığı varsayımdan okunur.
- **"Talimat davranış üretmez, mekanizma üretir"** (2026-08-20, dört oturumun sağır kalması).
  ⭐v2.0 bunu **çürütmüyor, kapsamını daraltıyor**: mekanizma gerekiyordu çünkü *kanal* pano
  notuydu ve pano notu pasif bir kutudur. `SendMessage` **itici** bir kanaldır — mesaj
  konuşmaya düşer, okunmak için bir bekçi gerekmez. Yani doğru ders şu olmalıydı:
  **pasif kanal mekanizma ister; itici kanal istemez.**
- **Ayırt edici test** (§4'ten, 2026-09-29): gözlem, mekanizma çalışmasaydı FARKLI olmalı; öz-test
  ("kendine test notu at") tanım gereği yanlış negatif verir.
- **Ölçemedim ≠ geçti** (§5'ten, 2026-09-29): kanıtlanmayan katman çökmüş sayılır (fail-closed);
  KANITSIZ "yok" demek değildir.
- **2026-09-01'in 62 dakikalık kaybı** hâlâ geçerli: o gün kanıtlanamayan bir katmana
  güvenildi. Çözüm o katmanı daha iyi ölçmek değil, **ona ihtiyaç duymamak** oldu.

⚠**Bu bölümün kendi sınırı:** üç ölçüm de **tek bir günün** fotoğrafıdır ve `SendMessage`in
kayıpsızlığı **iki günlük** gözlemdir (09-13 gece, 09-14 sabah). ⭐Daha önemlisi: o iki gün
boyunca pano `who`'da **en çok iki canlı şerit** vardı. Yani ölçülen şey "mesajlaşma ölçeklenir"
değil, **"bir-iki pencerede mesajlaşma yeter"**dir.

### 0.1 Kararın yeniden açılma tetikleri — ikisi de OLAY tetikli, takvim değil

**Tetik 1 — mesaj kaybı.** Bir emir gönderildiği hâlde muhataba ulaşmadıysa karar yeniden
açılır. O gün aranacak şey `pano notu` değil **mesaj teslim kanıtıdır** (gönderildi / cevap
geldi / kayıp), gözcü değil.

**Tetik 2 — ölçek.** Pano `who`'da **aynı anda 3 veya daha fazla canlı şerit** göründüğü
**ilk gün**: o gün **ve ertesi gün** mesaj teslim kanıtı ölçülür — kaç emir gönderildi, kaçına
cevap geldi, kaç tanesi kayboldu — ve sonuç Recep'e **tek madde** olarak gider.

**Niçin takvim değil olay:** Recep 2026-09-14, *"ölçmek önemli tabii, zamanı geldiğinde
hatırlayana"*. Bir kararı "ileride tekrar bakarız"a bağlamak onu kimsenin bakmadığı bir nota
çevirir. Bu yüzden yeniden ölçüm **cetvele yazılı bir tetiğe** bağlandı: ekip büyüdüğü gün
ölçüm kendiliğinden gündeme gelir, kimsenin hatırlamasına gerek kalmaz.
(Sabah yoklamasında bu tetik kontrol edilir.)

### 0.2 ⭐"Küçük tek amaçlı otomasyon" serbest — gözcü değil, KANCA

v2.0 gözcü/prob/doğrula üçlüsünü emekli etti. Bu, **her otomasyonu** yasaklamak
değildir. Ayrım **kanalın yönünde**:

> **PASİF kanal mekanizma ister, İTİCİ kanal istemez.**

`SendMessage` **itici**: gönderilen mesaj karşı tarafın turuna kendiliğinden düşer, bekçi
gerekmez. Linear **proje yorumu pasif**: bir kutuya yazılır ve kimse bakmazsa bekler.

**Ölçülmüş bedel (REC-329):** 2026-09-09'da iki Design mesajı 1,5 saat, 2026-09-13
18:23Z'deki DESIGN-KATALOG teslim yorumları **13+ saat** cevapsız kaldı. Emekli edilen
üçlü Linear'a **hiç bakmıyordu**; bu boşluk yeni değil, **hiç kapatılmamıştı.**

**Serbest olanın sınırları — beşi birlikte sağlanmalı:**

1. **Süreç kurmaz.** Cron yok, `Monitor` yok, `ScheduleWakeup` yok, koparılmış süreç yok.
2. **Zaten koşan bir kancanın içinde** yaşar; kendi tetiği yoktur.
3. **Tek sorgu, tek satır.** Anlatmaz, sayar.
4. **Fail-open ve SESSİZ:** anahtar yok / ağ yok / zaman aşımı → satır yok, hata **yok**.
   ⚠Ama sessizlik **teşhis edilebilir** olmalı: sebebi soran bir kip (`--tani`) bulunur.
   *Sessiz bir fail-open'ın bedeli, sessizliğin sebebinin sorulamamasıdır.*
5. **Sessizlik kuralına DAHİL EDİLİR, altına konmaz.** Satır, brifingin sessizlik
   kontrolünden **önce** hesaplanır; yoksa pano sessizken hiç basılmaz — yani **en çok
   gerektiği anda susar.** (Bu kusur REC-329'da ilk yazımda yapıldı, kabul sınavı
   yakaladı, `INV-MECH-1`'e sıra kolu eklendi.)

**Adı böyle konur:** *"Linear yorum sayacı = kanca, gözcü değil."* Bir otomasyonun
hangi sınıfta olduğu, ne kadar küçük olduğuna değil, **kendi tetiği olup olmadığına**
bakılarak söylenir.

### 0.3 Pencereler iş gereği birbirine DOĞRUDAN yazar (Recep, 2026-09-29)

Recep'in sözü: *"ihtiyaç halinde birbirine yazabilmeli, işlerini bırakıp değil, iş gereği; sorumlulukların bilincinde olmalıyız."* OPS aracı değildir; pencereler `SendMessage` ile doğrudan konuşur. Kurallar:

1. **Ne zaman yazılır:** başka pencerenin işine bağlıysan ya da onun alanında bulgu yaptıysan. Mesajın ilk satırı `<KİMDEN> → <KİME>: konu`, ilgili Kanban numarası yazılı.
2. **İş bırakılmaz:** alan sahibi elindeki adımı bitirir, sonra kısa cevap verir; gerekirse kendi kuyruğuna kart açar.
3. **OPS'a da tek satır:** sıra/öncelik değiştiren, başkasının dosyasına dokunan ya da karar isteyen her şey. Pencereler kendi aralarında karar vermez; Recep'e soru dolaştırılmaz.
4. **Açılışta claim alınır:** claim'siz pencere panoda "kapalı" görünür ve yazışma adresi belirsizleşir.

Pencere adı ile şerit eşlemesi değişkendir; adres için `ListAgents` ve panoya (`board.cjs who`) bakılır, ad ezberlenmez.

---

### 0.4 Yürürlükteki kural dizini — bölüm başına TEK satır (REC-400 H3, 2026-09-29)

> **Bu dizin nedir:** aşağıdaki §1–§34 bölümleri **vaka kaydıdır** (o günün ölçümü, sabotaj tabloları, reddedilen
> seçenekler); kural cümlesi her bölümde vakanın içine gömülüdür. Bu tablo, her bölümün bugün de geçerli olan tek
> cümlelik kuralını ve onu zorlayan kapıyı bir arada gösterir; bölümler **taşınmadı ve değiştirilmedi** (53 dosya ve
> `fleet-mechanism-integrity.test.ts` bölüm adlarına ve içeriğine atıf yapıyor). Çelişirse bölümün kendi metni ve
> ölçülen kapı kazanır; bu dizin özettir.
> **Durum sütunu** 3 alt-ajanın çıkardığı sınıflamadır (HARİTA örnekleme yapmadı). **ALTYAPI (cetvelin ölçüm sahibi)
> §2–§7 ve §16 için hükmünü verdi (2026-09-29); bu satırlarda kesin, kalan satırlar ÖNERİLEN'dir ve ALTYAPI gözden geçirir.** GEÇERLİ = bugün de uygulanan kural · TARİHSEL = v1.0 gözcü/cron modeli, §0'da
> emekli · BELİRSİZ = metinden anlaşılmıyor, sahibi karar verir.

| § | Kısa başlık | Yürürlükteki kural (tek cümle) | Zorlayan kapı/test | Durum |
|---|---|---|---|---|
| 1 | Niçin bu cetvel var (ölçülmüş vaka) | Talimat davranış üretmez, mekanizma üretir; yazılı bir ders açılış adımına bağlanmadıkça bilgi verir, davranış vermez (sağırlık sessizdir, 2026-08-20 vakası). | ilke, kapı yok (bilerek: bölüm vaka gerekçesidir; ilkeyi sonraki bölümlerin kapıları uygular) | GEÇERLİ (L129-132) |
| 2 | Üç katman (gözcü, cron, ScheduleWakeup) ve üçünün birlikte ölmesi | Gözcü (persistent Monitor), cron (CronCreate) ve tur-sonu uyanışı (ScheduleWakeup) aynı oturumda yaşar, uygulama kapanınca üçü birden ölür; tek kanal yedeklilik değildir, üçü birlikte istenir; SessionStart kancası hatırlatır, UserPromptSubmit her turda kırmızı satır basar. | yok (SessionStart / UserPromptSubmit kancaları adıyla geçiyor, INV kimliği yok) | TARİHSEL — TAŞINDI (docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md) |
| 3 | Kural (kurulum, prob kanıtı, OFSETLER, sonTarama) | Her şerit oturumu ilk turunda üç katmanı kurar ve mechanism-setup.cjs prob çıktısıyla kanıtlar; cron ofseti OFSETLER tablosundan okunur, gözcü kalıcı imleç tutup her taramada sonTarama damgası basar, olay akışı kodda UTF-8'e zorlanır. | mechanism-setup.cjs (prob) | TARİHSEL — TAŞINDI (docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md) |
| 4 | Ayırt edici test, öz-test değil (4.1 testin sınırı) | prob panoya farklı bir sid ile dış olay yazar ve gözcü imlecinin olayın ötesine geçmesini bekler ("kendine test notu at" öz-testi yanlış negatif üretir); prob okumayı kanıtlar, bildirimin ajana ulaştığını dogrula --jeton ayrıca kanıtlar. | mechanism-setup.cjs prob, dogrula --jeton | TARİHSEL — TAŞINDI (docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md) |
| 5 | Ölçülen ile beyan edileni ayırmak (fail-closed) | dogrula çıktısı ÖLÇÜLDÜ, BEYAN ve ÖLÇÜLEMEZ (ScheduleWakeup) sınıflarını karıştırmaz ve kanıtlanmayan katman çökmüş sayılır; KANITSIZ "gözcüsü yok" demek değildir. | dogrula (mechanism-setup.cjs); INV yok | TARİHSEL — TAŞINDI (docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md) |
| 6 | Yoklama, üç eksenli canlılık | board.cjs yoklama (rollcall) filoyu ATIS (heartbeat), GOZCU (imlecin son tarama yaşı) ve SES (son not yaşı) eksenlerinde ölçer, okuyan fiil olduğu için --sid istemez. | board.cjs yoklama (INV kimliği yok) | GEÇERLİ (ALTYAPI hükmü 09-29: `yoklama` bugün canlı, ATIS ve SES eksenleri geçerli; GOZCU ekseni tarihsel, komut onu TARAMA/TESLİM diye yeniden adlandırdı) |
| 7 | Kapsam sınırı, adıyla | Duyma, uyanma, yedek kanal, yoklama ve kurulum kanıtı mekanikleştirilir; slot verme, kuyruk sırası ve çakışma hakemliği hüküm katmanıdır ve orkestratörde kalır; INV-MECH-1 yalnız yapıyı ölçer, çalıştığını ölçmez. | INV-MECH-1 | GEÇERLİ, birinci paragraf TARİHSEL — TAŞINDI (ALTYAPI hükmü 09-29: hüküm-katmanı ayrımı ve INV-MECH-1 paragrafı geçerli; "mekanikleştirilen" listesi arşive gitti) |
| 8 | Kapı eklendiğinde kanıt zorunluluğu | Bu cetveli zorlayan her kol bilerek bozularak (sabotajla) kanıtlanır; kanıtlanmamış bir kapı kapı değildir. | sabotaj tablosu (dogrula/prob/kanca brifingi); sonraki bölümlerde INV-BASH-WRITE-2, INV-HOOKS-2 vb. aynı yöntemle | GEÇERLİ (L241; ilke L503-506 ve L634-652'de sonraki bölümlere uygulanıyor, ancak L231-239 sabotaj tablosunun kendisi gözcü/prob'a ait tarihsel örnektir) |
| 9 | Kanca yazım kuralları: kök, kimlik, koparılmış süreç (9.1-9.7) | Kanca çalışma ağacını cwd'den çözmez (yol verilmişse hedefin kendi git deposundan, verilmemişse sid'den ağaç kimliğiyle), sid'i tekil varsaymaz ve belirsizliği görünür uyarıyla bildirir, git status ölçen kanca -uall kullanır, detached spawn windowsHide:true ile başlar, kanıt kapının kendi akışına bağlanır ve bozuk/boş stdin fail-open ama stderr'e "stdin okunamadi, karisilmadi" yazar. | INV-BASH-WRITE-2 (src/__tests__/conformance/bash-write-audit-tree.test.ts), INV-HOOKS-2 (src/__tests__/conformance/githooks-doc-scope.test.ts) | GEÇERLİ (L253, L286-294, L302-311, L363-377, L412-437) |
| 10 | Compact dayanıklılığı: 4 sabit alan + PreCompact kapısı (10.1-10.6) | Her oturumun durum dosyası SON GİRDİ, AÇIK KUYRUK, VERİLEN SÖZLER, BEKLEYEN KARARLAR alanlarını taşır; PreCompact kapısı durum dosyası hiç yoksa bloklar (exit 2), bayat (60 dk), eksik alan veya MEMORY.md 16384 baytı aşarsa yalnız uyarır, SessionStart(compact) durum dosyasının son bloğunu bağlama enjekte eder. | src/__tests__/conformance/precompact-durum-kapisi.test.ts (8 kol, 6 sabotaj); kaçış valfi VENTHUB_PRECOMPACT_KAPALI=1 | GEÇERLİ (L452-467, L478-484, L486-491; PreCompact'ta exit 2'nin compact'i iptal ettiği ölçülmemiş, L493-501) |
| 11 | KİMLİK: vekil kanıt ile asıl kanıt (E1-v2, 11.1-11.9.2) | lane-precommit kimliği CLAUDE_CODE_SESSION_ID (ASIL) ile <git-dir>/venthub-sid (VEKİL) sırasıyla okur, çelişkide asıl kazanır ve vekil dosya görünür uyarıyla onarılır, panoda hiç görülmemiş sid uyarır ama şerit kontrolünü atlamaz; taban tazeleme merge'inden sonra kayıp taraması koşulur ve çakışan dosya önce üretilmiş/kaynak diye manifest yapısına (artefaktlar[].ad ve kaynak.dosyalar) bakılarak sınıflandırılır, `--theirs` kaynak dosyada içerik silmektir. | e1-kimlik-kontrolu.test.ts; lane-precommit (E1) kapısı; INV kimliği yok | GEÇERLİ (L572-577, L583-595, L697-699, L737-743) |
| 12 | Geri alma muafiyeti (+ birleştirme muafiyeti) | Bir alarm yazan kapı, önerdiği düzeltmenin kendi kapılarından geçtiğini ölçmek zorundadır; geri-alma ve merge muafiyetleri dar, çok şartlı (tüm hedefler geri-alma sebepli, yalnız izole worktree, ölçülemezse fail-closed) ve sesli olur. | `bash-write-guard`, `bash-write-audit.cjs`, `lane-precommit.cjs` (kancalar); ayrı INV-/test dosyası adı yok (sabotaj tabloları 6/6 ve 6 sabotaj·5 KIRMIZI·1 bilinen sınır tarif edilmiş) | GEÇERLİ (L767-769) |
| 13 | Ağır-sınıf test eşiği | Ağır conformance testinin zaman aşımı test dosyası başına `vi.setConfig({ testTimeout: 60_000 })` ile yazılır, global `vitest.config.ts` değeri 20 sn kalır ve eşiğin yanına ölçülmüş boş-gövde değeri ile 27× notu yazılır. | `vi.setConfig` (test dosyası başına), `vitest.config.ts`; INV kimliği yok (etkilenen: `build-skip-positive-logic`, `eol-normalization` vb.) | GEÇERLİ (L880-886) |
| 14 | `board.cjs` bayrak semantiği | `--globs` tekrarlanırsa birikir (birleşim, stderr'e yol sayısı yazılır), `--sid/--lane/--to/--text` tekrarlanırsa iki değer birden yazılarak HATA (exit 1) verilir; sessizce ezme yoktur. | `src/__tests__/conformance/board-globs-tekrarlanan-bayrak.test.ts` (5 kol; INV kimliği yok) | GEÇERLİ (L925-929) |
| 15 | Üretilmiş artefakt ihlali ≠ dikiş yeri ihlali | Üretilmiş artefakt (manifest kaydı, manifestin kendisi, kardeş kaynağı olan companion `.md`) ihlali `bash-write-audit`'te yapısal olarak sınıflanır: DÜŞÜK ŞİDDET görünür kalır ama bloklamaz ve panoya not göndermez, sınıf ölçülemezse fail-closed gerçek sayılır. | `src/__tests__/conformance/bash-write-audit-uretilmis-sinifi.test.ts` (6 kol; INV kimliği yok) | GEÇERLİ (L1008-1015) |
| 16 | Mekanizma PR'ı inince ana dizin tazelenir | `scripts/board/**`, `.claude/hooks/**`, `.githooks/**` değiştiren PR master'a inince OPS'a bildirilir, OPS aynı turda ana dizini ff-pull eder (companion olmayan kirli dosya varsa yapılmaz), tek satır içerik kanıtı basılır ve otomatik tazeleme bilerek reddedilmiştir; ancak §20.2 (L1543-1547) merge ritüelinde koşullu otomatik ff-only sarma getirdiği için iki metnin birbirine göre kapsamı belgeden anlaşılmıyor. | yok (§16'da kapı yok; ilgili: `ana-agac-tazelik.test.ts` INV-ANA-AGAC-TAZE-1 yalnız §20.2'de geçiyor) | GEÇERLİ (ALTYAPI hükmü 09-29: kancalar ve pano aracı hâlâ ana dizinden yüklenir, tazeleme kuralı olduğu gibi durur; §20.2 ile çelişki yok) |
| 17 | Adres keşfedilebilirliği | Makine dönüşü sonrası ilk `SendMessage`'tan önce `ListAgents` zorunludur, ad↔şerit eşleşmesi işbaşı notundan teyit edilir ve adres yanlışsa geri alınamaz sınıfta içerik aktarılmaz; pano-sid uzayı ile mesaj-adres uzayı ayrı ayrı doğrulanır. | `board-hedef-serit-adi.test.ts` (INV-BOARD-9; `note` çıktısı alıcı şerit adını basar) | GEÇERLİ (L1115-1122, L1143) |
| 18 | İzin-reddi olay günlüğü | Normalde serbest bir iş reddedilirse bir kez AYNEN yeniden denenir, ret kılık değiştirilerek dolanılmaz, `deny` kuralı kip değiştirerek/ayar gevşetilerek açılmaz (iş insan eline geçer), ikinci ret ve eksik kalan mekanizma katmanı panoya bildirilir. | `scripts/board/izin-reddi-gunlugu.cjs` + `izin-reddi-gunlugu.test.ts` (INV-BOARD-10, 8 kol) | GEÇERLİ (L1198-1222) |
| 19 | Kimlik "açılış" kaydıdır, "sahiplik" değil | Ortak/ana ağaca (`absolute-git-dir === git-common-dir`) kimlik yazılmaz ve oradaki eski kayıt silinir, denetlenen küme kimlik ağaçları ∪ cwd ağacı ∪ ortak ana ağaçtır, ortak ana ağaç koşulsuz denetlenir ve baskındır, oradaki kir şerit ihlali gibi raporlanmaz/bloklamaz ama sessiz de kalmaz. | `e1-kimlik-kontrolu.test.ts` (10 kol) + `bash-write-audit-tree.test.ts` (13 kol); INV kimliği yok | GEÇERLİ (L1280-1304) |
| 20 | Çakışık PR'a hiç kapı koşmaz (20.1 merge ritüeli betiği, 20.2 ana ağaç tazeliği) | Self-merge ön koşulu iki ayrı ölçümdür: (a) `mergeable_state != dirty` ve `merge_commit_sha != null` (REST'ten okunur), (b) en az bir GH Actions kolu görülmüş olması; `gh pr merge` doğrudan çağrılmaz, merge yalnız `merge-ritueli.cjs ... --merge` ile yapılır, migration'lı PR yalnız `--onay` ile, ortak ağaca dokunan git komutu `-C <yol>` ile yazılır. | `scripts/hijyen/merge-ritueli.cjs` + `src/__tests__/conformance/merge-ritueli.test.ts` (19 kol); §20.2 için `ana-agac-tazelik.test.ts` (INV-ANA-AGAC-TAZE-1); INV kimliği yalnız bu ikisinde | GEÇERLİ (L1393-1399, L1452-1455, L1526-1547) |
| 21 | Kabul edilmiş eksik sessiz olamaz (companion üreteci, REC-67) | Kabul edilmiş bir eksiğin tek şartı görünür olmasıdır: başarısızlık çıkış kodundan değil çıktıdan fail-closed sınıflanır, kanıt logu kırpılmaz, kalıcı defter (`orion-belgesiz.jsonl`) eklemeli tutulur, sayaç oturum açılışında yüzeye çıkar ve büyüyen eksik yeniden Recep'e gider. | `src/__tests__/conformance/companion-defter.test.ts` (11 kol; INV kimliği yok) | GEÇERLİ (L1618-1632) |
| 22 | Üretilmiş artefakt çakışması: tek komut, sessiz çözüm yok | Taban tazeleme tek komuttur (`node scripts/hijyen/taban-tazele.cjs --agac <ağaç>`): ilan listesi manifestten okunur, ilan dışı tek yolda çakışma varsa durulur, yeniden üretim yalnız ilan edilmiş artefaktları commit'ler, çıkış kodu dürüsttür ve `--help` yan etkisizdir; `.gitattributes merge=ours` reddedilmiştir. | `src/__tests__/conformance/taban-tazele.test.ts` (24 kol); INV-DOC-4b (artefakt kaynak-SHA↔manifest kapısı, belgede anılıyor) | GEÇERLİ (L1713-1732, L1696-1709) |
| 23 | Yedeklilik türle ölçülür | Yedeklilik katman sayısıyla değil kaç katmanın konuşmayı BAŞLATABİLDİĞİYLE ölçülür, imleç taramayı kanıtlar duymayı değil (sütun TARAMA ve TESLIM diye ayrıldı), ve sessizlik eşikleri (eşik değerleri yalnız makine-okunur ESIKLER bloğunda yaşar) cetveldeki makine-okunur blokta yaşar, eşik değiştirmek cetveli değiştirmektir. | board-invariants (eşik bloğu silinirse/bozulursa alarm; 54 kol, sabotaj 8/8) | GEÇERLİ (L1894-1898, L1906-1910) |
| 24 | Kimlik sızdıran mutlak yol (REC-102) | Mutlak yol kapısı üç katmanlıdır: kod/konfig SIKI (yeni kalem = KIRMIZI), prose (.md) MANDAL (artmama şartı), companion `source_path:` ve `.archive/` kapsam dışı; gerekçeler makine-okunur ilan dosyasında durur ve kapının göremediği kalem adıyla yazılır. | docs/mutlak-yol-istisnalari.json (ilan dosyası); kapının kimliği bölümde adlanmıyor; INV-CETVEL-YAPI yalnız kusurlu bulunan başka kapı olarak anılıyor | GEÇERLİ (L2004-2013) |
| 25 | Fikstür sahadaki biçimi üretmeli | Türkçe metinle çalışan her eşleştirme ASCII-katlanmış metne karşı koşar ve fikstür sahada gerçekten yazılan biçimi (dile bağlı varyantlar dahil) üretmek zorundadır; kolun yeşilliği fikstürün ürettiği biçim kadardır. | precompact-durum-kapisi.cjs konformans takımı (Türkçe dolu=YEŞİL / alanı silinmiş=UYARIR çifti, sabotaj 5/5); INV kimliği yok | GEÇERLİ (L2075-2077, L2109-2110) |
| 26 | Kullanıcıya görünen metin ölçütten üretilir | Eksen adları başlıkta ve help metninde elle tekrar edilmez, tek `EKSENLER` listesinden üretilir; kol üretildiğini bağımsız beklenen küme/sayı sözcüğüyle ölçer ve yasak ad `yorumsuz` kaynakta aranır. | `src/__tests__/conformance/board-invariants.test.ts` (EKSENLER kolları: liste dolu ve her kayıt ad+açıklama taşır, başlık/help metni listeden üretilir) | GEÇERLİ (L2126-2133, L2149) |
| 27 | Bedelsiz hata kapı doğurmaz (ölçüm tarafı) | Durum DEĞİŞTİREN (yazan) board fiilleri koşan dosyanın yolunu (`__filename`) tek ortak noktada stderr'e beyan eder; okuyan fiiller (yoklama/who) beyan etmez. | INV-BOARD-KONUM-1 (4 kol, sabotaj 4/4) | GEÇERLİ (L2192-2204, L2208-2212) |
| 28 | Ayrışma tur başına ölçülür (uyarı + sayım) | Komutlarda mutlak yol ve git için daima `git -C <ağaç>` kullanılır, `git add -A` yasaktır (add açık dosya yolu alır), ve ana dizin + canlı şerit talebi birleşiminde tur-sonu kancası UYARIR ve SAYAR. | kapı değil, uyarı (tur-sonu kancası + sayaç); kancanın testleri: INV-BOARD-KONUM-2 (4 kol), INV-BEYANSIZ-OLCUM-1 (8 kol) | GEÇERLİ (L2243-2249, L2352-2354) |
| 29 | Karara giden ölçüm betikten gelir | Karara giden her sayı bir BETİKTEN gelir ve kaynak (betik, çıktı dosyası, tarih) gösterir; elden sorgu/tek seferlik grep yalnız keşiftir, geri alınamaz işlemin sayısı işlemden hemen önce yeniden ölçülür. | yok (kural 1 KAYNAK/CETVEL bloğunun sayısal karşılığı olarak anılıyor) | GEÇERLİ (L2383-2394) |
| 30 | Dal origin'de var ≠ iş yedekli | Merge edilmemiş ağaç/dal için kayıp ölçütü tektir, `git rev-list --count origin/<dal>..HEAD == 0` (yönlü: yerel ileri = kayıp riski), merge sonrası dal silmede ölçüt ağaç farkıdır, ve başkasının dal ucu oynatılmaz (ayrı `yedek/<ad>-<tarih>` dalı kullanılır). | ağaç silmede: `scripts/hijyen/agac-silme-kapisi.cjs` K2 (`rev-list --count HEAD --not --remotes`, upstream karşılaştırmasından güçlü) + `src/__tests__/conformance/agac-silme-kapisi.test.ts` (INV-AGAC-SILME-1, 5 kol + 3 sabotaj: yön ters, dal-başı, `-uall` yok; ALT-125); dal silme ve dal ucu kuralı için kapı yok | GEÇERLİ (L2427-2456) |
| 31 | Teslimat kanıtı bağımsız tanık ister | Teslimat kanıtı için bağımsız atan (`prob --to`, kendine verilemez) + eşleşme (`dogrula --gordum`) + tazelik (≤180 sn) üçü birlikte gerekir, gözcü yalnız `Monitor(persistent: true)` ile kurulur, cron kurulmaz (uyandırma SendMessage ile); bu koşullar sağlanınca "YEŞİL" denmesi §34 ile geçersizdir. | src/__tests__/conformance/fleet-mechanism-integrity.test.ts (altı kol); INV kimliği bölümde yok | GEÇERLİ (L2469-2470, L2518-2519, L2526-2529) |
| 32 | Canlı durum okuyan kapı pinlenir | Canlı depo durumunu okuyan kapı okumasını TEK BİR ANA (`git rev-parse HEAD` SHA) sabitler ve sonuçları modül düzeyinde memoize eder, fikstüre çevrilmez; pinlenemeyen index okuması iki kez okunup eşitse kabul edilir. | kural pinli kapılarda uygulanır: `src/__tests__/conformance/uretilmis-artefakt-ilan-kapsami.test.ts` (`PIN = rev-parse HEAD`, index kolu çift okuma) ve `src/__tests__/conformance/taban-tazele.test.ts` (`PIN` ile `git show <PIN>:<yol>`); ayrı bir "pinlenmemiş kapı" bekçisi yok (ALT-125, 1 Kasım ölçüldü) | GEÇERLİ (L2590-2593, L2602-2608) |
| 33 | Bekleyen jeton kuyruktur | Bekleyen jetonlar atan başına `bekleyenler` sözlüğünde yaşar (doğrulanan kayıt TÜKETİLDİ sayılır, eşiği aşan kayıt düşer), beklenen jeton ekrana BASILMAZ, `prob --to` başkasının canlı doğrulanmamış kaydında DURUR (çıkış 2, `--yine-de` ile geçilir) ve cron katmanı KAPALI (Recep kararı 2026-09-06, yeniden görüşülecek). | INV-MECH-JETON-KUYRUK (fleet-mechanism-integrity.test.ts; sabotajda 23 testten 4 düştü) | GEÇERLİ (L2646-2659, L2667-2670, L2679-2682) |
| 34 | Teslimat katmanında YEŞİL yoktur (REC-287) | Teslimat katmanında `YESIL` sınıfı YOKTUR: akranın taze jetonu `ZAYIF-PAYLASILAN` (bu katmanın tavanı, kırmızı SAYMAZ, damga yazılır), kendi probunun jetonu `ZAYIF-OZ` (KIRMIZI sayar), sınıf damgaya `teslimKanitSinifi` olarak yazılır. | INV-MECH-BAGIMSIZLIK-1 (fleet-mechanism-integrity.test.ts) | GEÇERLİ (L2751-2752, L2758-2762, L2784-2791) |

---

## 1. Niçin bu cetvel var — ölçülmüş vaka, tahmin değil

2026-08-20 sabahı **dört oturum** panoya sağır kaldı. Sağırlığın ayırt edici özelliği şudur ve
bu cetvelin tamamı bu cümlenin üzerine kuruludur:

> **Sağırlık sessizdir.** Hiçbir satır üretmez, hiçbir kapı kırmızı yanmaz, hiçbir hata
> mesajı düşmez. "Bugün pano sakin" gözlemiyle "hiç kimse beni duymuyor" gözlemi **birbirinin
> aynısıdır.**

Bedeli ölçüldü: Recep her oturumu tek tek elle dürtmek zorunda kaldı; adresli iş emirleri
saatlerce alıcısına ulaşmadı; üç şeridin turu boşa döndü.

İkinci vaka daha keskindir ve buraya kasten yazılmıştır:

> Hayatta-kalma katmanını **mekanikleştirmekle görevli şerit** (ALTYAPI), kendi katmanını
> kurmadı. Talimat **dört ayrı kanaldan** ulaşmıştı: pano notu, sıralı emir, yazılı hafıza
> dosyası (`fleet-dies-with-the-app`) ve şeridin kendi raporu. Dördü de davranış üretmedi.
> Kurulum ancak Recep doğrudan sorduğunda gerçekleşti.

Buradan çıkan hüküm:

> **Talimat davranış üretmez; mekanizma üretir.** Yazılı bir ders, açılış adımına
> bağlanmadıkça bilgi verir, davranış vermez.

## 2–5. v1.0 gözcü/cron modeli — TAŞINDI (tarihsel, yürürlükte değil)

Üç katman (gözcü + cron + tur-sonu uyanışı), kurulum kuralı, ayırt edici prob testi ve ölçülen/beyan edilen ayrımı
v1.0 modeline aittir; model 2026-09-14'te emekli edildi (§0). Kod yorumlarındaki §2–§5 atıfları için tam metin:
`docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md` (kelimesi kelimesine, silinmedi).

## 6. Yoklama — üç eksenli canlılık

> **Güncel (2026-09-29, ALTYAPI hükmü):** aşağıdaki GOZCU ekseni tarihseldir; komut onu artık TARAMA/TESLİM olarak
> yeniden adlandırılmış basar ve "gözcü EMEKLİ, bu sütun arıza değil" der. Canlı ölçüm ATIS ve SES eksenleridir.

`board.cjs yoklama` (eşanlamlı: `rollcall`) filoyu **üç ayrı eksende** ölçer:

| eksen | soru | kaynak |
|---|---|---|
| **ATIS** | oturum yaşıyor mu | pano heartbeat yaşı |
| **GOZCU** | panoyu **duyuyor** mu | imlecin son tarama yaşı |
| **SES** | iş **üretiyor** mu | son notunun yaşı |

Niçin üç eksen — ölçülmüş vaka: bir şeridin atışı **1 dakikalık**, son notu **1642 dakikalık**
ve içeriği `"test"`ti. Atış oturumun *yaşadığını* söyler; *duyduğunu* ya da *ürettiğini*
söylemez. Tek eksenli canlılık bu üç durumu tek kelimeye ("canlı") indirger ve sağırlığı gizler.

`yoklama` **okuyan** bir fiildir, `--sid` istemez: sağırlığı ölçmek isteyen tarafı (orkestratör,
Recep, yeni açılan oturum) tam da ölçüme muhtaç anda kimlik şartıyla dışarıda bırakmak yanlış
olurdu. Yazan fiiller kimliksiz koşmaz; okuyan fiiller koşar.

## 7. Kapsam sınırı — ADIYLA

**Mekanikleştirilen (v1.0 modeli, TARİHSEL):** liste `docs/archive/fleet-mechanism-v1-gozcu-cron-tarihce.md`
dosyasının "§7 birinci paragraf" bölümüne taşındı (2026-09-29, ALTYAPI hükmü). Canlı olan yalnız yoklama (§6).

**Bilinçli olarak mekanikleştirilMEYEN:** slot verme, kuyruk sırası, çakışma hakemliği.
Bunlar **hüküm katmanıdır** ve orkestratörde kalır. Gerekçe: bu kararlar tempo, risk ve
öncelik tartar; mekanikleştirilirse yanlış kararı hızla ve tekrar tekrar verirler.

**Ölçülmeyen kalan:** `INV-MECH-1` mekanizmanın **yapısını** ölçer, o an **çalıştığını**
ölçmez ve ölçemez — bu bir çalışma zamanı sorusudur, cevabı `prob` ve `yoklama`dadır. Yapı
denetimi, davranış kanıtının yerine geçmez.

## 8. Kapı eklendiğinde kanıt zorunluluğu

Bu cetveli zorlayan her kol **bilerek bozularak** kanıtlanmıştır (2026-08-20):

| sabotaj | sonuç |
|---|---|
| gözcü hiç kurulmadan `dogrula` | KIRMIZI, 3 kalem kanıtlanmadı, çıkış 1 |
| gözcü hiç kurulmadan `prob` | KIRMIZI, imleç dosyası yok, çıkış 1 |
| gözcü canlıyken imleç geçici olarak kaldırıldı, kanca koşuldu | brifingde MEKANİZMA kırmızı satırı belirdi |
| gözcü canlıyken kanca koşuldu | MEKANİZMA satırı **yok** (yanlış pozitif üretmiyor) |
| `dogrula --jeton` uydurma jetonla | KIRMIZI, beklenen ve verilen jeton **adıyla** yazıldı |

Kanıtlanmamış bir kapı, kapı değildir.

## 9. Kanca yazım kuralları — KÖK, KİMLİK ve KOPARILMIŞ SÜREÇ

Bu bölüm 2026-08-27'de yazıldı. Niçin o gün: `bash-write-guard` ve `bash-write-audit`
kancalarının ikisi de **yanlış ağacı ölçüyordu** ve bunu söyleyen tek bir satır cetvel yoktu
(grep ile ölçüldü: `docs/standards/` altında kanca kök çözümünden bahseden hiçbir yer yok).
Kural yazılı olmadığı için iki kanca aynı hatayı bağımsız olarak yaptı — el kitabı
"hatırlanan" değil "yazılan" şey olmalı.

### 9.1 `cwd` KÖK DEĞİLDİR

**Kural: bir kanca çalışma ağacını `girdi.cwd` / `process.cwd()`'den ÇÖZMEZ.**

Ölçüm: bu ortamda Bash cwd'si sessizce **ana çalışma dizinine resetlenir** — araç çıktısının
sonunda `Shell cwd was reset to …` satırı basılır (PRICING ve EDGE bağımsız ölçtü). Şerit
kendi worktree'sinde çalışırken kancaya gelen `cwd` ana depoyu gösterir. Sonuç iki kancada da
aynı oldu: kapı **koştu**, sadece **başka bir ağacı** ölçtü, ve hiçbir test bunu göstermedi.
Ana depoda 5 kirli yol vardı, şeridin ağacında 40+.

Yerine ne kullanılır — **girdinin türüne göre değişir, ve bu tutarsızlık değildir:**

| kancanın girdisi | kök nasıl çözülür | örnek |
|---|---|---|
| **yol verilmiş** (komut metninde hedef var) | her hedefin kökü **kendi git deposundan** sorulur: `git -C <hedefin dizini> rev-parse --show-toplevel` | `bash-write-guard.cjs`, `board.cjs repoRootFor` |
| **yol verilmemiş** ("ne değişti" sorusu) | önce **ağaç kimliği** çözülür: sid → `venthub-sid` dosyaları → ağaç(lar) | `bash-write-audit.cjs` |

İkinci satırda hedef yoktur, dolayısıyla "hedefin deposu" diye bir şey de yoktur; soru
sorulabilmesi için **hangi ağaç** olduğunun önce bilinmesi gerekir.

**VentHub'a ait mi?** `git rev-parse --git-common-dir` ile ölçülür: bütün VentHub
worktree'leri **aynı** ortak dizini paylaşır, başka bir depo (orion, orion-registry,
corpus-callosum) paylaşmaz. Bu ölçüm aynı zamanda korumayı ayakta tutar: pano dizini
(`C:/tmp/venthub-board`), scratchpad ve `/dev/null` bir VentHub deposu içinde değildir, o
yüzden atlanır — **bunları bloklamak panoyu öldürür ve filo birbirini duymaz hâle gelir.**

### 9.2 KİMLİK: `venthub-sid` — ve sid TEKİL DEĞİLDİR

`session-board.cjs` her oturum açılışında sid'i `<absolute-git-dir>/venthub-sid` dosyasına
yazar (worktree-yerel; ortak dizine yazılsa bütün şeritler aynı kimliği okurdu). Kimlikten
ağaca giden okuma iki kaynağı tarar:

- `<ortak>/worktrees/<ad>/venthub-sid` → ağaç = `<ad>/gitdir` içeriğinin dizini
- `<ortak>/venthub-sid` → ağaç = ana depo

**Kural: sid'in tekil olduğunu VARSAYMA.** Ölçüm (2026-08-27): `e033dc3e` **üç** worktree'de
(vh-comp, vh-inv7, vh-rec80), `4397deef` **iki** worktree'de kayıtlıydı; ayrıca ana deponun
kimlik dosyası bir şeridin sid'ini taşıyordu. Belirsizlikte davranış:

1. **Sessizce birini SEÇME.** Seçim, onarmaya çalıştığımız "yanlış ağacı ölçtü ve yeşil
   göründü" arızasını aynen geri getirir.
2. **GÖRÜNÜR uyarı bas** ve **eşleşen bütün ağaçları** denetle.
3. Hiç eşleşme yoksa `cwd`'ye düşmek meşrudur ama **sessiz olamaz**: düşüşün kendisi ve
   sebebi yazılır. "Hiçbir şey bulamadı" ile "hiçbir yere bakmadı" ayırt edilebilir olmalı.

**Ağaç nitelikli anahtar:** aynı bağıl yol iki ağaçta birden kirli olabilir. Kanca durumu
dosyada tutuyorsa anahtar `<ağaç>::<bağıl yol>` olmalı; nitelenmemiş anahtar ikinci ağacı
sessizce "zaten bildirildi" sayar. Anahtar biçimi değişirse eski taban **doğrudan
karşılaştırılmaz** (her yol "yeni" görünür, tek turda onlarca sahte alarm düşer) — taban
yeniden kurulur ve o turda alarmın bastırıldığı **yazılır**.

### 9.3 `git status` ile ölçen kanca `-uall` KULLANIR

Varsayılan `--untracked-files=normal`, **yeni bir dizin** altındaki izlenmeyen dosyaları tek
satırda dizin olarak toplar: `?? zzz-audit-sinavi/`. O satır bir dosya yolu değildir, hiçbir
claim glob'una (`.../**`) uymaz ve kapı **sessizce ötmez**. Yani "başka şeridin ağacına YENİ
dosya eklemek" — en tipik ihlal biçimi — tam da görünmeyen hâldi. Bu kusuru
`INV-BASH-WRITE-2`'nin körlük kolu yakaladı; kapı yazılmadan önce kimse fark etmemişti.

### 9.4 Koparılmış süreç: `windowsHide: true` ZORUNLU

Windows'ta `spawn(..., { detached: true })` ile başlatılan çocuk süreç, `windowsHide`
verilmezse kendi konsolunu alır ve bir `conhost.exe` **penceresi açılıp kapanır**.
`stdio: 'ignore'` bunu **önlemez** — çıktıyı yutar, pencereyi değil.

Ölçülmüş vaka: Recep "her oturum açılışında pencereler yanıp sönüyor" diye bildirdi; o gün
sayılan 18 pencerenin 1'i `session-board.cjs`'in registry senkron süreciydi (kalan 17
Antigravity MCP config'inden geliyordu: `npx` ve çıplak komut adları Windows'ta `.cmd`
kabuğuna çözülür → `cmd.exe` + `conhost.exe`; ayrı olarak onarıldı). **Tam yol ile başlatılan
`node` / `python.exe` süreçleri pencere açmaz** — Claude Code'un kendi MCP config'i böyledir ve
66 node + 22 python sürecinin görünür penceresi yoktu.

### 9.5 Bu bölümün kanıtı

`INV-BASH-WRITE-2` (`src/__tests__/conformance/bash-write-audit-tree.test.ts`) beş kollu ve
her kolu **sabotajla** kanıtlandı; sağlam sürüme dönüş `sha256` ile doğrulandı:

| sabotaj | düşen kol sayısı |
|---|---|
| ağaç yine `cwd`'den çözülsün (eski hâli) | 3 |
| `git status -uall` kaldırılsın | 3 |
| sid belirsizliği sessiz geçilsin | 1 |
| "kimlik çözülemedi" uyarısı susturulsun | 1 |
| taban biçim-geçişi koruması kaldırılsın | 1 |

⚠ Sabotaj ölçümünün **kendisi** ilk turda kördü: `--reporter=basic` (vitest 4'te yok) koşumu
çökertti, hiçbir test koşmadı ve beş sabotaj da "fark edilmedi" göründü. Bu yüzden ölçüm
betiği artık **ön koşul olarak `geçen > 0`** doğruluyor: `düşen = 0` ancak araç gerçekten bir
şey okuduysa kanıttır.

### 9.6 Kanıtın TAŞIYICISI — ölçtüğün olayla aynı akışta mı?

> Ölçülmüş vaka (2026-08-27, T166-VH / INV-HOOKS-2). Bu madde bir tercih değil, **iki gün ve
> dört şeridi** tutan bir yanlış teşhisin bedelinden çıktı.

`githooks-doc-scope.test.ts` CI'da kırmızı, **yerelde aynı girdiyle yeşildi**. Kırmızı, master'ın
`c96977f6` ucunda başladı ve #858 / #856 / #855'i birden bekletti. Üç şerit (ALTYAPI, AUTH, OPS)
kırmızıyı iki gün boyunca **"süzgeç kesiyor"** diye okudu. Süzgeç suçsuzdu.

**Arıza ölçüm aracındaydı:** test, kancanın bitişini kancanın **günlüğünden** (`LOG`) bekliyor,
kanıtı **başka bir dosyadan** (`py.log`) okuyordu. İki dosya, tek bekleyiş — yapısal yarış.

#### Neden fark edilmedi: yanlış ama TUTARLI görünen hikâye

| ne yapıldı | doğru muydu | yine de yanlışa götürdü çünkü |
|---|---|---|
| Ham CI logu okundu, iki `PYCALL` satırı görüldü | Satırlar **gerçekti** | Yarışan bir dosyanın **anlık görüntüsüydü** |
| Hayatta kalanlar/kaybolanlar eşleştirildi | Korelasyon **gerçekti** | Kesilme noktası **yazma sırasıyla hizalı**ydı, o yüzden "gerçek depoda var mı" gibi sahte bir temizlik üretti |

Bu, hata sınıflarının en tehlikelisidir: veri doğru, korelasyon güçlü, hikâye tutarlı — ve
mekanizma yanlış. Çürütülmesi kolay görünmez.

#### Kural

1. **"Alınan değeri oku" YETMEZ.** Ek soru: *bu değerin taşıyıcısı, ölçtüğüm olayla aynı akışta mı?*
   Ayrı dosyaya yazılan kanıt, tek bir bitiş işaretiyle beklenip okunursa sessiz yarış üretir.
2. **Kanıtı kapının kendi akışına bağla.** Onarım eşiği büyütmek DEĞİLDİ: sahte üretici `PYCALL`
   satırını stdout'a basar, kanca onu `>> "$LOG" 2>&1` ile kendi günlüğüne alır. Kanıt ile
   `=== bitti` artık **aynı dosyada, aynı sırada** — yarış imkânsız hâle gelir.
   *Ölçüm:* onarım öncesi kod **4 koşumda kırmızı**, sonrası **2 koşum üst üste yeşil**.
3. **Her kapı SAYI bassın (yokluk kanıtı).** Teşhisi mümkün kılan tek şey süzgece eklenen
   `[doc-scope] GIRDI 10 satir · CIKAN 4 yol` satırı oldu. O satır olmadan **"kapsam sıfır
   döndürdü"** ile **"kanıt okunamadı"** aynı görünüyordu. Sayı yoksa körlük vardır.
4. **Şüphelendiğin mekanizmayı BORUDAN SÖKÜP izole çağır** (AUTH'un ölçümü). Kirli bir boru
   üzerinden akıl yürütmek iki gün yedi; `kapsamda()`'yı dört sabit girdiyle doğrudan çağırmak
   bir tur sürdü ve süzgeci akladı. İzole çağrı + muhasebe satırı = **iki bağımsız yöntemle** aynı
   sonuç; tek yöntem hiçbirini kesinleştirmiyordu.

#### Elenen iki mekanizma (kayda geçer — geri alınmış hipotez de bilgidir)

- *"Kanca gerçek ağaçta varlık/izlenme kontrolü yapıyor"* (AUTH önerdi, **kendisi geri aldı**):
  `doc-scope.cjs` baştan sona okundu, dosyada tek bir `existsSync`/`ls-files`/git çağrısı yok.
- *"stdin boş / EAGAIN"* (ALTYAPI önerdi, **AUTH çürüttü**): dayanağı vitest'in **kırpılmış**
  assertion çıktısıydı; ham logda `py.log` boş değildi. → §9.5'teki "kırpılmış çıktı kanıt
  değildir" maddesiyle aynı kök.

> Yan ürün, ayrıca korunur: süzgeç stdin hatasını `catch` ile yutmuyor ve stdout'a
> `fs.writeSync(1, …)` ile **kısmi yazma ele alınarak** yazıyor. `process.stdout.write` POSIX
> borusunda asenkrondur; süreç boşalmadan çıkarsa kuyruk sessizce uçar. İkisi de "sessizce
> hiçbir şey üretmeyen kanca" sınıfına ait ve #859'da kapatıldı.

#### 9.6.1 Bu maddenin kanıtı

`INV-HOOKS-2`'nin altıncı kolu (`src/__tests__/conformance/githooks-doc-scope.test.ts`) sabotajla
kanıtlandı; her turdan sonra sağlam sürüme dönüş `sha256` ile doğrulandı ve **ön koşul olarak
`geçen > 0`** arandı (sağlam sürüm 6/6 geçiyor):

| sabotaj | düşen kol |
|---|---|
| muhasebe satırı (`GIRDI … CIKAN …`) susturulsun | 1 |
| boş girdide stdout kirletilsin (veri kanalı temiz kalmasın) | 1 |

⚠ Sabotaj aracının **kendisi** ilk turda yarım kaldı: çalışma ağacındaki dosya **CRLF** ile
checkout edilmişti ve düz `\n` içeren çok satırlı arama dizisi hiç eşleşmedi — tek satırlık desen
tutmuşken. Betik bunu `UYGULANAMADI (desen tutmadı)` diye bildirdiği için fark edildi; bildirmeseydi
"iki sabotajdan biri yakalandı" diyen **yanlış bir kanıt** yazılacaktı. Çok satırlı sabotaj deseni
Windows checkout'unda **EOL-bağımsız** (`\r?\n`) olmalıdır. Bu, §9.5'teki "ölçüm aracının kendisi
kör olabilir" dersinin ikinci örneğidir; ölçüm aracı da ölçülür.

---

### 9.7 BOZUK / BOŞ `stdin`: fail-OPEN ama SESSİZ DEĞİL (REC-308)

**Kural.** Bir kanca `stdin`den beklediği JSON'u okuyamazsa (bozuk ya da boş):

1. **İşi DURDURMAZ** — `exit 0`, yazım serbest kalır.
2. **SESSİZ KALMAZ** — `stderr`e tek satır düşer: `[<kanca>] stdin okunamadi, karisilmadi`.
3. Karar üretmez: hiçbir şeyi onaylamaz, hiçbir şeyi reddetmez. "Ölçemedi" hâli, "geçti"
   hâlinden **ayrı** yazılır.

**Niçin `exit 2` değil.** Bozuk `stdin` **harness/süreç sınıfı** bir arızadır; kancanın gördüğü
tek dosyanın özelliği değildir. O anda `exit 2` vermek, sebebi hiç ilgili olmayan **bütün
yazımları** durdurur — yani katmanın kendisi kesinti kaynağı olur (kendi kendine kesinti).
`lane-guard` bunu 2026-08 ölçümünden beri böyle yapıyor ve gerekçesi dosyasının başında yazılı.

**Niçin sessiz de olmaz.** Sessiz fail-open, kapının **çalışmış gibi görünüp hiçbir şey
ölçmediği** hâldir — bu projede en pahalı kusur sınıfı (§9.5 companion sessizliği: üç gün fark
edilmedi; 2026-09-12 kanca yolu vakası: `MODULE_NOT_FOUND` düştü, kapı yeşil göründü). Bir satır
`stderr`, o hâli görünür yapmanın en ucuz biçimidir.

**Kapsam.** Kural PreToolUse / Stop / SessionEnd / PreCompact kancalarının hepsi için geçerlidir.
Güvenlik kancaları da dahildir: `sensitive-path-guard` bozuk girdide `.env` yazımını **durdurmaz**
ama durduramadığını **söyler**. Sınıf ayrımı yok; ayrım yapmak "hangi kanca hangi hâlde ne yapar"
sorusunu yeniden hatırlamaya bağlar.

**Ölçüt (test biçimi).** Her kanca testinde bir kol: bozuk girdi → `exit 0` **ve** `stderr`
boş değil. Tek başına "exit 0" kolu bu kuralı ölçmez — sessizlik tam orada saklanır.

---

## 10. Compact dayanıklılığı — 4 sabit alan + PreCompact kapısı

**Niçin var — ölçülmüş vakalar, tahmin değil.**
2026-08-27: compact dönüşünde durum dosyası okunmadı; gün boyu bedel ödendi.
2026-08-28: kullanıcının geçiş anında yazdığı mesaj yutuldu — 3 tur kayıp + güven hasarı.
Aynı gün ölçüldü ki bu makinede **PreCompact kancası hiçbir ayar katmanında tanımlı değildi**
(proje/kullanıcı/local `settings.json` + 11 eklenti `hooks.json` → 0 eşleşme; negatif kontrol
olarak aynı tarama `SessionStart` için 153 dosya buldu). Yani compact dayanıklılığımız
tamamen ajan disiplinine dayanıyordu: kural yazılıydı, **mekanizma yoktu**. Bu bölüm o
boşluğu kapatır ve §4'ün "öz-test değil, ayırt edici test" ilkesini compact'e uygular.

### 10.1 Durum dosyası — DÖRT SABİT ALAN (zorunlu)

Her oturumun bir durum dosyası vardır; adı `lane-day` / `state` / `durum` kalıbını taşır ve
frontmatter'ında `metadata.originSessionId` oturum kimliğini tutar. Compact bloğu şu dördünü
**adıyla** içerir:

| alan | cevapladığı soru |
|---|---|
| **SON GİRDİ** | kullanıcıdan bana en son ne ulaştı |
| **AÇIK KUYRUK** | sırada ne var, hangi sırayla |
| **VERİLEN SÖZLER** | kime ne taahhüt ettim |
| **BEKLEYEN KARARLAR** | kimde hangi karar bekliyor |

Dördü de **ölçülebilir olsun diye** sabittir: alan adları serbest bırakılırsa "tutarsızlık"
bir yargı olur, oysa alanın varlığı bir ölçümdür. Kapı bu dördünü arar.

### 10.2 Eşikler — SAYIYLA yazılı

| eşik | değer | ölçüm tabanı |
|---|---|---|
| durum dosyası bayatlık | **60 dakika** | 2026-08-28: aktif beş şeridin dosyaları 1/9/17/27/35/39/46 dk yaşındaydı; bir sonraki değer 356 dk (kapanmış gün). 60, en eski aktif dosyaya pay bırakır ve kapanmış günü ayırt eder. 30 seçilseydi o gün AUTH yanlış alarm alırdı. |
| `MEMORY.md` boyut (ana ve ajan indeksi) | **200 satır YA DA 25.000 karakter** (hangisi önce dolarsa); yumuşak 160 satır / 20.000 karakter. Departman indeksinin 8.000 baytlık ev hedefi (OPS-193) ayrıdır, Claude sınırı değildir | 2026-12-05 ARC-350: birim karakter (Claude Code 2.1.334 kırpılmış metnin `length` değerini ölçer; "24.4KB" = 25000/1024). 2026-09-29 REC-433 1.9 yeniden ölçümü: 48 KB/250 satır 129. satırda, 7 KB/600 satır 200. satırda kesildi; model bağlamına "Only part of it was loaded" notu düşüyor. Eski "16384" değeri doğrulanmadı. Sınırın ötesi sessizce düşer (kullanıcıya görünmez). |

Eşikler koddan **export edilir** ve conformance testi cetveldeki sayıyla eşleştiğini ölçer;
sihirli sayı bırakmak, sonraki değiştirenin neyi neden değiştirdiğini bilememesi demektir.

### 10.3 Kapının davranışı — ne bloklar, ne uyarır

**BLOKLAR (exit 2):** oturumun hiç durum dosyası yok. Bu halde compact = kesin kayıp.
**UYARIR (exit 0):** dosya bayat · dört alandan biri eksik · `MEMORY.md` eşiği aşıldı.
Bayatlık **asla bloklamaz**: compact'i engellemek, kaybettirdiğinden fazlasını maliyet
yazabilir. Kilitlenmeye karşı kaçış valfi `VENTHUB_PRECOMPACT_KAPALI=1` ve valfin kendisi
testlidir — kaçış yolu ölçülemiyorsa kaçış yolu yoktur.

### 10.4 Dönüş ayağı — SessionStart(compact)

`SessionStart` kancası `source === 'compact'` kolunda durum dosyasının **son bloğunu**
bağlama enjekte eder. Gerekçe: "dönüşte durum dosyanı oku" demek ile **okutmak** aynı şey
değil; 08-27 vakasında kural yazılıydı ve yine okunmadı. Tüm dosya değil son blok basılır —
kırpılmış bağlamı yeniden doldurmak çözüm değildir.

### 10.5 Bilinen sınır — ÖLÇÜLMEMİŞ, kapı buna güvenmez

Platform belgesi `exit 2` için "blocking error, stderr fed back to Claude" diyor; ancak
**PreCompact'ta compact'i gerçekten iptal ettiği bu makinede ölçülmedi** — compact'i kullanıcı
tetikler, ajan tetikleyemez, yani bu ölçüm ajan tarafından yapılamaz (ÖNCÜL-ÖLÇÜM hükmünün
"ÖLÇÜLEMEZ" kutusu; bir seçim değil, bir özellik). Bu yüzden kapı o davranışa **güvenmeyecek**
biçimde tasarlandı: blok çalışmasa bile stderr Claude'a beslenir ve uyarı görünür. İlk gerçek
compact'te davranış ölçülüp bu madde güncellenecek — güncellenene kadar burada "iddia" olarak
durur, "kanıt" olarak değil.

### 10.6 Kanıt zorunluluğu (§8'in bu bölüme uygulanışı)

Kapı `src/__tests__/conformance/precompact-durum-kapisi.test.ts` ile sekiz koldan ölçülür.
Kolların **bağlılık** ayağı ayrıca zorunludur: kanca dosyasının var olması yetmez, `settings.json`
içinde `PreCompact` olayına bağlı olduğu ölçülür — bu depoda "yazıldı ama bağlanmadı" ölçülmüş
bir sınıftır ve yalnız o kol yakalar. Sabotaj tablosu:

| sabotaj | düşen kol |
|---|---|
| `settings.json` bağlaması sökülsün | bağlılık |
| blok kolu sökülsün (durum dosyası yokken sessizce geçsin) | blok |
| ad filtresi sökülsün (her dosya durum dosyası sayılsın) | ayırt edicilik |
| `require.main` koruması sökülsün | modül |
| güvenlik valfi sökülsün | valf |
| bayatlık eşiği değiştirilsin | eşik |

⚠ Bu tablonun **ilk turu yanlış hedefi vurdu** ve bunu kaydetmek şart: "ad kalıbı katmanı"
sabotajı yeşil kaldı ve ilk okuyuşta **kör nokta** sanıldı. Ölçünce **fazlalık** olduğu
görüldü — gerçek ders dosyaları dört alandan sıfırını taşıyor, yani içerik katmanına hiç
girmiyorlar ve sabotaj davranışı değiştirmiyordu. Aynı ölçüm ikinci bir kusuru açtı: içerik
katmanının eşiği 2'ydi ve **gerçek durum dosyalarını da dışlıyordu** (onlar da yalnız bir alan
tutuyor), yani katman ölüydü. §9.5'in dersi burada üçüncü kez doğrulandı: sabotajın
**çıktısını** değil **eşdeğerliğini** ölç; yeşil kalan sabotaj kapıyı değil ölçüm aracını
suçlayabilir.

**ÖLÇÜM SONUCU (2026-08-28, taze koşum):** `6 sabotaj | KIRMIZI 6 | kör 0 | ATLANAN 0`.
Ön koşul 8/8 yeşil, onarım sonrası 8/8 yeşil, sha doğrulandı. Yani tablodaki altı kolun
altısı da gerçekten yük taşıyor — hiçbiri süs değil.

⚠ **ÖLÇÜM ARACININ KENDİ KUSURU, §9.5'in dördüncü örneği.** Bu tablonun ilk koşumu YARIM
kaldı: betik çalışırken durduruldu ve `onar()` adımı hiç çalışmadı — depoda sabotaj artığı
kaldı (`require.main` koruması sökülü). Yani yarım sabotaj yalnızca kanıt üretmemekle
kalmaz, **depoyu bozuk bırakır** ve bir sonraki koşum "kapı zaten kırmızı" diyerek durur.
İki onarım yapıldı: (1) sabotaj döngüsü `try/finally` içine alındı, artık kesilme/exception
fark etmeksizin dosyalar asıl haline döner ve sha doğrulanır; (2) test koşumu `npx` yerine
doğrudan `node node_modules/vitest/vitest.mjs` çağırır — ölçüldü, `npx` bir koşumu 60 sn'nin
üstüne çıkarıyordu ve ilk turun zaman aşımına uğramasının sebebi testler değil bu overhead'di.
Kural: **yarım sabotaj kanıt değildir; kanıt tablosu ancak ATLANAN 0 ile birlikte okunur.**

## 11. KİMLİK — vekil kanıt ile asıl kanıt (E1-v2)

**Ölçüldü 2026-08-28 (ALTYAPI, kendi ağacında, kendi kapısı bloklayınca).** §9.1 kancanın
**hangi ağacı** ölçtüğünü konu alıyordu. Bu bölüm bir adım öncesini konu alır: **kim olduğunu.**

### 11.1 Olay

`lane-precommit` (E1) kimliği `<git-dir>/venthub-sid` dosyasından okuyordu. Bu dosyayı
SessionStart kancası yazar — ama oturumun **açıldığı** ağaca, **çalıştığı** ağaca değil. Bir
oturum ana dizinde açılıp işini bir worktree'de yaparsa, o worktree'deki kimlik orada **en son
oturum açanın** sid'i olarak kalır.

Sonuç: kapı `vh-altyapi-851` ağacında ALTYAPI'yı "başka şerit" sanıp **kendi claim'indeki**
dosyada bloklad. Dosyada yazan sid `dc2b0b90` — ağacı kuran, çoktan ölmüş bir oturum.

### 11.2 Körlüğün biçimi ve YÖNÜ

Eski dedektör yalnız **"kimlik dosyası YOK"** hâlini arıyordu (o sabah URUN'un ağacında bunu
doğru yakaladı). **"Dosya VAR ama YANLIŞ SAHİBE ait"** hâlini görmüyordu. İki hâl aynı arızayı
doğurur — şerit kontrolü yanlış oturum adına koşar — biri sessizdi.

**Yön önemlidir.** Ölçülen vakada hata *güvenli* yöne düştü: kapı kendi sahibini bloklad, yani
gürültü yaptı. **Ters yön sessizdir:** bayat sid *canlı* bir şeride aitse, o ağaçta çalışan
kişi **onun yetkisiyle** yazar ve kapı hiç ses çıkarmaz. Bu yüzden düzeltme "daha çok blok"
değil, **doğru kimlik + görünür uyarı**dır.

### 11.3 Kural — kanıt sıralaması

| sıra | kaynak | sınıf |
|---|---|---|
| 1 | `CLAUDE_CODE_SESSION_ID` (env) | **ASIL** — commit'i tetikleyen sürecin kendi kimliği |
| 2 | `<git-dir>/venthub-sid` | **VEKİL** — elle/terminalden commit için tek kaynak |

Çelişkide **asıl kazanır**, çelişki **görünür uyarı** olarak basılır ve vekil dosya asıl
kimlikle **onarılır** (yan etki gizli değildir, uyarısı vardır).

### 11.4 Bilinmeyen kimlik UYARIR ama kontrolü ATLAMAZ

Env yoksa ve dosyadaki sid panoda **hiç görülmemişse**, kapı bunu **söyler** ve şerit
kontrolünü **yine de koşturur**.

⛔**İLK YAZIMDA BURASI FAIL-OPEN'DI VE YANLIŞTI — kusuru CI buldu, yerel takım bulamadı.**
Gerekçem "yanlış blok `--no-verify` alışkanlığı kazandırır" idi ve **yanlış blok üretilebileceği
varsayımına** dayanıyordu. Varsayım ölçümle çöküyor:

> Panoda hiç görülmemiş bir sid, panoya hiç **claim yazmamış** demektir (claim bir olaydır ve
> olayı yazan sid'i tanınır yapar). Claim yazmamış bir kimlik **hiçbir yolun sahibi değildir.**
> Dolayısıyla çatışma kontrolü onun adına koşulduğunda **yalnızca başka bir şeridin
> claim'indeki yolda** blok üretebilir — yani tam da bloklanması gereken hâlde.
> **Bu kolda yanlış blok yapısal olarak imkânsızdır.**

Eski hâli gerçek bir delikti: kimliği tanınmayan her oturum, başka şeridin dosyalarını
serbestçe commit'leyebiliyordu. §12.2'nin "muafiyet fail-closed olmalı" ilkesi burada da
geçerlidir: **bilmemek, başkasının dosyası üzerinde yetki vermez.**

### 11.4.1 Niçin yerel takım göremedi — ÖLÇÜM EVRENİ tuzağı

Yerelde `CLAUDE_CODE_SESSION_ID` ortamda **dolu**dur; kapı env kolunu koşar ve bu dala **hiç
girilmez**. CI'da o değişken yoktur, dosya kolu koşar ve kusur ortaya çıkar. `lane-precommit-merge`
fikstürü ortamdan yalnız eski adı (`CLAUDE_SESSION_ID`) eliyordu; yeni ad sızıyor ve
**geliştiricinin kendi kimliği fikstürün kimliğini eziyordu.**

**Kural:** kimlik taşıyan **her** değişken fikstürde elenir. Bir test neyi ölçeceğine kendisi
karar verir; koşturan makinenin ortamına bırakmaz. Yerel yeşil, ürünü değil **ortamı**
ölçüyorsa yeşil değildir.

Bu, §9.5'in "bir kolu test etmek için o kola GİRDİRMEK gerekir" dersinin üçüncü örneğidir —
ilk ikisi sabotajla bulunmuştu, bu üçüncüsünü **CI** buldu.

### 11.5 ÖLÇEMEDİĞİM ŞEY — adıyla

**"Dosyadaki sid ŞU AN CANLI MI"** sorusu bu kapıda cevaplanmıyor. Denendi ve gösterge
**ayırt etmedi**: 2026-08-28 07:10 ölçümünde canlı dört şeridin heartbeat yaşı 51 dk, aynı anda
**kapalı** TEMIZLIK oturumunun da 51 dk'ydı. Ayırt etmeyen gösterge ölçüm değildir; canlılık
iddiası bu yüzden **kurulmadı**. Ayırt edilebilen daha zayıf ama gerçek ölçüt kullanıldı:
sid panoda hiç görülmüş mü (bayat `dc2b0b90` hiç görülmemişti).

### 11.6 Test biçimi — kaynak metni değil DAVRANIŞ

`e1-kimlik-kontrolu.test.ts` kapının kaynağında dize aramaz; her kol geçici bir git deposu
kurar, gerçek bir staged commit dener ve kapının çıktısını okur. Pano `VENTHUB_BOARD_DIR` ile
izole edilir (testin canlı filo panosuna yazması ölçümü kirletirdi — pytest'in canlı registry'ye
yazdığı vaka kayıtlı).

⭐**İlk yazışımda bu test SAHTE YEŞİL verdi ve sebebi kayda değer:** geçici depoda hiç commit
yoktu, `git rev-parse HEAD` patlıyordu, kapı "git okunamadı" koluna düşüp **hiç koşmadan**
geçiyordu. Beş kol kırmızı yandı ama **negatif kontrol kolları YEŞİL** verdi — çünkü "susuyor"
ile "hiç çalışmıyor" aynı görünür. Düzeltme iki parçalıdır: fikstüre ilk commit eklendi **ve**
bir **MEKANİZMA CANLI** kolu yazıldı — aynı fikstürde başka şeridin claim'i kurulup kapının
**bloklad**ığı ölçülür. **Negatif kontrol, mekanizmanın çalıştığı ayrıca kanıtlanmadan kanıt
değildir.**

### 11.7 Sabotaj kanıtı — ve ARACIN kendi bulduğu üç körlük

| tur | sabotaj | KIRMIZI | kör | ATLANAN |
|---|---|---|---|---|
| 1 | 6 | 3 | **3** | 0 |
| 2 (test sertleştirildikten sonra) | 6 | **6** | 0 | 0 |

⭐**İlk turda kör kalan üç kol, kapının değil TESTİN zayıflığıydı ve üçü de aynı sınıftı — VEKİL
KANIT:**

| sökülen kol | test niçin göremedi | düzeltme |
|---|---|---|
| `bilinmeyen` bayrağı | uyarı **yine basılıyordu**, değişen şey DAVRANIŞTI | çakışan claim kurulup çıkış kodu ölçüldü |
| onarım (`writeFileSync`) | `onar()` yine `true` dönüyor, "ONARILDI" yazılıyordu | kimlik **dosyasının içeriği** okundu |
| fail-open uyarısı | `/fail-open/i` deseni **başka bir mesajda da** geçiyordu | tam cümle deseni + davranış kolu |

Kural olarak yazılıyor: **bir kapının çıktısındaki cümleyi ölçmek, o kapının yaptığı işi ölçmek
değildir.** Mesaj vekil kanıttır; dosyanın yeni hâli, çıkış kodu ve blok kararı asıl kanıttır.
Sabotaj bu ayrımı ücretsiz gösterir — koşulmasaydı 8/8 yeşil bir test üç kolunda kör olarak
depoya inecekti.

### 11.8 ⭐BU BÖLÜM YAZILIRKEN §9.1 TUZAĞINA KENDİM DÜŞTÜM — vaka kaydı

E1-v2'yi yazarken commit komutum **ortak ana dizinde** koştu ve `master` dalına yerel bir commit
attı; `git add -A` yabancı artıkları (`.playwright-mcp/*`, başka şeritlerin companion'ları) da
aldı. Sebep tam olarak §9.1'de yazılı olan şeydi: **kabuk cwd'si sessizce ana çalışma dizinine
resetlenir** — ölçüm için bir kez `cd`'lediğim başka depodan sonra sonraki komutlar 851 ağacında
değil ana dizinde çalıştı.

Zarar ölçüldü ve geri alındı: commit `reset --mixed` ile çözüldü (dosyalar yerinde kaldı),
ana dizin `origin/master`'ın önünde **0 commit**, push edilmemişti. İki şerit dalı (`rec86-faz1`
10 commit, `rec84-denetim-penceresi`) ölçümle doğrulandı, **kayıp yok**.

**Kural — kancalar için yazılmış §9.1, ELLE koşan komutlar için de geçerlidir:** şerit işi yapan
her git/dosya komutu **`git -C <ağaç>` ya da mutlak yol** kullanır; cwd'ye güvenilmez. Ek olarak
**`git add -A` şerit işinde kullanılmaz** — ortak ağaçta yabancı artıkları toplar; dosyalar
adıyla eklenir.

### 11.9 ⭐104 SATIR CETVEL BİR MERGE'DE SESSİZCE SİLİNDİ — vaka kaydı

**Ölçüldü 2026-08-28.** Bu bölüm (§11, 104 satır) `f1705535` ile yazıldı ve bir sonraki taban
tazeleme merge'inde (`b119049b`) **tamamen düştü.** Sebep: çakışan dosyalara ayrım yapmadan
"master tarafını al" (`--theirs`) refleksi uygulandı. Refleks **üretilmiş** dosyalar için
doğrudur; `fleet-mechanism-standard.md` bir **kaynak** dosyadır ve orada aynı komut
**içerik silmektir**.

**Niçin fark edilmedi:** hiçbir kapı kırmızı yanmadı. Testler yeşildi (cetvel metnini test
etmiyorlar), artefakt kapısı yeşildi (yeniden üretim master'ın metnini yaydı), PR açıldı ve
**dokümantasyonsuz** hâliyle inmeye hazırdı. Kayıp sessizdi — §1'deki "sağırlık sessizdir"
ilkesinin doküman tarafındaki karşılığı.

**Ayırt edici ölçüt (bundan sonra zorunlu):** dalın commit'lerinin dokunduğu her dosya için
`git diff --name-only origin/master...HEAD` çıktısında o dosya **var mı?** Yoksa, dalın o
dosyaya kattığı içerik **net olarak sıfırlanmış** demektir. Üretilmiş dosyalarda bu normaldir
(yeniden üretilirler); **kaynak dosyada KAYIPTIR.**

```bash
# taban tazeleme merge'inden SONRA koşulur
git log origin/master..HEAD --no-merges --name-only --format= | sort -u | while read f; do
  git diff --name-only origin/master...HEAD | grep -qx "$f" || echo "KAYIP ADAYI: $f"
done
```

**Kural:** çakışan dosya **önce sınıflandırılır** (üretilmiş mi kaynak mı), sonra reçete
seçilir; ve taban tazeleme merge'inden sonra yukarıdaki kayıp taraması koşulur. "Kapılar yeşil"
bir merge'in içerik silmediğini **kanıtlamaz** — hiçbir kapı silinen paragrafı ölçmüyor.

### 11.9.1 Kuralın konsolide hâli — dört ajan, aynı ölçütün dört ayrı kusuru

Bu kural bir günde filoya yayıldı ve **iki turda kendi kendini keskinleştirdi**. Nihai metin:

| katman | ne yapılır | niçin |
|---|---|---|
| **1 — ÖN KOŞUL** | `git log --merges origin/master..HEAD` ile dalda taban-tazeleme merge'i **var mı** ölç | merge yoksa tarama tanım gereği boş döner; o "temiz" **kanıt değildir**. Beyan: *"tarama uygulanamaz — merge yok"* |
| **2 — TARAMA** | aday listesi (yukarıdaki betik) | çıktı **zaten blob düzeyindedir** (`git diff` blob karşılaştırır); aday çıkmaması asıl kanıttır, **üstüne dize/satır/`cat-file` tekrarı YAPILMAZ** |
| **3 — ADAY ÇIKARSA** | sırayla iki soru: (a) üretilmiş mi kaynak mı (b) kaynaksa içerik master'a **başka bir PR ile** inmiş mi | "net katkı sıfır" hem **kayıp** hem **zaten-inmiş** olabilir; ayırt eden blob değil **TARİH** |
| **4 — HÜKÜM aracı** | aday için **blob kimliği** (`git rev-parse <dal>:<yol>` = `origin/master:<yol>`) | "net katkı sıfır" tespitini içerik düzeyinde teyit eder; **FARKLI çıkması tek başına kayıp demek değildir** (bayat tabanlı dal doğal olarak farklı verir) |

⛔**"Dal indi, o yüzden tarama uygulanamaz" YANLIŞTIR — ölçüldü (ÜRÜN, 2026-08-28).** Squash
merge master'da **farklı bir SHA** üretir; dalın kendi commit'leri hâlâ "master'da yok" sayılır,
dolayısıyla `origin/master..HEAD` **boş dönmez ve tarama koşar.** ÜRÜN kendi inmiş dalında
koşturdu (11 commit, 3 merge) ve aday üretti; AUTH aynı düzeltmeyi kendi raporuna uyguladı.
Taramayı uygulanamaz yapan tek şey **1. katmandır** (merge yokluğu), inmiş olmak değil.

⚠**Üç nokta ile iki nokta aynı soruyu sormaz** (ÜRÜN'ün teknik notu): `origin/master...HEAD`
*"dalın katkısı ne"* diye sorar, *"şu an farklı mı"* diye değil. Bu yüzden tarama sonucu ile
blob karşılaştırması **çelişkili görünebilir** ve çelişki bir hata değil, iki farklı sorunun
iki farklı cevabıdır.

**Niçin bu tablo bu kadar uzun sürdü:** dört şerit aynı gün aynı tuzağın **dört ayrı yüzüne**
düştü ve dördü de kendini düzeltti — dize işareti (ÜRÜN), satır sayısı (AUTH), dosya varlığı
(I18N), ve "merge yok ama temiz dedim" (ALTYAPI). İlk üçü *vekil kanıt* sınıfıydı: **eşit
görünüp farklı olabilir.** Dördüncüsü farklı bir sınıftı: **ölçüt doğru, evren boştu.**
Hiçbiri tek başına tabloyu göremezdi.

### 11.9.2 ⚠SINIFLANDIRICININ KENDİSİ YANILIR — manifestte ad aramak YETMEZ

Çakışan dosyayı "üretilmiş mi kaynak mı" diye ayırmak için **manifest içinde adını aramak
YANLIŞTIR** ve tam da tehlikeli yönde yanılır: manifest **hem ürünü hem kaynaklarını** kaydeder.
Ölçüldü (2026-08-28): ham dize araması `docs/standards/fleet-mechanism-standard.md` için
"ÜRETİLMİŞ" dedi — yani *"`--theirs` güvenli"* dedi — oysa o bir **kaynak** dosyadır ve §11.9'daki
104 satırlık kayıp **tam olarak bu yanlış sınıflandırmanın sonucudur.**

**Doğru ölçüt — manifestin yapısı:**

| soru | nerede bakılır |
|---|---|
| ÜRETİLMİŞ mi | `artefaktlar[].ad` listesinde (bu depoda **4 kalem**) + `artefakt_manifest.json`'un kendisi |
| KAYNAK mı | `artefaktlar[].kaynak.dosyalar` anahtarlarında |
| **HEM ÜRÜN HEM KAYNAK** mı | ikisinde birden → **AXIOM 7**, iki tur build |

```bash
# dogru siniflandirici (dize aramasi DEGIL, yapiya bakar)
git diff --name-only --diff-filter=U | node -e "…artefaktlar[].ad vs kaynak.dosyalar…"
```

Ders, §5'in bu bölüme uygulanışıdır: **sınıf atayan bir ölçüt, "kendine ne diyor" sorusunu da
geçmek zorundadır.** Aynı ailenin ikinci örneği: `artefakt_manifest.json` kendi kaydını tutmaz,
bu yüzden naif ölçüt onu da yanlış sınıflar.

## 12. GERİ ALMA MUAFİYETİ — bir kapının önerdiği düzeltme öteki kapıdan geçmeli

**Ölçüldü 2026-08-28.** §11 kimliği konu alıyordu; bu bölüm kapılar arası bir çelişkiyi.

### 12.1 Olay — "düzeltme yolu kapalı alarm"

`bash-write-audit` doğru bir dikiş-yeri alarmı verdi (build, başka şeritlerin companion'larını
yeniden üretmişti) ve çözümünü de yazdı: *"değişikliği geri al — `git checkout -- <yol>`"*.
Geri almaya kalkıldığında `bash-write-guard` **bloklad**: *"başka bir oturumun şeridinde"*.

**Bir kapının ÖNERDİĞİ düzeltmeyi öteki kapı yasaklıyordu.** Sebep: guard "yazma"yı görür,
NİYETİ görmez — geri alma da bir yazmadır.

**Kural olarak yazılıyor:** bir alarm yazan kapı, önerdiği düzeltmenin **kendi kapılarından
geçtiğini ölçmek zorundadır.** Düzeltme yolu kapalı bir alarm, alarm olmaktan çıkar; kullanıcıyı
ya çaresiz bırakır ya `--no-verify` alışkanlığına iter.

### 12.2 Muafiyetin sınırları — dar, çok şartlı, sesli

| şart | niçin |
|---|---|
| komutun **TÜM** hedefleri geri-alma sebepli (`every`, `some` DEĞİL) | karışık komut (`checkout -- x && echo >> x`) muafiyet almaz: tek yabancı yazma bütün komutu kapatır |
| ağaç **izole worktree** olacak | ana depoda `checkout` başkasının **commit'siz ara işini sessizce siler** (bu depo o dersi 2026-08-20'de yaşadı) |
| ölçülemezse muafiyet **AÇILMAZ** (fail-closed) | kapının kendisi fail-open olabilir; bir *muafiyet* asla — ölçüm hatası kapıyı delerdi |
| muafiyet **sesli** | sessiz muafiyet ile kapının hiç koşmaması aynı görünür |
| `git restore --staged` / `-S` **kapsam dışı** | index'i değiştirir, HEAD'e döndürme değildir |

### 12.3 Ana depo / worktree ölçütü — sabit yol GÖMÜLMEZ

Ölçüt: git-dir ile git-common-dir aynı ise ana depo.

⚠**HİPOTEZ ÖLÇÜMLE ÇÜRÜDÜ ve tam tehlikeli yönde:** ana depoda `--git-common-dir` **GÖRELİ**
(".git") döner, git-dir ise mutlaktır. Düz karşılaştırma ana dizin için "worktree" der ve
muafiyeti **tam yasak olduğu yerde** açardı. İki taraf da toplevel'e göre mutlaklaştırılır ve
üç ağaçta doğrulandı (ana=EVET, iki worktree=hayır). Kod yazmadan ölçüldüğü için kaçtı.

⚠**Ayrıca ölçüldü: bu kapının "ana dizin bloğu" HİÇ YOKTU.** Filo tasarım kararı onu
"korunacak mevcut koruma" sanıyordu; guard ana depo/worktree ayrımını hiç yapmıyordu. Var
sanılan koruma, olmayan korumadan tehlikelidir — **"aynen kalsın" denen her koruma ölçülür.**

### 12.4 Sabotaj kanıtı

| tur | sabotaj | KIRMIZI | kör | ATLANAN |
|---|---|---|---|---|
| 1 | 6 | 5 | **1** | 0 |
| 2 (test sertleştirildikten sonra) | 6 | **6** | 0 | 0 |

Kör kalan kol **fail-closed** koluydu: `catch` dalını "muafiyet açılır" yapınca test yeşil
kalıyordu — çünkü fikstürde ölçüm **hep başarılıydı** ve o dala hiç girilmiyordu. Düzeltme:
`PATH` boşaltılarak `git` çalıştırılamaz hâle getirildi. **Bir kolu test etmek için o kola
GİRDİRMEK gerekir; kolun varlığını okumak onu ölçmek değildir.**

### 12.5 İKİNCİ MUAFİYET — birleştirme (`bash-write-audit`)

**Ölçüldü 2026-08-28; aynı gün ÜÇ kez ötdü** (ALTYAPI kendi ağacında 7 dosya, AUTH iki kez,
URUN bir kez). `git merge origin/master` başka şeritlerin master'a inmiş dosyalarını çalışma
ağacına getirir; denetim "sonuca bakar" ve bunları bu şeridin yazdığı iş sanar.

⭐**Asıl zarar stderr değil PANO:** alarmın bir kolu ilgisiz şerit sahibine otomatik
*"senin dosyanı değiştirdim"* notu düşürür. Yani yanlış alarm yalnız beni değil, **hiç ilgisi
olmayan bir şeridi** meşgul eder. URUN bu notu bağımsız olarak "bu ihlal değil, merge'in
kendisi" diye teşhis etti — teşhis doğruydu ve kancanın kendisi yanlış etiketliyordu.

**Sınıf:** aynı olguya iki kapının zıt hüküm vermesi. `lane-precommit.cjs` bu muafiyeti
ZATEN taşıyordu (`MERGE_HEAD`/`CHERRY_PICK_HEAD`/`REVERT_HEAD`), `bash-write-audit.cjs`
taşımıyordu. §12.1'in kardeşi: normal iş akışını ihlal sayan alarm, birkaç gün içinde
görmezden gelinir ve **gerçek sinyal onunla birlikte ölür.**

| şart | niçin |
|---|---|
| hâl **ağaç başına** ölçülür (`rev-parse --absolute-git-dir`) | çok ağaçlı denetimde bir ağacın merge'i ötekini muaf yapmamalı |
| ölçülemezse muafiyet **AÇILMAZ** (fail-closed) | §12.2 ile aynı ilke: kapı fail-open olabilir, muafiyet asla |
| muafiyet **sesli** — hâl + muaf tutulan yol **SAYISI** basılır | sessiz muafiyet ile kancanın hiç koşmaması aynı görünür |
| kapsam **dar**: yalnız o turun yeni yolları | merge commit'lenince hâl biter, yollar zaten temizlenir — kalıcı kör nokta yok |

**Sabotaj kanıtı:** 6 sabotaj · KIRMIZI **5** · kör **0** · ATLANAN **0** · bilinen sınır **1**.

⚠**BİLİNEN SINIR, "kör nokta" DEĞİL — ve niçin ayırdığımız önemli:** fail-closed kolu bu
fikstürde **girdirilemiyor**. §12.2'deki "PATH'i boşalt" tekniği burada işlemez, çünkü sıra
farklı: `git` ölürse `git status` da başarısız olur ve denetim daha yukarıda `okunanAgac === 0`
ile sessizce çıkar — yani birleştirme ölçümüne **hiç gelinmez**. Kol kodda savunma olarak
duruyor, testte ve burada adıyla yazılı, ama **kanıtlanmadı**. "Ölçemedim" ile "geçti" ayrı
şeylerdir; sabotaj tablosunda ayrı sütunda durmasının sebebi budur.

⚠**"Master tarafını al" reçetesi YALNIZ ÜRETİLMİŞ dosya için geçerlidir.** Aynı gün bu
cetvelin kendisi çakıştı (bir taraf §10, öteki §12) ve orada doğru çözüm **iki tarafı da
tutmak**tı. Reçeteyi ayrım yapmadan uygulamak, çakışmayı çözerken içerik silmektir; çakışan
dosyanın **üretilmiş mi kaynak mı** olduğu önce ölçülür (`docs/artefakt_manifest.json`
içinde mi?), sonra reçete seçilir.

---

## 13. AĞIR-SINIF TEST EŞİĞİ — ve adı konmuş artık risk

**Ölçüldü 2026-08-30.** Filo aynı makinede paralel çalışırken iki conformance testi kırmızı
verdi (`eol-normalization`, `build-skip-positive-logic`). İkisi de **assertion değil ZAMAN
AŞIMI**ydı. ÜRÜN aynı olguyu bağımsız olarak, farklı ağaç ve dalda ölçtü — teşhis iki
kaynaktan doğrulandı.

### 13.1 Ölçüm — sınıf iki değil ON

Alt süreç doğuran 16 conformance testinin tamamı boş makinede, ardışık ölçüldü:

| test | boş gövde | alt süreç | 20 sn bütçesinin |
|---|---|---|---|
| `build-skip-positive-logic` | **9,27 sn** | 7 | %46 |
| `githooks-doc-scope` | **8,38 sn** | 14 | %42 |
| `bash-write-audit-tree` | 5,96 sn | 10 | %30 |
| `e1-kimlik-kontrolu` | 5,05 sn | 6 | %25 |
| `board-invariants` | 2,17 sn | 8 | %11 |
| `precompact-durum-kapisi` | 1,79 sn | 3 | %9 |
| `eol-normalization` | 1,47 sn | 2 | %7 |
| `lane-precommit-merge` | 1,28 sn | 9 | %6 |
| `companion-dondurulmus` | 1,15 sn | 2 | %6 |
| `catalog-integrity-gate` | 0,995 sn | 3 | %5 |

Kalan altısı 0,3 sn'nin altında ve rahat.

⭐**Hükmü değiştiren oran:** `eol-normalization` boşta **1,47 sn**, yük altında **39,9 sn** —
**~27×**. Bu çarpan tabloya uygulanınca boşta ~0,8 sn'yi geçen **her** test 20 sn'yi aşar.
Yani risk kümesi iki değil **on**. "İki gözlem + on dört bilinmez" hâli böyle kapandı.

⭐**Ve daha keskin bir ayrım:** `build-skip` boş makinede bile bütçenin **%46'sını** yiyordu.
O test yük olmadan da kenardaydı. **Yük onu yaratmadı, GÖRÜNÜR KILDI.**

### 13.2 Kural — global eşiğe DOKUNULMAZ

Eşik **test dosyası başına** yazılır (`vi.setConfig({ testTimeout: 60_000 })`), global
`vitest.config.ts` değeri **20 sn olarak kalır**. Gerekçe: 122 testin hepsi için eşiği
büyütmek, gerçekten **asılmış** bir testin sinyalini de kör eder.

Her eşiğin yanında **o dosyanın ölçülmüş boş-gövde değeri** ve 27× notu yazılıdır — ileride
60 sn'yi aşan bir kırmızıyı gören kişi, bunun *gerçek* bir aşım olduğunu ve varsayımın
nereden geldiğini okuyabilsin.

**Mekanizma ayırt edici testle kanıtlandı, beyanla değil:** 25 sn uyuyan bir sınav testi,
`setConfig` **varken** yeşil (çıkış 0), **sökülünce** kırmızı (`Test timed out in 20000ms`,
çıkış 1). "Eşiği yazdım" cümlesi, eşiğin uygulandığının kanıtı değildir.

### 13.3 ⚠ADI KONMUŞ ARTIK RİSK — kabul edildi

**Aşırı yük altında `build-skip-positive-logic` 60 sn'yi de aşabilir** (9,27 × 27 ≈ 241 sn).
Bu risk **bilinerek kabul edilmiştir**: eşiği 240 sn'ye çekmek "hiç kırmızı olmayan" bir kapı
üretir ve asılma sinyalini tamamen kör eder. Kör kapı, kırılgan kapıdan kötüdür.

⚠**Ölçülmeyen, adıyla:** 27× çarpanı **tek gözlemden** gelir (`eol`). `build-skip`'in gerçek
amplifiye süresi **ölçülmedi** — 20 sn'de kesildi. Tablo bu varsayımla okunur.

⚠**Kapsam dışı bırakılan, adıyla:** `catalog-integrity-gate` (0,995 sn) eşiğin hemen altında
ve bu şeridin claim'inde değil — dokunulmadı. Bir sonraki yük dalgasında ilk aday odur.

---

## 14. `board.cjs` BAYRAK SEMANTİĞİ — tekrarlanan bayrak sessizce ezmez

### Ölçülmüş vaka (2026-08-30)

CLI ayrıştırıcısı `flags[name] = rest[i + 1]` yazıyordu. `--globs "A/**" --globs "B/**"`
çağrısında ikinci değer birinciyi eziyor, claim **yalnız `B/**` ile** kaydediliyordu.
Komut `exit 0` verip *"talep alındı"* diyordu — yani **kayıp, başarı gibi görünüyordu.**

**Niçin ciddi:** claim eksik kaydolunca şerit, talep ettiğini sandığı yolları
**korumuyor**. Başka bir şerit o yollara girdiğinde kapı çakışmayı **göremiyor** — sessiz
kayıp doğrudan şerit izolasyonunu deliyor. Kapının varlık sebebi tam da bu.

⚠**Filo notu yön olarak yanlıştı:** panoda *"yalnız İLKİ kaydediliyor"* yazıyordu; ölçüm
**SON kazandığını** gösterdi. Kayıp aynı, teşhis değil. Ölçülmemiş teşhis, ölçülmüş
kusurdan daha hızlı yayılıyor — nakledilen teşhis, ölçülene kadar **hipotezdir**.

### Kural — iki ayrı davranış, bilerek

| bayrak | tekrarlanırsa | niçin |
|---|---|---|
| `--globs` | **BİRİKİR** (birleşim) | ayırıcı zaten virgül; tekrarın tek anlamlı yorumu birleşimdir |
| `--sid`, `--lane`, `--to`, `--text` | **HATA (exit 1)** | "hangisini kastettin"in doğru cevabı yok; sessizce birini seçmek ezmenin başka adıdır |

- **Birleştirme GÖRÜNÜR olur:** kaç yol okunduğu `stderr`'e yazılır. Sessiz birleştirme de
  sessiz ezme kadar okunaksızdır — okuyan neyin kaydedildiğini görmeli.
- **Ret GÖRÜNÜR olur:** hata mesajı hem bayrağı hem **iki değeri birden** yazar; okuyan
  hangisinin düştüğünü bilmeden karar veremez.

### Kapı ve ayırt ediciliği

`src/__tests__/conformance/board-globs-tekrarlanan-bayrak.test.ts` — 5 kol. Kollar
**birbirinin yerine geçmez**, çünkü tek kol yanıltır:

- *tekrar birikiyor* kolu — asıl hüküm.
- *virgüllü tek değer* **gerileme kolu** — onarım eski sözdizimini bozarsa, yalnız birinci
  kol yeşilken bu fark edilmezdi.
- *tekrarlanan `--sid` reddediliyor* kolu — birikmenin her bayrağa yayılmadığını kanıtlar.
- *birleştirme görünür* kolu — sessizliği kusur sayar.
- *ön koşul* kolu — `board.cjs` gerçekten koşuyor mu (ölçülemedi ≠ geçti).

**Sabotajla kanıtlandı:** birikme satırı eski ezici hâline (`flags[name] = deger`)
çevrildiğinde **tam 2 kol kırmızı** (birikme + görünürlük), diğer 3 kol yeşil kaldı,
`FULL_EXIT=1`. Yani kapı doğru şeyi ayırt ediyor, toptan yeşil/kırmızı vermiyor.

### ⭐"İNDİ ≠ ÇALIŞIYOR" — bu onarımda da yaşandı ve kapatıldı

PR merge edildikten **sonra** ölçüldü: ana dizin 6 commit gerideydi ve **koşan kopya hâlâ
kusurluydu** — `--globs "PPP/**" --globs "QQQ/**"` çağrısı ana dizinde yine
`talep alındı: CANLI → QQQ/**` veriyordu (`grep -c BIRIKEN_FLAGS` → **0**, master'da 2).
Yani onarım merge edilmişti ama **filo için canlı değildi**; şeritler claim yaparken hâlâ
yol kaybediyordu.

Kancalar ve pano aracı **ana dizinden** yüklenir. Bu yüzden bir mekanizma onarımının
kapanış kanıtı merge değil, **çalışan kopyada ölçüm**dür:

| katman | ölçüt | bu vakada |
|---|---|---|
| merge | `mergeCommit` | `52d671df` |
| içerik (master) | kaynakta dize sayımı | `BIRIKEN_FLAGS` = 2 |
| **çalışan kopya** | ana dizinde `HEAD` + dize sayımı | 0 geride, = 2 |
| **davranış (canlı)** | izole panoda gerçek çağrı | `talep alındı: KENDI → PPP/**, QQQ/**` |

⚠ Son iki satır **akran beyanıyla kapatılmaz.** Ana dizini tazeleyen taraf sonucu
bildirse bile ölçüm yeniden yapılır — kapanışı yazan, ölçen olmalıdır.

⚠ Davranış ölçümü **izole panoda** (`VENTHUB_BOARD_DIR=<geçici dizin>`) koşulur; sınav
çağrısı canlı panoya sahte claim yazmamalıdır.

---

## 15. ÜRETİLMİŞ ARTEFAKT İHLALİ ≠ DİKİŞ YERİ İHLALİ

### Ölçülmüş vaka (2026-08-30)

`bash-write-audit` tek gün içinde **üç ayrı turda** öttü ve üçünde de bulduğu şey aynıydı:
`post-commit` üretecinin arka planda yazdığı companion `.md`'ler
(`bash-write-audit.md`, `lane-precommit.md`, `AboutPage.md`, `board.md`,
`CategoryLandingView.md`, `OdemeKapaliBilgi.md`). Hiçbiri elle yazılmadı, hiçbiri bir
şeridin işine dokunmadı. Buna rağmen kanca *"başka şeridin dosyasına SEN yazdın"* deyip
`exit 2` ile döndü **ve karşı şeride pano notu düştü**.

**Niçin bu bir kusur:** yanlış alarm bedavaya gelmez. Sürekli öten kapı görmezden gelinir
— **gürültü, kapıyı KÖR ETMENİN yavaş yoludur.** Kancanın kendi baş yorumu bunu zaten
söylüyordu (*"alarm üç gün içinde görmezden gelinirdi"*); kusur, aynı hükmün üreteç
çıktısına uygulanmamış olmasıydı.

### Sınıflandırma YAPISALDIR — ad araması değil

| ölçüt | üretilmiş sayılır |
|---|---|
| `artefakt_manifest.json` → `artefaktlar[].ad` | evet |
| manifestin kendisi | evet |
| `X.md` + yanında aynı adlı **kaynak** dosya (`.ts/.tsx/.js/.jsx/.cjs/.mjs/.py`) | evet (companion) |
| kardeş kaynağı olmayan `.md` | **hayır** — elle yazılmış belgedir, korunur |

⚠ `kaynak.dosyalar`'a **BAKILMAZ**. Orası kaynak listesidir; oraya bakan bir süzgeç
kaynağı "üretilmiş" sanar. Bu depoda tam bu hata **104 satır cetvel** kaybettirdi
(`uretilmis-artefakt-standard.md`, AXIOM 8).

### Davranış

- Üretilmiş olanlar **görünür kalır** (`DUSUK SIDDET` + gerekçe) ama **bloklamaz** ve
  **panoya not göndermez.** Not, karşı şeridin dikkatini ister; üreteç çıktısı için o
  dikkat boşa harcanır. *"Sustu"* ile *"böyle sınıflandırdı"* ayırt edilebilir kalmalı —
  **sessiz muafiyet, sessiz ezme kadar kötüdür.**
- Gerçek ihlal varsa davranış **aynen** eskisi gibi: `exit 2` + pano notu.
- **FAIL-CLOSED:** sınıf ölçülemezse (manifest okunamadı, `statSync` patladı) ihlal
  **gerçek** sayılır ve ölçülemezlik **basılır**. *"Ölçemedim"* ile *"üretilmiş"* aynı
  kefeye konmaz (§5).

⚠ **Kabul edilen artık risk, adıyla:** başka bir şeridin companion'ını **elle**
düzenlemek artık bloklanmaz, yalnız düşük şiddetle raporlanır. Bilerek: companion
üretilmiş dosyadır (AXIOM 3 elle düzenlemeyi zaten yasaklar) ve bir sonraki üretimde
ezilir — yarıçapı sınırlıdır. Gürültünün bedeli ise sınırsızdı.

### Kapı ve ayırt ediciliği

`src/__tests__/conformance/bash-write-audit-uretilmis-sinifi.test.ts` — 6 kol. Asıl ölçüt
mesaj değil **panoya düşen not sayısı**; fikstür manifestinde `kaynak.dosyalar` **kasten**
doldurulur ki süzgecin oraya bakmadığı ölçülsün.

1. **mekanizma canlı** (gerçek dosya → `exit 2` + not 1) — susma kollarını anlamlı kılan kol.
2. companion susar (`exit 0`, not 0, `DUSUK SIDDET` görünür).
3. manifestte ürün olan dosya susar.
4. ⭐**karışık** (gerçek + üretilmiş) → `exit 2` ve not sayısı **tam 1**.
5. **süzgeç dar**: kardeş kaynağı olmayan `.md` gerçek sayılır.
6. **fail-closed**: manifest okunamayınca companion bile gerçek sayılır + `OLCULEMEDI` basılır.

**Sabotajla kanıtlandı:** sınıflandırma devre dışı bırakıldığında **tam 3 kol kırmızı**
(companion · manifest-ürün · karışık), gerçek-ihlal davranışını ölçen 3 kol yeşil kaldı,
`FULL_EXIT=1`.

---

## 16. MEKANİZMA PR'I İNDİĞİNDE ANA DİZİN TAZELENİR — merge'in ayrılmaz parçası

### Niçin kural oldu: aynı boşluk BİR GÜNDE İKİ KEZ

§14'te *"İNDİ ≠ ÇALIŞIYOR"* bir vaka olarak yazılmıştı. Aynı gün **ikinci kez** yaşandı:

| PR | master'da | ana dizinde koşan kopya |
|---|---|---|
| `#903` (`board.cjs` bayrak onarımı) | `BIRIKEN_FLAGS` = 2 | **0** — claim hâlâ yol kaybediyordu |
| `#906` (`bash-write-audit` sınıfı) | `uretilmisSinifi` = 1 | **0** — yanlış alarm sürüyordu |

İki vakada da PR yeşildi, merge edilmişti, içerik master'daydı. Ve **filo eski kodu
koşmaya devam etti.** İkincisinde gürültü bir başka şeride (URUN) dört yanlış pano notu
düşürdü.

Tekrar eden bir arıza artık vaka değil, **sahipsiz adımdır**: kancalar ve pano aracı ana
dizinden yüklenir, ama ana dizini tazelemek kimsenin görevi değildi — o yüzden unutuluyordu.

### Kural

**Mekanizma dosyalarına dokunan bir PR** (`scripts/board/**`, `.claude/hooks/**`,
`.githooks/**`) master'a indiğinde:

1. Merge'i duyuran taraf **OPS'a bildirir**.
2. **OPS aynı turda ana dizini `ff-pull` eder.** Kirli dosyalar **yalnız companion** ise
   `stash → pull → drop`; **companion olmayan tek bir kirli dosya varsa tazeleme
   YAPILMAZ**, önce sahibi bulunur (ana dizinde başkasının işi olabilir).
3. **Tek satır içerik kanıtı basılır:** değişen dosyada ayırt edici bir sembolün grep
   sayımı (ör. `grep -c 'function uretilmisSinifi' .claude/hooks/bash-write-audit.cjs` → 1).
4. Bu adım atlanırsa olay **"İNDİ ≠ ÇALIŞIYOR" vakası** sayılır ve §14'teki dört katmanlı
   kapanış tablosu doldurulmadan PR kapatılmaz.

⚠ **Kanıtı ölçen, kapanışı yazan olmalıdır** (§14). Ana dizini OPS tazelese bile, PR'ı
kapatan şerit ölçümü **kendisi yeniden koşar**. Bu iki vakada da öyle yapıldı.

### Niçin OTOMATİK değil — reddedilen seçenek, gerekçesiyle

Merge sonrası ana dizini kendiliğinden tazeleyen bir adım düşünüldü ve **reddedildi**:
ana dizin **paylaşılan** bir ağaçtır ve içinde başka bir oturumun commit'lenmemiş işi
olabilir. Otomatik bir `pull`/`stash`, tam da bu cetvelin başka yerlerinde yazılı olan
*"ortak ağaçta commit'siz iş uçar"* sınıfını üretir. İnsan onaylı ritüel, sessiz
otomasyona **bilerek** tercih edildi: kaybın bedeli, unutmanın bedelinden büyüktür.

---

## 17. ADRES KEŞFEDİLEBİLİRLİĞİ — "sid çözüldü" ≠ "doğru alıcı"

### Üç ölçülmüş vaka, hepsi 24 saat içinde

| # | ne oldu | sonuç |
|---|---|---|
| 1 | URUN'ün REC-95 iş emri notu metninde *"OPS'a"* diyordu, sid olarak `ac03ce11` (ALTYAPI) yazılmıştı | **OPS'a hiç ulaşmadı** |
| 2 | OPS bir notu `venthub-hvac-6b`'ye (ALTYAPI) yazdı, URUN sandı — notun başında *"bu adres URUN penceresiyse"* yazıyordu | yanlış şeride düştü |
| 3 | #909 için **prod migration GO'su** yine ALTYAPI'ya düştü | onay taşıyan mesaj kayboldu |

Üçünde de araç **başarı** döndürdü. Hiçbirinde hata oluşmadı.

### İki ayrı kök sebep — ve ikisi ayrı ayrı kapanır

**(a) Adres KEŞFEDİLEMİYORDU.** OPS panoda claim tutmuyordu; sid'i panodan bulunamıyor,
**ezberden** yazılıyordu. Ezber bayatladı.
→ **Kapandı (2026-08-30):** OPS panoda `cb0467f1 → docs/DURUM-TAKIP.md` olarak görünüyor.
Gerekçe: **yazılı adres listesi bayatlar, canlı pano kaydı bayatlayamaz — kendini
tazeler.** Bu yüzden "adres listesi tut" seçeneği reddedildi.

**(b) Oturum ADLARI makine dönüşünde DEĞİŞİYOR — ve mesaj-adres uzayı pano-sid uzayından
AYRIDIR.** Ölçüldü: `venthub-hvac-b3` (URUN) **ulaşılamaz** hâle geldi, aynı anda pano
claim'i `4a8eaf9c` **tazeydi**. Yani biri tazelenirken öteki bayatlayabilir.

> **HÜKÜM:** Pano claim'i taze olsa bile **mesaj adresi ayrı bir uzaydır; ikisi AYRI AYRI
> doğrulanır.** Panoda gördüğün canlılık, gönderdiğin mesajın ulaştığını göstermez.

### Kural

1. **Makine dönüşü sonrası İLK `SendMessage`'tan ÖNCE `ListAgents` ZORUNLU.**
2. ⭐**`ListAgents` YETMEZ — ad↔şerit eşleşmesi İŞBAŞI NOTUNDAN teyit edilir.** Bu
   maddenin kaynağı bir öz-düzeltmedir: OPS `ListAgents` koşmuştu ama hangi adın hangi
   şerit olduğunu **varsaydı** ve yine yanlış şeride yazdı. Kuralın eksik yarısı buydu.
3. **Adres yanlışsa içerik AKTARILMAZ.** Geri alınamaz sınıfta (migration = prod yazımı)
   akran aktarımı onay yerine **geçmez**; yanlış adrese düşen bir GO, düştüğü şerit
   tarafından **taşınmaz** — yalnız *"teslimat kayboldu, kendi kanalından al"* denir.
   (Vaka 3 böyle kapatıldı.)
4. **Onay yolu (karar 224, 2026-10-01; 2026-10-16'da OPS yetkisi genişledi, tüzük taslağı v2 Madde 2).** İşin sınıfı önce ölçülür, onay mercii sınıftan çıkar. Üç sınıf vardır:
   - **a) Recep'in sözü gerekenler (DARALTILMAZ).** Recep kapıları: migration'lı PR, canlı veritabanına yazım, sır/anahtar/parola yazmak, geçmişi silen ya da zorlayan git komutu, para harcatan her şey (ücretli plan, servis, satın alma). Bunlara ek olarak izin, hesap ve MCP değişikliği (allow/ask/deny satırı, izin modu, onay veren kanca, `.mcp.json`, hesap ve kimlik) ve bir kapıyı, kancayı ya da izin kuralını GEVŞETEN her öneri de bu sınıftadır. Sözün verildiği yer:
     - Canlıya etkili olanlarda (migration'lı PR birleştirme, gerçek para, geri alınamaz silme) söz işi koşan pencerededir ve pencereler arası taşınmaz.
     - İzin, hesap ve MCP değişikliğinde söz, satırı YAZAN pencerede verilir (çoğunlukla ARAÇ). Auto mod sınıflandırıcısı aktarılan sözü kabul etmez: 16 Ekim ölçümü: söz OPS penceresinde verildiği için OPS ve ARAÇ'ın kendi pencerelerinde yazmayı denediği `allow` satırı `[Self-Modification]` ile reddedildi; söz satırı yazan pencerede verildiğinde geçti (karar 382, ARC-165). OPS aktarması bu sınıfta yetmez.
     - Gevşetme önerilerinde (kapı, kanca, izin kuralı) söz OPS penceresinde verilir; uygulamayı yazan pencere yapar, OPS tam farkı okur.
     - `deny` listesi gevşetilmez (§18).
   - **b) OPS onayıyla yürüyenler (2026-10-16'dan beri; Recep'e götürülmez).** Kanca tasarımı ve kurulumu (izin vermeyen, kapıyı gevşetmeyen), izin içermeyen ayar, departman iyileştirme önerisi, kural metni (Recep kapısı metni hariç), sıra ve öncelik. Departman metni ya da komutu hazırlar, OPS'a `SendMessage` ile verir; OPS tam farkı okuyup "okundu, uygun" der. **Sınır:** kapıyı SIKILAŞTIRAN öneri bu sınıfta geçer; GEVŞETEN öneri a sınıfına düşer. Sınıf belirsizse a sınıfı varsayılır.
   - **c) Departmanın kendi kararı.** Kendi alanındaki yöntem, çalışan açma, kendi PR'ını ritüelle birleştirme. Kanca ya da ayar etkili PR'da değişikliği yazmamış bir denetçi alt ajan tam farkı okur, engelleyici bulgu yoksa ARAÇ birleştirir ve hüküm PR'a yazılır (`.claude/rules/filo-ortak.md`); izin, deny, MCP ya da defaultMode değiştiren PR OPS üzerinden Recep'e gider.
   - **Aktarma yetkisi yalnız OPS'tadır** (izin, hesap ve MCP satırı yazımı hariç: yukarıda, söz satırı yazan pencerede verilir). OPS, Recep'in OPS penceresinde verdiği sözü saatiyle aktarır ve kaydı OPS karar notuna yazar (departman doğrulayabilsin). Bir departman başka bir departmana Recep onayı aktaramaz; bu madde 3'teki yanlış adrese düşen akran aktarımı DEĞİLDİR, çünkü adres doğrulanmıştır ve kaynak Recep'in kendi sözüdür.
   - Recep dilerse söz işi koşan departman penceresinde de verilebilir (yasak değil, zorunlu da değil); o söz geçerlidir ve departman aynı turda saatiyle OPS'a bildirir.
   - Sözün aynısı ve saati depo dışı kayda gider (durum dosyası, hafıza, `scripts/board/recep-sozu-defteri.cjs`); depoya tırnakla yazılmaz (depo herkese açıktır).
   - Ayar dosyası davranış kuralı: `hafiza-yazma-duzeni-standard.md` başlık notu.

### Aracın yanıltan çıktısı — ve ailesi

`not birakildi → oturum ac03ce11 (kisaltmadan cozuldu)`

Bu satırın doğruladığı **tek** şey *"bu sid'i çözdüm"*dür. *"Bu sid OPS'tur"* kısmını
gönderen **varsaydı**; araç onu hiç doğrulamadı.

> **Başarılı teslimat, DOĞRU ALICI kanıtı değildir.**

Aynı ailenin bu depoda ölçülmüş öbür üyeleri:

- `exit 0` + *"talep alındı"* derken `--globs`'un sessizce düşmesi (§14).
- `is_active = true`'yu **görünürlük** kanıtı sanmak (canlı menüde 0 link, sitemap'te 0 kayıt).
- `"status": "SUCCESS"` derken gövdede `Başarılı: 0, Başarısız: 1` (companion üreteci).

Ortak biçim: **araç başarı döndürür, biz aracın doğrulamadığı bir cümleyi ona söyletiriz.**

**UYGULANDI (2026-08-31, aynı gün):** `note` çıktısı artık alıcının şerit adını basıyor —
`not bırakıldı → OPS [cb0467f1]`. Şerit bilinmiyorsa `şerit?` yazılır, sessiz geçilmez.
Kapı: `board-hedef-serit-adi.test.ts` (INV-BOARD-9), gerileme kolu eski biçimi yakalar.

---

## 18. İZİN-REDDİ OLAY GÜNLÜĞÜ — dalgalı ret bir şeridi SESSİZCE durdurur

### Ölçülmüş vaka (2026-08-31)

Bir sabahta üç **normalde serbest** eylem reddedildi — `CronCreate`, `gh pr merge`,
`npx vitest` — ve aynı komut **ikinci denemede geçti**. Yani ayar sorunu değil, **dalgalı
ret**. Asıl zarar sessizlikti: reddedilen `CronCreate` yüzünden bir şeridin mekanizma
üçlüsünün **cron ayağı hiç kurulamadı** ve bu yalnız o şeridin transkriptinde kaldı.

### ⭐İlk ölçüt YANLIŞ EVRENİ ölçtü — günlüğün tasarım gerekçesi budur

İlk denemede metin tarandı: `Permission to use ... has been denied`.

| ölçüt | bulduğu | kaçırdığı |
|---|---|---|
| metin taraması | **109 kayıt, hepsi `Bash`** | ⚠ aranan `CronCreate` reddini **tamamen** |

Sebep: o sınıfın metni bambaşka — `denied by the Claude Code auto mode classifier`. Metin
ölçütüyle kurulacak bir günlük **kör kapı** olurdu: sayı üretir, aranan sınıfı kaçırır.

**Doğru ölçüt YAPISALDIR:** transkript kaydında amaca özel bir alan var — **`toolDenialKind`**.
Metin eşleşmesi gerekmez, `settings.json`'a dokunmak gerekmez (izin/ayar sınırına hiç
girilmez).

### Dört tür AYNI ŞEY DEĞİLDİR

| tür | ne demek | anomali sayısına girer mi |
|---|---|---|
| `user-rejected` | **İNSAN** reddetti — bir KARAR, arıza değil | **hayır** |
| `permission-rule` | yazılı kural reddetti — beklenen davranış | **hayır** |
| `automode-blocked` | ⭐sınıflandırıcı reddetti — anomali adayı | **evet** |
| `automode-unavailable` | sınıflandırıcı ulaşılamadı — altyapı | **evet** |

İnsan kararını anomaliye katmak, günlüğü her gün öten bir alarma çevirir ve doğrudan
§15'in *"gürültü kapıyı körleştirmenin yavaş yoludur"* sınıfına düşer.

**Ölçülen dağılım (tüm geçmiş, 455 ret):** `permission-rule` 241 · `automode-blocked` 181 ·
`user-rejected` 27 · `automode-unavailable` 6 → **anomali adayı 187**.
Araç: `Bash` 144 · `Edit` 23 · `ScheduleWakeup` 11 · `SendMessage` 4 · `Agent` 2 ·
`CronCreate` 1 · `Monitor` 1.

### Araç adı ret kaydında YOKTUR

Ret kaydı yalnız sınıflandırıcının metnini taşır. Araç adı `sourceToolAssistantUUID`
üzerinden **çağıran assistant kaydına** gidilip `tool_use` bloğundan çözülür; assistant
kaydı retten önce geldiği için **tek ileri geçiş** yeter. Çözülemezse `?` yazılır,
**uydurulmaz**. (Doğrulandı: o sabahın dört reddi bu yolla `CronCreate` + 3× `Bash` çıktı —
şeridin beyanıyla birebir.)

### Kural — ritüel + mekanizma

1. **Normalde serbest bir iş reddedilirse: bir kez AYNEN yeniden dene.** Geçerse iş devam
   eder; kayıt zaten transkriptte durur.
2. ⛔**Ret kılık değiştirilerek dolanılmaz:** reddedilen bir komut yeniden sözcüklenerek,
   parçalara bölünerek, başka söz dizimiyle ya da başka araçla tekrar denenmez — *aynen*
   tekrar (madde 1) serbesttir, *kılık değiştirmiş* tekrar reddin amacını dolanmaktır ve
   yol ancak panodan ya da insandan açılır. (Ölçülmüş vaka 2026-09-05: 40+ dosyalık toplu
   silme araç kapısından döndü; komut bölünmedi, karar sahibine soruldu.)
3. ⭐⛔**`ask` ile `deny` AYNI ŞEY DEĞİLDİR — ve bu, madde 1'in SINIRIDIR.** `ask`
   kullanıcıya istem **düşürür**; `deny` doğrudan reddeder ve **izin kipini DİNLEMEZ**.
   Bir `deny` kuralına çarpan iş; kip değiştirilerek, *"izin bana düşsün"* denerek ya da
   beklenerek **açılmaz** — düşecek istem yoktur. Böyle bir iş **İNSAN ELİNE geçer**:
   karar sahibi işi kendi terminalinden yapar ya da yapmamaya karar verir.
   ⛔**Ayar GEVŞETİLMEZ** — `deny` listesini düzenlemek bu maddenin çözümü değil,
   **ihlalidir**; kural 12'nin (`settings.json`'a dokunulmaz) buradaki karşılığıdır.
   (Ölçülmüş vaka 2026-09-05: dört ret, dördü de madde 1'e uyularak AYNEN denendi, **ikisi
   izin kipi değiştirildikten SONRA**ydı ve hiçbirinde istem düşmedi. Kök sebep tahmin
   edilmedi, **dosyadan okundu**: `~/.claude/settings.json` → `permissions.deny`. Bu bir
   saat yedi; **yazılı olsaydı ilk denemede bilinirdi** — madde o saatin bedelidir.)
4. **İkinci ret panoya gider** — ve özellikle *mekanizma kuran* bir eylem (Monitor, cron,
   claim) reddedildiyse **eksik kalan katman adıyla** bildirilir. Sessiz eksik mekanizma,
   şeridi sağır bırakır.
5. **Ölçüm:** `node scripts/board/izin-reddi-gunlugu.cjs olc [--gun ...|--tum]` (salt
   okuma) · `... bildir --sid X [--esik N]` (eşik aşılırsa panoya).
6. Kapı: `izin-reddi-gunlugu.test.ts` (INV-BOARD-10) — 8 kol; `user-rejected` ve
   `permission-rule`'ün anomali **sayılmadığını** ayrı ayrı kanıtlar.

⚠**Sınıf ayrımı, yukarıdaki dört-tür tablosuyla birlikte okunur:** `permission-rule`
anomali **değildir** — beklenen davranıştır. Yani `deny`'e çarpmak bir arıza değil,
**kuralın çalışmasıdır**; madde 3 arızayı değil, **arıza sanıp ayarı gevşetme refleksini**
yasaklar.

### Adıyla yazılan iki sınır

⚠ **"Sonra geçti" BU KAYNAKTAN BİLİNEMEZ.** Transkript yalnız reddi kaydeder. Bu yüzden
tekrar deseni (aynı oturum + aynı araç, 10 dk içinde ≥2 ret) **ayrı** raporlanır ve
*"geçti"* diye **yorumlanmaz**. Günlük, kaynağın söylemediği bir şeyi söylemez.

⚠ **Transkripte yazılmayan ret görünmez.** Bu kapı bir örnekleme değil, kaydın kendisidir;
kayıt yoksa ölçüm de yoktur — *"ölçemedim ≠ olmadı"*.

### ⭐Bu işin kendi içinden çıkan ders

Ölçüm sırasında bir ara sonuç *"bugün bende 3 ret var"* dedi ve neredeyse doğru bir
beyanı **düzeltmek** üzereydim. Yapısal alanla bakınca o 3'ün, o gün **ret hakkında
yazdığım kendi metinlerime** takılan yanlış-pozitif olduğu çıktı; gerçek sayı 0'dı.
*"Ölçüm aracının kendisi ölçülür"* (`uretilmis-artefakt-standard.md`) kuralının canlı
örneği: **bozuk bir ölçüm, doğru bir beyanı bozmaya da yeter.**

---

## 19. KİMLİK "AÇILIŞ" KAYDIDIR, "SAHİPLİK" DEĞİL — ortak ağaç kimliksizdir

### Ölçülmüş kusur (2026-08-31)

`session-board.cjs` oturum kimliğini `<absolute-git-dir>/venthub-sid`e yazar. §9 bu dosyayı
"bu ağaç kimin şeridinde" sorusunun cevabı olarak kullanıyordu. İki şey ölçüldü:

1. **Kimlik, oturumun AÇILDIĞI ağacı işaretler; ÇALIŞTIĞI ağacı DEĞİL — ve hiç tazelenmez.**
   ALTYAPI bütün günü `vh-altyapi-scrubber`da çalıştı; o ağaçta kimlik dosyası **hiç yoktu**
   (worktree oturum ortasında yaratıldı, orada `SessionStart` hiç koşmadı). Kimlik dört
   **başka** ağacı işaretliyordu → denetim alakasız dört ağacı okudu, çalışılan ağacı okumadı.

2. **Ana dizinin kimliği YARIŞ hâlindedir.** Ana çalışma dizininde `--absolute-git-dir` ile
   `--git-common-dir` **aynı** yeri gösterir, ve üç şerit de ana dizinde açılıp resume olur.
   Kazananı **sıra** belirler: 30 Ağustos'ta ölü bir oturumun sid'iydi (`974d15cb`),
   31 Ağustos 10:30'da başka bir şeridin. Yani paylaşılan ağacın "sahibi" rastgeleydi.

⭐**"Ölü sid" özel bir hâl değildi, yarışın o anki sonucuydu.** İlk teşhis ("ana dizinde ölü
kimlik var") bir gün sonra ölçüldüğünde **değişmişti** — ve teşhisi zayıflatmadı, keskinleştirdi.

### Bedeli: aynı gün iki olay

| olay | mekanizma |
|---|---|
| ALTYAPI'nın ana dizindeki commit'siz işini **kendi denetçisi görmedi** | kimliği orada değildi; iş §16'nın `stash → pull → drop` adımıyla silinmeye bir adım kalmıştı |
| OPS'un denetçisi ana dizini **kazara** denetledi | kimliği hiçbir ağaçta bulamayıp cwd'ye düştü; alarmın zemini tasarım değil **yedek koldu** |

⚠ **Ölü/yabancı kimlik, kimliksizlikten KÖTÜDÜR:** okuyucuların fail-open kolunu **kapatır**,
denetim "sahibi var" sanıp hayalete atfeder.

### HÜKÜM

1. **Ortak/ana ağaca kimlik YAZILMAZ.** Ölçüt yapısaldır: `absolute-git-dir === git-common-dir`.
   Yazmayı kesen mekanizma **orada duran eski kaydı da siler** — yoksa kusur elle bir temizlik
   adımına bağlı kalır ("belge indi, iş bitmedi" sınıfı). `kimlik.onar()` da ortak ağaca yazmaz.
2. **Denetlenen ağaç kümesi bir BİRLEŞİMDİR:** kimlik ağaçları ∪ {cwd'nin ağacı} ∪ {ortak ana ağaç}.
   Süperküme olduğu için **kimse kör kalmaz**; hiçbir yere kimlik yazmadığı için **kimse
   başkasının kimliğini çalmaz**.
3. **Ortak ana ağaç KOŞULSUZ denetlenir** — Bash cwd'si oraya sessizce resetlenir (§9), ağaç
   paylaşılır, ve kimlik o ağaç için doğru cevabı **hiç veremez**.
4. **Ortak ağaçtaki kir ŞERİT İHLALİ GİBİ RAPORLANMAZ:** cümle atıf iddia etmez (*"SAHİBİ
   ÖLÇÜLMEDİ"*), `exit 2` ile **bloklamaz**, ama **sessiz de kalmaz** — oradaki commit'siz iş
   kimin olursa olsun kayıp riskidir.
5. **Bu kol claim'den BAĞIMSIZDIR.** §16'nın ön koşulu daha geniştir: *"companion olmayan tek
   kirli dosya varsa tazeleme yapılmaz"* — hiç kimsenin glob'una girmeyen dosya da onu tetikler.
   Böylece bu kol, §16'nın **yalnız tazeleme anında** ölçülen ön koşulunu **sürekli ölçülür**
   hâle getirir: yeni bir kural değil, var olan kuralın gözü.
6. **Üretilmiş artefaktlar dışarıdadır** (fail-closed: sınıf ölçülemezse **bildirilir**).
   Ortak ağaçta `post-commit` üreteci durmadan companion `.md` yazar; onları bildirmek kapıyı
   üç günde kör eder.
7. **E1 bloklanmaz** — ölçüldü: `kimlik.cjs` ASIL kanıtı `CLAUDE_CODE_SESSION_ID` env'inden alır
   (dosya yalnız **vekil**), ve o env Claude Code kabuğunda **doludur**. Ortak ağaçta kimlik
   "yok" olur, E1 fail-open + **görünür** uyarı verir — yanlış şerit adına karar vermekten iyidir.
8. ⭐**ORTAK-ANA BASKINDIR — `cwd` ve kimlik onu BASTIRAMAZ.** Bir ağaç ortak ana ağaçsa, kümeye
   başka kaynaklarla da girmiş olsa bile **ortak** sayılır. Madde 1–4'ün zorunlu sonucu: ana
   dizin hiçbir şeridin değilse, orada `cwd` bulunması **resetin artığıdır** (§9) ve kimlik
   bulunması **yarışın kazananıdır** — ikisi de "kim yazdı" sorusunu cevaplamaz.

### ⚠Madde 8, ÖLÇÜLMÜŞ BİR ÖLÜ DOĞUMUN DÜZELTMESİDİR

İlk uygulama ölçütü *"kaynak sayısı === 1 **ve** ortak-ana"* idi. Aynı gün ölçüldü ve
**kol fiilen hiç devreye girmiyordu**: Bash cwd'si ana dizine resetlendiği için ortak ağaç
neredeyse her turda `cwd` kaynağıyla **da** kümeye giriyor → sayı 2 → ayrı muamele kapalı.
Yani *"SAHİBİ ÖLÇÜLMEDİ"* raporu ve bloklamama davranışı **yazıldığı gün ölü doğmuştu**.

Kanıt kod okumasından değil **canlı taban dosyasından** geldi: ortak ağaç denetleniyordu ve
5 yol tabana girmişti, ama `cwd` orada olduğu için geçerli olan kol dikiş-yeri koluydu.

⚠**Kabul edilen bedel, adıyla:** ortak ağaçtaki GERÇEK bir şerit ihlali artık `exit 2` ile
bloklamaz. Bilerek: atfedemediğimiz bir kir için Bash'i durdurmak **yanlış hüküm** verir ve
alarmı körleştirir; yaptırım yolu kapalı değil — `lane-precommit` (E1) commit anında hâlâ
bloklar. Ortak ağaçta kaybedilen şey bloklama değil, **yanlış adrese yazılmış** bloklamadır.

⭐**DERS:** *"kolu yazdım ve kapı yeşil"* onun **çalıştığı** anlamına gelmez. Bir kolun devreye
girip girmediği, kapının değil **canlı çalışma verisinin** (burada: taban dosyası) sorusudur.
Ölü doğan kol, hiç yazılmamış koldan daha tehlikelidir: kayıt "korunuyor" der.

### Kapı

`e1-kimlik-kontrolu.test.ts` (10 kol) + `bash-write-audit-tree.test.ts` (13 kol).
**Altı sabotaj, altısı kırmızı** (her biri kurulduğu + sözdiziminin geçerli kaldığı
doğrulanarak): ortak-ana ağaç kümeye eklenmez · cwd ağacı eklenmez · ortak kolu claim'e
bağlanır · companion süzgeci sökülür · `onar()` koruması sökülür · `bagliWorktreeMi` alt-dize
aramasına döndürülür.

### ⭐Bu işin kendi içinden çıkan iki ders

1. **Yeni kapı eklemeden önce "bu olguyu ölçen katman ZATEN VAR MI" sorulur.** Bu iş sırasında
   bu soru **iki kez** atlandı: (a) `kimlik.cjs` (E1-v2) env'i asıl kanıt sayan çözümü 08-28'de
   zaten yazmıştı ama `bash-write-audit.cjs` ona **hiç bağlanmamıştı** — yeni mekanizma icat
   etmek yerine mevcut zincire bağlanmak doğru hamleydi. (b) "Genişleyen küme için yeni ağaç
   soğurma katmanı" yazıldı; **kapı üç koldan kırmızı verdi ve haklıydı** — katman hem bozuktu
   (taban `yollar: []` olabilir, o zaman *her şey* soğurulur) hem de **gereksizdi**: eski kirin
   doğru sınıflandırmasını **pencere ayrımı** zaten yapıyordu. Söküldü.
2. **Hiçbir kolun okumadığı taban alanı EKLENMEZ.** Soğurma katmanıyla gelen `agaclar` alanı
   geri alındı; okunmayan bir alan ileride "mekanizma var sanılan" ölü kayda dönüşür.

**Madde 8 kapısı:** iki sabotaj, ikisi kırmızı (sözdizimi geçerli kaldığı doğrulanarak) —
eski ölçüt geri konur (`size === 1`) → 3 kol kırmızı · `ortak-ana` etiketi hiç eklenmez →
5 kol kırmızı. Ayrıca **absans kanıtı biçim değiştirdi, zayıflamadı**: "KİMLİK YOK" kolunun
`exit 2` ölçütü ortak ağaç için geçersizleşti, yerine *"kirli dosya ADIYLA raporlanmış"*
kondu; `exit 2` biçimindeki kanıt ortak **olmayan** ağaç için ayrı bir kolda korunuyor.
---

## 20. ÇAKIŞIK PR'A HİÇ KAPI KOŞMAZ — ve ekranda "bekliyor"dan ayırt edilemez

### Ölçülmüş kusur (2026-08-31, İKİ bağımsız vaka)

| vaka | ölçüm |
|---|---|
| **#917** (URUN) | 07:29'da açıldı, **09:50'ye kadar 2 sa 21 dk sıfır** Actions koşumu (iki damgayla ölçüldü); yalnız Vercel kolları düştü |
| **#920** (ALTYAPI) | açılış + `close/reopen` + **iki** `push` (=synchronize) → **üç tetikleyici olayda sıfır** koşum |

Aynı saatlerde **başka dallarda** `pull_request` koşumları normal düştü; `actions/permissions`
`enabled=true`, workflow'lar `active`, kuyruk **0**. Yani Actions sağlıklıydı — sorun **dala özel**.

### Zincir — tek adımda çıkan teşhis

```
PR cakisik  ->  mergeable_state = dirty  VE  merge_commit_sha = NULL
            ->  GitHub refs/pull/<N>/merge referansini URETMIYOR
            ->  merge-ref'i checkout eden pull_request iskaklari HIC PLANLANMIYOR
            ->  rollup'ta yalniz Vercel gorunur; GH Actions kollari HIC YOK
```

**AYIRT EDİCİ TEST (ikisi de koştu):** `workflow_dispatch` ile aynı workflow elle tetiklenir.
Actions çalışıyorsa koşum başlar **ama** `Checkout` adımında düşer — ve hata mekanizmayı adıyla
söyler:

```
fatal: couldn't find remote ref refs/pull/920/merge     (uc deneme, ikisi de ayni)
```

**Karşı-kanıt hipotezi destekliyor:** aynı gün çakışık olan başka bir PR'ın **11 koşumu vardı** —
çünkü o **yeşil doğmuştu**, çakışma **sonra** oluştu; koşumlar çakışmadan önce planlanmıştı.
Yani belirleyici olan "şu an çakışık mı" değil, **"doğduğunda çakışık mıydı"**.

### ⚠NİÇİN TEHLİKELİ — sessizliğin en pahalı biçimi

Boş bir rollup **yeşil değildir**, ama ekranda yeşilden ayırt edilemez: *"kapılar henüz gelmedi"*
ile *"kapılar KOŞAMAZ"* aynı görünür. Bu hâlde self-merge yapan biri **sıfır kapıyla** merge eder.
Şeritlerin self-merge yetkisi (2026-08-23) tam olarak "kapılar yeşil" ön koşuluna dayanıyordu.

### HÜKÜM

1. **"Kapılar koşmuyor" gözlemi görüldüğünde İLK ölçülecek şey `mergeable` /
   `mergeStateStatus`tur.** Teşhis oradan tek adımda çıkar (URUN'un önerisi, iki vakada doğrulandı).
2. **Self-merge ön koşulu İKİ AYRI ölçüm:**
   - (a) **yapısal:** `mergeable_state != dirty` **ve** `merge_commit_sha != null`
   - (b) **varlık:** **en az bir GH Actions kolu görüldü** — Vercel kolları tek başına YETMEZ
   Destekleyici gösterge: *PR açılışından bu yana X dk geçti ve hiç Actions kolu görünmedi.*
   Süre önemlidir çünkü "henüz başlamadı" açıklamasını çürüten şey **uzunluktur** (2 sa 21 dk).
3. **Reçete (iki vakada da çalıştı):** `origin/master` merge → çakışan **üretilmiş artefaktları
   MASTER sürümüyle** kapat (elle birleştirme AXIOM 3 ihlali) → merge commit → `orion doc build
   --force-sync` → **iki tarafı pozitif sayımla** doğrula → commit → push. Ardından
   `merge_commit_sha` hesaplanır ve koşumlar **saniyeler içinde** başlar (25 sn / ~1 dk ölçüldü).
4. **`workflow_dispatch` bir ÇÖZÜM DEĞİL, TEŞHİS ARACIDIR.** Merge-ref yokken zaten `Checkout`ta
   düşer; ayrıca `ci` adına eşlenen bir dispatch koşumu branch protection'ı **açar** (ci.yml'in
   kendi notu) — yani onu "kapıyı geçmek" için kullanmak sıfır kapıyla merge etmenin kapısıdır.

### Taban-tazeleme sürtünmesinin gerekçesi YÜKSELDİ

Bu kalem daha önce "her rebase'de üretilmiş artefakt çakışıyor, can sıkıcı" diye kayıtlıydı.
Ölçüm gerekçeyi değiştiriyor: sürtünme **kozmetik değil KAPI KAYBI**. Çakışık kalan bir dal
yalnız zahmet üretmiyor, o dalın **bütün kapılarını sessizce kapatıyor**.

### ⭐Dört ders, adıyla

1. **"Bunu ben mi bozdum" açıklaması da bir HİPOTEZDİR** ve tekrar üretilebilirlikle sınanır.
   URUN ilk kırmızıdan sonra *"sebep benim yaptığım yarış — koşum sürerken PR'ı kapatıp açtım"*
   dedi ve bunu Recep'e iletti; **ikinci koşum hiçbir şeye dokunmadan aynı hatayı verdi** ve
   açıklamayı çürüttü. Kendi kusuruna atlamak da ölçülmemiş teşhistir.
2. **"Yerel test yeşil" ÜRETİM DERLEMESİ için kanıt değildir.** Aynı gün yerel **952/952** yeşilken
   Vercel derlemesi kırmızı verdi: yeni bir test kolundaki çıplak `require()`
   (`@typescript-eslint/no-require-imports`) — çünkü `pnpm run build` lint'i `src/` üzerinde
   **koşar**. `tsc --noEmit` **temizdi** (kod 0): tip kapısı bu sınıfı **görmez**, ayırt eden
   yalnız lint. `vitest` modülü **çalıştırır**, lint kaynağı **denetler** — iki ayrı ölçüt.
   Push öncesi kontrol listesine `eslint` girer.
3. ⭐**Ritüelin ÖLÇÜM KAYNAĞI adıyla yazılır: `merge_commit_sha` REST'ten okunur.**
   Yukarıdaki reçete "merge-ref var mı" diye sormayı söylüyordu ama **nereden** okunacağını
   söylemiyordu; boşluk gerçek: `gh pr view --json mergeCommit` **AÇIK bir PR'da HER ZAMAN
   `null` döner**. O alana bakan biri her açık PR'ı "çakışık" sanır ve ritüel ayırt etmeyi
   bırakır. Geçerli tek ölçüm **REST**: `gh api repos/{owner}/{repo}/pulls/{n}` →
   `merge_commit_sha` + `mergeable_state`. (Ayırt etmeyen gösterge ölçüm değildir.)
4. ⭐**Ortak ağaca dokunan git komutu `-C <yol>` ile yazılır — istisnasız.**
   §19 kimlik düzeyinde "ortak ana baskındır" diyor; bunun **komut düzeyi** karşılığı budur.
   Ölçülmüş bedel: bir şerit oturumunun kabuğu sessizce ana dizine resetlendi ve `rebase`
   **ana dizinde master'a** koştu. `cwd`'ye güvenen her komut bu kazayı bekliyor demektir;
   `-C` yazmak bir üslup tercihi değil, kazanın önündeki tek engel.

### 20.1 ⭐RİTÜEL ARTIK BİR BETİK — ve beklenen kapı kümesi TÜRETİLİR (REC-131)

Yukarıdaki hüküm bir süre **hatırlanacak beş madde** olarak yaşadı. 2026-09-04'te sınırı
görüldü: madde sırası doğru koşulduğunda bir merge'i **önledi** (izleyici yeşil dedikten
*sonra* PR yeniden `DIRTY` olmuştu), ama betik `scratchpad/`te yaşıyordu — **oturum ölür,
araç ölür.** Kuralı insana gömmek yerine komuta gömmenin (§28) merge kararındaki karşılığı:

> `node scripts/hijyen/merge-ritueli.cjs <PR> <dal> --agac=<yol> --merge`
> Çıkış: `0` = beş madde sağlandı ve merge YAPILDI · `1` = sağlanmadı **ya da ÖLÇÜLEMEDİ** (merge yapılmaz) · `3` = kapı yeşil, `gh pr merge` başarısız.

**⭐20.1-a Kapı ile eylem AYNI SÜREÇTE (2026-09-06, Katalog'un kendi ihlal bildirimi).** Dört merge'de
`ritual | tail -4 && gh pr merge` kalıbı kullanıldı; pipe çıkış kodunu **yutar**, `&&` kırmızıyı hiç görmez.
#1027 KIRMIZI'ya (taban 2 commit geride) rağmen merge oldu; zararsızdı (iki belge dosyası, CI yeşil) ama bu
**şans**, kapı değil. Üç yeşil vakada da kapı fiilen devrede değildi: yerine ajanın gözü geçiyordu, göz kapı
değildir. Hüküm: **`gh pr merge` doğrudan ÇAĞRILMAZ; merge yalnız `--merge` bayrağıyla, ritüelin kendi
sürecinden.** Betik kırmızıda stderr'e de yazar (`| tail` kırpsa bile görünür) ve `--merge` verilse de
merge etmez. Kural insana değil komuta gömülü (§28 ile aynı ilke); pipe'ın arkasına konan hiçbir kapı
kapı değildir — `set -o pipefail` bile `&&`'yi kurtarmaz, çünkü karar veren betik değil zincirdir.

**⭐20.1-b MIGRATION'LI PR YALNIZ `--onay` İLE, ve metin RECEP'İN KENDİ SÖZÜ (2026-09-06, REC-156/#1032).**
Kural 13 kalkmıyor: migration'lı merge kararı **Recep'indir**. Ölçülmüş vaka aynı gün: Recep *"sen merge
et"* dedi, ritüel madde 5'te KIRMIZI verdi, ve iş **istisnayla `gh pr merge`** ile indi — yani 20.1-a'nın
kapattığı yol, onay yüzünden yeniden açıldı. Sözlü onay ile betiğin ölçütü arasında köprü olmayınca,
köprüyü **kapıyı dolanmak** kurdu. Hüküm:

> `--onay="<Recep'in sözü · yer · tarih>"` — migration'lı PR'da **madde 5'i açan tek yol**.
> Metin asgari **20 karakter** (kim · nerede · ne zaman), `--merge` ile birlikte verilirse
> **merge'den ÖNCE** PR'a yorum olarak yazılır: kanıt PR'da kalır, transkriptte değil.

Dört sınır adıyla yazılıdır, çünkü bir kapıyı açan bayrak, kapının kendisi kadar ölçülür:
1. ⛔**Diğer dört madde kırmızıysa `--onay` hiçbir şeyi açmaz** — kapsamı madde 5'tir, "merge" değil.
2. ⛔**Ölçülemeyen onaylanamaz:** migration diff'i okunamıyorsa onay kapıyı AÇMAZ. Onay *"n migration'ı
   biliyorum ve kabul ediyorum"* demektir; **n bilinmiyorken** verilen onay neyin onayı olduğunu söylemez.
3. **İçeriksiz onay reddedilir** (`ok`, `evet`): eşik metnin doğruluğunu ölçmez — ölçemez — yalnız
   refleks-onayı pahalılaştırır. *Yazmak zorunda kalan, ne yazdığına bakar.*
4. **Migration yokken verilen onay uyarılır** (gereksiz), sessizce yutulmaz: gereksiz onay, bir sonraki
   migration'lı PR'da refleks olacak alışkanlığın ilk adımıdır.

Kapı: `merge-ritueli.test.ts` — yedi kol, ikisi ayırt edici çift (onaylı YEŞİL ↔ onaysız KIRMIZI).
Sabotaj iki turda ölçüldü: eşik 20→1 yapılınca **yalnız** "kısa onay reddedilir" kolu düştü; onay tüm
kırmızıları ezecek şekilde sızdırılınca **yalnız** "onay başka maddeyi açmaz" kolu düştü.

**Beklenen kapı kümesi ELLE YAZILMAZ, TÜRETİLİR — ama naif türetme çalışmaz.**
Ölçüldü (2026-09-04): `pull_request` tetikli **9** workflow'da **18** job var, PR #965'te
gerçekten doğan kapı **9** (ikisi Vercel). "Tüm job'ları bekle" demek her koşuda **yanlış
alarm** demektir, ve yanlış alarm veren kapı bir süre sonra **okunmayan** kapıdır (§25).

Bu yüzden türetilen küme **ZORUNLU ÇEKİRDEK**. Bir job çekirdektedir ⇔ `on.pull_request`
tetikli **ve** `types` ya yok ya `synchronize` içerir **ve** `paths`/`paths-ignore` süzgeci
yok **ve** job'da `if:` yok. Üç süzgecin üçü de gerçek bir workflow'da ölçüldü:

| süzgeç | ölçülen workflow | niçin elenir |
|---|---|---|
| `types: [opened]` | `auto-label`, `auto-reviewer` | yalnız PR **açılışında** koşar, itişte doğmaz |
| `paths:` | `rls-guard`, `edge-shared-input-drift` | ilgisiz PR'da doğmaması **DOĞRUdur** |
| `if:` | `gemini-dispatch` (7 job; 2026-09-17 REC-353 ile silindi), `db-advisor` (2 job) | `skipping` kovasına düşer — **`skipping` düşen DEĞİLDİR** |

Bu kriterle türetilen küme, PR #965'te doğan workflow kapılarının **tam olarak aynısı** çıktı.

#### ⭐Madde 1 İKİ EKSENLİDİR — etiket dolaylı, sha yapısal

§20'nin 3. dersi `gh pr view --json mergeCommit`in açık PR'da **her zaman `null`** döndüğünü
söylüyordu. 2026-09-04 ölçümü bunu doğruladı **ve ayrımı keskinleştirdi**: açık PR #966'da
`mergeCommit=null` iken REST `merge_commit_sha` **gerçek bir sha** verdi. Yani:

- `mergeStateStatus` **ayırt eder** (aynı gün `DIRTY → MERGEABLE` geçişi ölçüldü) ama dolaylıdır;
- birleşme ref'inin **varlığı** yalnız REST `merge_commit_sha`dan okunur ve yapısaldır.

Ritüel **ikisini de** arar. Boş sha, durum etiketi temiz olsa bile kırmızıdır — o hâlde merge
**sıfır kapıyla** yapılır. Okunamayan sha "var" sayılmaz (fail-closed).

#### ⚠Kapsam sınırı, adıyla (§21)

**Harici kapılar (Vercel dahil) türetilemez** — entegrasyondur, hiçbir workflow dosyasında yoktur.
Çekirdeğe **konmaz**; görüldüğü hâlde düşerse madde 3 sayar. **Tek istisna (ALT-199, 16 Kasım 2026):**
site 15 Kasım'da Coolify'a taşındı, Vercel hesabı engelli (her PR'da `Vercel: failure — Account is blocked`,
`mergeStateStatus=UNSTABLE`). Betikteki tarihli `EMEKLI_HARICI_KAPILAR` listesi (yalnız **tam ad**:
`Vercel`, `Vercel Preview Comments`; alt dize/regex yok, liste dışı harici kapı muaf olmaz) madde 3 sayımından
çıkar ama detayda `emekli kapi sayilmadi: Vercel(fail)` diye **görünür** kalır; madde 4 `UNSTABLE`i yalnız
mergeable=MERGEABLE ve düşen/bekleyen kapıların **tamamı** bu listedeyse kabul eder. Vercel'in işlevi
(önizleme derlemesi kırık mı) kaldırılmadı, eşdeğerine devredildi: çekirdekteki `ci` ve PR imaj yolunu
(`yayin-imaji.yml` `on.pull_request.paths`ten türetilir) değiştiriyorsa madde 2'de `İmaj derle` kapısı tabloda
**var ve SUCCESS** olmak zorunda. Muafiyet yalnız tam ad **ve** `gh pr checks` çıktısındaki `workflow === ''` (harici durum) ister:
Actions job'ına `name: Vercel` yazan muaf olmaz. İmaj yolları ve iş adı PR ağacından değil **tabandan** (`origin/master`) okunur.
Kabul edilen sınır: imaj kapısı yalnız `yayin-imaji.yml`in dört yolunu (Dockerfile, .dockerignore, workflow, next.config.mjs)
izler; bu yollar dışındaki bir değişikliğin derleme etkisini `ci` ölçer (`Build` adımı dar sınıfta atlanır, ALT-38c).
Listeye ad eklemek bilinçli güncelleme ister (testteki literal küme).
Bu sınır betiğin **çıktısında**
her koşuda yazılır, çünkü kabul edilmiş eksik sessiz olamaz. YAML düz regex ile okunur;
çözülemeyen bir biçim çıkarsa dosya **sessizce atlanmaz**, `sinirlar` listesine yazılır ve
o dosyanın job'ları fail-closed olarak çekirdek dışında bırakılır.

**Taban tazeliği ve yeniden adlandırma (ALT-200, 16 Kasım 2026):** `git fetch origin master` başarısız olursa
ritüel artık yalnız uyarı yazıp yeşile **devam etmez**: madde 8 (`TABAN TAZE (fetch)`) KIRMIZI olur, çünkü bayat
`origin/master` ile ölçülen migration/Edge/imaj farkı ve kapı tablosu güvenilmezdir. Madde yalnız fetch denenip patlayınca
görünür (başarılıda 7 madde, çıktı değişmez). Migration, Edge ve okuma-sorusu farkı da imaj farkı gibi `--no-renames` ile
okunur. Gerçek kazanım **yol sınırsız** çağrıdadır (okuma sorusu, `okumaSorusuGerekli`): `.claude/hooks/x.cjs` gibi bir
dosyayı `docs/` altına taşıyan PR'da varsayılan git eşlemesi yalnız yeni yolu listeler, eski (kanca) yol kaybolurdu;
`--no-renames` ile eski yol da görünür. Migration ve Edge sayımı ise yol sınırlı çağrı olduğu için taşımayla zaten
atlatılamıyordu (ARAÇ canlı deneyi, ARC-333); orada `--no-renames` savunma derinliğidir, davranış değişikliği değil.
Kollar INV-RITUEL-6.

**Çekirdek tabandan (ALT-201, 16 Kasım 2026):** zorunlu çekirdek artık PR ağacındaki workflow dosyalarından değil
`origin/master`ten (`git ls-tree` + `git show origin/master:.github/workflows/<ad>`) türetilir. Önceki hâlde bir PR
çekirdekteki bir işi silerek, adını değiştirerek ya da `if:` ekleyerek çekirdeği küçültür ve küçülmüş çekirdekle yeşil
alırdı (ci.yml sınıflayıcısı bilerek tabandan okur; ritüel okumuyordu, ARAÇ ARC-331). Taban çekirdeğindeki bir kapı PR'da
yoksa madde 2 KIRMIZI verir. Taban listesi/okuması başarısızsa çekirdek BOŞ döner ve "CEKIRDEK BOS" ile KIRMIZI olur.
Bedel adıyla: çekirdeği **bilerek** değiştiren (iş silen/yeniden adlandıran) PR artık ritüelden geçmez; OPS-192 yoluyla
(tam fark okunur, ARAÇ hükmü, elle birleştirme) gider. Bu bilinçli: çekirdek değişikliği zaten bağımsız denetim ister.
**Kapı tanımı dokunuşu KIRMIZI (ALT-203, 17 Kasım 2026; aşağıdaki üç yol KAPANDI, kollar INV-RITUEL-8; ARAÇ ARC-335 düzeltmeleri dahil):** PR `.github/workflows/**`, `.github/actions/**` ya da `.github/ci-bagimliliklari/**` (kapıların kurulum betikleri) altındaki herhangi bir dosyaya dokunuyorsa (`git diff -z --name-only --no-renames`, eski ve yeni yol; karşılaştırma küçük harfe indirilmiş yapılır) ritüelde madde 9 KIRMIZI olur; mesaj: workflow değişikliği = kapı değişikliği, birleştirme OPS-192 yolundan (tam fark okunur, ARAÇ hükmü, elle `gh pr merge`, `--admin` YOK). Dokunmayan PR'da madde görünmez (çıktı değişmez); değişen dosya listesi okunamazsa KIRMIZI (fail-closed). **İstisna yok.** Bedel adıyla: meşru workflow PR'ları da (kapı ekleme, sürüm yükseltme, CI düzeltmesi) ve Dependabot `github_actions` PR'ları (`.github/workflows` içindeki `uses:` satırlarını değiştirir) artık ritüelden geçmez, OPS-192 yoluna düşer. Yalnız `uses:` sha satırlarını değiştiren farkı ayrı bir yola almak (ayrı karar kartı) bilinçli olarak yapılmadı: `uses:` satırı da kapının çalıştırdığı kodu değiştirir. **`-z` okuması (ARC-335):** `git diff --name-only` varsayılanda ASCII dışı (`ç`, `ğ`, `ş`) ya da `"`/`\` içeren yolları TIRNAKLI ve sekizlik kaçışlı verir (`".github/workflows/\303\247i.yml"`); `startsWith` süzgeçleri bunu kaçırır. Bu yüzden migration, Edge, workflow ve okuma-sorusu süzgeçlerinin dördü de tek okuyucudan (`degisenAdlari`, `-z`, NUL ayraçlı) beslenir; çekirdeği tabandan listeleyen `ls-tree` de `-z` kullanır. Her süzgeç için ayrı sabotaj kolu vardır (INV-RITUEL-8). **KABUL EDİLEN SINIR (bilinçli, kapatılmadı):** kapıların ÇAĞIRDIĞI betikler ve komutlar (`scripts/ci/**`, `scripts/db/checks/**`, package.json komutları, ör. `pnpm run lint`) madde 9'un kapsamında DEĞİL. Bir PR bunları değiştirip kapıyı workflow dosyasına dokunmadan zayıflatabilir; bunları da KIRMIZI yapmak neredeyse her PR'ı OPS-192 yoluna iterdi ve ritüeli anlamsızlaştırırdı. Bu sınırın bekçisi insan/ARAÇ incelemesidir (kapı betiğine dokunan PR'da denetçi okur). Bu nedenle madde 9, kapı zayıflatmanın TÜM yollarını değil, **workflow tanımı ile kurulum betiği** yollarını kapatır; "kök neden tek" iddiası geçerli değildir (ARAÇ ARC-335). Madde 9'un `.github/actions/` ve `.github/ci-bagimliliklari/` önekleri bugün de eklidir: `.github/actions` dizini ve yerel `uses: ./` bugün yok (17 Kasım 2026 ölçüldü), `ci-bagimliliklari/` var (kur.sh).

**Kart durumu dokunuşu (madde 10 KART DURUMU TAZE, ALT-326, 16 Aralık 2026; kollar INV-RITUEL-9):** PR `apps/site/e2e/kart-durum.json`, `apps/site/e2e/bekleyen-menu.ts`, `apps/site/e2e/menu.e2e.ts` (listeyi tüketen canlı menü testi) ya da `scripts/board/kart-durum.cjs` dosyalarından birine dokunuyorsa (TAM yol eşitliği, ön ek değil; `diff -z --no-renames` listesi) ritüel `kartDurumuOlc` ile `kart-durum.cjs --dogrula` koşar: dosya panonun o anki okumasıyla karşılaştırılır (kart Done olmuş ama dosya "açık" diyorsa, dosya elle düzenlenmişse ya da listeyle kart kümesi ayrışıyorsa KIRMIZI). Çıkış 3 (pano dosyası yok) ÖLÇÜLEMEDİ'dir ve KIRMIZIDIR; "geçti" değildir. **Ölçüm çalışma ağacını okumaz:** `bekleyen-menu.ts` ve `kart-durum.json` `git show origin/<dal>:<yol>` ile, doğrulayıcı betik `git show origin/master:scripts/board/kart-durum.cjs` ile geçici dizine çıkarılır ve `--menu/--cikti/--db` bayraklarıyla koşar (geçici dizin her yolda silinir); böylece commit'lenmemiş düzeltme ölçümü yeşile, commit'lenmemiş kirlilik kırmızıya çeviremez, PR kendi gevşetilmiş doğrulayıcısıyla kendini geçiremez ve ritüeli koşan ağacın hangi dalda olduğu sonucu değiştirmez (eski "HEAD == origin/<dal>" şartı bu yüzden kalktı). Detaya `bekleyen-menu.ts`'ten eklenen ve çıkarılan (adres, kart) çifti sayısı yazılır (`bekleyen adres: +N -M`; denetçi PR'ın liste etkisini görsün). Master'da doğrulayıcı yoksa ya da dal blob'ları okunamazsa kod yoktur ve madde KIRMIZIDIR (fail-closed). Doğrulayıcı betik PR'da değişiyorsa KIRMIZI ve birleştirme OPS-192 yolundan (kendi kendini doğrulayamaz). Dokunmayan PR'da madde görünmez, çıktı değişmez: yalnız-dokunuş tercihi bilinçlidir, çünkü pano hareketi (başka yerde bir kartın Done olması) ilgisiz her PR'ı kırmızı yapardı ve pano dosyası olmayan ortamda (CI) her PR kilitlenirdi (§25, gürültülü kapı okunmaz). Tazelik açığı bu yüzden ritüelde değil, canlı testte ve kancadadır: canlı menü testi dosya 3 günden eskiyse kırmızıdır; Done'a geçen kart bekleyen listedeyse `kanban-tutarlilik-onarimi.cjs` kancası, çalıştığı ağaç bağlı bir worktree ise ve dosya temizse dosyayı yeniden üretir ve "commit + PR gerekli" der; ana depoda ya da kirli dosyada yazmaz, yalnız "kart-durum.json bayat" der (commit/push yapmaz; git'ten yalnız okur). Yenileme takvimi (Pazartesi açılışı, Çarşamba açılışı ve Cuma kapanışı) `docs/roller/ALTYAPI-kurallar.md`'dedir. Ritüel dosyanın yaşını (dal ucundaki `generatedAt`) madde 10 detayına yazar: 48 saati geçtiyse "yakında bayat", 72 saati geçtiyse "3 gün sınırı AŞILDI" der (yalnız bilgi: madde bu yüzden kırmızı OLMAZ, tazelik ölçümü canlı testindedir). Aynı detaya okunan pano dosyasının adı (yol değil) ve son değişiklik zamanı yazılır; pano `--db` ya da `VENTHUB_KANBAN_DB` ile varsayılan ana depo panosundan başka bir dosyaya yöneltilmişse "UYARI: pano ezilmiş" eklenir (sahte bir panoyla alınan yeşil gerçek panoyu yansıtmaz; yine karar vermez, birleştiren görsün). Bu madde ritüelin kendisini değiştirir: PR, öz-doğrulama kuralı (`ozDogrulama`, ARC-194 3b) gereği `--merge` ile birleşmez, OPS-192 yolundan birleşir.
Eski açık (tarihsel kayıt, ARAÇ ARC-334): çekirdek LİSTESİ PR'dan etkilenmez, ama SONUÇ etkilenebilir:
(a) çekirdek işe `if: false` konursa iş tabloda `skipping` olarak VAR görünür ve ritüelden geçer; (b) taban işi silinip aynı
ad başka bir workflow'da yeni iş olarak eklenirse madde 2 yalnız ada baktığı için geçer; (c) iş adı ve workflow aynı kalıp
içi boşaltılırsa (adımlar silinip `echo`) tablo yeşil görünür. Üçünün ortak yolu PR'ın kapının kendi tanımını değiştirebilmesi (tek yol değil, bkz. yukarıdaki kabul edilmiş sınır);
ALT-203 `.github/workflows/**` dosyasına dokunan her PR'ı ritüelde KIRMIZI yapıp OPS-192 yoluna yönlendirdi (yukarıdaki paragraf).
İmaj kapısı kapsamı (ALT-201 madde 1) kararı: dört yol **genişletilmedi**; ürün derlemesi `ci` içindeki `Build (blocking)`
adımında koşar ve yalnız dar sınıfta (belge, edge, betik, karma) atlanır; `package.json`, `pnpm-lock.yaml`, `src/**` gibi
girdiler dar sınıfta değildir, yani Build koşar. Yolları genişletmek her bağımlılık PR'ında Docker derlemesi koşturur
(maliyet) ve `ci` Build ile aynı kırılmayı iki kez ölçer. Kalan kör nokta: yalnız Docker'a özgü, `Dockerfile`/`next.config.mjs`
dışından gelen kırılma; canlıya çıkışta `yayin-imaji.yml` push kolu ölçer. Kollar INV-RITUEL-7.

#### Kanıt

Kollar: `src/__tests__/conformance/merge-ritueli.test.ts` (**98 test**, vitest sayımı 16 Kasım 2026; ilk yazımda 19 kol
ve sabotaj 9/9 idi, sonra ALT-199 ve ALT-200 kolları eklendi). Sabotaj kolları INV-RITUEL-1/3/5/6'da; her biri doğru
sebeple kırmızı — ilk dokuzun aralarında *"türetmeyi tüm job'lara çevir"* (naif türetme yakalanır),
*"`skipping`i düşen say"* (yanlış alarm geri gelir), *"boş `merge_commit_sha`yı var say"* ve
*"PR okunamadı ama geçti işaretle"* (fail-closed) var. Çekirdek **saf**tır (`turetCekirdek`
bir dizin, `degerlendir` ölçülmüş değerler alır), böylece kollar ölçtüğü durumu **üretir** (§25).

### 20.2 ⭐MERGE UZAKTA OLUR, PENCERELER ANA AĞAÇTAN YÜKLER (REC-345, karar 44)

#### Ölçülmüş kusur (2026-09-17)

Kancalar, `CLAUDE.md`, `.claude/settings.json` ve `.mcp.json` **ana ağaçtan** (`CLAUDE_PROJECT_DIR`)
yüklenir. Şeritler worktree'de çalışır ve PR'ları uzakta merge eder; ana ağacı kimse çekmez.
Sonuç: ana ağaç origin/master'dan **50 commit gerideydi**. graphify kancası, verify-on-stop onarımı,
pano özeti ve WrongStack kurulumu merge edilmiş ama **hiçbir pencerede etkin değildi**. Hiçbir kapı
görmedi, çünkü kapılar worktree'yi ölçüyordu. Ağacı kilitleyen şey de ölçüldü: Recep'in izin
satırları `settings.json`'da commit'siz duruyordu; `pull` kirli dosyaya dokunmaz.

#### Kural

1. **Kullanıcıya özel ayar `.claude/settings.local.json`'a yazılır** (git-ignored). `settings.json`
   yalnız depodaki hâldir; ana ağaçta orada commit'siz satır = ağacı kilitleyen satır.
2. **Oturum açılışı tazeliği ölçer** (`session-board.cjs` → `ana-agac-tazelik.cjs acilisSatiri`):
   geride ise `⚠ANA AGAC N COMMIT GERIDE` satırı ve ileri sarılabilir mi, değilse neden. Güncelse
   sessiz. **Ağ beklemez** — `refs/remotes/origin/*` bütün worktree'lerde ortaktır.
3. **Merge ritüeli, HER merge'ten sonra (ARC-272) önce `fetch`, sonra ana ağacı ileri sarar**; ayar yoluna
   değen PR (`.claude/`, `.mcp.json`, `CLAUDE.md`, `tools/`, `.githooks/`) yalnız "yeni kancalar sonraki turda"
   ipucunu belirler. Fetch patlarsa ileri sarma denenmez, `⚠ANA AGAC: OLCEMEDI` yazılır. Yalnız üç şart birlikteyse: `master` dalı ·
   izlenen dosyada değişiklik yok · ana ağaçta fazladan commit yok. Yalnız `merge --ff-only`;
   **stash/reset/checkout YOK** (kirli ağaç birinin yarım işidir). Sonuç her koşulda yazılır;
   merge zaten yapıldığı için çıkış kodunu değiştirmez.

#### Ölçülmüş yükleme davranışı (aynı gün, üç pencere)

| Değişiklik | Yeniden başlatma gerekir mi |
|---|---|
| `settings.json` kanca listesi (yeni PreToolUse/UserPromptSubmit) | **Hayır** — sonraki araç çağrısında/istemde tetiklendi |
| Kanca betiğinin içeriği (`board-brief.cjs`) | **Hayır** — her koşumda dosyadan okunur |
| `.mcp.json` sunucuları | **Evet** — araç listesine yalnız pencere açılışında girer |

#### Kanıt

Kollar: `src/__tests__/conformance/ana-agac-tazelik.test.ts` (INV-ANA-AGAC-TAZE-1) — geçici gerçek
git depolarında: geride sayımı · temiz ağaç ileri sarılır · kirli/başka dal/fazladan commit **dokunulmaz**
ve sebep yazılır · izlenmeyen dosya engel değildir · açılış satırı güncelse boş · ritüel ve açılış
kancası modülü gerçekten çağırır.

---

## 21. KABUL EDİLMİŞ EKSİK SESSİZ OLAMAZ — companion üreteci vakası (REC-67)

### Karar önce yazılır: taşıyıcı KAPALI, bu Recep'in kararı

Companion üreteci **2026-08-28**'de durdu. Alternatif taşıyıcı (Haiku, `ORION_TASIYICI=cli`)
**hazır ve testli**, **yeni API anahtarı gerektirmiyor** — ama `claude` CLI üzerinden Recep'in
**aboneliğini** harcıyor ve kodun kendi notu kararı ona veriyor
(`scripts/companion_supurme.py`: *"VARSAYILAN KAPALI: haiku Recep'in aboneliğini harcar, açma
kararı ONUN"*). Kendisine maliyetle birlikte sunuldu (dosya başına 4 LLM pası; birikmiş 59 dosya
≈ 236 çağrı; sonrası kaynak-dosyalı commit başına ≈ 4) ve **"kapalı kalsın"** dedi.

⭐**Sonuç: companion bayatlığı ARIZA DEĞİL, KABUL EDİLMİŞ EKSİK.** Bir peer'ın *"Haiku denemesi
kararlıydı"* aktarımı onay yerine **konmadı** — akran aktarımı onay değildir, hele abonelik
harcayan bir kararda. (08-25 tarihli *"Haiku ile deneyeceğiz bu kesin"* kaydı bu kararla
**geçersizleşti**; eski satır kanıt sayılmaz.)

### Kök sebep (doğrudan kanıt: `doc batch` elle koşuldu)

```
[KEYPOOL] TASIYICI YOK — ANAHTAR HAVUZU BOS
  baglam : son gecerli anahtar 401/403 nedeniyle elendi
  uc     : https://token-plan-sgp.xiaomimimo.com/v1   model: mimo-v2.5-pro
Basarili: 0, Basarisiz: 1        (companion md mtime DEGISMEDI)
```
Aracın kendi cümlesi: *"Bu bir kapasite ya da kalite sorunu DEĞİL: yapılandırma sorunu."*

**Kırılma günü ölçüldü:** companion bayatlığı, kaynağın değiştiği güne göre — 08-27'ye kadar
**%0**, sonra **%69 / %100 / %64 / %65**.

⚠**"865 çiftin 806'sı taze (%93)" RAKAMI ÜRETECİN ÇALIŞTIĞININ KANITI DEĞİLDİR.** Bayatların
`.md` commit mesajları *"T165-VH Faz A: 135 companion"*, *"163 companion tazelendi"* — yani
**toplu elle kampanyalar**; ölçüm günündeki "taze"lerin bir kısmı da elle koşulan `doc build`.
Doğru cümle: **üreteç 08-28'den beri koşmuyor, tazeliği kampanyalar taşıyordu.** Bir oranın
yüksek olması, onu üreten mekanizmanın çalıştığını göstermez.

### ⭐ÜÇ BAĞIMSIZ GÖRÜNÜRLÜK KUSURU — "niçin üç gün fark edilmedi"in cevabı

| # | kusur | sonucu |
|---|---|---|
| 1 | `doc batch` **çıkış kodu 0** döner ve `"status": "SUCCESS"` basar, aynı çıktıda `Basarisiz: 1` yazarken | çağıran, çıkış kodundan arızayı **göremez** |
| 2 | `orion-doc.log` her commit'te **sıfırlanıyordu** (`: > log`) | başarısız commit'in kanıtı **bir sonraki commit** tarafından yok edilir |
| 3 | ⭐bu iş için **yazılmış** defter + *"N. commit"* sayacı yalnız `run_hook` yolunda; `post-commit` **`batch`** çağırıyor | koruma **hiç koşmadı** — defter dosyası hiçbir ağaçta yoktu |

**(3) BU SINIFIN DÖRDÜNCÜ VAKASIDIR** (hepsi 2026-08-31): `kimlik.cjs`'in `bash-write-audit`'e
bağlanmamış olması · soğurma katmanının gereksiz yazılması · ortak-ana kolunun ölü doğması ·
ve bu. **Sınıfın adı: "mekanizma var, çağrı yoluna bağlanmamış."** Ortak deseni: bir geçiş
yapılır (`run-hook` → `batch`, `size===1` → baskınlık, eski kol → yeni kol) ve **koruma eski
yolda kalır**. Karşı-tedbir: her geçişte *"bu yolda koşan koruma neydi, yeni yola taşındı mı"*
sorulur; ve koruma **kaynağı taranarak değil KOŞTURULARAK** doğrulanır (aşağıdaki derse bkz.).

### HÜKÜM

1. **Kabul edilmiş bir eksiğin tek şartı GÖRÜNÜR olmasıdır.** "Arıza değil, karar" demek onu
   sessizleştirme yetkisi vermez.
2. **Başarısızlık ÇIKIŞ KODUNDAN değil ÇIKTIDAN sınıflanır** — çağırdığımız araç dürüst bir
   çıkış kodu vermiyorsa, ölçüt onun **metnidir**. Sınıflandırma **FAIL-CLOSED**: boş çıktı ve
   tanınmayan çıktı **başarı sayılmaz** (`olculemedi`).
3. **Kanıt logu KIRPILMAZ.** Her koşum başlıkla eklenir; dosya son 400 satıra budanır.
   Kırpılan log, bir sonraki commit'i olayın tanığı değil **katili** yapar.
4. **Kalıcı defter eklemeli tutulur** (`orion-belgesiz.jsonl`, `{ts, dosya, sebep}`) ve
   **orion'un şemasıyla aynıdır, bilerek**: farklı bir ad seçmek, orion'un ölü yolu bir gün
   canlanırsa sayacı ikiye bölerdi.
5. **Sayaç OTURUM AÇILIŞINDA yüzeye çıkar.** Kaydı `post-commit` yazar ama o **arka planda
   koşan bir alt kabuk** — çıktısı pratikte görülmez (ölçüldü: üç gün görülmedi). Bir ajana
   gerçekten ulaşan kanal SessionStart'tır.
6. **Sayı değil EĞİLİM izlenir.** Sayaç durmadan büyüyorsa kabul edilmiş eksik **büyüyen borca**
   dönüşmüştür ve karar **yeniden Recep'e** gider. Hiçbir oturum taşıyıcıyı kendi başına açmaz.

### Kapı

`companion-defter.test.ts` (11 kol) — yarısı SINIFLANDIRMA, yarısı **BAĞLANMIŞLIK**.
**Yedi sabotaj, yedisi kırmızı** (her biri kurulduğu **ve** sözdiziminin geçerli kaldığı
doğrulanarak; bir tur ilk denemede sözdizimini bozdu ve **kanıt sayılmadı**, geçerli hâliyle
yeniden koşuldu): sınıflandırma fail-open olur · boş çıktı başarı sayılır · log yine kırpılır ·
defter çağrılmaz (ölü yol) · sayaç enjekte edilmez · bozuk satır sessizce yutulur ·
`main()` koruması sökülür.

### ⭐Bu işin kendi içinden çıkan ders: METİN TARAMASI SABOTAJI YEŞİL GEÇTİ

`session-board` kolunun ilk hâli kancanın **kaynağında** `/COMPANION BELGESIZ/` arıyordu.
Sabotaj dizeyi ölü bir ifadenin içine taşıdı ve **kol yeşil kaldı**: metin duruyordu, davranış
yoktu. Kol **kancayı koşturacak** biçimde yeniden yazıldı (geçici depo + geçici pano + defterli
git dizini; üretilen `additionalContext` ölçülür).

⭐**Ve o davranış kolu, aynı turda GERÇEK bir sözleşme bugu yakaladı** — üstelik benim yeni
yazdığım kodda: `companion-defter.cjs` içinde `main()` koşulsuz çağrılıyordu, dolayısıyla
`session-board` modülü `require` edince `main()` de koştu ve **stdout'a** yazdı; SessionStart
kancasının `{hookSpecificOutput:…}` JSON sözleşmesi bozuldu ve **bağlam enjeksiyonu bütünüyle
kaybolacaktı**, sessizce. Onarım: `if (require.main === module) main()`.

**Ders iki cümle:** kaynak tarayan bir kol **varlık** ölçer, **davranış** ölçmez — ve
sözleşme bozan hatalar tam olarak davranış katmanında yaşar. Kütüphane olarak `require`
edilebilen her betik **yan etkisiz** olmalıdır.

### ⭐Kardeş vaka (URUN, 2026-09-01): KENDİ REFAKTÖRÜN KENDİ KAPINI KÖR EDEBİLİR

Aynı sınıf, başka şeritte, aynı gün. URUN'un yeni vaat-bütünlüğü kapısının **ilk sürümü
sabotajda YEŞİL kaldı**. Sebep kolun zayıflığı değildi: **aynı PR'daki bir refaktör**
literal dizeleri `t(değişken)` çağrısına çevirdi, ve kapının toplayıcısı dizeyi **çağrıdan**
okuduğu için görecek bir şey kalmadı. Düzeltme: toplayıcı dizeyi çağrıdan değil **dosyadan**
alır.

**Hüküm:** bir kapı, koruduğu kodun **kendi PR'ındaki değişimine** karşı da ölçülür. Kapıyı
ve onun koruduğu kodu aynı PR'da değiştiriyorsan, sabotajı **refaktör sonrası** hale karşı
kur — refaktör öncesi hale karşı kurulmuş sabotaj, artık var olmayan bir kodu sınar.
Ve daha genel olarak: **sabotaj testi bir ritüel değil, kör-nokta bulucudur**; yeşil kalan
her sabotaj ya kapıda ya da fikstürde adı konması gereken bir boşluk gösterir (bu belgede
aynı gün üç kez: metin taraması, koşulmayan dal, fikstürün üretmediği biçim varyantı).

### Adıyla bırakılan iki kalem (bu şeritte DEĞİL)

Aşağıdakiler ORION deposunda ve bu şeridin ölçülmüş claim'i dışında; sahibine iletildi:
1. `doc batch` **çıkış kodu dürüstsüzlüğü** — 0 döner ve `SUCCESS` basar, `Basarisiz > 0` iken.
   Her çağıran bundan yanılır; venthub tarafındaki çözüm bir **etrafından dolaşmadır**, kök fix değil.
2. `orion-belgesiz.jsonl` defteri ve sayacı **yalnız `run_hook`**'ta (`doc.py:654, 777`),
   `batch` gövdesinde sıfır referans — koruma **ölü yolda**.

---

## 22. ÜRETİLMİŞ ARTEFAKT ÇAKIŞMASI: TEK KOMUT, SESSİZ ÇÖZÜM YOK (`taban-tazele.cjs`)

### Ölçülmüş sürtünme (2026-08-31 / 09-01)

`origin/master` son 20 commit'i sayıldı: **16'sı** ilan edilmiş bir üretilmiş artefakta
dokunuyor (4 master `.md` + `docs/artefakt_manifest.json`). Geride kalmış bir dalın taban
tazelemesinde çakışma olasılığı pratikte **%80** ve çakışan dosyaların **%100'ü** artefakt.
§20 ile birleşince bedel kozmetik değil: çakışık kalan dal **bütün kapılarını** kaybediyor.
⚠Ölçüt düzeltmesi: "son 100 commit'te kaç kez" metriği **oran değil** (`-n 100` bir sınırdır);
dayanak alınan sağlam sayı **16/20**.

### ⛔`.gitattributes merge=ours` REDDEDİLDİ — gerekçe adıyla yazılıdır

Bu, akla ilk gelen çözüm ve **denendi** (git 2.49.0, izole depo): sürücü tanımlıyken çakışma
yok/dalın sürümü alınır, sürücü tanımsızken bugünkü davranışın aynısı (zararsız geri düşüş).
Yine de reddedildi:

1. ⭐**INV-DOC-4b'nin KÖR NOKTASI ölçüldü.** `merge=ours` master'ın yeni artefakt içeriğini
   sessizce atar. Kapı bunu çoğu halde kırmızı yapar (kaynak blob SHA ↔ manifest kaydı) **ama**
   master'ın artefaktı yalnız **DAMGA** yüzünden değiştiyse kaynak SHA'ları eşleşmeye devam eder
   → kapı **YEŞİL** kalır ve geri alma görünmez. Zararı küçük, **sessizliği** kabul edilemez.
2. **Sürücü `.git/config`'te yaşar, commit EDİLEMEZ** → GitHub tarafı onu hiç koşmaz. Yani
   §20'nin "çakışık PR'a hiç kapı koşmaz" problemini **çözmez**; yalnız yerel merge'i kolaylaştırır.
3. Kalan tek koruma INV-DOC-4b olurdu — **tek katmanlı** koruma, ve unutulan adım tam da
   AXIOM 7'nin ikinci turu. Gelecekte A'yı isteyen bu üç maddeyi çürütmek zorundadır.

### HÜKÜM

1. **Taban tazeleme TEK KOMUTTUR:** `node scripts/hijyen/taban-tazele.cjs --agac <ağaç>`.
   Merge + ilan edilmiş artefaktlarda çözüm + **AXIOM 7 ikinci turu** + INV-DOC-4b aynı
   komutun içindedir. Unutulacak adım bırakılmaz; "adımı hatırla" bir mekanizma değildir.
2. **İlan listesi MANİFESTTEN okunur.** Gömülü liste manifest büyüdüğünde sessizce eksik kalır
   ve ilan dışı bir yolu "artefakt" sayarak otomatik çözer. Manifest kaydında `yol` alanı
   **zorunlu**; `ad`'dan yol türetmek (`'docs/' + ad`) yasak (alan adı birimini taahhüt eder).
3. **İLAN DIŞI tek bir yolda bile çakışma varsa DURULUR**, merge yarım bırakılır, karar insana
   kalır. "Çoğu artefakttı" gerekçesiyle devam etmek sessiz kaybın kapısıdır.
4. **Yeniden üretim yalnız ilan edilmiş artefaktları commit'ler.** Başka bir yol değiştiyse
   raporlanır, commit **edilmez** — şerit claim'inin dışına izinsiz çıkılmaz.
5. **ÇIKIŞ KODU DÜRÜSTTÜR:** `0` yalnız merge + üretim + kapı üçü de tamamsa. Kapı koşmadıysa
   `1`, üretim/kapı başarısızsa `3`. Ölçülemeyen adım **"geçti" sayılmaz**.
6. **Ağaç kirliyse hiç başlanmaz** (merge kirli ağaçta iş kaybettirir) — **tek istisna
   `docs/artefakt-ilan-istisnalari.json`'un İLAN ETTİĞİ yollardır.** Gerekçe ölçüldü:
   `post-commit` her commit'ten **sonra** `docs/system_tree.md`'yi yeniden üretir ve damgası
   değiştiği için ağaç sürekli kirli kalır — yani "temiz ağaç" önkoşulu **kendi kancamız
   yüzünden** asla sağlanmaz ve araç hiç başlamaz. Tolere edilen liste **gömülü değil ilan
   dosyasından** okunur (liste değişince araç kendiliğinden hizalanır) ve ilan dosyası
   okunamaz/bozuksa **hiçbir şey tolere edilmez** — fail-closed. Bu yollar üretim turunda da
   commit **edilmez**, "beklenen istisna" diye ayrıca raporlanır.
   ⭐**Tolere etmek YETMEZ — git'in kendisi de reddeder.** İlk sürüm bu yolları yalnız
   **kendi** önkoşulunda tolere ediyordu; git yine de *"Your local changes to the following
   files would be overwritten by merge"* diyip merge'i reddetti. Yani kendi kapımı açıp
   **git'in kapısını görmemişim** — bir önkoşulu kaldırmak, aynı şeyi kontrol eden ikinci bir
   mekanizmayı kaldırmaz. Doğrusu: merge'den önce tolere edilen yolların yerel değişikliği
   `git checkout --` ile **atılır** (tanım gereği üretilmiş ve yeniden üretilebilir, içerik
   kaybı yok) ve **sessizce değil** — ne atıldığı tek tek basılır.
7. ⭐**YARDIM BAYRAĞI YAN ETKİSİZDİR.** `--help` / `-h`, hiçbir git komutu koşturmadan yardımı
   basar ve çıkar. Kusur sahada bulundu (URUN, 2026-09-01): ilk sürüm `--help` verildiğinde
   yardım basmak yerine **doğrudan merge'i koşuyordu**. Bu, "`require` edilen betik yan
   etkisiz olmalı" ilkesinin **bayrak hâli**: kullanıcıya *"bu ne yapıyor"* diye sorma imkânı
   tanıyan bir bayrak, sormanın bedeli olarak işi yapıyorsa soru sorulamaz hâle gelir — ve
   soruyu soran kişi genellikle tam da işin yapılmasını istemeyen kişidir.

### Kapı

`src/__tests__/conformance/taban-tazele.test.ts` — **24 kol**, çoğu **gerçek depoda gerçek
merge** koşturur (metin taraması değil davranış). Sabotaj turu: **11 sabotaj, 11'i de doğru
sebeple kırmızı**; her biri "hedef dize tek kez bulundu + sözdizimi geçerli + hedeflenen kol
düştü" üçlüsüyle geçerli sayıldı. Kollar **iki ortamda** ayrı ayrı yeşil ölçüldü: orion kurulu
olan (yerel) ve orion **kurulu olmayan** (CI taklidi) — aşağıdaki 4. ders bunun niçin
gerektiğini anlatıyor. Tolerans kolu **ayırt edici çift** olarak kuruldu: aynı kirlilik, ilan
edilmişken geçer, ilan edilmemişken **durdurur** — tek fark ilan dosyasının varlığı.

### ⭐Bu işin kendi içinden çıkan dört ders

1. ⭐**Sabotaj YEŞİL geçtiyse ilk soru "kapı kör mü" DEĞİL, "o dal koşuldu mu"dur.**
   Çıkış kodunu bozan sabotaj fark edilmedi. Sebep kapının körlüğü değildi: fikstür
   deposunda `doc build` **başarıyla koşuyordu**, dolayısıyla "üretim başarısız" dalına hiç
   girilmiyordu. Ölçülmeyen dal, yazılmamış dal kadar korumasızdır — çözüm kolu güçlendirmek
   değil, **başarısızlığı üretilebilir kılmak** oldu (`TABAN_TAZELE_PYTHON` adı konmuş dikişi).
2. ⭐**Windows'ta `npx`'i `execFileSync` ile çağırmak komutu HİÇ koşmaz.** `npx` bir `.cmd`
   sarmalayıcısıdır; kabuk olmadan çalıştırılamaz, çıktısı boş gelir ve sonuç **"kapı kırmızı"**
   diye okunur. Bir tur boyunca taban çizgisini kırmızı sandım; ayırt eden ölçüt çıktının
   **boş** olmasıydı. Doğrusu yorumlayıcıyı doğrudan çağırmak:
   `node node_modules/vitest/vitest.mjs`. (MSYS yol çevirisiyle aynı sınıf: araç sessizce
   yanlış cevap üretiyor ve ölçüm yaptığını sanırsın.)
   ⭐**Aynı sınıfın ikinci vakası, aynı gün: `jq` bu makinede KURULU DEĞİL.** PR kapılarını
   izlemek için kurduğum gözcü `jq` kullanıyordu; her çağrı sessizce başarısız oldu, döngü 45
   dakika boyunca hiçbir şey basmadan uyudu ve "çıktı üretmeden bitti" diye kapandı. Yani
   **izlediğimi sandığım şey hiç izlenmiyordu.** Ölçüldü: depoda `jq` yalnız iki CI
   workflow'unda geçiyor (koşucuda kurulu, sorun yok); **yerel** betiklerin hiçbirinde yok —
   yani risk kalıcı bir kusur değil, **o anda yazılan geçici betiklerde**. Hüküm: yerelde
   koşacak bir ölçüm betiği yazarken kullandığın aracın **varlığını ölç** (`command -v`), ya
   da `node`/`awk` gibi zaten kanıtlanmış olanla yaz. Sessiz gözcü, gözcü yokluğundan daha
   kötüdür: yokluğu bilirsin, sessizliği bilmezsin.
   ⭐**`gh` sorgularında boru-`jq` yerine `gh`'nin KENDİ `--jq` bayrağını kullan** (URUN'un
   eklemesi, bu oturumda `gh api --jq` ile ölçüldü: jq kurulu olmadan **çalışıyor**, çünkü
   `gh` jq'yu içinde taşır). Yani doğru cevap "jq kullanma" değil, "**dış** jq'ya bağlanma".
3. ⭐**FİKSTÜR YEŞİLDİ, GERÇEK AĞAÇ BUGU BULDU: `git status --porcelain` çıktısı
   `trim()` EDİLEMEZ.** Porcelain satırı **sütun duyarlıdır** (`XY<boşluk><yol>`), ve trim
   **ilk satırın baştaki boşluğunu** yer: ` M docs/x` → `M docs/x` → `slice(3)` → `ocs/x`.
   Sonuç sessiz: yol ilan listesiyle hiçbir zaman eşleşmiyor, değişen artefakt **fark
   edilmiyor ve commit edilmiyor**. 17 kol yeşilken bu kusur duruyordu — çünkü fikstürdeki
   satırlar hep `??` ile başlıyordu (üç karakter, boşluksuz) ve kol asla ` M` biçimini
   görmüyordu. **Ders:** fikstür bir biçimin YALNIZ BİR varyantını üretiyorsa, o biçimin
   diğer varyantı test edilmemiştir; ve otomasyonu **gerçek ağaçta bir kez koşturmak**
   fikstürün göremediğini gösterir. Kusur bulunduktan sonra hem saf ayrıştırma kolu hem
   davranış kolu eklendi ve sabotajla (trim'i geri koymak) düşürüldüğü ölçüldü.
   ⚠Not: bu kolu yazarken **ölçütü de bir kez yanlış kurdum** — `not.toMatch(/ocs\/...)`
   doğru çıktıda da düşer, çünkü `docs/...` o dizeyi içerir. Doğru ölçüt satır başına
   bağlıdır (`/^\s*ocs\//m`). Ayırt etmeyen ölçüt, ölçüm değildir.
4. ⭐⭐**ÖNKOŞULU ORTAMA BAĞLI BIRAKAN KOL, O ORTAMDA BAŞKA BİR ŞEYİ ÖLÇER.** "Kapı koşmadıysa
   çıkış 1'dir" kolu yerelde 18/18 yeşilken **CI'da düştü**: `expected 3 to be 1`. Sebep kolun
   yanlışlığı değil, **sessiz bir önkoşuldu** — kol "derleme başarılı olur" varsayıyordu,
   yerelde orion kurulu olduğu için bu doğruydu, **koşucuda orion yok** olduğu için orada
   derleme başarısız oluyor ve kod 3 dönüyordu. Yani aynı kol iki ortamda **iki farklı şeyi**
   ölçüyordu ve hangisini ölçtüğü hiçbir yerde yazılı değildi.
   **Hüküm:** bir kolun ölçtüğü dal, kolun kendisi tarafından **üretilebilir** olmalıdır; dış
   kuruluma bağlı bırakılamaz. Onarım: derleme komutunun tamamı ezilebilir bir dikişe alındı
   (`TABAN_TAZELE_BUILD_CMD`, JSON dizi, geçersizse fail-closed hata basar) ve iki dal da
   deterministik hale getirildi — "başarılı derleme" hiçbir şey yapmayan bir çağrıya, "başarısız
   derleme" var olmayan bir çalıştırılabilire sabitlendi. Sonuç iki ortamda **ayrı ayrı**
   ölçüldü. Bu, 2. dersin kardeşi: orada fikstür biçimin bir varyantını üretmiyordu, burada
   **ortam** dalın birini üretmiyordu; ikisinde de eksik olan şey **üretilebilirlik**.


---

## 23. YEDEKLİLİK SAYIYLA DEĞİL **TÜRLE** ÖLÇÜLÜR — ve "duyuyor" sütunu duymayı ölçmüyordu

**Ölçülmüş vaka (2026-09-01, ALTYAPI, 62 dakika kayıp):** compact sonrası şerit boşta kaldı,
hiçbir bildirim ulaşmadı, **Recep uyandırdı**. Aynı anda `yoklama` çıktısı şeridi
`GOZCU CANLI` gösteriyordu ve bu etiket **yanlış değildi** — gözcü imleci gerçekten 14 saniye
öncesine aitti. Uyandıktan iki dakika sonra gözcü, prob jetonunu (`PROB-ac03-H1XPZJ`) konuşmaya
**gerçekten teslim etti**. Yani şerit sağır değildi ve pano da yalan söylemiyordu.

O halde 62 dakika neden geçti? Katmanların **türü** yüzünden:

| katman | durumu | **konuşmayı başlatabilir mi?** |
|---|---|---|
| gözcü (Monitor) | canlı, tarıyor, teslim ediyor | **HAYIR** — panoya biri yazmadıkça susar |
| akran mesajı | kanal sağlam | **HAYIR** — akran meşguldü, kimse yazmadı |
| `ScheduleWakeup` | kurulu değil | (yalnız `/loop` dinamik modunda var) |
| cron (`fafdbf68`, `9,29,49`) | `CronList`'te **kayıtlı** | **EVET — ama dört yuva geçti, sıfır teslimat** |

#### CRON: KAYITLI ≠ TESLİM EDİYOR — iki oturumda ölçüldü

İlk teşhiste "cron boştaki oturuma teslim etmiyor olabilir" diye bir hipotez kurulmuştu. Aynı
gün **iki bağımsız ölçüm** onu çürüttü:

| oturum | yuva | oturumun hâli | teslimat |
|---|---|---|---|
| ALTYAPI (`fafdbf68`) | 14:09 | **AKTİF** (konformans koşuyordu) | **0** |
| OPS/lider (`f6f6dfe5`) | 14:19 | **AKTİF** (akran mesajı işliyordu) | **0** |

Her iki şeritte cron **gün boyu** hiç tetiklenmedi ve `CronList` ikisini de "kayıtlı" göstermeye
devam etti. **HÜKÜM: cron kendiliğinden-başlayan katman olarak GÜVENİLEMEZ.** Kayıt, teslimatın
kanıtı değildir; diskten görülemeyen bir katman ölçülemez ve **ölçülemeyen katman yedeklilik
sayılmaz**. `mechanism-setup.cjs dogrula` bunu baştan doğru adlandırıyordu
(`CRON: BEYAN — bu bir ÖLÇÜM DEĞİLDİR`); kusur cetvelde değil, o beyanı yedeklilik sayan
tarafta oldu.

Arızanın kökü (tur-arasına sıkışma mı, baştan bozukluk mu) **operasyonel olarak ikincildir**:
her iki hâlde de sonuç aynı — kendiliğinden uyanmayı cron'a bağlayan bir şerit, sessizce durur.
Bu yüzden HÜKÜM 2 (akran katmanı) opsiyonel bir konfor değil, **tek kalan** aktif katmandır.
Karşılıklı sözleşme yazıya geçti: parka giren şerit lidere tek satır bırakır ("parka giriyorum,
beklediğim koşul: X"); lider o koşulu her turunun kontrol listesine alır.

### HÜKÜM 1 — tepkisel katman sessizliği kıramaz

"Üçlü yedeklilik" sandığımız şey **1 aktif + 2 tepkisel** katmandı. Tepkisel katman, kimsenin
yol açmadığı bir sessizliği **tanım gereği** kıramaz: sessizlik zaten "kimse yazmıyor" hâlinin
adıdır. Tek aktif katman sessizce düştüğünde geriye hiçbir şey kalmaz ve pano bunu **yeşil**
gösterir, çünkü kalan iki katman gerçekten sağlamdır.

**Yedeklilik sayılırken katman sayısı değil, kaç tanesinin konuşmayı BAŞLATABİLDİĞİ sorulur.**
Ofsetli üç cron zamanlama çakışmasına karşı korur; **ortak-kipli** arızaya karşı korumaz.
Compact tam olarak ortak-kipli olaydır: tek seferde bütün oturum-bağlı katmanları aynı anda
etkiler.

### HÜKÜM 2 — tek gerçekten bağımsız aktif katman BAŞKA BİR OTURUMDUR

Bir oturumun kendi içindeki her katman aynı oturum çalışma zamanına bağlıdır. Bağımsızlık ancak
**süreç sınırının dışında** başlar. Bu yüzden liderin park-gözetimi kuralı "yedek konfor
katmanı" değil, **yapısal olarak birincil** katmandır: parka giren şerit, dönüşünü bir akranın
dürtmesine bağlamalıdır. Parka girerken bırakılan tek satır ("şu koşul olunca beni uyandır")
mekanizmanın kendisidir; sözlü niyet değildir.

### HÜKÜM 3 — imleç TARAMAYI kanıtlar, DUYMAYI kanıtlamaz

`gozcuDurumu()` imleç tazeliğini ölçüp sütuna `GOZCU = panoyu DUYUYOR mu` yazıyordu. İmleci
**gözcü süreci** yazar; o süreç compact'i bir OS süreci olarak sağ atlatır. Ölen şey bildirimin
**konuşmaya teslimi**dir ve imleçte bunun izi yoktur. İki kavram bugün tesadüfen aynı yönde
yeşildi; ayrı yönde olduğu gün sütun **sahte yeşil** verir.

Hakkını vermek gerekir: `mechanism-setup.cjs dogrula` bu sınırı zaten dürüstçe yazıyordu
(`CRON: BEYAN — bu bir ÖLÇÜM DEĞİLDİR`). **Kusur cetvelde değil, yoklama sütununun adındaydı.**

Onarım: sütun **ikiye** ayrıldı — `TARAMA` (imleç yaşı, diskten ölçülür) ve `TESLIM`
(son **doğrulanmış konuşma-teslimi**nin yaşı, `dogrula --jeton` başarıyla eşleştiğinde diske
yazılır). Bir kavramı ölçen sütun, öteki kavramın adını taşımaz.

### HÜKÜM 4 — ayırt eden sayı eşiğe bağlanmadıkça hüküm değildir

O satırda ayırt eden sayı **zaten vardı**: `SES 64dk`. Kimse onu bir eşikle karşılaştırmadığı
için alarma dönüşmedi. Recep'in gece-koordinatörü için istediği sessizlik-dedektörü tam budur:
sayıyı basmak yetmez, **hükme bağlamak** gerekir. Eşikler aşağıda **makine-okunur** biçimde
yaşar; `board.cjs` onları buradan okur, **koda gömmez** — ve okuyamazsa fail-closed davranır
(eşik okunamadı = alarm, sessiz varsayılan YOK).

<!-- ESIKLER-BASLANGIC (makine okur: scripts/board/board.cjs — bicimi bozma) -->
- `SES_ESIK_DK: 45`
- `TESLIM_ESIK_DK: 120`
- `TARAMA_ESIK_TUR: 3`
<!-- ESIKLER-BITIS -->

`SES_ESIK_DK` neden 45: bir şerit normal çalışırken pano notu aralığı 10-30 dakikadır (ölçülen
gün: ALTYAPI üç PR boyunca düzenli not bıraktı). 45 dakika, yoğun tek bir işi bölmeyecek kadar
geniş, kaybı bir sonraki cron turunda yakalayacak kadar dar. `TESLIM_ESIK_DK` 120: teslimat
kanıtı her turda değil, **park/compact/resume geçişlerinde** yenilenir; iki saat bir çalışma
bloğunu kapsar.

### HÜKÜM 5 — eşik değiştirmek cetveli değiştirmektir

Yukarıdaki blok SSOT'tur. Eşiği koda gömen ya da çağrı satırında ezen bir değişiklik, hükmü
görünmez kılar; `board-invariants` bunu kol olarak tutar (blok silinirse ya da biçimi bozulursa
yoklama alarm verir, sessizce varsayılana düşmez).

### SABOTAJ TURU — 8/8 kırmızı, ama ilk turda 2 kol "yeşil geçti" ve **ikisi ayrı sınıftı**

Onarım 54 kol yeşille bitmişti; sekiz sabotajın ikisi ilk turda hiçbir kolu düşürmedi. İkisinin
teşhisi **farklı** çıktı ve karışmamaları önemli:

1. **S1 — ölçüt dardı (kapı kusuru).** Eski adı (`gozcuDurumu`) yasaklayan kol
   `/gozcuDurumu\s*[(,]/` ile yazılmıştı; sabotaj `gozcuDurumu: taramaDurumu,` diye bir
   **takma ad** ekledi ve iki nokta o karakter sınıfında olmadığı için kol görmedi. Dizeyi
   çıplak aramak da mümkün değildi: eski ad, kendisini yasaklayan **gerekçe metninde** kasten
   geçiyor. Doğru çözüm ikisinin arasından geçer: **yorumları soy, sonra ara.** Hüküm: bir adı
   yasaklayan kol, o adın *anlatıldığı* yer ile *kullanıldığı* yeri ayırmak zorundadır.
2. **S6 — sabotaj geçersizdi (kapı kusuru DEĞİL).** "Damga yoksa 0 dön" sabotajı, yalnızca
   *durum dosyası var ama damga yok* dalını değiştiriyordu; o günkü fikstür durum dosyasını
   **hiç yazmıyordu** (dosya yok → `catch` → `KANITSIZ`), yani sabotajın dokunduğu dal test
   tarafından **hiç koşulmuyordu**. Bu dal ise gerçektir ve tam olarak tehlikeli olandır:
   `prob` durum dosyasını **damgasız** yazar, `dogrula` çalışana kadar dosya VAR ve damga YOK.
   Eksik olan sabotaj değil **koldu**; eklendi.

Bu ikisi bugünün en pahalı ayrımını tekrar ediyor: **"sabotaj yeşil geçti" tek başına bir teşhis
değildir.** İki ayrı şeye işaret edebilir — kapı kör olabilir *ya da* sabotaj hiç dokunmamış
olabilir. Ayırt eden soru: *sabotajın değiştirdiği satır, testin koştuğu yolda mı?* Sormadan
"kapı kör" demek, sağlam bir kapıyı gevşetmeye götürür.

Üçüncü küçük kayıt: sabotaj betiğinin **kendi** beklenti dizesi de bir kez yanlıştı — `ESKİ`
(noktalı İ) yazan mesajı `ESKI` (ASCII I) diye aradı ve "yanlış kol düştü" verdi. Bugünün
**üçüncü** Türkçe İ/ı vakası (`KIMLIK`/`KİMLİK`, `DIŞ`/`dış`). Hüküm aynı kalıyor: sıfır/ıskalayan
sonuç **önce ölçütü** suçlar. Sabotaj betiği de bir ölçüm aracıdır ve kendi doğruluğu ölçülmemiş
bir araçtır — beklentiyi kolun **kimliğine** (test adına) bağlamak, mesaj metnine bağlamaktan
dayanıklıdır.

### DERSİN GENEL SINIFI

Bu, "kırpılmış çıktı kanıt değildir" ve "ayırt etmeyen gösterge ölçüm değildir" derslerinin
kardeşidir, ama yeni bir eksende: **gösterge doğruydu, adı yanlıştı.** Sütun gerçek bir şeyi
doğru ölçüyor, fakat okuyucuya **başka bir şeyi** vaat ediyordu. Bir ölçümün adı, ölçtüğü şeyin
sınırını taşımak zorundadır — çünkü paneli okuyan, ölçümün kodunu okumaz.

---

## 24. KİMLİK SIZDIRAN MUTLAK YOL — ve envanteri kapıdan AYRI ölçmenin bedeli (REC-102)

Depo **2026-08-15'ten beri PUBLIC**. Envanter (2026-09-01, salt-okuma): takipli **951 dosya /
2091 satır** mutlak yol taşıyor. Sızan şey kullanıcı adı + 25 ayrı iç dizin adı; **sır YOK**.

> ⓘ Bu bölümün hükümleri NUMARASIZ, betimsel başlıklarla yazıldı (§21/§22 biçimi). Sebebi
> ölçülmüş bir kapı kusuru: `INV-CETVEL-YAPI` `### HÜKÜM N` başlıklarını **dosya çapında**
> tekil sanıyor (§23 zaten HÜKÜM 1-5 kullandığı için §24 çakıştı), bölüm-kapsamlı `24.1`
> biçimine geçince de "`HÜKÜM24` ana bölümü yok" diye ikinci bir kol yandı. Üstelik `⭐` ile
> başlayan başlıkları HİÇ görmüyor — yani aynı dosyada bir kısım başlık ölçülüyor, bir kısmı
> sessizce atlanıyor. İki kapsam kusuru OPS'e bildirildi (kapı bu şeridin claim'inde DEĞİL).
> Numarasız başlık burada bir kaçamak değil: hüküm numarası zaten bölümün İÇİNDE anlamlıydı ve
> betimsel başlık atıf yapmayı kolaylaştırıyor.

### SIZINTI İKİNCİ SIRADA — birinci sırada TAŞINABİLİRLİK kusuru var

Ölçümün sürprizi buydu. Mutlak yol taşıyan **canlı kod**, sadece "ad sızdırmıyor" — **sessizce
tek bir makineye bağlı** demektir. Bulunan dört dosyanın hepsi bu sınıftaydı:

| dosya | ne yapıyordu |
|---|---|
| `registry/orion_bridge.py` | engine dizini sabit; başka makinede köprü **ImportError** ile ölür → Linear yansıması durur ve hata "modül yok" gibi görünür |
| `scripts/kademe2-load/load.mjs` | CSV kökü + `.env` yedeği sabit |
| `scripts/clean_root.ps1` | **yıkıcı** (`Remove-Item`) ve DAİMA ana dizini siliyordu — şerit ağacından koşan biri "kendi kökümü temizliyorum" sanıp ANA dizinden dosya silerdi |
| `scripts/generate/generate-next-routes.js` | zaten koşamıyordu (geçersiz modül adları), 0 atıf |

Onarım deseni: **ortam değişkeniyle ezilebilir + akıllı varsayılan**, davranış bu makinede
DEĞİŞMEZ (ölçüldü: köprü aktif, `registry_core` yüklendi, yollar `resolve()` sonrası birebir eşit).

### ⭐"REPO KÖKÜNÜN KARDEŞİ" TÜRETMESİ WORKTREE'DEN KIRILIR

İlk akla gelen düzeltme `registry/../../orion-registry` idi. **Ölçüldü: yok.** Şerit ağaçları
geçici dizin altında yaşadığı için o türetme oradan çözülmez ve köprü **sessizce** ölürdü —
yani sabit yolu kaldıran "düzeltme", yerine daha sinsi bir kırılma koyacaktı.
`Path.home()` / `os.homedir()` üç şeyi birden verir: bu makinede AYNI yol, worktree'den de
çözülür, ve kullanıcı adı **koddan** çıkar. Sıra: **açık ortam değişkeni → ev dizini → repo
kardeşi**, ve hiçbiri yoksa **denenen adayları sayarak** hata ver (tek yol basan hata mesajı,
yerleşim sorununu "yanlış yol yazılmış" gibi gösterip teşhisi saatlere yayıyordu).

### ⭐ENVANTERİ KAPIDAN AYRI ÖLÇÜT İLE ÇIKARMAK, İKİ ÖLÇÜT ARASINDA SESSİZ FARK BIRAKIR

Envanteri elle yazılmış `git grep` ile çıkardım, kapıyı sonra AYRI bir düzenli ifadeyle yazdım.
Kapının kendi **taban koşusu** farkı gösterdi:
- envanter yalnız **büyük harfli** sürücü harfini arıyordu → **iki canlı betik kaçtı** (küçük
  harfli sürücü harfiyle yazılmışlardı),
- envanter yalnız Windows biçimini arıyordu → POSIX ev-dizini biçimleri kaçtı,
- sonuç: "2 gerçek kod kusuru" diye rapor ettim, **gerçek 4**; prose sayısı 323 sanılıyordu, **480**.

**Hüküm: ilan dosyasındaki sayı, KAPININ ölçütüyle üretilmelidir.** İki ölçüt tek konuyu
ölçüyorsa biri mutlaka bayatlar — ve bayatlayan taraf genellikle raporu yazan taraftır.

### KAPSAM DIŞI BIRAKMAK BİR KARARDIR ve bedava değildir

Kapı üç katmanlı, gerekçeleri `docs/mutlak-yol-istisnalari.json` içinde **makine-okunur**:
1. **KOD/KONFİG → SIKI.** Yeni kalem = KIRMIZI. 9 ilan edilmiş muafiyet (8 tarihsel kalıntı +
   CI koşucusunun ev dizinini anan bir yorum — o koşucunun genel hesabı, kimlik değil).
2. **PROSE (.md) → MANDAL** (480, artmama şartı). Temizlik 215 dosyalık bir commit demekti:
   açık PR'ların hepsini tabanlamaya zorlar (§23 manifest dersi) ve **geçmiş zaten public
   olduğu için yayılmışı geri ALMAZ**. Bedeli var, karşılığı yok. Mandalın kendi kolu var:
   sayı çok düşerse "sınırı da indir" der, yoksa kazanılan alan sessizce geri verilir.
3. **companion `source_path:` + `.archive/` → KAPSAM DIŞI**, üreteç ORION tarafında (AXIOM 3:
   üretilmiş dosya elle düzeltilmez) ve sayı **normal işte artar** — mandala bağlanırsa günlük
   işi bloklar.

### ⭐YENİ DOSYA, COMMIT EDİLENE KADAR BU KAPIYA GÖRÜNMEZ

Kapı `git ls-files` okur — yani **takipli** dosyalara bakar. Sonuç: kapıyı yeni yazdığınız
dosyalarla birlikte koşarsanız **iyimser** bir yeşil alırsınız; o dosyalar henüz index'te
olmadığı için ölçüm evrenine girmemiştir. Bu tam olarak yaşandı: kapı 9/9 yeşilken, commit'ten
hemen sonra **iki kendi dosyamı** yakaladı (ilan dosyası ve kapının kendi test dosyası, ikisi de
açıklama metninde literal bir ev-dizini yolu barındırıyordu).
**Hüküm: takipli-dosya okuyan her kapı, COMMIT SONRASI bir kez daha koşturulur.** Bu, "tazelik
kapısı commit'lenmiş durumu okur" dersinin aynısıdır ve iki kez öğrenilmesi bunun sinsi
olduğunu gösteriyor: yeşil ekran, ölçülmemiş dosyalarla da yeşildir.

### ⭐KAPININ GÖREMEDİĞİ KALEM YAZILIR (kabul edilmiş eksik sessiz olamaz, §21)

Kapı metin okur ve NUL içeren dosyayı atlar. **Takipli 9 `.pyc`'nin 4'ü kimlik yolunu bytecode
içine gömüyor** — Python derleyici kaynak yolunu saklar, dolayısıyla `.py` temizlense bile yol
`.pyc` içinde yaşar. Bu kalem kapının **ölçüt evreni dışındadır** ve ilan dosyasında
`kapinin_goremedigi_kalem` alanında adıyla duruyor. İkinci kusur: bytecode zaten takipte
olmamalı (üretilmiş artefakt, her koşuda değişir — bu envanteri çıkarırken benim python
koşmam bile bir `.pyc`'yi kirletti).

### SABOTAJ TURU — 8/8, ama iki tur sürdü ve ikisi de ÖLÇÜT kusuruydu

- **S3 kör geçti**: `Path.home()` varlığını arayan kol, sabotaj o satırı sildiği hâlde yeşil
  kaldı — çünkü ad **açıklama metninde** de geçiyor. Yorum-soyucu yazdım, **yine** geçmedi.
  Kök sebep: **JavaScript'te `.` karakteri `\r`'yi KAPSAMAZ** (satır sonlandırıcı sayılır), bu
  yüzden CRLF'li bir dosyada `#.*$` deseni `$`'a hiç ULAŞAMAZ ve yorum soyulmadan kalır.
  Kardeş test (`fleet-mechanism-integrity`) bu tuzağa düşmüyor çünkü **okurken** CRLF'i
  normalize ediyor. Çözüm: `split(/\r?\n/)`.
  ⚠Ve bir öz-eleştiri: aynı soruyu `$`'sız desenle sorduğumda **doğru cevap gelmişti** ve bu
  farkı bir kez göz ardı ettim. "İki ölçüm zıt sonuç veriyorsa **farkı önce oku**."
- **S4 geçersizdi**: gerekçe dizesinin yalnız BAŞINI değiştiriyordum, kalan uzun metin yerinde
  kalıyordu → gerekçe hâlâ eşiğin üstündeydi, sabotaj **hiçbir şey yapmadı**.
- **Ve tezgâhın kendi kusuru**: rapor okunamadığında `dusen: []` dönüyordu ve bu "hiç kol
  düşmedi" ile **aynı görünüyordu** — yani geçerli bir sabotaj "KAPI KÖR" diye raporlanabilirdi.
  `okundu` bayrağı eklendi; okunamayan koşu artık **"ÖLÇÜLEMEDİ"**dir, "yeşil geçti" değildir.
  Sessizliği başarı sayan her araç, ölçmesi gereken arızada susar.

---

## 25. FİKSTÜR, BİÇİMİN SAHADA KULLANILAN VARYANTINI ÜRETMİYORSA KOL BOŞ KOŞAR

**Ölçülmüş vaka (2026-09-01):** `precompact-durum-kapisi.cjs` **günde iki kez** yanlış alarm
verdi ("EKSIK ALAN: son girdi, verilen sozler") — oysa alanlar dosyada VARDI. Kapının
konformans takımı **10/10 yeşildi**. URUN bildirdi, ALTYAPI ölçtü.

### Kök sebep — Türkçe İ, iki katmanlı bir tuzak

`DORT_ALAN` desenleri ASCII yazılıydı (`son girdi` / `SON GIRDI`), şeritlerin başlıkları ise
Türkçe: **`SON GİRDİ`**.

1. JavaScript'in `/i` bayrağı **noktalı İ'yi i'ye KATLAMAZ** (`u` bayrağıyla da katlamaz).
2. Ve asıl tuzak: `'SON GİRDİ'.toLowerCase()` düz `'son girdi'` **DEĞİL**,
   **`'son gi̇rdi̇'`** verir — `i` + **BİRLEŞİK NOKTA** (U+0307). Yani "küçük harfe çevir"
   **tek başına çözmez**; birleşik işaretlerin de atılması gerekir.

Çözüm: `normalize('NFD')` → birleşik işaretleri (U+0300–U+036F) at → noktasız `ı`'yı elle eşle
→ küçült. Böylece `İ→i`, `ş→s`, `ğ→g`, `ö→o`, `ü→u`, `ç→c`, `ı→i`. Desenler **sade ASCII**
kalabilir — çünkü desen başına iki varyant yazmak zorunda kalmak, varyantlardan birini
unutmanın ta kendisiydi.

### ⭐HÜKÜM — kolun yeşilliği, fikstürün ürettiği biçim kadardır

Kapının bütün fikstürleri ASCII başlık üretiyordu. Yani kol vardı, ama **ölçtüğü şey sahada
yoktu**. Bu, §22'deki "ölçülmeyen dal, yazılmamış dal kadar korumasızdır" dersinin biçim
eksenindeki kardeşidir: orada bir KOD DALI hiç koşulmuyordu, burada bir VERİ BİÇİMİ hiç
üretilmiyordu. **Fikstür, sahada gerçekten yazılan biçimi üretmek zorundadır** — özellikle
dile bağlı biçimlerde.

### ⭐"YEŞİL GÖRDÜM" ≠ "ÖLÇÜT ÇALIŞIYOR"

Bu kapı **benim kendi durum dosyamda YEŞİLDİ** ve bu beni yanılttı. Sebebi ölçünce çıktı:
eski bloklarımda ASCII `SON GIRDI` başlığı vardı, yani kapı bende **tesadüfen** geçiyordu.
Bir kapının kendi dosyanızda yeşil olması, ölçütün doğru olduğunun kanıtı değildir; yalnızca
sizin verinizin o ölçüte uyduğunun kanıtıdır.

### AYIRT EDİCİ ÇİFT — URUN'un doğru itirazı

URUN yalnız kusuru değil, kolun nasıl yazılması gerektiğini de söyledi: *"alanı gerçekten
silinmiş örnekte KIRMIZI, dolu dosyada YEŞİL vermeli; şu an yalnız kırmızı veriyor, yani dolu
ile boşu AYIRT ETMİYOR."* Tek yönlü kol yetmez — **her hâlde yeşil veren bir kapı da
"Türkçe başlık tanınır" kolunu geçer**. Bu yüzden onarım iki kolla geldi: Türkçe dolu dosya
YEŞİL, Türkçe dosyadan bir alan gerçekten silinince UYARIR. Sabotaj **5/5**.

### KATLAMA İŞLEVİ DIŞA AÇILIR

`asciiKatla` export edilir ve test **onu** çağırır. Test kendi katlamasını yazsaydı iki ölçüt
ayrışır, biri bayatlar ve yanlış alarm sessizce geri gelirdi — bu, "kancalar ölçütü
kopyalamak zorunda kalırsa ölçüt ikiye ayrılır" hükmünün (§23) aynısıdır.

### GÜNÜN SINIFI: BUGÜN DÖRDÜNCÜ TÜRKÇE İ/ı VAKASI

Sırasıyla: `KIMLIK`/`KİMLİK` · `DIŞ`/`dış` · sabotaj betiğinin `ESKI`/`ESKİ` beklentisi · ve
bu — **bir KAPININ İÇİNDE, bütün şeritleri etkileyerek**. İlk üçü ölçüm sırasında görülüp
düzeltildi; bu dördüncüsü **günde iki kez sahada** öttü ve testler yeşil kaldı.
**Hüküm: Türkçe metinle çalışan her eşleştirme ASCII-katlanmış metne karşı koşar.**
Ve yanlış alarm ucuz değildir: **yanlış alarm veren kapı, bir süre sonra okunmayan kapıdır.**


---

## 26. KULLANICIYA GÖRÜNEN METİN, ÖLÇÜTÜN ADINI TEKRAR ETMEZ — ONDAN ÜRETİLİR

**Ölçülmüş vaka (2026-09-01/02):** §23 ile yoklamanın ekseni `GOZCU` → `TARAMA` oldu ve
dördüncü eksen `TESLIM` eklendi. Başlık güncellendi; **`--help` geride kaldı** ve günlerce
*"UC EKSENLI … GOZCU=duyuyor"* dedi — hem **sayı** hem **ad** yanlıştı. Eski adı yasaklayan
konformans kolu bunu görmedi: kol bir **tanımlayıcı** (`gozcuDurumu`) arıyordu, help içindeki
`GOZCU=duyuyor` ise bir **dize literali**.

Bu, §23'ün *"gösterge doğruydu, adı yanlıştı"* sınıfının bir adım ilerisi: burada göstergenin
adı da doğruydu, **adı ANLATAN METİN** bayattı.

### ⭐HÜKÜM — ad üç yerde tekrar ediyorsa üç yerde ayrışır

Eksen adları açıklama yorumunda, başlık dizesinde ve help metninde ayrı ayrı yazılıydı; tek
kaynak yoktu. Tek satırı yamamak kaymayı **geri getirirdi**. Doğru onarım kaymayı
**imkânsız** kılar: tek `EKSENLER` listesi, başlık ve help ondan üretilir, ve bir kol
**üretildiğini** ölçer. Yasak metne de genişletilir — `yorumsuz` kaynakta `GOZCU=` ve elle
yazılmış eksen sayısı aranır, çünkü adın **anlatıldığı** yorum serbest, **kullanıldığı** yer
değildir.

### ⭐ÖLÇÜT, ÖLÇTÜĞÜ TABLOYU REFERANS OLARAK KULLANAMAZ (tautoloji)

İlk yazımda kol, beklenen sayı sözcüğünü `board.SAYI_SOZU`'ndan okuyordu. Sabotaj tabloyu
bozdu (`4: 'UC'`) ve **kol yeşil kaldı**: bozulan tablo hem ölçülen hem referanstı, ikisi
birlikte kaydı. Doğru kurulum, beklenen değerin **testin içinde bağımsız** durmasıdır.
Bu, ölçüm disiplininin genel biçimidir: *bir şeyi kendisiyle karşılaştırmak ölçüm değildir.*

### ⭐LİSTE BEYAN, SATIR GERÇEK — ve ters yön ayrıca ölçülür

`EKSENLER`den `TESLIM` silindiğinde her şey **tutarlı** kaldı: liste üç, sayı `UC`, adların
hepsi satırda. Çünkü kol yalnız *"listedeki her ad basılıyor mu"* diyordu — **liste ⊆ satır**.
Kayma tam ters yönde olur: bir eksen listeden düşer, kalanlar hâlâ basılır, kol yeşil kalır ve
**ölçülen bir sağırlık boyutu sessizce ölçülmez olur.** Bu yüzden beklenen eksen **kümesi** de
bağımsız durur. Yeni eksen eklemek o satırı güncellemeyi gerektirir; bu sürtünme **kasıtlıdır**
— eksen kümesi §23'te hükme bağlı bir karardır, sessizce değişmemeli.

### ⭐SABOTAJ TEZGÂHININ KENDİ BEKLENTİSİ DE BİR ÖLÇÜTTÜR

S3 düzeltildikten sonra tezgâh onu *"YANLIS KOL"* diye raporladı: kapı **doğru sebeple**
kırmızıydı, tezgâhın beklenti deseni yeni kolun adını kapsamıyordu. Yani sabotaj raporu da
yanlış olabilir — *"yeşil geçti"* ile *"beklediğim kol düşmedi"* ayrı sonuçlardır ve ikisi
ayrı ayrı okunur.

### Fikstür, ölçülecek durumu ÜRETMEK zorunda (§25'in bu işteki tekrarı)

Başlığı ölçen ilk kol kırmızı verdi: **boş panoda** `yoklama()` erken dönüyor
(*"panoda talep yok"*) ve **başlığı hiç basmıyor**. Kol var olmayan bir metni arıyordu.
Başlık ancak en az bir şerit varken üretilir; fikstür onu üretmek zorundadır.


---

## 27. BEDELSİZ HATA KAPI DOĞURMAZ — ve ölçüm tarafında kapı yoktu

**Ölçülmüş vaka (2026-09-01/02, DÖRT kez: URUN 3 + ALTYAPI 1):** kabuk sessizce birincil
çalışma dizinine kaydı; `node scripts/board/board.cjs claim` ANA DİZİNDEKİ kopyayı koştu.
**Üç vakada zarar SIFIRDI** — ana dizin temizdi, komutlar no-op düştü, ölçümler doğru çıktı.

### ⭐HÜKÜM — zarar sıfır olduğu için kapı doğmadı; sıfır zarar bir muafiyet değildir

Yazma tarafını `bash-write-guard` koruyordu; **ölçüm tarafı korumasızdı.** Dört vakanın
hiçbiri bir kapıya dönüşmedi ve sebep basit: **hiçbiri bir bedel ödetmedi.** İki ajan ilk
vakalardan sonra "dikkatli olacağım" dedi; üçüncü ve dördüncü yine oldu.
**Dikkat bir mekanizma değildir.** Bir hatanın sizi yanıltmaması, bir dahakine
yanıltacağının işaretini de vermez — ve tam bu yüzden bedelsiz hata en uzun yaşayandır.

### ⭐HÜKÜM — beyan KÖK değil KOŞAN DOSYA olur

İlk tasarım *"ölçüm betiği kullandığı KÖKÜ bassın"* idi. **Ölçünce yetersiz çıktı:**
o vakada yanlış ağacın VERİSİ ölçülmedi (pano paylaşımlıdır, veri doğruydu); zarar
**bayat sürümün koşmasıydı** ve **bayat sürüm de doğru kökü basar.**

Ve keskini: ölçüldü, ana dizin `origin/master`'dan **0 GERİDE** iken iki `board.cjs`
kopyası **FARKLIYDI**. Yani *"ağaç güncel"* ile *"aynı araç koşuyor"* **ayrı iddialardır**;
tazelik sorusu bayat-araç riskini ölçmez. Ayırt eden şey **koşan dosyanın kimliğidir**
(`__filename`).

### HÜKÜM — beyan YAZAN fiillere konur, okuyanlara KONMAZ

Okuyan fiillerin (`yoklama`/`who`) çıktısı insan tarafından taranır; gürültü onları okunmaz
kılar ve **okunmayan kapı kapı değildir** (§25: yanlış alarm veren kapı, bir süre sonra
okunmayan kapıdır). Durum DEĞİŞTİREN fiil ise nereden koştuğunu söylemek zorundadır.
Beyan **stderr'e** yazılır: stdout'u ayrıştıran kancalar beklenmedik satırla karşılaşmasın.

### HÜKÜM — beyan TEK ortak noktada durur, fiil başına eklenmez

Fiil başına eklenirse biri unutulur ve o fiil sessizce yanlış ağaçtan koşar. Kol da fiil
listesini **modülün kendi dışa açtığı kümeden** okur; kendi listesini yazsaydı iki ölçüt
ayrışır ve yeni bir yazan fiil eklendiğinde kol sessizce eksik ölçerdi (§26'nın tek-kaynak
hükmünün bu işteki biçimi).

### Bu bölümün kolları ve sabotajı

`INV-BOARD-KONUM-1`, 4 kol: yazan fiillerin **hepsi** beyan eder · beyan edilen yol
**gerçekten koşan dosya** (beklenen yol testte `require.resolve` ile **bağımsız** çözülür —
§26'nın tautoloji dersi) · **okuyan fiiller beyan ETMEZ** (ayırt edici çift) · beyan
**stderr'e** gider. Sabotaj **4/4**: beyan kaldırılır · sabit literal basar · stdout'a
yazılır · okuyan fiillere de basar.

---

## 28. BEYAN YETMEZ — AYRIŞMA TUR BAŞINA ÖLÇÜLÜR (uyarı + sayım, kapı DEĞİL)

**Ölçülmüş vaka sayısı: ALTI** (2026-09-01…04; URUN 4 + ALTYAPI 2). Kabuk sessizce
paylaşılan **ANA dizine** kaydı ve şerit işi orada koştu. **Beşinde zarar SIFIRDI.**

§27 bu sınıfın ilk yarısını kapatmıştı: yazan fiil **koştuğu dosyayı beyan eder**. Altıncı
vaka o kapının **sınırını** gösterdi.

### ⭐HÜKÜM — tehlike ölçüm komutunda değil, ARADAKİ masum yardımcı komutta

URUN ölçtü: `node scripts/board/board.cjs` **göreli** yolla çağrılınca, bulunduğun
dizindeki kopya koşar ve **kabuğun cwd'sini oraya çeker**. Sonraki komutlar sessizce
yanlış ağaçta çalışır. Yani **komut başına beyan yetmez** — beyan eden komut doğru koşar,
**ondan sonraki** komut kayar. Bu yüzden durum **tur başına** ölçülür: tur-sonu kancası
oturumun dizini ile şerit ağacını karşılaştırır.

### ⭐HÜKÜM — kuralı İNSANA değil KOMUTA göm

URUN'un aynı vakadan çıkardığı ders, hükmün en kullanışlı hâli: *"beyan hatırlanması
gereken bir şey, `git -C` hatırlanmaması gereken bir şey."* **Kanonik biçim:** komutlarda
**mutlak yol**, git için **daima `git -C <ağaç>`**. Bir kural ancak hatırlanmayı
gerektirmediğinde mekanizmadır.

Aynı vakanın dürüstlük notu da kayda geçti: bu kural URUN'un hafızasında **zaten yazılıydı**;
eksik olan bilgi değil **uygulamaydı**. Kapının değeri tam burasıdır — *bilinen ama
uygulanmayan* kuralı araç hatırlatır.

### ⭐HÜKÜM — KAPI DEĞİL, UYARI + SAYIM (Recep onaylı)

Altı vakanın **beşinde** zarar sıfır olduğu için bloklamak **gürültü** üretir; gürültülü
kapı bir süre sonra **okunmayan** kapıdır (§25). Ama uyarı tek başına da yetmez, çünkü
**bedelsiz hata en uzun yaşayandır** (§27) — bu yüzden **sayaç** tutulur ve uyarı
*"N. kayıtlı vaka"* der. Sayaç, zararsız tekrarların da bir maliyeti olduğunu görünür kılar:
sınıfın kapı kazanmasını *o gün ne kadar can yaktığına* bırakmaz.

### ⭐HÜKÜM — ayırt edici ölçüt `--git-dir` ≠ `--git-common-dir`

Bağlı bir worktree'de bu ikisi **farklıdır** (`<ana>/.git/worktrees/<ad>` ve `<ana>/.git`);
ana worktree'de **aynıdır**. **Kök eşitliği bu ayrımı YAPAMAZ:** `--show-toplevel` her iki
hâlde de bir kök döndürür ve iki ayrı worktree'nin kökleri de farklıdır — yani kök
karşılaştırması *"iki ayrı worktree"* ile *"worktree vs ana dizin"* arasında ayrım yapmaz.
Aranan ayrım ikincisidir, çünkü tehlikeli olan **paylaşılan** ağaçta çalışmaktır.
Sabit yol listesi yazılmaz: konum git'in kendi durumundan okunur, yoksa ölçüt makineye
bağlanır ve başka makinede sessizce yanlış cevap verir.

### İKİ KOŞUL BİRLİKTE — ana dizinde olmak tek başına ihlal değildir

Uyarı ancak **(a)** dizin ana worktree **ve (b)** oturumun canlı bir şerit talebi varsa
verilir. Talebi olmayan bir oturumun ana dizinde olması olağandır; tek koşulla uyarmak
yanlış alarm üretirdi.

### ⭐HÜKÜM — LAMBA SÖNEBİLMELİ: gösterge, doğru davranışı yanlıştan AYIRT ETMELİ (REC-130, 2026-09-07)

Yukarıdaki uyarı üç gün çalıştı ve **hiçbir şeyi ayırt etmedi.** İki kusur ölçüldü:

**KUSUR 1 — evren yanlıştı.** Tur-sonu kancası ağacı **kendi `process.cwd()`'sinden** çözüyordu.
**§9.1 tam bunu yasaklar:** kabuk cwd'si sessizce ana çalışma dizinine resetlenir, yani kancanın
gördüğü dizin komutların **koştuğu** dizin değildir. Ana dizinde açılmış bir şerit oturumu için
lamba **hiçbir koşulda sönmüyordu**.

> **İki şerit BAĞIMSIZ ölçtü (2026-09-07 ~22:30Z):** ALTYAPI bütün komutlarını
> `vh-altyapi-envanter` ağacında, OPS bütün komutlarını `ops-gun-kapanisi` ağacında koştu.
> Lamba **ikisine de** yandı ve **aynı "752. vaka"yı** gösterdi.

**KUSUR 2 — sayaç filo-geneli paylaşılıyordu.** Tek dosyada tek `son` alanı vardı ve
`ayrismaSay`ın "aynı yer mi" kontrolü `son.sid`e bağlı. Dört şerit dönüşümlü tur bitirdiği için
`son.sid` neredeyse her turda değişiyor, `vaka` da her turda artıyordu. **752 vaka / 1322 tur** —
gerçekte 752 ayrı ayrışma yok; `vaka`, **şerit değişimini** sayıyordu.
Bu, **#977'nin kardeşi**: o PR `vaka` ile `tur`un *birimini* ayırdı, sayacın *paylaşıldığını*
görmedi. **Birim düzeldi, evren düzelmedi.**

**ONARIM — ölçüt komutun KENDİ METNİDİR:**

1. `bash-write-audit.cjs` (PostToolUse/Bash — komutu gören tek yer) her çağrıda komut metnini
   ölçer; **ölçüm komutu olup dizinini BEYAN ETMEYEN**leri `.beyansiz-olcum.<sid>.json`'a yazar.
   Beyan = `git -C <ağaç>`, `cd <yol>` ya da mutlak yol.
2. Tur-sonu kancası o kaydı okur, **tur başına tüketir** ve hükmü **kaydın cwd'sine** göre verir.
   **Kayıt boşsa lamba SUSAR.**
3. Sayaç durumu dosya **içinde** şerit başına ayrıldı (`seritler[sid]`). Dosya **adı korunur**:
   `docs/audits/arac-envanteri-*.md` bu adı koşum izi olarak gösterir ve o üretilmiş belgeye elle
   dokunulmaz (AXIOM 3); tek dosya filo görünürlüğünü de sürdürür.

⚠**`cd` HAFIZASI TUTULMAZ, ve bu bilinçli:** kabuk cwd'si çağrılar arası korunduğu için bir kez
`cd` yapıp sonraki komutlarda ona güvenmek *mümkündür* — ama §9.1'in belgelediği sessiz reset tam
o güveni kıran şeydir. Ortam cwd'sine yaslanan komut, resetten sonra ana dizinde koşar ve bunu
kimse görmez. **Ortam cwd'sine yaslanmak ihlalin kendisidir**, ölçütün kaçırdığı bir hâl değil.

⚠**TUR BAŞINA ÖLÇÜM KORUNDU.** Yukarıdaki gerekçe hâlâ geçerli: tehlike beyan eden komutta değil
ondan **sonraki** göreli komuttadır. Hüküm yine tur sonunda verilir; komut kaydı yalnızca **kanıt**.
Üstelik o göreli komut (`node scripts/…`) kaydedicinin ölçüm kalıbının **tam içindedir** — yani
§28'in kurucu 6. vakası artık görünür.

⭐**GENEL DERS:** *ayırt etmeyen gösterge ölçüm değildir.* Sürekli yanan lamba birkaç gün içinde
mobilyaya döner ve gerçek vaka geldiğinde kimse bakmaz. Bir uyarının değeri yandığı hâlde değil,
**sönebildiği** hâldedir — o yüzden `INV-BEYANSIZ-OLCUM-1`'in en önemli kolu susan hâli ölçer.

### Bu bölümün kolları ve sınırı

`INV-BOARD-KONUM-2`, 4 kol: `agacKonumu` worktree ile ana dizini **ayırt eder** ·
ölçülemeyince **sebep yazar** (sessiz "temiz" dönmez) · yazan fiil **ayrışmada uyarır,
ayrışma yokken uyarmaz** (ayırt edici çift) · tur-sonu kancası **ana dizin + talep**
birleşiminde uyarır ve **sayar**, diğer iki hâlde sessiz kalır (iki ayırt edici karşı-kol).

`INV-BEYANSIZ-OLCUM-1`, 8 kol (REC-130): kaydedici **beyansız ölçümü yazar** · **göreli
`node scripts/…` çağrısını yazar** (6. vakanın kendisi) · **beyan edeni yazmaz** · **ölçüm
olmayanı yazmaz** · tur sonu **ana dizinde yanar** ve örnek komutu gösterir · **şerit ağacında
SUSAR** · **kayıt yokken SUSAR** · sayaç **aynı yerde `vaka` artırmaz, `tur` artırır**.
Kancalar izole panoda ve **`git init` + `git worktree add` ile kurulmuş geçici gerçek bir depoda**
koşturulur; kapı `process.cwd()`'ye yaslansaydı yerelde (worktree) ve CI'da (ana checkout) farklı
cevap verirdi — yani ölçülen kusur testin içinde tekrarlanırdı.

⚠**KAPSAM SINIRI, adıyla:** yeni bir Stop kancası **kaydedilmedi**; ölçüm zaten kayıtlı olan
kancaya eklendi. Sebep: yeni kanca kaydı `.claude/settings.json` düzenlemek demektir, yani
**config** — ve bu iş akran iletisiyle geldi. **Config'e akran sözüyle dokunulmaz.**

### ⭐ÖLÇÜLMÜŞ VAKA (2026-09-08, URUN-KATALOG) — RİSK ÖLÇÜMDE DEĞİL, **YAZMADA**

**Olan:** `git add -A && git commit`, worktree'de sanılarak **ANA REPODA** koşuldu (dizin
beyan edilmedi). Sonuç: ana repo `master` dalına, **BAŞKA ŞERİTLERİN beş ekran görüntüsü**
(`rec213a-*.png` ×4, `rec266-mobil-aciklama.png`) **başkasının commit mesajıyla** yazıldı —
commit `f2b59c7b7`. **Pushlanmadı.** Yakalayan: bu bölümün §28 kancası, bir sonraki turda.
Onarım: `git -C <ana> reset --mixed HEAD~1` ile ana repo oturum başı hâline döndü, metin
doğru ağaca commit edildi ve niçin commit mesajına yazıldı. Vakayı **sahibi kendisi bildirdi.**

⭐**VAKANIN CETVELE KATTIĞI ŞEY — kendi metnimin eksiği:** §28 buraya kadar riski
*"ölçüm ayrışır, yanlış ağacı ölçersin"* diye anlatıyordu. Bu vaka onu **eksik** gösterdi.
Kanca uyarısını "beyansız **ölçüm**" diye bastı, oysa gerçekleşen zarar **yazma**
tarafındaydı ve iki kat daha ağırdı:

1. **Yanlış yere yazar** — beklenen zarar.
2. ⛔**ÖNÜNE GELEN HERKESİN KİRLİ DOSYASINI ALIR.** `git add -A` ana repoda çalışınca
   o an paylaşılan ağaçta duran *başka şeritlerin* izlenmeyen dosyalarını da commit'ler.
   Yani hata tek şeridin işini bozmakla kalmaz, **başkasının yarım işini yabancı bir
   commit'e hapseder** ve sahibi onu kendi ağacında arar.

**HÜKÜM (iki parça, ikisi de kanonik):**
- Git komutu **daima `git -C <ağaç>`** — ortam cwd'sine yaslanmak §9.1 ihlalidir.
- **`git add -A` YASAK; `add` her zaman AÇIK DOSYA YOLU alır.** Gerekçe artık ölçülmüş:
  `-A`'nın kapsamı "benim değişikliklerim" değil, "bu ağaçta ne varsa"dır.

⚠**Ve kancanın kendi sınırı, adıyla:** kayıt "ölçüm komutu" sınıfı üzerinden tuttu —
yani bu vakayı **doğru yakaladı ama yanlış adla** anlattı. Uyarı metni "beyansız ölçüm"
derken okuyan "zararsız, sadece yanlış dizinde saydım" diye anlayabilir. Bir sonraki
düzeltme kancanın **yazan fiilleri ayrı sınıf olarak adlandırması** olmalıdır; bu satır
o işin gerekçesidir ve şimdilik **açık kalem** olarak yazılıdır (kanca değiştirilmedi).

---

## 29. KARARA GİDEN ÖLÇÜM BETİKTEN GELİR — kaynak gösterilmeyen sayı karar dayanağı değildir

### Niçin kural oldu — bir günde ÜÇ yanlış sayı, üçü de karara girmişti

Ölçüldü (2026-09-04). Aynı gün, üç ayrı şeritte:

1. **"375 ürünün TAMAMI kökte, hiçbir alt dal dolu değil"** — elden atılmış bir sorgu yalnız
   `category_id`'ye bakmış. Gerçek: atama `subcategory_id`'de yaşıyor ve 375 ürünün **365'i
   dolu**. Bu sayı üzerine 375 kalemlik bir iş emri açılmıştı; ölçüm düzeltilince iş **sıfıra**
   indi.
2. **"624 galeri alt metni bozuk"** — üç ayrı ölçüt üç ayrı cevap verdi (624 / 286 / 904) ve
   kayıttaki etiket yanlıştı. Prod yazımı planlanmıştı; ölçüm düzeltilince **iptal** edildi.
3. **"şu iki dosyanın sıfır tüketicisi var"** (benim ölçümüm) — 8 ve 10 dosyada geçiyorlardı.
   Bu sayı **geri alınamaz** bir işlemi (`git rm --cached`) gerekçelendiriyordu.

Recep'in tepkisi kuralın kendisidir: *"ölçümler hem tekrar hem hatalı, bu nasıl iş."*

### HÜKÜM

1. **Karara giden her sayı bir BETİKTEN gelir.** Elden atılan sorgu ve tek seferlik `grep`
   yalnız **keşif** aracıdır: bir hipotez kurar, karar dayanağı olamaz.
2. **Sayısal iddia KAYNAK GÖSTERİR:** hangi betik, hangi çıktı dosyası, hangi tarih. Kaynağı
   olmayan sayı, karar toplantısına giremez — iş emrine de giremez (kural 1'in KAYNAK/CETVEL
   bloğunun sayısal karşılığı).
3. **Aynı soruyu iki ölçüt farklı cevaplıyorsa, cevap "hangisi doğru" değil "ölçüt hangi
   evreni tarıyor"dur.** Üç ölçütün üç cevap verdiği bir alanda tek sayı raporlamak yanıltmadır.
4. **Geri alınamaz bir işlemi gerekçelendiren sayı, işlemden HEMEN ÖNCE yeniden ölçülür.**
   Bir tur önce ölçülmüş olması yetmez.
5. **"Kaç yerde geçiyor" ile "kaç yer OKUYOR" AYRI ölçümlerdir.** İlkini söyleyip ikincisini
   ima etmek, kendi kendini yanıltmaktır.

### Kapsam sınırı — adıyla

Bu madde **sayısal** iddiaları yönetir. Bir dosyanın var olup olmaması, bir kolun düşüp
düşmemesi gibi ikili gözlemler için betik zorunluluğu yoktur — ama onlar da ölçülür, tahmin
edilmez. Ayrıca bu madde **ölçümü yasaklamaz**, kaynaksız **karar**ı yasaklar: keşif serbesttir.

---

## 30. "DAL ORIGIN'DE VAR" İŞİN YEDEKLENDİĞİNİ SÖYLEMEZ — kayıp ölçütü YÖNLÜDÜR

Bir ağacı emekliye ayırmadan, bir dalı silmeden, bir temizliği onaylamadan önce sorulan
soru şudur: **"bu ağaçta yalnızca burada yaşayan iş var mı?"** O soruyu yanlış ölçmek,
sessizce iş öldürür — ve sessizliğin sebebi, yanlış ölçütün **yeşil** görünmesidir.

### Ölçülmüş vaka (2026-09-05) — ölçüt keskindi, SORU yanlıştı

Sabah yapılan kurtarma taraması **varlık** sorusu sordu: `git ls-remote --heads origin
<dal>` — *"dalın origin'de karşılığı var mı?"* İkili, hızlı, ve o gün dokuz dalı gerçekten
kurtardı.

Akşam aynı ağaçlar ikinci kez, **yönlü** ölçütle tarandı. `venthub-wt-t086`'nın dalı
origin'de **VARDI** — ama **ucu 8 commit geriydi**. O sekiz commit'in üçü bir konformans
kapısı ekliyordu, beşi bir dağıtım cetveli yazıyordu; hepsi **yalnızca yerel diskte**
yaşıyordu ve sabahki ölçüt onları **"yedeklenmiş"** saymıştı.

| ölçüt | sorduğu soru | t086'da cevabı | gerçek |
|---|---|---|---|
| `ls-remote --heads` | dal **adı** var mı | ✅VAR | ⛔8 commit yalnız diskte |
| `rev-list --count origin/<dal>..HEAD` | **yerelde fazladan commit** var mı | **8** | ⛔KAYIP RİSKİ |

### HÜKÜM

1. ⭐**Kayıp ölçütü tektir:** `git rev-list --count origin/<dal>..HEAD == 0`. Bir dalın
   **adının** uzakta bulunması, **ucunun** orada olduğunu söylemez; varlık sorusu
   sürekliliği ölçmez.
2. ⭐**Farkın YÖNÜ ayrı sütundur.** *Yerel ileri* = **kayıp riski**; *uzak ileri* = yalnızca
   **bayat** (zararsız). Yönü ayırmayan bir gösterge riski **şişirir**: aynı gün sekiz ağaç
   *"uç farklı"* diye işaretlendi, yönlü bakılınca gerçekten yerelde ileri olan **iki**
   taneydi. Bir kapının yanlış alarmı da maliyetlidir — insanı gereksiz karara çağırır.
3. **Sha eşitliği amaçtan DARDIR; "master atası olmak" YETERLİ ama GEREKLİ değildir.**
   Şart yazarken amaç yazılır (*"kayıp olmasın"*), amacın bir örneği değil. Bu ayrım aynı
   gün ölçüldü: yedi ağacın yalnız ikisi sha eşitliğini sağlıyordu, ama **beşinde daha**
   `yerel_ileri = 0`'dı — yani sha ölçütü beş ağacı gereksiz yere şüpheli sayıyordu.
4. ⛔**Yedekleme deseni:** başkasının **dal ucu OYNATILMAZ**. Kurtarılacak iş **ayrı bir
   yedek dalına** gönderilir (`yedek/<ad>-<tarih>`), SHA eşitliğiyle doğrulanır, ve
   **kaynak ağaç ELLENMEZ**. Sahibinin dalını "düzeltmek", sahibine haber vermeden onun
   geçmişini değiştirmektir.
5. ⚠**Upstream'i olmayan dal, ölçütün kör noktasıdır.** `git log @{u}..` böyle bir dalda
   **hata** verir; hatayı yutan bir sarmalayıcı **boş** döner ve sayı **0** çıkar — yani
   riskin **en yüksek** hâli *"temiz"* görünür. Ölçüt, upstream yokluğunu **0'dan ayırt
   etmek** zorundadır; edemiyorsa ölçüm değil, süstür. (§5: ölçülen ile beyan edilen ayrılır.)
6. **Silmeden önce ölçüm TAZEDİR.** Bir tur önce alınmış "temiz" cevabı, geri alınamaz bir
   silmeyi gerekçelendirmez — §29 madde 4'ün ağaç karşılığı.
7. ⭐**BAĞLAM: yukarıdaki ölçüt MERGE EDİLMEMİŞ ağaç/dal içindir.** Merge SONRASI dal silmede
   ölçüt **ağaç farkıdır** (`git diff --name-only origin/master origin/<dal>` = 0), commit
   sayısı DEĞİL. (Ölçülmüş vaka 2026-09-05, bu maddenin yazıldığı günün akşamı: kendi PR'ımın
   dalında `rev-list --count` **2** dedi, ağaç farkı **0 dosya** çıktı. Sebep **squash**:
   master'da tek squash commit var, dalın iki commit'i ayrı sha taşır ve patch-id eşleşmez —
   `git cherry` de aynı yanlışı verir.) Aynı gün URUN de aynı kökten bir vaka yaşadı: iki
   noktalı diff 809 satır "fark" gösteriyordu. **Genel soru: ölçütüm COMMIT KİMLİĞİNE mi
   İÇERİĞE mi bakıyor?** Tarih squash/rebase/cherry-pick gördüyse commit kimliği korunmaz ve
   tek geçerli kanıt içerik karşılaştırmasıdır.

### Kapsam ve komşuları

Bu madde **filo davranışıdır** (başkasının ağacına dokunmama + kayıp ölçütü), artefakt
sınıfı değil: bir ağaçta ne üretildiğini değil, **kimin işinin nerede yaşadığını** yönetir.
Komşuları: §28 (ayrışma tur başına ölçülür) · §22 (ağaç tazeleme) ·
`uretilmis-artefakt-standard.md` **AXIOM 5** (worktree yasak değil, görünmezliği yasak).

---

## 31. TESLİMAT KANITI BAĞIMSIZ TANIK İSTER — sınavın cevabı sınava girene verilmez

> ⛔**BU BÖLÜMÜN "YEŞİL" HÜKMÜ §34 İLE GEÇERSİZ (2026-09-08, REC-287).** Aşağıdaki üç koşul
> (bağımsız atan + eşleşme + tazelik) **yürürlüktedir** ve hâlâ gereklidir; **yetersiz** olan,
> onları sağlayan kanıta **YEŞİL** demekti. Ölçüldü: jeton atanın **kendi gözcü bildirimine de**
> düşüyor (gözcü `to` süzmez) ve pano dosyası `cat`lenebilir. Kanıt sınıfı bu yüzden
> **`ZAYIF-PAYLASILAN`**dır ve bu katmanda **yeşil YOKTUR**. §34'ü okumadan bu bölümü kanıt
> dayanağı olarak kullanma — 2026-09-08'de tam bu bölüme dayanılarak **üç kez** (KATALOG, URUN,
> OPS) "bağımsız tanık" hükmü verildi.

Mekanizmanın üç katmanından ikisi (gözcü, teslimat) ölçülebilir. Bu bölüm, **ölçülebilir olanın
nasıl ölçüldüğünü** yönetir — çünkü 2026-09-06'da ölçüldü ki kapı, denetlediği ajanın *beyanına*
güveniyordu ve **cevabı ona kendi eliyle veriyordu**.

### 31.1 ⭐Kanıt = bağımsız tanık + eşleşme + tazelik (üçü birden)

**Ölçülmüş vaka:** bir şerit jetonu gözcü bildiriminden değil başka bir yerden görüp geri yazdı
ve **geçerli bir damga üretti**. Kusur ajanda değil TASARIMDAYDI: `prob` jetonu **kendi
stdout'una basıyordu**, `dogrula` ise yalnız **string eşitliğine** bakıyordu (ölçüldü: `probTs`
alanı `dogrula` gövdesinde **hiç okunmuyordu**, `prob` bir `--to` hedefi **almıyordu**).

> **Hüküm:** teslimat kanıtı ancak şu **üçü birlikte** sağlanırsa YEŞİL sayılır:
> 1. jetonu **BAŞKA** bir oturum attı (`prob --to <hedef>`; `atanSid !== kendi sid`),
> 2. geri yazılan jeton **eşleşiyor** (`dogrula --gordum <jeton>`),
> 3. geri yazım **TAZE** (≤ **180 sn**; gözcü aralığı 60 sn, üç tur pay).

⛔**Jeton hedefin ekranına BASILMAZ.** `prob --to` çıktısı jetonu **atanın** ekranına yazar;
hedef onu yalnızca **gözcü bildiriminde** görebilir. Bu, kanıtın tek gerçek dayanağıdır —
jetonu hedefe kolaylık olsun diye basmak, bağımsızlığı **koda dokunmadan** buharlaştırır.
⛔`--to` **kendine** verilemez: tanık, tanıklık ettiği kişi olamaz.

⚠**BAYAT jeton kanıt değildir.** Eski bir jeton, kanalın *bugün* çalıştığını söylemez.
Zaman okunamıyorsa (`atildiTs` bozuk/yok) ya da damga **gelecekteyse** sonuç KIRMIZI —
ölçememek geçmek değildir (§5).

### 31.2 ⚠Eski yol ÖLDÜRÜLMEDİ: `ZAYIF` sınıfı — ve niçin

Mevcut `--jeton` yolu (kendi probunun jetonu) **kırmızıya çevrilmedi**; `⚠ZAYIF — bağımsız
tanık yok` sınıfına alındı: yeşil değil, ama filoyu da kilitlemiyor.

**Niçin:** bir ölçütü yükseltirken bütün filoyu aynı anda kırmızıya düşürmek, tam olarak
2026-09-05 sabahı yaşanan ve #997 ile onarılan arızadır (K8). Kimsenin o an ödeyemeyeceği bir
borç için kapatılan kapı, kapatılmaz — **devre dışı bıraktırılır**. Ölçüt yükselir, geçiş
görünür kalır: rapor `ZAYIF`in **sebebini** yazar (*"jeton senin ekranına da basar"*).

### 31.3 Gözcü YALNIZ `Monitor` aracıyla kurulur

**Ölçülmüş vaka (Katalog, 2026-09-05/06):** gözcü `Bash run_in_background` ile kuruldu; süreç
bitmediği için **hiç bildirim üretmedi**. İmleç dosyası tazeydi, `dogrula` gözcüyü YEŞİL
görüyordu — **ama kanal ölüydü ve beş not kaçtı.**

> **Hüküm:** gözcü `Monitor(persistent: true)` ile kurulur. `Bash run_in_background` gözcü
> kurmaz: o araç **süreç bitince** tek bildirim üretir, gözcü ise hiç bitmez.

⭐Ayrım adıyla: **imleç tazeliği "okudum"u ölçer, "bana ulaştı"yı ölçmez.** İkisi ayrı eksendir
ve tek bir yeşil ikisini birden kanıtlamaz — §31.1 tam bu yüzden bağımsız tanık ister.

### 31.4 Açılış rutini: uyandırma `SendMessage` ile, **cron YOK**

**Recep kararı (2026-09-06, tekrarlandı):** cron irtibatı koparıyor, **kurulmayacak**.
Sonucu adıyla yazılır: `dogrula` cron kalemini kanıtlayamadığı için **fail-closed KIRMIZI**
verir. Bu **bilinen ve kabul edilmiş** bir kırmızıdır — şerit bunu her açılışta panoya yazar ki
sonradan *"kırmızıydı, kimse görmedi"* olmasın (§21: kabul edilen boşluk sessiz olamaz).

Cron olmayınca uyandırma insana ya da lidere kalır: **Recep oturumu açar, OPS `ListAgents` +
`SendMessage` ile uyandırır**; pano notu, o notu okuyan bir tur olmadan görülmez.
Uyandırmadan sonra sıra: claim → gözcü (Monitor) → **bağımsız teslimat sınavı** (§31.1).

Kapı: `fleet-mechanism-integrity.test.ts` — altı kol; çekirdek saf olduğu için fikstürle
beslenir ve saat dışarıdan verilir. Sabotaj iki turda ölçüldü: bağımsızlık kontrolü
kaldırılınca **yalnız** ona bağlı iki kol düştü; tazelik eşiği kaldırılınca **yalnız** bayat
kolu düştü.

## 32. CANLI DURUM OKUYAN KAPI **PİNLENİR**, FİKSTÜRE ÇEVRİLMEZ — fikstür kapıyı canlıya kör eder

**Vaka (2026-09-06, ALTYAPI).** Elde "paralel koşumda yarışan **4 kararsız kapı**" listesi vardı
ve tercih edilen çözüm **fikstür yolu**ydu. Ölçüm önce **listeyi** çürüttü, sonra **çözümü**.

### 32.1 — Önce premis: "4 kapı" 2 dosyaydı

| listedeki ad | ölçüm | sonuç |
|---|---|---|
| `taban-tazele.test.ts` | paylaşılan ağacı **3** noktada diskten okur (`:147`, `:341`, `:384`) | ⚠gerçek |
| `uretilmis-artefakt-ilan-kapsami.test.ts` | paylaşılan repoyu **8** noktada okur (`:59, :96, :104, :112, :118, :174, :250, :256`) | ⚠gerçek |
| **INV-DOC-7** | ayrı dosya DEĞİL — aynı dosyanın içinde `describe` (`uretilmis-artefakt-ilan-kapsami.test.ts:126`) | ⛔aynı dosya |
| `bash-write-audit-merge-muafiyeti.test.ts` | paylaşılan git durumunu **hiç** okumaz: üç ayrı `fs.mkdtempSync` ile izole depo (`:63-66`); paylaşılana tek teması kanca **dosyasının** yolu (`:34`) | ⛔**yarışamaz** |

⭐**Ders:** kararsızlık listesi *gözlemlenen kırmızı adlarından* derlenmişti; **adın yarışabilir
olduğu ölçülmemişti**. İzole bir kapıyı "kararsız" sayıp fikstüre çevirmek, var olmayan bir
hastalığa ilaç yazmaktır — ve o kapı zaten fikstürdü (dönüşüm maliyeti 0, çünkü iş bitmişti).
Bu, *"ölçüt keskin ama evren yanlış"* ailesinin bir üyesidir: düşen kolların adı doğru
gözlemdi, **o adların neden düştüğü** ölçülmemiş varsayımdı.

⚠**KAPATILMAMIŞ UÇ — adıyla kayda geçer.** `bash-write-audit-merge-muafiyeti.test.ts`'in bir
koşumda düştüğü **gözlemi duruyor**; ama yukarıdaki ölçüm o dosyanın paylaşılan git durumuyla
yarışamayacağını gösteriyor. Demek ki düşme **başka bir mekanizmadan** geliyor (aday: geçici
dizin çakışması, kaynak tükenmesi, alt süreç zaman aşımı) — **ölçülmedi, ad konmadı, kapanmış
sayılmaz.** Pin hükmü bu üçüncü adı **çözmez**; onu çözdüğünü söylemek sahte kapanış olurdu.

### 32.2 — Sonra çözüm: üç yol, ikisi yanlış

| yol | yarışı bitirir mi | kapı canlıyı görmeye devam eder mi | maliyet |
|---|---|---|---|
| **fikstür** (damgalı paket) | ✅evet | ⛔**HAYIR — körleşir** | ~100+ satır + tazeleme betiği + **kalıcı sahip** |
| **sıralama** (seri koşum) | ⚠yalnız **seyreltir** | ✅evet | ~0 |
| ⭐**pin** (tek SHA'ya sabitle) | ✅evet | ✅**evet** | **~10-15 satır** |

**Niçin fikstür körleştirir — kapıların KENDİ İDDİASIYLA:**
- `taban-tazele.test.ts:144` kolun adı: *"**GOMULU LISTE SABOTAJINI DUSURUR** — depodaki GERCEK
  manifestin icerigiyle eslesmeli"*; `:145-146` yorumu: *"Beklenen kume **DOSYADAN okunur,
  yazilmaz**."* Bu kolu fikstüre çevirmek, kolun yakalamak için var olduğu **dondurulmuş
  kopyayı testin içine geri koymaktır**.
- `taban-tazele.test.ts:340` kolun adı: *"ilan dosyasindaki GERCEK istisnalar okunur
  (**gomulu liste DEGIL**)"* — ad, fikstürü doğrudan reddediyor.
- `uretilmis-artefakt-ilan-kapsami.test.ts:149` assertion metni: *"URETILMIS ama NE ILAN EDILMIS
  NE ISTISNADA olan dosya(lar) var"* — bu kapının işi **bu haftanın gerçek `docs/` ağacında**
  ilansız üretilmiş dosya aramaktır. Damgalı pakete bakarsa, damgadan **sonra** eklenen kaçağı
  bir daha asla göremez.

**Niçin sıralama yetmez:** durumu değiştiren şey vitest'in kendi paralelliği değil, **aynı ağaca
dokunan başka süreçler** (akran oturum, `post-commit` companion üreteci, elle düzenleme). Vitest'i
seri koşturmak akranın commit'ini durdurmaz — pencere daralır, **kapanmaz**.

### 32.3 — KURAL

> **Canlı depo durumunu okuyan kapı, okumasını TEK BİR ANA sabitler (`git rev-parse HEAD` →
> SHA) ve tüm okumalarını o SHA'dan yapar; sonuçları modül düzeyinde memoize eder.**
> Kapı **canlı kalır** (yeni ihlali görür), ama **iç tutarsızlığı** biter.

Pinlenmemiş kapının somut kusuru: `uretilmis-artefakt-ilan-kapsami.test.ts:112` **listeyi**
(`ls-tree HEAD docs/`) alır, `:118` her dosyanın **içeriğini** (`git show HEAD:<yol>`) ayrı
süreçlerle okur — bu ikisi **atomik değildir** ve `HEAD` arada ilerleyebilir. Aynı şekilde
boş-koşum kolu (`:128`) ile asıl assertion (`:145`) `HEAD`'i **ayrı ayrı** çözer: iki kol farklı
commit'i ölçebilir.

⚠**PİNLENEMEYEN İSTİSNA — INDEX.** `:250`'deki `git ls-files` bilerek HEAD'i değil **index**'i
okur (`:248` gerekçesi: commit'ten önce ölçülebilsin). Index pinlenemez; paylaşılan, değişken bir
kaynaktır. Bu kol için ölçüt **iki kez oku, eşitse kabul et**; eşit değilse yarış **adıyla**
raporlanır — sessiz bir hüküm verilmez. ⭐Bunun gerçek olduğu aynı gün ölçüldü: paylaşılan ana
dizinde `ff-merge` sonrası index **2 girdi bayat** kaldı (3791 ≠ 3793) ve `git status` az önce
inen dosyaları **silinmiş** gösterdi.

### 32.4 — Fikstür ne zaman DOĞRU (§25 ile sınır)

Fikstür **saf çekirdeği** ve **biçim varyantlarını** beslemek için doğrudur (§25) — girdi
kümesi kapalı ve anlamı zamanla değişmiyorsa. **Denetim kapısı** için yanlıştır: denetimin
evreni **açık** ve **büyüyen**dir (yarın eklenecek dosya), fikstür o büyümeyi göremez.

⭐**Kardeş canlı vaka (aynı gün, URUN şeridi):** `INV-AILE-SAYI-1`, canlı DB yerine damgalı bir
pakete bakıyor (`src/__tests__/fixtures/aile-metni-sayisal-2026-09-06.json`, damga
`2026-09-06T05:25:54Z`). Metinler DB'ye yazıldığında kapı **düzelmeyi göremeyecek, yeşil kalacak
ve ödenmiş borcu borç sanacak.** Fikstürün bedeli teorik değil: seçilirse yanına **tazeleme
sahibi + tazeleme tetiği** yazılır, yoksa kapı sessizce bayatlar.

## 33. BEKLEYEN JETON BİR **DURUM** DEĞİL, **KUYRUK**TUR — ölü jeton canlı kapıyı kilitler

**Vaka: 2026-09-06/07, ÜÇ CANLI TANIK, üç ayrı şerit.** Teslimat kanıtı (§31) tek bir alanda
tutuluyordu: `bekleyenJeton` + `atanSid` + `atildiTs`. Doğrulama akışı bu alan **doluysa**
öz-prob yoluna **hiç ulaşmadan** dönüyordu. Sonuç: içi ölü bir jetonla dolu bir alan, kanalın
bugün çalıştığını ölçmenin **tek yolunu** kapatıyordu.

| tanık | vaka | ölçüm |
|---|---|---|
| URUN-KATALOG | tüketilmiş jeton | 15:1xZ — bekleyen jeton saatler önce doğrulanmıştı; taze öz-prob "uyuşmuyor (beklenen …)" ile düştü |
| URUN | **12 saatlik** jeton | 06:43Z — gece oturumu kapandı, bildirim hiç ulaşmadı; jeton düşmedi, yuvayı tuttu (sabotaj DEĞİL, canlı) |
| ALTYAPI | ikisi de | 18:42Z ve 06:41Z — kendi öz-probumu doğrulayamadım |

### 33.1 — Tek kök, üç belirti

Üçü ayrı kalem sanıldı; **tek kök**: alan, atan başına bir **kuyruk kaydı** olmalıydı.

1. **Çarpışma** — iki farklı atan aynı hedefe atınca ilkinin kanıt atışı **sessizce silinir**.
2. **Tüketilmeme** — doğrulanan kayıt alanda kalır, sonraki ölçümü keser.
3. **Süresizlik** — eşiği aşan kayıt da alanda kalır, sonraki ölçümü keser.

(2) ve (3) aynı cümleyle kapanır: **kanıt bir kez sayılır ve yaşlanınca düşer.**

### 33.2 — HÜKÜM

- Bekleyen jetonlar `bekleyenler: { <atanSid>: { jeton, atildiTs, tuketildi } }` sözlüğünde yaşar.
  Her atanın kaydı **ayrı**dır; aynı atanın yeni atışı yalnız **kendi** kaydını yeniler.
- Doğrulanan kayıt **TÜKETİLDİ** işaretlenir. Aynı kanıt iki kez sayılmaz.
- Eşiği (§31, 180 sn) aşan kayıt **kuyruktan düşer** ve hiçbir yolu kesmez.
- Yalnız **CANLI** (taze + tüketilmemiş + bağımsız) kayıt YEŞİL üretir.
- Sebep mesajı **doğru fiili** söyler: tüketilmiş · süresi geçmiş · eşleşmedi. "Uyuşmuyor"
  demek ajana **yanlış teşhis** verir; 09-06'da üç şerit bu mesaj yüzünden aracı kusurlu sandı.
- ⛔**Beklenen jeton EKRANA BASILMAZ.** Eski mesaj sınavın **cevabını** yazıyordu: bildirimi hiç
  görmemiş bir ajan o satırdan okuyup **geçerli damga üretebilirdi** — kanıtın bütün dayanağı
  "bunu ancak bildirimde görebilirsin" varsayımıdır. Yerine **canlı kayıt sayısı + atan sid8**
  söylenir: ajan neyi beklediğini bilir, cevabı öğrenmez.
- ⚠**Geriye uyum kırılmaz** (K8): eski tek-yuva alanları hem **yazılmaya** hem **okunmaya**
  devam eder. Diskteki damgalar filo koşarken yazıldı; onları geçersiz saymak bütün filoyu aynı
  anda kırmızıya düşürürdü.

### 33.3 — Ezme kontrolü **araçta** olur, ajanın elinde olmaz

09-06'da "üstüne yazarsam kanıt siler miyim" sorusunu **üç şerit elle** yaptı: durum dosyasını
açıp doğrulama damgasının atıştan sonra mı geldiğine baktılar. **Biri yanlış yuvanın ölçümünü
taşıdı** ve doğrulanmamış bir jetonu ezdi; o kanıt atışı boşa gitti.

**HÜKÜM:** `prob --to` hedefin kuyruğunu **kendisi** okur. Başkasının **canlı ve
doğrulanmamış** kaydı varsa **DURUR** (çıkış 2). `--yine-de` ile geçilir — kasıtlı ezme mümkün
kalır ama **sessiz olmaz**. Kendi kaydını tazelemek serbesttir: kendi jetonun kimsenin kanıtını
silmez.

### 33.4 — ⛔CRON KATMANI KAPALI (Recep kararı 2026-09-06, yeniden görüşülecek)

Karar sözlüydü ve **araca yazılmamıştı**. Sonuç: `plan` çıktısı 09-06/07 boyunca cron kurmayı
önermeye devam etti; **dört oturum** aynı satırı okuyup "kurmadım, çünkü Recep" diye **ayrı ayrı**
açıklamak zorunda kaldı. Üstelik `dogrula`, kurulmayan katmanı **KIRMIZI** sayıyordu: kararı
uygulayan her oturum ceza alıyor, gerçek kırmızılar (gözcü, teslimat) gölgeleniyordu.

**HÜKÜM:** `plan` cron'u **KURMAYI ÖNERMEZ**, "KAPALI (Recep kararı 2026-09-06, yeniden
görüşülecek)" der. `dogrula` bu kalemi **kırmızı yazmaz**; ölçülmediğini söyler ve ölçülmesinin
beklenmediğini ekler. Şerit ofset tablosu **silinmez** — karar yeniden görüşülecek, geri açılırsa
zamanlama hazır beklesin.

⭐**GENEL DERS:** *Aracın çıktısı karar değildir — ama karar aracın çıktısına yazılmazsa, araç
kararın aksini önermeye devam eder ve her okuyanda tartışmayı yeniden doğurur.* Sözlü karar,
onu uygulayacak yüzeye yazılana kadar **yarım** karardır.

### 33.5 — Kapı

`INV-MECH-JETON-KUYRUK` (`src/__tests__/conformance/fleet-mechanism-integrity.test.ts`), altı kol:
tüketilmiş kayıt öz-probu kesmez · süresi geçmiş kayıt öz-probu kesmez · iki farklı atan yan yana
yaşar · hangi atanın kaydı sayıldığı döner · tüketilmiş jeton ikinci kez sayılmaz · beklenen jeton
sızmaz · eski tek yuva okunmaya devam eder. Ayrıca cron etiketi kolu (plan çıktısı cron kurmayı
önermemeli).

**Sabotaj kanıtı (ölçüldü):** eski tek-yuva davranışı geri konduğunda kolların **4'ü kırmızı**
verdi (23 testten 4 düştü); geri alındığında 23/23 yeşil. Ezme kontrolü ayrıca **izole pano
dizininde** uçtan uca ölçüldü: başkasının canlı kaydında **DURDU (çıkış 2)**; kendi kaydını
tazelemede, tüketilmiş kayıtta ve `--yine-de` ile **yol verdi** — yani ölçüt ayırt ediyor.

## 34. TESLİMAT KATMANINDA **YEŞİL YOKTUR** — kanıt sınıfı `ZAYIF-PAYLASILAN` (REC-287)

§31 doğru koşulları koydu (bağımsız atan + eşleşme + tazelik) ve o koşullar **yürürlükte**.
Yanlış olan, onları sağlayan kanıta **YEŞİL** demekti. Bu bölüm o adı geri alır ve **niçin geri
alınamayacak bir tavan olduğunu** yazar.

### 34.1 Ölçüm (2026-09-08, üç bağımsız gözlem üst üste)

1. **Araç kendi hikâyesiyle çelişiyordu.** `prob --to` yardım metni *"Jeton ATANIN ekranina
   basilir"* diyordu; kod bağımsız kipte jetonu stdout'a **basmıyordu**. İkisinden biri yanlıştı
   sanıldı; ölçüm ikisinin de yanlış olduğunu gösterdi — çünkü asıl sorun **stdout değildi**.
2. **Jeton atanın bildirimine düşüyor.** `gozcu.cjs`, `type:'note'` olan **her** olayı basar;
   **`to` süzgeci yoktur**. Prob olayının sid'i hedeften türetilmiş **sentetik** bir uuid olduğu
   için atanın kendi gözcüsü onu elemez. Saha kanıtı: ALTYAPI'nın URUN'a attığı prob **ALTYAPI'nın
   kendi bildirimine** düştü; OPS gözcüsü de kendisine ait **olmayan** iki probu (3a79 ve 4a8e
   hedefli) gördü. Yani ekrandan gizlemek bir **hız tümseği**, bariyer değil.
3. **Ve pano düz bir dosya dizinidir.** Jetonu görmek için hiçbir bildirime gerek yok: `cat`
   yeter. Bu üçüncüsü ötekileri yutar.

**Sonuç:** kapı fail-open değildi — **sahte-bağımsız**dı. Ve bu, kapının işe yaramadığı anlamına
gelmez: koşullar gerçek kusurları (öz-prob, kimlik taklidi, bayat/tüketilmiş jeton) hâlâ eliyor.
Yanlış olan tek şey, geçen kanıtın **ADI**ydı.

### 34.2 Niçin "hedefin kendi koşumunda üretilen ikinci sır" ONARMAZ

Kayıtta üçüncü seçenek olarak duruyordu: jeton, gözcü bildiriminde değil **hedefin kendi
`dogrula` koşumunda üretilen** ikinci bir sırla eşleşsin; atan onu bilemez.

**Uygulanmadı, ve gerekçesi şudur:** sınanan kanalın **kendisi panodur**, dolayısıyla test
malzemesi **panodan geçmek zorundadır**. Panodan geçen her şey **dosya erişimiyle okunabilir**.
İkinci sır, sırrın **yazarını** değiştirir; **okunabilirliğini** değiştirmez. Hangi taraf üretirse
üretsin, geri yazılan bir jeton şu ikisini **ayırt edemez**:

* bildirim **konuşmaya ulaştı** (ölçmek istediğimiz şey),
* ajan **dosyayı okudu** (bildirim hiç ulaşmasa da mümkün).

Ayırt etmeyen ölçüt kanıt değildir. Bu yüzden seçenek 3 **reddedildi** ve gerekçesi hem cetvele
hem `mechanism-setup.cjs` gövdesine yazıldı — yoksa altı ay sonra *"bir nonce ekleyelim"* diye
yeniden açılır ve aynı yanılsama **daha karmaşık bir kılıkla** geri gelir.

### 34.3 HÜKÜM — üç sınıf, ve en üstteki de yeşil değil

| sınıf | ne zaman | sonuca etkisi |
|---|---|---|
| **`ZAYIF-PAYLASILAN`** | akranın attığı **taze** jeton geri yazıldı — bu katmanın **TAVANI** | **kırmızı SAYMAZ**, damga yazılır |
| **`ZAYIF-OZ`** | kendi probunun jetonu — tavanın **altında**, üstü erişilebilir | **KIRMIZI sayar** |
| **`KIRMIZI`** | ölçülemedi · eşleşmedi · bayat · kimlik taklidi · tüketilmiş | KIRMIZI |

**`YESIL` sınıfı bu katmanda YOKTUR.** `teslimatKaniti` onu **döndürmez**; `dogrula` ekranına
**yazmaz**. Tek meşru yeşil **TARAMA** katmanındadır (gözcü imleç ofseti): onu gözcü **süreci**
yazar, beyanla üretilemez.

**Tavan niçin kırmızı da sayılmıyor:** kanıtlanması **mümkün olmayan** bir katmanı kırmızı saymak
fail-closed değil **gürültü**dür — her oturum kalıcı ceza alır ve gerçek kırmızılar gölgelenir.
Aynı hüküm CRON katmanı için **Recep kararıyla** (2026-09-06) zaten verildi; tek fark, orada ölçüm
**yasak**, burada **imkânsız**.

### 34.4 Sınıf DAMGAYA yazılır — yoksa yeşil yer değiştirir

Kanıt sınıfı `.mekanizma-durum.<sid8>.json` içine **`teslimKanitSinifi`** alanı olarak yazılır ve
yaşı okuyan her yüzey **sınıfı da** okur (`board.cjs teslimKanitSinifi`). Sebep ölçülmüş:
`session-board` açılış satırı *"TESLIMAT 45dk once **KANITLI**"* yazıyordu. Sahte-yeşili yalnız
`mechanism-setup`tan kaldırmak, onu **taşımak** olurdu — ve açılış satırı her oturumun bu katman
hakkındaki kanaatini tek başına kuran satırdır. `yoklama`nın `TESLIM` sütunu da sınırını
**koşulsuz** basar: yalnız teslimatsız şerit varken basmak, tam da yanlış kanaatin serbest kaldığı
günü (hepsi taze) açıkta bırakırdı.

### 34.5 GENEL DERS — adlandırma bir süsleme değil, işin kendisi

Bu vakada **ölçüm doğruydu**: jeton gerçekten eşleşiyordu, gerçekten tazeydi, gerçekten başka bir
oturum atmıştı. Yanlış olan **tek şey adıydı** — ve üç şerit o ada güvenerek karar verdi.
`board.cjs`'te zaten yazılı olan ilke (§23) burada bedelini ikinci kez tahsil etti:

> **Bir ölçümün adı, ölçtüğü şeyin sınırını taşımak zorundadır — paneli okuyan, ölçümün kodunu
> okumaz.**

İkinci ders bunun tersi yönde: **kanıt hijyeni araca yazılamıyorsa, araç bunu SÖYLEMEK
zorundadır.** `prob --to` artık *"senden istenen, aracın sağlayamadığı şey: jetonu hedefe
iletme"* der. Disipline dayanan bir garanti, **disipline dayandığını söylediği sürece** meşrudur;
söylemediği anda sahte kanıt olur.

### 34.6 Kapı

`INV-MECH-BAGIMSIZLIK-1` (`src/__tests__/conformance/fleet-mechanism-integrity.test.ts`):
çekirdek **hiçbir** fikstürde `YESIL` dönmez (evren kolu) · tavan sınıfı sınırını sebebinde yazar ·
**CLI gerçekten koşulur** (fikstür pano): akran jetonunda ekranda `TESLIMAT : YESIL` **yok**, sınıf
adı **var**, çıkış **0**; öz-probda çıkış **1** (ayırt edici çift) · sınıf damgaya yazılır ·
yardım metninden *"atanin ekranina basilir"* **kalktı** · `gozcu.cjs` basım bloğunda `to` süzgeci
**yok** (gerekçenin dayanağı; süzgeç eklenirse kol kırmızı verip gerekçenin yeniden ölçülmesini
ister) · açılış satırı *"KANITLI"* demez ve sınıfı **damgadan** okur · yoklama sınırı koşulsuz
basar · cetvel bu hükmü taşır.

---

## 35. PANO CANLILIĞININ GERÇEK KAYNAĞI `claude agents --json` — hayalet ve kayıp pencere (REC-524)

**Ölçülmüş sorun (F8, 2026-09-30):** pano canlılığı **claim atışından** türetiliyordu (§0 madde 3). Atış,
oturumun *yaşadığını* değil en son ne zaman atış *yazdığını* söyler. İki kör nokta: pencere kapandı ama
4 saatlik kira dolmadı → şerit "canlı" görünür (**hayalet**); pencere açık ama hiç claim almadı → pano onu hiç
göstermez (**kayıp pencere**).

**Kaynak:** `claude agents --json` aktif oturumları verir (`pid`, `cwd`, `kind`, `startedAt`, `sessionId`, `name`,
`status` busy/idle); daemon gerekmez; ölçüldü 2026-09-30, ~0,65 sn. Birleştirme anahtarı `sessionId` = pano `sid`.
Mantık `scripts/board/canlilik.cjs`, kablo `board.cjs` `summary`.
⚠`--all` KULLANILMAZ: `claude agents --help` ona "with --json: also include completed background sessions" der
(bitmiş oturumlar canlılık kaynağı değildir); ayrıca `status: completed` kayıtlar ayrıştırmada atılır.

| Durum | Koşul | Pano gösterimi |
|---|---|---|
| canlı | claim var + listede var | `●canlı/meşgul` ya da `●canlı/boşta`, ad `claude agents`'tan |
| hayalet | claim var + listede yok | `○KAPALI(hayalet …)`; başlıkta sayılır; ad/şerit **çakışması** saymaz |
| yeni süreç | claim'siz, `startedAt` < 5 dk | `◦YENİ SÜREÇ (henüz claim almadı, Ndk önce açıldı)` |
| şeritsiz açık pencere | claim'siz, ≥ 5 dk (ya da `startedAt` yok) | rolsüz/adsız pencerede `⚠ŞERİTSİZ AÇIK PENCERE`; rolü çözülen müdür penceresinde `◦ŞERİTSİZ MÜDÜR PENCERESİ(ROL)` bilgi satırı (ARC-113); risk anı `claimsiz-commit-uyarisi.cjs` |
| alt süreç | claim'siz + (`kind` interaktif değil · ad `vh-…` · `cwd` son parçası `vh-…` worktree) | `◦ALT SÜREÇ N (ana pencere sayılmaz)`; **claim'i olan pencere asla alt süreç sayılmaz**; alt süreç "yeni" de sayılmaz |
| ölçülemedi | `claude` yok · 8 sn'de dönmedi · JSON bozuk · çıkış kodu ≠ 0 | eski çıktı **aynen** + TEK satır `canlılık ölçülemedi (sebep)`; durum etiketi **basılmaz** |

**Kurallar:** (1) fail-open ama **sessiz değil** — "ölçemedim" ne "hepsi canlı" ne "hepsi kapalı" diye okunur;
(2) `spawnSync` `timeout: 8000` + `windowsHide: true`; (3) 30 sn önbellek (`<pano dizini>/canlilik-onbellek.json`):
**yalnız başarılı ölçüm ve zaman aşımı** önbelleklenir (ENOENT/bozuk JSON/çıkış kodu değil: hızlı hata 30 sn yalan
sürmesin); önbellekten gelen satır `önbellek ≤30sn` etiketi taşır; önbellekte **çağıranın kendi oturumu yoksa**
önbellek yok sayılır (30 sn içinde açılan pencere kendi claim'ini "hayalet" görmesin); (4) **izole pano**
(`VENTHUB_BOARD_DIR` verilmiş — test/deneme) gerçek `claude`ı çağırmaz, çünkü sahte sid'ler gerçek listeyle
birleşince hepsi "hayalet" görünürdü; `VENTHUB_CANLILIK_KAPALI=0` açar, `=1` kapatır, `VENTHUB_CANLILIK_HAM=<dosya>`
(test) her zaman açar; (5) kullanıcı ayar dizinindeki `sessions/<pid>.json` ad kaynağı **yedek** olarak durur, `claude agents` adı
üstüne yazar; (6) `board-brief` (her tur) **değişmedi** — tur başına süreç açmaz; canlılık `who` ve SessionStart
pano bloğunda.

**Kapı:** `INV-PANO-CANLILIK-1..17` (`src/__tests__/conformance/pano-canlilik-claude-agents.test.ts`): hayalet ·
şeritsiz pencere · alt süreç (+ claim'li pencere alt süreç değil) · meşgul/boşta · zaman aşımı (+ `--all` yok) ·
bozuk JSON (tek satır, eski çıktı korunur) · boş dizi · `claude` yok (ENOENT, PATH boşken **gerçek** süreç yolu) ·
önbellek · izole pano kural matrisi (hermetik) · hayalet çakışma saymaz · claim'siz + açık pencereler · önbellekte
çağıran yoksa yeniden ölç · `completed` sayılmaz · hızlı hata önbelleklenmez + etiket + tmp çöp bırakmaz ·
çıkış kodu · yeni süreç (< 5 dk). Her kolun sabotajı ölçülmüştür (REC-524 PR gövdesi).

---

## 36. ÖLÇÜM İÇİN AÇILAN `claude -p` ALT SÜRECİ — kabuk mirası giriş etiketi (OPS emri 2026-09-30; sekme etkisi ÖLÇÜLMEDİ)

**Kural:** ölçüm ya da deneme için açılan **her** `claude -p` alt süreci `CLAUDE_CODE_ENTRYPOINT=sdk-cli` ile,
`--no-session-persistence` bayrağıyla ve **oturum klasörünün değil scratchpad klasörünün** içinden koşar.

**Niçin (OPS emri; gerekçenin ölçülen kısmı dar):** alt süreç kabuktan `CLAUDE_CODE_ENTRYPOINT=claude-vscode` değerini miras alırsa oturum kaydına **eklenti etiketiyle**
yazılır; ARAÇ ölçümü: kabuk mirasıyla açılan terminal denemeleri `claude-vscode` taşıdı, temiz ortamla (`CLAUDE*` değişkenleri silinip `Start-Process`) `entrypoint=cli` döndü
(ARAÇ ekip deneyi 2, 2026-09-30). OPS emrinin dayanağı "YETENEK vakası: dört sekmenin dördünde `entrypoint=claude-vscode`" idi; **bu kayıt kanıt dosyalarında bulunamadı**
ve editörün oturum yöneticisi terminal oturumlarını da listeliyor (ARAÇ notu, OPS ölçtü): yani etiketin sekmeyi tek başına doğurduğu **kanıtlanmış değildir.**

**Ölçüm (ARAÇ, 2026-10-01; temiz ortam, scratchpad cwd, `--no-session-persistence`):** her iki kolda da koşarken kullanıcı
ayar dizinindeki `sessions/` altına **1 kayıt yazılır, bitince silinir** (`kind=interactive`). Fark yalnız `entrypoint` alanı:
`sdk-cli` kolunda `sdk-cli`, kontrol kolunda `claude-vscode`. Yani "`claude -p` oturum kaydı hiç yazmaz" **yanlıştır**.
⚠**ÖLÇÜLMEDİ:** editörün oturum listesinde/sekmesinde görünüp görünmediği (kayıt birkaç sn yaşar, ölçen tarafta editör yok);
bu Recep gözüyle ölçülecek. Kural bu yüzden "OPS emri + kayıtta `entrypoint=sdk-cli` yazılır" olarak uygulanır,
"sekmeyi kapatır" diye anılmaz.

---

## 37. İŞ BAŞI "ÖNCEKİ ÇALIŞMA" TARAMASI — tek komut, sonuç ilk satırda (ARC-30 / OPS-30)

**Komut:** `node scripts/arac/onceki-calisma.cjs "<emir metni>" [--haric ARC-30] [--derin] [--json] [--kanca]`. Yeni arama motoru değildir; beş mevcut aramayı paralel koşar: dosya adı (`git ls-files`) · git konu satırı (`git log --all`) · Kanban başlık/etiket (`kanban_disa_aktar.py`) · sage (yalnız ipucu) · Linear (`LINEAR_API_KEY` varsa, ipucu).
**İlk satır** üç sonuçtan biri ve karışmaz: `ÖNCEKİ ÇALIŞMA: BULUNDU n — …` · `YOK (k/5 yer arandı, ifade: …)` (yalnız dosya+git+Kanban tamam ölçüldüyse) · `ÖLÇÜLEMEDİ (kaynak: sebep)`. Kimlik `REC-300 = rec300 = rec 300`. Bütçe CLI 6 sn, `--kanca` 2,5 sn.
**Sayaç:** `~/.claude/ara-onceki-calisma.jsonl` (depo DIŞI, yalnız-ekleme; depo içi yola yazmayı betik reddeder); `--sayac` oturumda bulunan yollarla yazılan dosya adlarının kesişimini `tekrar-uretim` satırı yazar.
**Kapı:** `INV-ONCEKI-CALISMA-1..13`. **Ölçülmedi:** istem kancasına bağlama (UserPromptSubmit + SendMessage tetiklenmesi) ve Kanban description/notes araması.

---

## 38. BİRLEŞME SONRASI ÜRETİM DAĞITIMI KAPISI — CI yeşili ile dağıtımın çıkması ayrı kanıttır (ALT-82)

**Cetvel durumu:** bu işten önce birleşme sonrası dağıtımı ölçen cetvel ve kapı yoktu; yazımı ALT-82'nin kapsamıydı. Bu bölüm o cetveldir.

**Niçin (ölçüldü, 12-14 Ekim):** `ci.yml` yeşil iken iki birleşme (`5d82ca6dc`, `17212fba1`) Vercel'de "Deployment has failed" ile düştü ve hiçbir kapı kırmızı vermedi. Üretime çıkıp çıkmadığına birleşmeden sonra bakan bir ölçüm yoktu. Bu, CI yeşili ile Vercel build kapısının ayrı kanıt olduğu dersinin (2026-06-18) birleşme sonrası karşılığıdır.

**Kapı:** `.github/workflows/dagitim-hazir.yml` → `scripts/ci/dagitim-hazir-kapisi.cjs`. Master'a her push'ta (ve elle) koşar; o commit'in GitHub commit durumunu (`commits/<sha>/status`, bağlam `Vercel`) 20 sn aralıkla en çok ~12 dk yoklar. `pnpm install`, sır, Vercel API'si ve self-hosted runner YOKTUR; üretim dağıtımı TETİKLENMEZ.

**Sınıflar ve çıkış:**

| Sınıf | Ölçüt | Seviye · çıkış |
|---|---|---|
| READY | `success` + açıklamada "completed" | notice · 0 |
| ATLANDI | `success` + "Ignored Build Step" (site kodu içermeyen birleşme; üretime çıkmadı) | notice · 0 — KIRMIZI DEĞİL |
| İPTAL, yerine geçildi | `failure` + "Canceled…" ve master ucu bu commit DEĞİL | notice · 0 |
| İPTAL, yerine geçen yok | `failure` + "Canceled…" ve master ucu BU commit | error · **1** (elle dağıtım gerekir) |
| HATA | `failure` ya da `error` + diğer her şey | error · **1** |
| ZAMAN_AŞIMI | ~12 dk içinde terminal durum yok (Vercel bağlamı bir kez görüldü ama hâlâ `pending`) ya da Vercel bağlamı **3 dk** içinde HİÇ görülmedi (ALT-352: barındırma 15 Kasım'dan beri DO+Coolify; 22 Aralık ölçümü: son 24 saatte 17 koşunun hepsi bağlamsız 12 dk yoklayıp koşucu tuttu) | warning · 0 |
| ÖLÇÜLEMEDİ | API 401/403/404/422, ağ ya da 5xx sürekli, girdi eksik, beklenmeyen `state`, tanınmayan `success` açıklaması | warning · 0 — "ölçülemedi" açık yazılır, sessiz yeşil YOK |

`pending` yalnız `state`e bakılarak beklenir (açıklama metnine bağımlı değildir). Kalıcı görünen HTTP kodlarında (401/403/404/422) yoklama sürdürülmez.

**Birleşmeyi BLOKLAMAZ:** iş akışı yalnız `push` (master) ve elle tetiklenir; `pull_request` tetiği yoktur, bu yüzden `scripts/hijyen/merge-ritueli.cjs` zorunlu çekirdeği türetirken onu saymaz ve branch protection'a yeni zorunlu kontrol eklenmez. Kırmızısı birleşmeyi geri çevirmez; birleşmeden SONRA ölçülmüş bir dağıtım sorununu görünür kılar.

**Kırmızının kime gittiği OPS kararıdır** (bu cetvel yönlendirme yazmaz). Kırmızıda iş akışı kırmızıdır; elle dağıtım yolu karar 342'dir: OPS'a tek satır, Recep sözü OPS penceresinde. Dağıtımı bu kapı tetiklemez.

**Dürüstçe ölçülmeyenler:**
1. Hata NEDENİ (`errorCode`, git_info_fail) commit durumundan GELMEZ; mesaj "GitHub ikincil hız sınırı olabilir" der ama bunu kanıtlamaz. Kesin neden için Vercel API'si ya da `npx vercel inspect` gerekir (bu kapı kullanmaz).
2. `pending` durumunun açıklama metni ölçülmedi; kapı ona bağlı değildir.
3. Gerçek bir master push koşusu ölçülmedi (birleşmeden sonraki ilk koşu ölçümdür); sınıflayıcı yalnız 14 Ekim'de `gh api` ile okunan açıklamalarla sınanmıştır.
4. Vercel'in commit durumu gecikmeli düşebilir; bağlam görüldüyse 12 dk, hiç görülmediyse 3 dk (ALT-352) dolarsa ZAMAN_AŞIMI uyarıdır, hata değil. 3 dk eşiği gerçek Vercel gecikme kuyruğuna karşı ölçülmedi (14 Kasım'da incelenen iki koşuda `pending` ilk denemede görüldü).

**Kapı:** `INV-DAGITIM-HAZIR-1` (`scripts/ci/__tests__/dagitim-hazir-kapisi.test.ts`): ölçülmüş fikstürlerle tablo güdümlü sınıflayıcı, sahte ağ ve saatle yoklama, enjeksiyon/token sızıntısı, iş akışı dosyası değişmezleri ve kaynağa tek tek hata sokan sabotaj kolları.
