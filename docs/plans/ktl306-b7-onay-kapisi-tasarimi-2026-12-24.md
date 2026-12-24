# KTL-306 · B7 · Genel yazıcıda onay numarasının paketten okunması: tasarım taslağı (24 Aralık 2026)

> **Kayıt:** Kanban KTL-306 (B7) · **Durum:** TASLAK (kod yok; OPS onayı, Altyapı okuması ve bağımsız denetçi hükmü bekliyor) · **Yöneten cetvel:** `docs/plans/ktl306-urun-verisi-tek-adim-guncelleme-plani-2026-12-24.md` §10b B7 · `docs/standards/catalog-ingestion-standard.md` · kapının sahibi `scripts/db/product-data/_ops-onay.mjs` (ALTYAPI/OPS-181; **bu belge o dosyayı değiştiren bir öneri içerir, sahibi okumadan uygulanmaz**).
> **Kural:** bu tasarım kapıyı GEVŞETMEZ. Gevşeten tek bir durum bulunursa Recep'e OPS götürür. **YÖNTEM:** önce tasarım → Altyapı okuması → bağımsız denetçi ("gevşeme yok") → kod (908 bittiği için başlayabilir).
> **ÖNCEKİ ÇALIŞMA:** OPS-181/ARC-181 (kapı), OPS-804 (yazılı onay yolu), OPS-911 (genel yazıcı), PR 3691 (`baslikNoKapisi`), #3710 (kapsam kolu), HRT-169 tekrar tablosu A ve E satırları (notlar klasörü), plan §10b.

## 1 · Sorun (ölçüldü)

`veri-paketi-yaz.mjs` her pakette dosya başlığındaki `OPS-ONAY-NO: <no>` satırının paketin `onay_no` değeriyle aynı olmasını ister (`baslikNoKapisi`). Sonuçları: her yeni paket PR'ı yazıcının kendisini düzenler (OPS-911'in "yeni paket yalnız yeni veri dosyasıdır" sözü tutmaz); iki paket aynı anda onaylanamaz; eski bir paketi geri almak başlığı eski numaraya çevirtir. Başlık numarası ayrıca modül düzeyindeki kontrolün (`_ops-onay.mjs` son satırlar) hangi iş için "yazılı onay" arayacağını belirler.

## 2 · Bugün kapı neyi, nerede ölçüyor (ölçüldü: `_ops-onay.mjs` ve `veri-paketi-yaz.mjs`, master)

| # | ölçüm | yer | numara nereden |
|---|---|---|---|
| M1 | yazım bayrağı yoksa serbest; bayrak varsa YOL 1: `VENTHUB_OPS_YAZIM_ONAYI` ortam değişkeni = OPS'un anahtar dosyası (sabit yol, ortamla değişmez) | `onayDurumu` / `anahtarKarari` | numara gerekmez |
| M2 | YOL 1 olmazsa YOL 2: Recep'in OPS penceresinde yazılı "<no> evet" onayı (defter + OPS transkripti, 24 saat, geri alma yok, sesli/sistem bloğu sayılmaz) | `yaziliOnayVar` | **giriş betiğinin başlığı** (`betikIsNo(process.argv[1])`), modül düzeyinde bayrak varken hemen koşar; reddederse `process.exit(1)` |
| M3 | başlıktaki numara = paketin `onay_no` değeri | `baslikNoKapisi` (`yazimOnayi` içinde) | başlık ve paket |
| M4 | `--beklenen-ozet` = diskteki paket dosyasının SHA-256'sı (CRLF→LF) | `yazimOnayi` | paket dosyası |
| M5 | işlev düzeyinde ikinci onay: `onayDurumu(..., { isNo: paket.onay_no })` | `yazimOnayi` | **paketin `onay_no` alanı** |
| M6 | YOL 2 ise `paketler/onayli-ozetler.json[onay_no]` = diskteki özet (YOL 1'de aranmaz) | `yazimOnayi` | paket + özet kaydı |
| M7 | `paketIhlalleri(paket)` ve geri almada yedeğin `paketSha256` ile `hucreler` uyumu | `yazimOnayi` | paket |

Yani bugün numara iki yerden geliyor ve kod bunları M3 ile eşitlemeye mecbur: modül düzeyi (M2) başlıktan, işlev düzeyi (M5) paketten.

## 3 · Yeni tasarım

1. **Başlıkta sayı yerine sabit işaret:** `OPS-ONAY-NO: paket`. `betikIsNo` bugün yalnız 1-4 haneli sayı döndürüyor; işaret satırı sayı olarak tanınmaz (null döner). Yazıcı başlığı BİR KEZ değişir, paketle değişmez; `baslikNoKapisi` kalkar, yerine "başlıkta tam olarak `OPS-ONAY-NO: paket` var" denetimi gelir (başka bir sayı yazılırsa dur: numara kanalı paketten başka yerden açılamasın).
2. **Tek çözücü işlev, `_ops-onay.mjs` içinde:** `paketOnayNo(argv)`: argv'de `--paket <ad>` varsa (`PAKET_AD` biçimi, yalnız `paketler/` altı) paketi okur ve şunların HEPSİ tutarsa `onay_no` döndürür, aksi hâlde `null`:
   - `onay_no` 1-4 haneli sayı dizgesi,
   - `paketler/onayli-ozetler.json[onay_no]` mevcut,
   - bu kayıt, diskteki paket dosyasının SHA-256'sına (CRLF→LF) eşit.
   **OPS şartı 1 (24 Aralık):** paket ve özet kaydı çalışma ağacından değil, **birleşmiş `origin/master`'daki hâlinden** okunur (`git show origin/master:scripts/db/product-data/paketler/<ad>.json` ve `.../onayli-ozetler.json`, `execFileSync` ile argüman dizisi, kabuk yok). Üç şey birlikte tutmalı: master'daki paketin özeti = master'daki `onayli-ozetler.json[onay_no]` = diskteki paket dosyasının özeti (yani çalışan paket, master'daki paketin aynısı). `git` çalışmazsa, `origin/master` ref'i yoksa ya da dosya master'da yoksa `null`: yazılı yol KAPALI, yalnız anahtar yolu. Böylece paketi ve özet kaydını yerelde birlikte değiştirip tutturma açığı kapanır (yerel değişiklik master'la eşleşmez). Sınır: `origin/master` yerel izleme dalıdır; `git fetch` yapılmamışsa eski master görülür (eski ama birleşmiş içerik; yeni birleşen paket görünmez ve yazılı yol kapalı kalır: güvenli yön).
   **Altyapı okuması (24 Aralık; kapıyı gevşeten durum yok, üç delik kodlamadan önce kapanır):**
   - *Ref belirsizliği:* `git show origin/master:...` yazılmaz; `origin/master` adlı yerel bir etiket, dal-izleme ref'inden önce çözülür. Tam ad kullanılır: `refs/remotes/origin/master:<yol>`.
   - *Ortam:* `execFileSync`'e `env` olarak GIT_* (GIT_DIR, GIT_WORK_TREE, GIT_CONFIG_*, GIT_ALTERNATE_OBJECT_DIRECTORIES) temizlenmiş kopya verilir; `cwd` betiğin kendi depo kökü (`import.meta.url`'den, `process.cwd()` değil), `--git-dir` açık verilir.
   - *Ref oynatma:* yürütücü `git update-ref refs/remotes/origin/master <yerel commit>` ile yerel ref'i oynatabilir; bu bugünkü açıktan (paket ve özeti birlikte düzenleme) daha zahmetlidir ama kapanmış değildir. Bu yüzden iddia dürüstçe "yerel origin/master izleme ref'i" diye yazılır ve ref'in GitHub'daki master'la aynılığı `git ls-remote origin refs/heads/master` ile doğrulanır; ağ yoksa ya da fark varsa YOL 2 KAPALI (güvenli yön).
   - *Yol ve süreç:* yol parçası `paketler/` + doğrulanmış PAKET_AD'dan kurulur (`..`, `:`, boşluk, `--` ile başlayan ad red); `timeout` ve `maxBuffer` verilir; çıkış kodu ≠ 0 ya da boş stdout → null. `git show` kanca çalıştırmaz.
   - *Enjeksiyon:* git okuyucusu ortam değişkeniyle değil işlev parametresiyle verilir: `paketOnayNo(argv, { gitOku })` (modül düzeyinde env ile git yolu vermek yeni bir yürütücü kanalı olurdu). Sınama geçici gerçek git deposuyla (git init, commit, `refs/remotes/origin/master` elle) yapılır; CI sığ checkout'ta ref yoktur, bu yüzden gerçek origin/master'a bağlı uçtan uca sınama yazılmaz. Mevcut sayı başlıklı uçtan uca testler etkilenmez. **Enjeksiyon yalnız sahte istemciyle (OPS, #3716 okuması):** Üretim girişi (`main`) hiçbir zaman `gitOku` geçirmez; `gitOku` yalnız testte kullanılır. İki katman: (1) statik: `ops-yazim-onayi.test.ts` kapsam kolu, test dosyaları dışında `paketOnayNo`, `calis` ya da `yazimOnayi`'ye onay/ortam/git okuyucusu enjekte eden çağrıyı KIRMIZI sayar; bu tarama dinamik `import()`, `createRequire` ya da `node -e` ile atlatılabilir, bu yüzden "çağrılamaz" denmez, "tarama kırmızı verir" denir. (2) Çalışma zamanı: sahte `gitOku`, gerçek yola konursa yalnız hangi numaranın aranacağını bozar, tek başına onay üretmez (YOL 2 için Recep'in transkriptteki "<no> evet" mesajı yine gerekir; YOL 1 için anahtar dosyası); bu yüzden gevşeme sayılmaz ama bir çalışma-zamanı bağı da konur: `gitOku` verilmişse `paketOnayNo` yalnız `{ test: true }` bayrağı ve sahte (gerçek okuyucudan farklı) bir işlevle kabul eder, aksi hâlde hata. Aynı kural #3716'daki `calis` için de geçerlidir (sahte onay yalnız sahte `fetch` ile kabul edilir; sarmalayıcı, kabul edilen sınırdır).
   - *Uzak adres ve worktree (bağımsız denetçi, 24 Aralık):* `git ls-remote origin` uzak adresi sabitlemez; yazma erişimi olan biri `git remote set-url origin <yerel çıplak depo>` ile adresi çevirip sahte ref'le eşleştirebilir. Bu yüzden `ls-remote` doğrudan sabit GitHub adresine yapılır (`https://github.com/peckop/venthub-hvac-esite.git`, `origin` adı kullanılmaz); sabit adres sapmasını ölçen S22 eklenir. Kalan açık dürüstçe yazılır: GitHub hesabı/ağ trafiğini yönlendiren yürütücü bunu aşabilir; bu açık anahtar yolundaki (YOL 1) sınırla aynı sınıftadır. Filoda her pencere bir worktree'dir: `.git` bir dosyadır, `refs/remotes` ortak dizindedir. Bu yüzden `--git-dir` elle kurulmaz, `git rev-parse --git-common-dir` ile çözülür (S21: worktree'de YOL 2 çalışır). Git yürütülebilirinin PATH'ten (Windows'ta önce cwd'den) çözülmesi teorik bir açıktır; `where git` ile bulunan mutlak yol önerilir, ölçülmeden zorunlu kılınmaz.
   - *OPS şartı 2'nin sıkılaştırması:* `paket` işareti yalnız taban ada göre değil, gerçek yolun (`realpath`) `scripts/db/product-data/veri-paketi-yaz.mjs` mutlak yoluna eşitliğine göre kabul edilir (başka dizindeki aynı adlı kopya ya da symlink red).
   **OPS şartı 2:** `OPS-ONAY-NO: paket` işareti YALNIZ `scripts/db/product-data/veri-paketi-yaz.mjs` için geçerlidir (`_ops-onay.mjs` ile aynı dizinde, dosya adı birebir); başka bir betik başlığında bu işareti taşırsa modül düzeyi kontrol REDDEDER (çıkış 1), yazılı yol açılmaz.
   `null` dönerse yazılı onay yolu (YOL 2) o koşuda KAPALIDIR, yalnız anahtar yolu (YOL 1) kalır. Böylece "numarayı koşan seçer" kanalı yoktur: numara paket dosyasından, özetiyle birlikte master'a OPS'un birleştirdiği çiftten gelir.
3. **Modül düzeyi (M2)** başlık işareti `paket` ise isNo olarak `paketOnayNo(argv)` kullanır; işlev düzeyi (M5) aynı işlevi çağırır. **M3 kalkmaz, biçim değiştirir (bağımsız denetçi, 24 Aralık):** `calis` içinde `paketOnayNo(argv) === String(paket.onay_no)` kontrolü korunur. Neden: `argumanlar` yinelenen `--paket a --paket b` durumunda sonuncuyu alır; `paketOnayNo` başka bir ayrıştırıcıyla ilkini alırsa modül kapısı A'nın numarasını onaylar, `calis` B'yi yazar. Bu yüzden iki ayrıştırıcı da tek işlevden geçer (`paketOnayNo` `argumanlar`'ı kullanır) ve yinelenen `--paket` bayrağı doğrudan RED olur (`bilinmeyen argüman` değil, ayrı hata: "--paket yalnız bir kez verilir"). Eşitlik kontrolü ikinci kat olarak kalır.
4. **Geri alma:** `--rollback <yedek>` ile birlikte yine `--paket <ad>` gerekir; numara paketten gelir, başlık eski numaraya çevrilmez. M7 aynen kalır.
5. **Değişmeyenler:** M1 (YOL 1), M4, M6 (özet çifti), M7, 24 saat süre, "sesli/sistem bloğu sayılmaz", geri alma kuralları, `onaysiz` örnek reddi. `_ops-onay.mjs`'in sihirli bölümüne (yazılı onayın metin kuralları) DOKUNULMAZ.

## 4 · Gevşeme çözümlemesi (denetçinin sınayacağı sorular)

| soru | cevap |
|---|---|
| Bugün reddedilen ama yeni tasarımda geçen bir koşul var mı? | Aranan olumlu durum: YOL 2'de bugün başlık numarası H, paket numarası N, H=N zorunlu; yeni tasarımda H yok, N var. N için aranan koşullar bugünküyle aynı artı bir tane: `onayli-ozetler.json` çifti **modül düzeyinde de** aranıyor (bugün yalnız işlevde). Yani YOL 2 daha sıkı. Geçen yeni durum bulunamadı; denetçiden özellikle aranması istenir |
| Numara, koşan kişi tarafından seçilebilir mi? | Hayır: komut satırı bayrağı yok; numara paket dosyasından, özet çiftiyle doğrulanarak okunur. Dosyayı düzenlemek bugün de (başlık + paket) mümkündü; yazılı onay hâlâ Recep'in o numara için yazdığı "evet"e bağlı, özet çifti onaylı paketten sapmayı yakalar |
| "Master'daki paket" nasıl garanti? | **OPS şartı 1:** paket ve özet çifti `git show origin/master:...` ile birleşmiş master'dan okunur, diskteki paket de master'dakiyle aynı olmalı; git okunamazsa yazılı yol kapalı. Yerelde paketi ve özet kaydını birlikte değiştirip tutturma açığı kapanır (bugünkü kapıda açıktı). Sınır: `origin/master` yerel izleme ref'idir; `fetch` yapılmadıysa eski ama birleşmiş içerik görülür (yeni paket görünmez, yazılı yol kapalı: güvenli yön) |
| YOL 1 (anahtar) etkilenir mi? | Hayır |
| `--paket` verilmezse? | `paketOnayNo` null, YOL 2 kapalı; ayrıca işlev düzeyinde `--paket` zaten zorunlu |
| Başka yazıcılar? | Başlıkta sayı taşıyan betikler (`ops803-yaz` vb.) aynen çalışır; işaret `paket` yalnız genel yazıcıda. `betikIsNo` sayı kalıbı değişmez, yeni `betikIsaretiPaket(dosya)` ayrı işlev |

## 5 · Sabotaj testleri (kod aşamasında yazılacak, hepsi KIRMIZI beklenir)

S1 başlıkta `paket` yerine başka sayı → durur · S2 başlık `paket` ama pakette `onay_no` yok/biçimsiz → YOL 2 kapalı · S3 `onayli-ozetler.json`'da kayıt yok → YOL 2 kapalı · S4 kayıtlı özet ≠ disk → YOL 2 kapalı · S5 `--paket` yok → YOL 2 kapalı · S6 paket adı yol kaçırıyor (`../x`) → reddedilir · S7 geri almada başka paketin yedeği → durur (M7) · S8 numara komut satırından verilmeye çalışılır (`--onay-no`) → bilinmeyen argüman · S9 YOL 1 anahtarı doğru + özet çifti bozuk → mevcut davranış korunur (anahtar yeterli; bugünle aynı) · S10 başlık işareti yoksa eski sayı biçimi de kabul edilmez (genel yazıcıda) · S11 paket ve özet kaydı çalışma ağacında birlikte değiştirilmiş, master'dakiyle farklı → YOL 2 kapalı (OPS şartı 1) · S12 `git` okunamıyor / `origin/master` yok / dosya master'da yok → YOL 2 kapalı (git geçici klasörde sahte depoyla sınanır) · S13 `OPS-ONAY-NO: paket` işaretini başka bir betik taşıyor → modül düzeyi RET (OPS şartı 2) · S14 diskteki paket master'daki paketten farklı ama özet kaydı diskle eşleşiyor → YOL 2 kapalı · S15 `origin/master` adlı yerel etiket kurulmuş → tam ad (`refs/remotes/...`) kullanıldığı için etiket görülmez · S16 `GIT_DIR` sahte depoya çevrilmiş → temizlenmiş env ve açık `--git-dir` ile sahte depo okunmaz · S17 `veri-paketi-yaz.mjs` adını taşıyan başka dizindeki kopya ya da symlink `paket` işaretiyle çalıştırılır → realpath mutlak yola eşit değil, RET · S18 `onay_no` "007" / sayı tipi / boşluklu → biçim reddi, YOL 2 kapalı · S19 paket JSON'u master'da var ama özet kaydı master'da yok → YOL 2 kapalı · S20 yerel ref oynatılmış (`update-ref`) ve `git ls-remote` farklı ya da ağ yok → YOL 2 kapalı · S21 worktree'de (`.git` dosya) YOL 2 yeşil yolu çalışır (`--git-common-dir`) · S22 `origin` uzak adresi çevrilmiş (`remote set-url`) → doğrulama sabit GitHub adresine yapıldığı için sahte depo eşleşmez · S23 yinelenen `--paket a --paket b` → RED ("yalnız bir kez verilir"), modül kapısıyla `calis` farklı paket görmez.

## 6 · Sıra testi (OPS girdisi 1): "onay reddederse hiçbir yazma çağrısı yapılmaz"

Genel yazıcıda ağ ve onay bağımlılıkları enjekte edilir; gerçek betik koşmaz, ağa çıkmaz:
- `calis(a, paket, yol, bag = {})` (#3716, sha 2dedf6c14): `bag.env`, `bag.fetch`, `bag.onay` verilmediğinde gerçek `process.env`, `fetch` ve `onayDurumu` kullanılır (varsayılanı `{fetch: globalThis.fetch, onay: onayDurumu, ...}` yazmak yanlıştır: `bag.onay` ya da `bag.env` verildiğinde `bag.fetch` de verilmeli ve `globalThis.fetch`'ten farklı olmalı, yoksa ilk satırda hata, sıfır istek). Bağımlılıklar bir kez okunur. **Kabul edilen sınır:** gerçek `fetch`'i saran işlev (`(u, o) => globalThis.fetch(u, o)`) kimlik denetimini geçer; yalnız süreç-içi kod çalıştıran çağıran için geçerlidir ve o servis anahtarıyla doğrudan da yazabilir; CLI yolu (`main`, bag vermez) ve modül kapısı değişmez.
- Testler (vitest, sahte `fetch` çağrıları sayar): T1 onay reddeder → `calis` hata verir, **sahte `fetch` 0 kez çağrıldı**; T2 `--beklenen-ozet` yok/yanlış → 0 çağrı; T3 `paketIhlalleri` var → 0 çağrı; T4 geri almada yedek uyuşmaz → 0 çağrı; T5 **olumlu kontrol:** onay izin verir → sahte `fetch` çağrılır (test boş geçmesin); T6 kuru koşu (bayraksız) → ağ istemcisi çağrılır (`length > 0`), yalnız okuma çağrıları, hiçbir yazma (RPC `p_kuru_kosu: false`) çağrısı yok; T7 sahte onay + gerçek fetch → ENJEKSİYON REDDEDİLDİ, sıfır istek.
- Bu test, #3710'daki `INV-OPS-YAZIM-ONAYI-1` kapsam kolunun ölçemediği "çağrı sırası"nı kalıcı yazıcı için kanıtlar. Eski tek seferlik yazıcılar için aranmaz: kalkacaklar (D6).

## 7 · Ortak işleve inecek olanlar (OPS girdisi 2, HRT-169 A ve E)

Tek seferlik yazıcılar ortak işleve İNMEZ; genel yazıcı işi alınca kalkar. Genel yazıcıda tek yerde olacaklar:

| iş | bugünkü tekrar (HRT-169) | genel yazıcıda tek yer |
|---|---|---|
| `.env` okuma | A4/A8: bayt-aynı 3 satır, 6 dosya (kategori-en-yaz, urun-ad-en-yaz, gorsel-alt-yaz, kategori-metni-yaz, kayip-urun-aktar, kayip-urun-aile-bagla); A10: env yolu satırı 4 dosya | `calis` içinde `ortamOku()` (bugün `process.env`; `.env` dosyası okunacaksa YALNIZ burada, anahtar değerleri günlüğe yazılmaz) |
| yazım onayı | A1: `argumanlar` (12 satır) + `yazimOnayi` (11 satır) ip-lineo ≈ koruma-sinifi ≈ heatmaster ≈ seat50 BAYT-AYNI | `yazimOnayi` (§3'teki tek çözücüyle); A1 ailesi D6'da emekli |
| sayfalama | A10/A11/E3: `tumSatirlar` (`icerik-hatti/_veri.mjs`) varken 4+ kopya | canlı okuma sayfalaması `tumSatirlar` benzeri tek işleve (`istek` sarmalayıcısı) iner; `_veri.mjs` ALTYAPI/ICERIK ortak dosyasıdır, dokunulmaz, çağrılır |
| R2 yükleme, UnoPIM HTTP yazımı, eğri aktarımı (A5, A7), `politeFetch` indirme koşucuları (E1), manifest doldurma (E2) | bayt-aynı çağrılar ama **veri yazıcı değil** | AYRI İŞ (D7 `veri-dosyasi-yukle`); E1/E2 emekli adayı; UnoPIM'e yazım zaten kapsam dışı |

## 8 · Dilimler ve sıra

1. **D1a-1 (kod, düşük risk):** `calis(..., bag)` enjeksiyonu + §6 sıra testi; kapıya dokunmaz. Önce bu.
2. **D1a-2 (kapı, Altyapı okur):** §3 işaret + `paketOnayNo` + §5 sabotaj testleri; `_ops-onay.mjs` ve `veri-paketi-yaz.mjs` değişir. Yalnız OPS onayı + Altyapı okuması + bağımsız denetçi ("gevşeme yok") sonrası birleşir.
3. **D1a-3:** yeni bir paketin başlık değiştirmeden geçtiğinin kanıtı (iki paket üst üste, ikisi de başlığa dokunmadan).

## 9 · Kabul ölçütü

Bağımsız denetçi §4 tablosundaki her soruya "gevşeme yok" der ya da somut bir "eski kırmızı / yeni yeşil" örneği verir; örnek çıkarsa tasarım düzeltilir, düzeltilmeden kod başlamaz. Altyapı `_ops-onay.mjs` değişikliğini okur. Kapıyı gevşeten bir durum kalırsa karar Recep'e OPS üzerinden gider.
