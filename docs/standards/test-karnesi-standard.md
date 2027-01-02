# Test Çalıştırma Düzeni ve Test Karnesi — Cetvel v1.5

**Sürüm 1.5 · 2026-11-08 · Sahibi: ALTYAPI · Son doğrulama: 2026-11-08 · Kaynak: Kanban ALT-38 (OPS emri, Recep "başlat" dedi 10-06) ve karar 296; §3 yol süzgeci ve çıkarılan testler listesi: ALT-38i (OPS hükmü 2026-10-09); §3 PR kolu ve dünya koluna bölünen dört test: ALT-38i parça 2 (#2367, #2369, #2372, #2370; 2026-11-08); §3 süzgeç sabitleme, zamanlı kolun ölçülen ritmi, ödünleşimler ve görünürlük: ALT-38i bağımsız denetim bulguları Ö1, Ö3, Ö4, D1, D3, D4, D5 (2026-11-08); §4.3: ALT-38e, karar 308; §4.4: ALT-38f; §7: ALT-38b; §8: ALT-38 kapanış raporu, karar 351**

> **Zorlayan kapılar:**
> `INV-TEST-KOSU-1` → `src/__tests__/conformance/test-kosu-kapsami.test.ts` ·
> `INV-CI-EDITED-1` → `src/__tests__/conformance/ci-edited-ayna.test.ts` ·
> `INV-CI-EDITED-2` → `scripts/ci/__tests__/edited-ayna.test.ts` ·
> `INV-DUNYA-SATIRI-1` → `src/__tests__/conformance/dunya-durumu-satiri.test.ts` ·
> `INV-CI-SINIF-1`, `INV-CI-SINIF-2` ve `INV-CI-SINIF-3` → `src/__tests__/conformance/ci-degisiklik-sinifi.test.ts` ·
> `INV-CI-SHARD-1` ve `INV-CI-SHARD-2` → `src/__tests__/conformance/ci-test-shard.test.ts` ·
> `INV-CI-SECIM-1` → `src/__tests__/conformance/ci-test-secimi.test.ts` ve `src/__tests__/conformance/ci-test-secimi-ifade.test.ts` ·
> `INV-CI-SECIM-2` → `src/__tests__/conformance/ci-test-secimi-kapsam.test.ts`, `src/__tests__/conformance/ci-test-secimi-hizli.test.ts`, `src/__tests__/conformance/ci-test-secimi-uyum.test.ts` ve `scripts/ci/__tests__/test-shard-secim.test.ts` (ortak yardımcı: `ci-test-secimi.yardimci.ts`) ·
> `INV-CI-SECIM-3` → `src/__tests__/conformance/ci-test-secimi-uygulama.test.ts` ·
> `INV-CI-SECIM-4` → `src/__tests__/conformance/ci-test-secimi-sahte.test.ts` ·
> `INV-E2E-HIZLI-1` ve `INV-E2E-HIZLI-2` → `src/__tests__/conformance/e2e-hizli-derleme.test.ts` ·
> `INV-E2E-HIZLI-3` → `src/__tests__/conformance/e2e-smoke-paralel-kurulum.test.ts` ·
> `INV-E2E-HIZLI-4` → `scripts/ci/__tests__/arka-plan.test.ts` ·
> `INV-E2E-KAYIT-1` → `src/__tests__/conformance/e2e-kayit.test.ts` ·
> `INV-TEST-KARNE-1` → `src/__tests__/conformance/test-karnesi-yapisi.test.ts` ·
> `INV-TEST-KARNE-2` → `scripts/test-karnesi/__tests__/ci-gecmis.test.ts` ·
> `INV-TEST-KARNE-3` → `scripts/test-karnesi/__tests__/sabotaj.test.ts` ·
> `INV-TEST-KARNE-4` → `scripts/test-karnesi/__tests__/karne-uret.test.ts`
>
> **Kapsam:** §1–§6 testlerin NEREDE koşacağını yönetir. §7 her test dosyasının KARNESİNİ (neyi koruyor, gerçekten kırmızı veriyor
> mu, ortama bağlı mı, aynısını başka test koruyor mu, hangi dosya değişince koşmalı) ve silme listesi kuralını yönetir. Karne bir
> ölçüm belgesidir, hüküm vermez: hiçbir test Recep onayı olmadan silinmez.

## 1. Amaç ve ilke

Bir testin pull request'te (PR) koşması, yalnız o PR'ın KENDİ hatasını göstermesiyle meşrudur. İki ölçülmüş sorun bu cetveli doğurdu:

1. **Dünya durumu testleri suçsuz PR'ı bloklar.** Kırmızısı PR'ın kodundan değil dünyanın durumundan gelen test (master'ın taşınan
   hâli, saat, tabanın dökülme tarihi, dış sistem, yerel makine), yazarın düzeltemeyeceği bir şeyi bekletir. CI geçmişinde
   (2026-07-06..10-06) şema tabanı testi 55 kırmızı koşuda ve 39 farklı dalda kırmızı verdi; OPS'un 10-06 ölçümünde son 10
   kırmızının 5'i buydu.
2. **PR başlığı ya da gövdesi düzenlenince paketin tamamı yeniden koşuyordu.** 10-03..10-06 arasında 187 PR koşusunun 50'si (%27) aynı
   commit'in tekrarıydı; 30'u iptal edilen bir tam koşunun ardından, 5'i yeşil bir tam koşunun ardından geldi.

**İlke: hiçbir koruma sessizce düşmez.** Bir testi PR kapısından çıkarmak onu SİLMEK ya da ZAYIFLATMAK değildir: neden, kanıt ve yeni
yer yazılıdır, yeni yerde gerçekten koştuğunu bir kapı doğrular, kırmızısı kanca satırlarında görünür. Silme ayrı bir karardır
(karne bölümüyle gelir) ve bu cetvelin hiçbir kuralı test silmez.

## 2. Bir testin koşabileceği yerler

| Yer | Ne zaman | Hangi testler | Kırmızıda ne olur |
|---|---|---|---|
| PR kapısı (`pull_request` olayı: paralel `test-shard` işleri, §4.2; `ci` işinin Test adımı yalnız `edited` koşusunda) | PR açılınca ve her güncellemede | dünya durumu listesi DIŞINDAKİ hepsi (kip `dislan`; yol süzgeçli kayıt, PR'ın değişen dosyalarından biri süzgece uyuyorsa kapıda KALIR, §3), her dosya TAM BİR shard'da; seçici daraltırsa (§4.3) yalnız seçilenler, şüphede hepsi | kırmızı shard `ci`yi kırmızı yapar (son adım bekler), birleştirme durur |
| master push (`ci` işi, aynı Test adımı) | master'a her birleşmede | TAM paket, liste dahil (kip boş) | master kırmızı; ⚠ aynı `concurrency` grubunda koşu iptal edilebilir (07-06..10-06: 1119 master koşusunun 419'u iptal), tek başına güvence DEĞİLDİR |
| Zamanlı (`dunya-durumu.yml`) | cron `23 */6 * * *` (NOMİNAL 6 saatte bir; ölçülen gerçek ritim daha seyrek: medyan 7,2 saat, en uzun 15,3 saat, §3 "Zamanlı kolun ölçülen ritmi") ve elle | YALNIZ dünya durumu listesi (kip `yalniz`) | iş akışı kırmızı; PR'ı bloklamaz, kanca satırı `DUNYA:` her mesajda gösterir |
| Yerel `pnpm test` | elle | TAM paket (kip boş) | geliştiricinin terminalinde |

Üç kip `VENTHUB_DUNYA_DURUMU` ortam değişkeniyle seçilir (`scripts/ci/dunya-durumu.cjs`, `vitest.config.ts` okur). Geçersiz değer
FIRLATIR: yanlış yazılmış bir kip kapıyı gizlice kaldırırdı. Vitest'in statik dışlamaları (`tests/e2e/empirical_*`: canlı
veritabanı ister; `tests/smoke/**`: ayakta sunucu ister) `INV-TEST-KOSU-1` tablosunda gerekçesiyle ve koştukları yerle yazılıdır.

## 3. Dünya durumu testleri

**Tanım.** Kırmızısı PR'ın dosyalarından değil, PR'dan bağımsız değişen bir şeyden gelen test: master'ın o anki durumu, saat/tarih,
tabanın son dökülme tarihi, dış sistem, bu makinenin durumu.

**PR kapısından çıkarma kuralı** (`scripts/ci/dunya-durumu-testleri.json`, her kayıt):

- Tek tek dosya yolu yazılır; glob YASAK (kapsam sessizce genişlemesin).
- `yolFiltresi` (isteğe bağlı, ALT-38i): testin girdilerine dokunan PR'da test PR kapısında KALIR; kurallar aşağıda ("Yol süzgeci").
- `neden`: testin neden dünya durumu olduğu. `kanit`: CI geçmişinden (aynı test ≥3 farklı dalda 12 saat içinde kırmızı = dünya olayı
  kümesi) ya da koddan gösterilmiş bağ. İkisi de en az 20 karakter, boş geçilmez.
- `yeniYer`: `zamanli` ZORUNLU (master push tek başına güvence değildir), ayrıca `master-push`.
- Testin KENDİ kodunu koruyan kollar PR kapısında KALIR. Örnek (ilk kayıt): şema tabanı testi ikiye bölündü. `taban-tazeligi-dunya.test.ts`
  yalnız tazelik kolunu taşır (listede); `taban-tazeligi.test.ts` evren, kısmi dosya, damga biçimi ve README kollarını taşımaya
  devam eder, ortak yardımcıların aynı kaldığını bir kayma testi ölçer.
- Ölçülmeden listeye girmez: ilk aday listesinde anılan `recep-sozu-defteri` testi ölçülünce dünya durumu ÇIKMADI (ev dizinine
  yazmaz, saat göreli, ağ yok, kırmızısı yalnız PR'ın kendi kodundan gelir), PR kapısında kalır. Defter/NotebookLM ailesinde (17 dosya,
  245 test tanımı, yaklaşık 280 vaka; hepsi yeşildi) gerçek NotebookLM'e ya da defter durumunun yaşına bakıp assert eden test yoktur;
  bayat defter (yerel kayıtta 10 gün) yeşil kaldı çünkü hiçbiri dünyayı ölçmüyordu. O boşluk
  bu cetvelin konusu değil, ayrı bir iştir (canlı oturum yoklaması).
- Aday olup bu sürümde TAŞINMAYANLAR: kırmızısı kısmen takvime bağlı kol `karar-kayit-bagi`. Dosya
  düzeyinde taşıma PR farkını koruyan kolları da götürür; bölme önerisi karne ile gelir. (`companion-parity-coverage` 2026-11-08'de
  PR kolu ve dünya kolu olarak bölündü, §3 tablosu ve §7.7 madde 3.)

**PR'ın kendi listesi tek başına yetmez (güvenlik incelemesi B3).** `dislan` kipinde dışarıda kalan küme = PR'ın listesi ∩ master'daki
liste (`git show HEAD^1:scripts/ci/dunya-durumu-testleri.json`): bir PR listeye kendi kırmızı testini ekleyip kendi `ci`'sını yeşile
çeviremez; yeni kayıt kendi PR'ında dışlanmaz, birleşince sonraki PR'larda etkili olur. Taban listesi okunamazsa (git yok, ilk PR, bozuk
dosya) HİÇBİR test dışlanmaz: tam paket koşar, uyarı yazılır. Yerel kullanım ve testler taban listesini `VENTHUB_DUNYA_TABAN_LISTESI=<dosya yolu>`
ile elle verebilir (doluyken okunamıyorsa git'e DÜŞÜLMEZ). Liste `dislan` ve `yalniz` kiplerinde her yüklemede doğrulanır, geçersizse
yapılandırma FIRLATIR. Dışlama mekanizmasının kendi koruyucu testleri (`INV-CI-EDITED-1/2`, `INV-TEST-KOSU-1`, `INV-DUNYA-SATIRI-1`, `INV-CI-SINIF-1/2/3`
dosyaları ve sınıflayıcının karar tablosu `degisiklik-sinifi.test.ts`, `DISLANAMAZ` sabiti) listeye GİREMEZ.

**Yol süzgeci (`yolFiltresi`, ALT-38i, OPS hükmü 2026-10-09).** Bir kayıt, testin girdisi olan yolları taşıyabilir. Süzgeçli test PR kapısından YALNIZ PR'ın
değişen dosyalarından HİÇBİRİ süzgece uymuyorsa çıkar; biri uyarsa kapıda KALIR: testin girdisine dokunan PR o testin korumasını kaybetmez. Süzgeçsiz kayıt eskisi gibi
her PR'da çıkar. Kurallar (`scripts/ci/dunya-durumu.cjs`):

- Girdi: dizin öneki (`a/b/`, sondaki `/` ZORUNLU) ya da tam dosya yolu (`a/b.cjs`). Glob YASAK; yol köke göreli ve kanonik (`./`, `//`, `..`, `\` yok); tekrar yok; boş dizi yok
  (süzgeç istenmiyorsa alan HİÇ yazılmaz).
- Yetim ve yanlış türlü süzgeç listeyi GEÇERSİZ yapar: yol diskte VAR olmalı ve türü yazımıyla uyuşmalı (`/`lı dizin, `/`sız dosya). Silinen, taşınan ya da `/`sız yazılmış bir dizin
  sessizce hiçbir yolla eşleşmez ve test PR kapısından HEP çıkardı. Geçersiz listede `dislan` ve `yalniz` kiplerinde yapılandırma FIRLATIR (vitest başlamaz).
- Kayıt şekli KAPALIDIR (ALT-38i bağımsız denetim Ö1b): izinli alanlar `test`, `kimlik`, `eskiYer`, `yeniYer`, `yolFiltresi`, `neden`, `kanit`, `gorunenYuz` (`KAYIT_ALANLARI`); bunların dışındaki alan `dogrula`da
  HATA verir. Niçin: `yolFiltre` gibi bir yazım hatası alanı sessizce düşürürdü, kayıt süzgeçsiz sayılırdı, test her PR'da çıkardı ve kimse kırmızı görmezdi. Süzgecin VARLIĞI ve en az bugünkü girdileri kapsaması ayrıca
  adıyla sabittir (aşağıdaki "Süzgecin sabitlenmesi").
- Önek sınırı: `a/b/` öneki `a/bc` yolunu kapsamaz. Karşılaştırma büyük/küçük harf duyarlıdır; değişen yollar önce kanonik özüne indirilir (`./x`, `a//x`).
- Süzgeç PR'ın kaydından DEĞİL TABAN kaydından (`HEAD^1`, yukarıdaki B3 kuralı) okunur: PR kendi kaydındaki süzgeci genişleterek, daraltarak ya da silerek kendi dışlamasını değiştiremez.
  Tabanda süzgeç yoksa PR'ın yazdığı süzgeç de etkisizdir (test her PR'da çıkar).
- Değişen dosyalar `git diff --name-only -z --no-renames HEAD^1 HEAD` ile okunur (`pull_request` birleştirme commit'i ve en az 2 commit derinliği gerekir; `ci` ve `test-shard` işleri
  `fetch-depth: 0` ile çıkış yapar). Yerel kullanım ve testler `VENTHUB_DUNYA_DEGISEN_DOSYALAR=<dosya yolu>` (NUL ya da satır ayraçlı) ile elle verebilir; doluyken okunamıyorsa git'e DÜŞÜLMEZ.
- GÜVENLİ TARAF: değişen dosyalar okunamazsa (git yok, `HEAD^1` yok, kesilmiş çıktı, `..` ya da mutlak yol, okunamayan dosya, git'ten BOŞ çıktı) ya da tabandaki süzgeç geçersizse süzgeçli test DIŞLANMAZ,
  PR kapısında koşar; değişen dosyalar okunamadıysa `[dunya-durumu]` uyarısı stderr'e yazılır. Eksik süzgeç girdisi koruma kaybıdır, fazlası yalnız süre kaybıdır: kuşkuda geniş yaz.
- Boş değişen dosya listesi (bağımsız denetim D1): git'ten BOŞ çıktı gelirse "ölçülemedi" sayılır (null, fail-closed), çünkü stderr yutulduğundan başarısız ya da yarım kalmış bir `git diff` de boş çıktı
  bırakır ve "PR hiçbir dosyaya dokunmadı" ile ayırt edilemez. `VENTHUB_DUNYA_DEGISEN_DOSYALAR` ile verilen BOŞ dosya ise "değişiklik yok"tur (girdi elle ve bilerek verilir; süzgeçli test çıkar, uyarı yok).
  Bedel: farkı gerçekten boş bir birleştirme commit'inde süzgeçli testler bir kez gereksiz koşar ve uyarı yazılır; yanlış dışlamanın bedeli ise sessiz koruma kaybıdır.
- `yalniz` kipinde (zamanlı koşu) süzgeç YOKTUR: listenin tamamı koşar.
- `suzgeceTakilan` (bağımsız denetim D3): `dislan` sonucunda, TABANDA süzgeç taşıyıp PR kapısında KALAN kayıtların listesi (`node scripts/ci/dunya-durumu.cjs --kip dislan --json`); boşsa anahtar hiç yazılmaz.
  Ad "süzgece uyan" demek DEĞİL "süzgeç yüzünden dışlanmayan" demektir ve ÜÇ durumda dolar, üçü de güvenli taraftır: **(1)** süzgeç PR'ın değişen dosyalarından birine uydu (korumanın kaybolmaması gereken olağan durum;
  `uyari` yok), **(2)** tabandaki süzgeç geçersiz (dizi değil, boş, glob, kanonik olmayan yol): doğrulanamayan süzgeçle dışlama yapılmaz (`uyari` yok), **(3)** değişen dosyalar okunamadı (`uyari` DOLU).
  Yani `suzgeceTakilan` dolu ve `uyari` boşsa neden (1) ya da (2)'dir; `uyari` doluysa en az bir kayıt (3) ile tutulmuştur.
- Günlük satırı (bağımsız denetim Ö4): `dislan` kipinde yapılandırma yüklenirken stderr'e TEK satır yazılır: `[dunya-durumu] dışlanan=N tutulan=M değişen=K`. N PR kapısından çıkan test sayısı, M süzgeç yüzünden kalan
  test sayısı (`suzgeceTakilan`), K PR'ın değişen dosya sayısı (okunamadıysa `?`). Niçin: dışlama sessiz bir karardır; beklenmeyen bir `değişen=0` ya da hep aynı `dışlanan` sayısı günlükte görünmezse kimsenin
  gözüne çarpmaz. `tam` ve `yalniz` kiplerinde satır yazılmaz. Kapı: `test-kosu-kapsami.test.ts` (gerçek `vitest.config.ts` yüklemesinde satır TAM eşitlikle sınanır) ve `dunya-durumu.test.ts` (`ozetSatiri`).
- Süzgeç girdileri ÖLÇÜLÜR, tahmin edilmez: testin okuduğu ya da çalıştırdığı izlenen dosyalar (kaynaklar: test haritası `scripts/ci/test-haritasi.json` `okunan` alanı ve testin gerçek koşusunun
  dosya erişim kaydı). Kapı: `src/__tests__/conformance/test-kosu-kapsami.test.ts` (gerçek `vitest.config.ts` yüklemesi, süzgeç uyan ve okunamayan kollar, süzgecin sabitlenmesi ve graf tamlığı) ve
  `scripts/ci/__tests__/dunya-durumu.test.ts` (şekil, kapalı kayıt şekli, tür, önek sınırı, tabandan okuma, güvenli taraf, `git diff` argümanları, özet satırı ve kaynakta bozulunca kırmızı veren sabotaj kolları).

**Süzgecin sabitlenmesi (bağımsız denetim Ö1b).** Mekanizma doğru çalışsa bile süzgecin kendisi listeden sessizce düşebilir ya da daralabilir; bunu `test-kosu-kapsami.test.ts` mekanik olarak tutar:

- `githooks-doc-scope.test.ts` ve `sessionstart-tavan.test.ts` kayıtları ADIYLA `yolFiltresi` taşımak zorundadır (alan silinirse, boş diziye düşerse, kayıt listeden çıkarsa kırmızı).
- `githooks-doc-scope` süzgeci en az `.githooks/` ve `.cc_docs.yaml`; `sessionstart-tavan` süzgeci en az `.claude/hooks/`, `scripts/board/`, `scripts/belge/`, `scripts/hijyen/`, `docs/roller/` ve `.claude/settings.json`
  girdilerini kapsamak zorundadır. Daha geniş süzgeç serbesttir, DARALMA kırmızıdır; süzgeçten bir girdi çıkarılacaksa bu sabitleme ve yukarıdaki ölçüm birlikte güncellenir.
- Kanıt: `test-kosu-kapsami.test.ts` içindeki SABOTAJ kolları süzgeci bir KOPYA kökte bozar (girdi silme, alan silme, boş dizi, `yolFiltre` yazım hatası, kaydı silme) ve kırmızıyı ölçer; gerçek dosyalara hiç dokunmaz. Tek seferlik kanıt (2026-11-08):
  gerçek-ağaç testleri aynı kodla bozuk bir kopya köke yöneltildi; süzgeçten `"scripts/board/"` satırı silinince, `sessionstart-tavan` ya da `githooks-doc-scope` kaydından `yolFiltresi` alanı tümden silinince ve alan adı `yolFiltre`
  yazılınca KIRMIZI verdi, bozulmamış kopyada ve gerçek ağaçta YEŞİL.

**Graf tamlığı (bağımsız denetim Ö1a).** `sessionstart-tavan` kancasının dosya girdileri `.claude/hooks/session-board.cjs`ten başlayan bir grafla büyür; grafa süzgeç DIŞINDA yeni bir dosya girerse o dosyaya dokunan PR testi kapıda bulamaz.
`test-kosu-kapsami.test.ts` bu grafı statik tarar (literal `require('...')`, `import('...')`, statik `import/export ... from`, tüm argümanları dize olan `path.join(__dirname, ...)`/`path.resolve(__dirname, ...)`; yorumlar sayılmaz;
yalnız `.cjs/.mjs/.js` dosyalarının içine inilir) ve süzgeç dışında kalan HER repo-içi dosyayı kırmızı yapar. Bugün graf 27 dosyadır (ölçüm 2026-11-08), hepsi süzgeç içindedir. Sınır, saklanmaz: tarama bir YOKLAMADIR, kanıt değildir;
değişkenli yollar (`path.join(KOK, ...)`, şablon dizeleri) ona görünmez. Onların tam ölçümü çalışma zamanı izlemesidir (yukarıdaki "Süzgeç girdi ölçümü"); statik tarama yalnız sonradan eklenen literal bağlantıları yakalar. Kanıt: grafa süzgeç dışı bir dosyaya
`require` eklenmiş kopyada test KIRMIZI verdi, bozulmamışta YEŞİL.

**Zamanlı kolun ölçülen ritmi (bağımsız denetim Ö3).** `dunya-durumu.yml` cron'u `23 */6 * * *`dır ve NOMİNAL aralık 6 saattir; GERÇEK ritim değildir. GitHub zamanlanmış koşuları geciktirir ve atlar. Ölçüm (2026-11-08, `gh run list --workflow dunya-durumu.yml --limit 100`,
100 zamanlı koşu, 2026-10-07T13:38Z..2026-11-07T22:03Z): ardışık koşu aralığı medyan 7,2 saat, p90 10,8 saat, en uzun 15,3 saat, en kısa 4,2 saat; 99 aralığın 76'sı 6 saati aştı (son 60 koşuda medyan 7,3, p90 11,2, en uzun 15,3 saat).
Bu yüzden "bir master koşusu iptal olsa da en geç 6 saatte görünür" cümlesi YANLIŞTIR ve cetvelden ile `dunya-durumu.yml` başlığından kaldırıldı. Doğru güvence: kırmızı bir sonraki zamanlı koşuda görünür; ölçülen en uzun bekleme 15,3 saattir.
`DUNYA:` kanca satırının 18 saatlik "koşu YOK" eşiği bu aralığın üstündedir (sahte alarm üretmez). Aynı ölçümde 100 zamanlı koşunun 14'ü `failure` bitti; bu cetvelin konusu değildir, kırmızının görünürlüğü `DUNYA:` satırının işidir.

**Seçici ile süzgeç: ödünleşim (bağımsız denetim D4).** Dünya durumu dışlaması seçiciden ÖNCE uygulanır: `test-shard` işleri ve seçici test evrenini `VENTHUB_DUNYA_DURUMU=dislan` ile kurar (`ci.yml`). Bu yüzden seçici `TAM`
dediğinde bile (küresel girdi değişti: `package.json`, `pnpm-lock.yaml`, `vitest*`, `scripts/ci/`, `.github/` ...) süzgeçli testler, süzgeç PR'ın dosyalarına uymuyorsa ÇIKMAYA devam eder: `TAM`, "dünya durumu listesi dışındaki her şey" demektir, "her şey" değil.
Bedel: küresel bir girdi (örneğin Node sürümü ya da vitest ayarı) bu testlerin sonucunu değiştirse bile PR kapısı bunu görmez; master push (TAM paket) ve zamanlı koşu görür. Süzgece küresel girdi eklemek (`package.json` ...) `sessionstart-tavan`ı
(130 sn) küresel girdiye dokunan her PR'a geri getirirdi; BİLİNÇLİ olarak eklenmedi.

**PR kapısından çıkarılan testler (2026-11-08).** Liste `scripts/ci/dunya-durumu-testleri.json`dur; her kaydın nedeni, kanıtı ve yeni yeri orada yazılıdır, karnede (§7) `dunyaDurumu` alanıyla görünür.
Süre `scripts/ci/test-sureleri.json` yerel ölçümüdür (filo yükü altında; mutlak saniye değil).

| Test | Kimlik | Süzgeç: bu yollardan biri değişirse test PR kapısında KALIR | Yeni yer | Kanıt (CI geçmişi 2026-07-06..10-07) | Süre |
|---|---|---|---|---|---|
| `src/__tests__/conformance/taban-tazeligi-dunya.test.ts` | `INV-TABAN-TAZE-1` (tazelik kolu) | yok: her PR'da çıkar | master push + zamanlı | 55 kırmızı koşu, 39 dal; 52'si dünya olayı kümesinde (ALT-38, §1) | 0,3 sn altı |
| `src/__tests__/conformance/companion-parity-coverage-dunya.test.ts` | `INV-DOC-2` (TAM sayım ve takvim kolları) | `.companion-tasiyici.json`, `scripts/hijyen/companion.cjs`, `.cc_docs.yaml`, testin kendisi ve yardımcısı. PR kolu `companion-parity-coverage.test.ts` PR kapısında KALIR ve PR'ın değiştirdiği kaynaklarla sınırlı C4/C5 bloğunu taşır (taşıyıcı AÇIK iken bloklar; değişen liste okunamazsa TAM sayım) | master push + zamanlı | 13 kırmızı koşu, 10 dal, 7'si dünya olayı kümesinde, 6'sı izole (PR'ın kendi hatası) | 0,7 sn (dünya dosyasının test süresi, 2026-11-08 yerel ölçüm) |
| `src/__tests__/conformance/uretilmis-artefakt-tazeligi-dunya.test.ts` | `INV-DOC-3`, `INV-DOC-4`, `INV-DOC-4b` (tam denetim kolu) | yok: bu dosya her PR'da çıkar. PR kolu `uretilmis-artefakt-tazeligi.test.ts` kapıda KALIR ve kuralları yalnız girdisi (`.cc_docs.yaml`, `docs/artefakt_manifest.json`, artefaktın kendisi, kaynağı değişen artefakt) PR'da değişince koşar; değişen liste okunamazsa ya da kontrolün kendi dosyaları değişirse tam veriyle koşar | master push + zamanlı | 36 kırmızı koşu, 29 dal; 32'si dünya olayı kümesinde, PR'a ait 4 (ALT-38i, §7.4 madde 1) | 0,8 sn |
| `src/__tests__/conformance/githooks-doc-scope.test.ts` | `INV-HOOKS-2` | `.githooks/`, `.cc_docs.yaml`, testin kendisi | master push + zamanlı | 6 kırmızı koşu, 6 dal (1'i master push), tek küme 2026-08-27 | 18,3 sn |
| `src/__tests__/conformance/sessionstart-tavan.test.ts` | `INV-SESSIONSTART-TAVAN-1` | `docs/roller/`, `scripts/belge/`, `scripts/board/`, `scripts/hijyen/`, `.claude/hooks/`, `.claude/settings.json`, `.githooks/lib/companion-defter.cjs`, `.mcp.json`, `CLAUDE.md`, testin kendisi | master push + zamanlı | 4 kırmızı koşu, 4 dal, master push 0, tek küme 2026-09-29 | 130,4 sn |
| `src/__tests__/conformance/standard-section-integrity-dunya.test.ts` | `INV-CETVEL-YAPI` (tam klasör kolu) | yok: her PR'da çıkar. PR kolu `standard-section-integrity.test.ts` PR kapısında KALIR ve aynı üç kuralı yalnız PR'ın değiştirdiği cetvellerde tarar (fail-closed: değişen liste okunamazsa ya da kontrolün kendi kodu değişirse TAM klasör; kanaryalar tam klasörden) | master push + zamanlı | 13 kırmızı koşu, 12 dal, 11'i dünya olayı kümesinde, 2'si izole (PR'ın kendi hatası) | 0,2 sn altı |
| `src/__tests__/conformance/comment-scrubber-scheme-safety-dunya.test.ts` | `INV-SCRUB-1` (R1 ve R2 tam ağaç kolu) | yok: her PR'da çıkar. PR kolu `comment-scrubber-scheme-safety.test.ts` PR kapısında KALIR: dedektör kanaryası ve kendini doğrulaması aynen, R1/R2 yalnız PR'ın değiştirdiği dosyalarda (fail-closed: değişen liste okunamazsa ya da kontrolün kendi kodu değişirse TAM ağaç; kanarya her zaman tam ağaçtan) | master push + zamanlı | 11 kırmızı koşu, 6 dal; 7'si dünya olayı kümesinde, 4'ü izole (PR'ın kendi hatası) | 0,3 sn altı |

`githooks-doc-scope` ve `sessionstart-tavan` satırları OPS hükmüdür (ALT-38i, 2026-10-09): `githooks-doc-scope` zamanlı kola alınır; `sessionstart-tavan` TAM çıkmaz, PR kapısında yalnız rol kartını ya da açılış çıktısını değiştiren
yollar değişince koşar, diğer PR'larda zamanlı kolda koşar. Zamanlı kolun kırmızısı sessiz kalmaz: kanca satırı `DUNYA:` her mesajda gösterir (aşağıda "Görünen yüz").

**Süzgeç girdi ölçümü (2026-11-08).**

- `githooks-doc-scope`: test geçici depoya `.githooks/post-commit`, `.githooks/post-merge`, `.githooks/lib/doc-scope.cjs` ve `.cc_docs.yaml` dosyalarını kopyalar ve `sh` ile koşturur; başka izlenen dosya okumaz.
  Süzgeçte `.githooks/` dizin olarak yazılıdır (üst küme: `pre-commit`, `pre-push`, `lib/companion-defter.cjs` değişince de koşar; bilinçli geniş).
- `sessionstart-tavan`: SessionStart kancası (`.claude/settings.json` kaydı: `session-board.cjs`; aynı olayın öbür kayıtları `sage-daemon-ac`, `hafiza-yedek`, `sabit-dersler` bu testte koşmaz) dört açılış türünde
  (`startup`, `resume`, `clear`, `compact`), `OPS`/`ARAC`/`HARITA`/`ALTYAPI` rol kollarında ve pencere başlığı kolunda, testin hermetik düzeneğiyle gerçekten koşturuldu; `fs` erişimi ve `require`
  çözümlemesi alt süreçler dahil kaydedildi. Okunan izlenen dosya 29: `.claude/hooks/` (5), `.claude/settings.json`, `.githooks/lib/companion-defter.cjs`, `.mcp.json`, `scripts/belge/` (3: `rol-karti-uret.cjs` ve iki JSON),
  `scripts/board/` (14), `scripts/hijyen/` (4). Süzgeç bu dizinlerin üst kümesidir. Kalan iki giriş ölçümün dışındadır, nedeniyle yazılı: `docs/roller/` testin KENDİ varlık denetimidir
  (`docs/roller/{ARAC,OPS,HARITA}.md` diskte olmalı; kart özeti kancanın okuduğu `scripts/belge/*.json` verisinden gelir, `docs/roller` dosyalarından değil), `CLAUDE.md` ise test haritasında okunan olarak yazılıdır
  (CI'da hiçbir kod okumaz; yerel makinede alt süreç `claude` komutu okur). `tools/wrongstack-mcp/` süzgeçte yoktur: posta sayacı UUID olmayan oturum kimliğiyle erken döner ve o dosyalara test yolunda hiç ulaşmaz.
  Test haritasının `.snap` girdileri (`src/__tests__/conformance/__snapshots__/...`) depoda YOKTUR ve iki test de görüntü karşılaştırması yapmaz; süzgece alınmadı (alınsa `dogrula` "yol yok" derdi).
- Testin ULAŞMADIĞI yollar (bağımsız denetim D5; ölçümde okunmadı, süzgeçte YOK, değişirlerse PR `sessionstart-tavan`ı kapıda bulmaz): **(a)** `.claude/agents/<ajan>.md` `model:` satırı: `scripts/board/pencere-kimligi.cjs` pencere modeli uyarısı için cwd'den yukarı
  bu dosyayı okuyabilir, ancak testin hermetik düzeneği bu okumayı tetiklemedi (yol değişkenle kurulur, statik tarama da görmez). **(b)** `tools/wrongstack-mcp/posta-kutusu.cjs`: `scripts/hijyen/posta-kutusu-sayac.cjs` kanonik kökü ondan alır
  (`path.join(kok, 'tools', 'wrongstack-mcp', 'posta-kutusu.cjs')`, yine değişkenli yol); yalnız UUID oturum kimliğinde çalışır, test UUID olmayan kimlik verir. İki yolun içeriği testin sonucunu değiştirebilecek bir dala girilmediği için
  süzgece alınmadı; bu bir ölçüm sınırıdır, kanıt değil: test bu dallara girecek biçimde genişletilirse süzgeç ve bu satır birlikte güncellenir.

**Görünen yüz.** Zamanlı koşunun kırmızısı ya da sessizce ölmesi `DUNYA:` kanca satırında görünür (`.claude/hooks/dunya-durumu-satiri.cjs`,
`defter-tazelik-satiri.cjs` çağırır): yolundayken susar, kırmızıda ve ölçüm bayatlayınca konuşur. Sorgu yalnız `master` dalının koşularına
bakar (başka dalın elle koşusu master'ın kırmızısını örtmez); GitHub 404 verirse bilinen kırmızı silinmez, "ölçemedim" olarak korunur;
damgası çözülemeyen ölçüm ya da bitiş saati okunamayan başarılı koşu susmaz, "ölçülemedi" der. Taban testinin kendi satırı `TABAN:`.

## 4. `edited` aynası

PR başlığı ya da gövdesi düzenlenince (`pull_request` türü `edited`) koşan `ci` işi iki şey yapar:

- **PR kayıt kapısı HER ZAMAN koşar** (karar 187: gövdeye `Kanban:` satırı sonradan eklenince kayıt yeniden denetlenir).
- **Ağır adımlar yalnız şu üç koşulun HEPSİ sağlanırsa atlanır** (`scripts/ci/edited-ayna.cjs`): (1) aynı head SHA için bu koşudan ÖNCE başlamış
  bir TAM koşu var, (2) o tam koşu AYNI TABANI test etmiş: her tam koşu test ettiği tabanı (birleşim commit'inin birinci ebeveyni,
  `HEAD^1`) `taban izi <sha>` adlı adımın ADINA yazar ve bu koşunun tabanı o izle birebir aynıdır, (3) bu iz taşıyan tam koşuların
  HİÇBİRİ kırmızı ya da iptal değildir ve en az biri `success` ile bitmiştir (süren koşu varsa bitmesi BEKLENİR, en çok 11 dk, 30 sn
  aralıkla). Her başka durumda ve her hatada TAM koşu yapılır (fail-closed); bu yüzden yeşil bir `ci` daima gerçek bir tam yeşile
  dayanır ve bir düzenleme kırmızı bir koşuyu yeşile ÇEVİREMEZ.
- **Güvenlik incelemesi düzeltmeleri (ALT-38a, security-reviewer)**: (B1) aynı SHA'lı iki PR'dan birinin yeşili ötekinin kırmızısını örtemez
  ve `gh pr edit --base` ile taban değişince test edilmemiş birleşim atlatılamaz: taban SHA eşitliği şart, `changes.base` doluysa doğrudan
  TAM. (B2) karar betiği PR'ın KENDİ kopyasından değil TABANDAN (`git show HEAD^1:scripts/ci/edited-ayna.cjs`) koşar, taban kopyası yoksa
  TAM; PR `scripts/ci/`, `.github/workflows/`, `vitest.config.ts` ya da `package.json`'a dokunuyorsa betik kendisi TAM der; birleşim
  commit'inin ikinci ebeveyni PR başı değilse TAM. (B4) iz taşıyan tam koşulardan herhangi biri başarısızsa TAM. (B5) biten koşunun
  işleri bir kez okunur; bekleme turu yalnız koşu listesini sorgular (GITHUB_TOKEN bütçesi saatte 1000 istek).
- `edited` ayrı `concurrency` grubundadır: koşan TAM koşuyu iptal etmez.
- **Önbellek ıskasında ayna da kurulum yapar (ALT-241)**: kurulum yalnız pnpm önbelleği isabet ettiyse atlanır; ıskada kurulum atlanırsa
  `setup-node` iş sonunda var olmayan depoyu kaydetmeye çalışıp işi kırmızı yapar (kilit değişen PR, 1-2 Aralık 2026). Öteki ağır adımlar yine atlanır.
- **Güven sınırı.** İş akışı dosyasını (`ci.yml`) değiştiren bir PR bu korumaları da değiştirebilir; onu mekanik bir kapı değil kod
  incelemesi yakalar. `CODEOWNERS` bugün boş: `.github/workflows/`, `scripts/ci/` ve `vitest.config.ts` için sahip atanması OPS'a
  önerilmiştir (depo yönetişimi, bu cetvelin kararı değil).

**Yasaklar** (hepsi `INV-CI-EDITED-1` ile ölçülür): `ci` işine iş düzeyinde `if:` konmaz (atlanan iş "başarılı" sayılır, zorunlu kontrol
hiçbir şey koşmadan yeşil görünür); işin adı `ci` DEĞİŞMEZ (zorunlu kontrol bu ada bağlı); izinler yalnız okuma (`contents`, `actions`,
`pull-requests`), yazma yok; kayıt kapısı, döküm kapısı (ALT-39), checkout, taban izi ve pnpm/Node kurulum adımları atlama koşulu taşımaz (ağır adımlar: Deno
kurulumu, bağımlılık kurulumu, lint, tip denetimi, Deno ve Edge kapıları, gizli bilgi taraması, test, derleme); iz adımlarının koşulu yalnız
`pull_request` olayıdır (bir `edited` koşulu iz yazmayı keserdi); checkout tam geçmişle gelir (`fetch-depth: 0`, `HEAD^1` için şart);
her yeni adım "ağır mı, hep koşan mı" diye sınıflandırılmadan eklenemez.

### 4.1 Değişiklik sınıfı: siteye dokunmayan PR'da Build ve e2e atlanır (ALT-38c, karar 296 ve 297)

**Ne.** `scripts/ci/degisiklik-sinifi.cjs` PR'ın değişen dosyalarını (`git diff HEAD^1 HEAD`) sınıflar: `belge` (docs/, .claude/, .agent/, kök `*.md`),
`edge` (supabase/functions/), `betik` (scripts/ ve tools/; `scripts/ci/` ve build-sırası betikleri hariç), `karma` (birden çok dar sınıf) ya da `tam`.
Dosyaların TÜMÜ dar sınıflardaysa `ci` işinin `Build (blocking)` adımı ve `admin-smoke` işinin ağır adımları atlanır. **Test adımı HİÇBİR sınıfta atlanmaz.**

**Güvenlik yönü.** Yanlış yön HEP `tam`dır: sınıflanamayan, şüpheli, mutlak/`..`/kontrol karakterli yol, boş liste, 2000+ dosya ve her git hatası `tam` sayılır.
Koşullar yalnız daraltma yönündedir: dar küme (belge, edge, betik, karma) AÇIKÇA yazılmışsa atlanır; çıktı boş, `tam`, bilinmeyen ya da adım koşmamışsa
(push, elle koşum, hata) her şey koşar. Sınıflayıcı PR'ın kendi kopyasından değil tabandan (`git show HEAD^1:`) çıkarılıp koşar. `admin-smoke` iş düzeyinde
`if`/`needs` taşımaz: atlanan iş zorunlu kontrolde YEŞİL sayılır ve sınıf işi çökerse boşluk açılırdı; adım düzeyi koşul kullanılır, iş her durumda
`admin-smoke` adıyla koşar ve biter.

**Sınıflayıcı çökerse (INV-CI-SINIF-3).** Sınıflayıcı kendi içinde hiçbir hatayı dışarı fırlatmaz (her hata `tam` yazar, son sigortası vardır); yine de tümden çökerse
(sözdizimi hatası, bellek, sinyal) adım KIRMIZI kalmaz: `sinif=tam` yazar, `::warning::` verir ve tam paket koşar. Kırmızı kalsaydı, tabandaki sınıflayıcı bozulduğunda onu
düzelten PR de aynı bozuk kopyayı (`HEAD^1`) koşup birleşemezdi (kilitlenme). Adımın GERÇEK gövdesi testte gerçek git ve bash ile koşar: belge farkı `belge`, kod farkı `tam`,
çöken sınıflayıcı `tam`, taban kopyası yok `tam`; yedek silinirse çöken sınıflayıcı adımı kırmızı yapar (kontrol testi).

**Tanım ölçülür (INV-CI-SINIF-2).** "Siteye dokunmayan" elle listeye değil ölçüme dayanır: derleme girdisi (src/ ve kök ayar dosyaları) src/ ve public/ DIŞINA bir
dosya aktarırsa ya da dosya sisteminden okursa o hedef `tam` olmak zorundadır; `package.json`ın build, lint, test, type-check ve prepare betiklerinin çağırdığı
`scripts/` dosyaları (`assert-node-major.mjs`, `setup-hooks.mjs`) tam yol girdisiyle `tam`dır; atlanabilen e2e işinin çağırdığı betikler `scripts/ci/` altındadır.
2026-10-07 ölçümü: 738 dosya tarandı, src/ dışına aktarma yok, `next.config.mjs` yalnız src/ okur.

**Neden Test atlanmıyor.** Test süresinin %90'ı dosya okuyan conformance testleridir ve belge ya da betik değişikliğinden etkilenebilir; saf kod testlerinin payı %6,7'dir
(yaklaşık 20 sn). İnce seçim karar 308 ile ayrı işte yapılır (okunan yollardan otomatik tetik haritası, `vitest related`, güvenlik ağı: master push ve gece tam koşusu).

**Önbellekler.** Next.js derleme önbelleği (`.next/cache`, Build ile AYNI koşul) ve Node V8 bayt kodu önbelleği (`NODE_COMPILE_CACHE`, yalnız Test adımı) yalnız hızdır;
girdileri içerik özetiyle doğrulanır, sonucu değiştirmez.

### 4.2 Test shard'ları: PR'da testler paralel işlerde koşar (ALT-38c-2)

**Neden.** `ci` işinin Test adımı tek işte yaklaşık 4:30-6:30 dk sürüyordu (ALT-38c ölçümü, 2026-10-06; süre payının %90'ı dosya okuyan conformance kapılarıdır); belge ya da kod PR'ının zorunlu kontrolü bu süre kadar bekliyordu.
Testler birbirinden bağımsız dosyalar olduğundan paralel koşabilir. Vitest'in kendi `--shard=i/N`'i dosya SAYISINA böler; tek dosyası 130 sn süren kanca testleri olduğundan dengesiz kalır.
Bu yüzden her dosya bilinen süresiyle (`scripts/ci/test-sureleri.json`, yerel ölçüm) en az yüklü parçaya atanır.

**Tasarım.**

- `pull_request` olayında (`edited` HARİÇ) `ci` işindeki `Test` adımı KAPALIDIR; dört `test-shard (i/4)` işi paralel koşar. Her iş `node scripts/ci/test-shard.cjs --shard i --toplam 4` ile
  `vitest list --filesOnly --json` çıktısını (koşan paketin kendi listesi, `dislan` kipi dahil) süreye göre LPT ile böler, kendi parçasını yazar; `VENTHUB_TEST_SHARD_DOSYALARI` ile `vitest.config.ts`
  `include`ı o parçaya sınırlanır. Aynı girdi her işte aynı bölmeyi üretir (ortak durum yok). Ölçüm (yerel, 2026-10-07, `dislan` kipi): 625 dosya (+1 dünya durumu dosyası = tam paket 626), parçalar 154/157/157/157 dosya, birleşim = liste, kesişim 0, en yüklü/ortalama 1,00.
- `ci` işinin SON adımı "Test shard sonuçları (bekle ve doğrula)" (`scripts/ci/test-shard-bekle.cjs`), AYNI koşunun AYNI denemesinin (`run_id` + `run_attempt`) `test-shard (i/N)` işlerinin HEPSİ `success`
  olmadan yeşil vermez. Lint, tip, Deno kapıları ve Build shard'larla ÜST ÜSTE koşar, bu yüzden bekleme en sondadır. ALT-80: Lint ayrıca Build ile PARALEL koşar; "Lint (arka planda başlat)" `eslint .`i `scripts/ci/arka-plan.sh` ile başlatır ve hemen döner, KAPI Build'ten sonra ve shard beklemesinden ÖNCE gelen "Lint sonucu (bekle, blocking)" adımıdır (komutun kendi çıkış kodunu taşır; `|| true` ve `continue-on-error` yoktur, `!cancelled()` ile Build kırmızıyken de koşar). `next build`in kendi lint ve tip aşaması kapatılmadı. Kazanç ölçülmedi: PR açılınca `ci` süresinden okunur (hedef kod PR bekleme medyanı 4:35 → ≤4:00, §8). Kapı: INV-CI-EDITED-1. Zorunlu kontrol `ci` adıdır; `needs`'li ayrı bir toplayıcı iş YOKTUR
  (`ci`yi bölmek `edited` aynasını ve testlerini yeniden yazdırırdı, aynası `ci` işinin adımlarını okur).
- master push, elle koşum ve `edited` koşusunda `Test` `ci` içinde eskisi gibi TAM koşar (`Test`in koşulu shard olayının tersidir: `... && !(github.event_name == 'pull_request' && github.event.action != 'edited')`).
  Böylece her olayda testler TAM BİR yerde koşar: PR'da shard'larda, öteki olaylarda `ci` içinde.

**Güvenlik yönü: her belirsizlik KIRMIZIDIR.**

- Kırmızı, iptal, atlanan ya da başka her bitmiş sonuç `success` değilse kırmızıdır ve kalan shard'lar beklenmeden hemen kırmızı verilir. Beklenen N shard'dan eksik olan (45 sn listeleme gecikmesi
  toleransından sonra), fazladan ya da aynı adı taşıyan iş, 1500 sn zaman aşımı, üst üste 3 kez okunamayan API ve geçersiz ortam kırmızıdır; doğrulanamayan shard yeşil sayılmaz.
- Dağıtıcı ya doğru böler ya kırmızı verir: her dosya TAM BİR parçaya girer (birleşim = `vitest list`, kesişim 0); boş parça, tekrar eden dosya, geçersiz N, kök dışı ya da `..` içeren yol, boş liste,
  bozuk süre dosyası ve çalışmayan `vitest list` çıkış kodu 1 verir. Süresi yazılmamış (yeni) dosya varsayılan ağırlıkla dağıtılır: kapsam kaybı sıfır.
- Shard'ların Test adımı yalnız §4.3'teki seçim koşuluyla (TAM beklenen satır: seçim kendiliğinden boş değilse ve parçaya test düştüyse koşar) atlanabilir; başka `if`, `continue-on-error`, `|| true` taşımaz; kabuk açık `bash` (pipefail, `| tee` kırmızıyı yutmaz); `--shard "$SHARD"` matrix numarasını taşır, `--toplam`, matrix
  sayısı, `ci`nin `SHARD_TOPLAM`ı ve iş adındaki `/N` AYNI sayıdır. Dünya durumu testleri shard'larda `dislan` kipiyle dışarıda kalır (§3): kapsam kanıtı shard'lar ∪ dünya durumu listesi = tam paket.

**Yeniden koşum kuralı.** Bekleyici yalnız bu denemenin (`run_attempt`) iş listesine bakar; önceki denemenin yeşili bu denemeye TAŞINMAZ. Kısmi yeniden koşumda (yalnız kırmızı işler yeniden koşturulunca) iş listesinde
görünmeyen shard "eksik" sayılır ve `ci` KIRMIZI olur: çare "Re-run all jobs" (ya da yeni commit). Bu bilinçli fail-closed seçimdir: eksik kanıt yeşil sayılmaz.

**Sayıyı değiştirmek.** Shard sayısı dört yerde yazılıdır (matrix, `--toplam`, `ci`nin `SHARD_TOPLAM`ı, iş adındaki `/N`) ve `INV-CI-SHARD-1` hepsinin eşitliğini ölçer (adım adındaki `/N` yalnız etikettir).
Sayı değişince bölme otomatik uyar; denge `INV-CI-SHARD-2`de en yüklü/ortalama <= 1,25 olarak ölçülür. Yeni ağır test dosyası eklenince `scripts/ci/test-sureleri.json`a süresi yazılırsa denge korunur;
yazılmazsa dosya varsayılan ağırlıkla yine bir parçaya girer (kapsam kaybı olmaz, yalnız denge bozulabilir).

### 4.3 Test seçimi ve belge hızlı yolu: PR'da yalnız değişenle ilgili testler koşar (ALT-38e, karar 308)

**Neden.** PR'da her seferinde ~626 test dosyası koşuyor, belge PR'ının `ci`si de kurulum, Lint, tip ve Deno kapılarını bekliyordu. Çoğu testin girdisi bellidir (içe aktardığı kod ya da koşarken okuduğu dosya); okumadığı bir belge değişince sonucu değişemez.

**Seçici ve harita.** `scripts/ci/test-sec.cjs` (karar mantığı ALT-38d) PR'ın değişen dosyalarından (`git diff HEAD^1 HEAD`) koşacak testleri seçer: küresel dosya (kilit, paket, yapılandırma, iş akışı, `scripts/ci/`, migration) ya da haritanın bilmediği kök `tam`dır; değişen test dosyası seçilir;
`vitest related` (içe aktarma grafiği) ile ölçülmüş harita (`scripts/ci/test-haritasi.json`: testin koşarken okuduğu dosya/dizin) birleşir; haritada kaydı olmayan, bayat ya da `belirsiz` işaretli test HER ZAMAN koşar. Şüphede, hatada ve okunamayan çıktıda `tam`.

**Bağlama: YALNIZ `test-shard` işlerinde.** Seçici `ci` içinde, master push, elle koşum, `edited` ve zamanlı koşuda HİÇ çalışmaz (o olaylarda tam paket koşar: `ci`nin Test'i ve `dunya-durumu.yml`). Seçici, haritası ve sınıflayıcısı (`degisiklik-sinifi.cjs`: seçici onu önce kendi yanından, yoksa checkout'tan yükler; yanında olmazsa PR'ın kopyası kurulumdan ÖNCE seçici sürecinde koşardı) PR'ın kendi kopyasından değil TABANDAN (`git show HEAD^1:`) çıkarılıp
`$RUNNER_TEMP/secici/` altında koşar: PR'ın seçici kopyası koşmaz; üçünden biri tabanda yoksa (ilk PR) `tam`. İki geçiş vardır: (1) kurulumdan ÖNCE `--vitestsiz` (vitest açılmaz; yalnız `.md`/`.csv` gibi içe aktarılamaz dosyalar değiştiyse kendisi cevap verir, değilse `tam=true` yazar);
seçim kendiliğinden BOŞSA (`tam=false` ve `secilen-sayisi=0`: adım bunu SON satırında `bos=true` diye yazar, başka her durumda `bos=false`) Deno, kurulum, V8 önbelleği, ikinci geçiş, dağıtım ve Test atlanır ve iş saniyeler içinde yeşil biter; (2) kurulumdan sonra vitest'li geçiş nihai seçimi verir (vitest'in kendi listesi ve `related` grafiği). Dağıtıcı (`test-shard.cjs --secim ...`)
yalnız ikinci geçişin çıktısını okur ve doğrular; bölmeyi HER ZAMAN `vitest list`in tam listesi üzerinde (aynı LPT) yapar ve her iş kendi parçasını seçimle SÜZER (tüm işler seçimdeyse birleşim = seçim, kesişim 0). Neden: dört shard işi seçimi birbirinden bağımsız hesaplar;
biri tam'a düşerse (seçici çöktü, ikinci geçiş kesildi) ve bölme seçim üstünde olsaydı bölmeler ayrışır, seçilen testler hiçbir işte koşmazdı (gerçek seçimlerde bir iş tam'a düşünce 59 seçilenden 11-12, 131 seçilenden 22-27 test hiçbir işte koşmuyordu); tam listede bölününce birleşim her kombinasyonda ⊇ seçim. Bedel: seçilenler
parçalara seçimin kendi LPT'sine göre değil tam listeninkine göre dağılır; 2026-10-07 ölçümünde belge ve kod PR'larında seçilenin en yüklü/ortalama oranı 1,8-2,0 (seçimin kendi bölmesinde 1,0). Dengeyi bozmayan çözüm seçimi tek yerde (ayrı iş) yapmaktır; ölçüm gerektirirse ayrı iştir.
Parçaya hiç test düşmezse (seçim az ya da başka parçada) `kos=false` yazar ve o parçada vitest koşmaz. Lifecycle betikleri YALNIZ shard kurulumunda kapalıdır (`--ignore-scripts`): kökün `postinstall`ı `tsc --noEmit` koşturur (~20 sn, her shard'da),
testler onu kullanmaz; tip denetimi `ci` işindedir ve orada kurulum DEĞİŞMEZ.

**Güvenlik yönü: seçim yalnız DARALTIR.** Dağıtıcıda `tam` harfi harfine `false`, seçilen sayısı geçerli bir tam sayı ve dosyadaki satır sayısına eşit, her yol geçerli ve diskte var, tekrar yok, seçilenin her dosyası `vitest list`te olmalı; biri tutmazsa tam paket dağıtılır ve `::warning::` yazılır.
Seçici çökerse adım kırmızı olmaz `tam=true` yazar (tabandaki seçici bozulursa onu düzelten PR kilitlenmesin; seçici kendisi asla `tam=false` yazamaz). Kurulum/Test koşulları adımın yazdığı `bos` çıktısını `!= 'true'` ile okur: çıktı eksik, boş ya da başka bir değerse KOŞAR. Seçicinin ham çıktısı koşulda KULLANILMAZ: GitHub eşitsiz türleri sayıya çevirir (null ve `'0'` ikisi de 0), bu yüzden `secilen-sayisi != '0'` yarım çıktıda (`tam=false`, sayı yok) kurulumu ve Test'i sessizce atlatırdı. Tam modda boş parça hâlâ kırmızıdır; boş parça yalnız geçerli seçim modunda meşrudur.
Seçici çıktısı dağıtıcıya argüman olarak verilir, ortam değişkeni olarak testlerin adımına GİRMEZ (canlı ders #1741: Test adımının ortamı alt süreçlere miras kalır).

**Belge hızlı yolu (`ci` işi).** Sınıf `belge` iken `ci` içinde kurulum (yalnız pnpm deposu önbelleği İSABET ettiyse: `setup-node`'un `cache-hit` çıktısı), Lint, tip, Deno ve edge kapıları ve V8 önbelleği atlanır; PR kayıt kapısı, Secret guard, Döküm kapısı (`.csv` dökümü hızlı yola girer), taban izi ve sınıf adımı HEP koşar. `belge` sınıfı tek başına YETMEZ: `.claude/` ve `docs/` altındaki `.cjs`/`.mjs` dosyaları da `belge`dir ama
`eslint .` onları tarar (2026-10-07 ölçümü: `.claude/hooks/*.cjs` ignore edilmiyor; 52 `.cjs` + 11 `.mjs` belge dizinlerinde), `.ts`/`.tsx` tsc'nin girdisidir, JSON'u bir test içe aktarırsa tip denetimi değişir. Bu yüzden `Hızlı yol` adımı git'in kendi yol süzgeciyle (`:(exclude,glob)**/*.md`, `.txt`, `.csv`) yalnız bu üç uzantıdaki farkta
`belge=true` yazar; dışarıda kalan tek bir fark (kod, JSON, silinen ya da taşınan kod dosyası, boş fark, git hatası) çıktıyı YAZMAZ ve her kapı koşar. `edited` koşusunda adım hiç açılmaz (o koşuda `ci`nin Test'i kuruluma ihtiyaç duyar). Kod kapıları çıktıyı `!= 'true'` ile okur.

**Belge PR'ında kazanç nereden gelir.** Belirsiz testler (alt38d ölçümü, 2026-10-07: 41 test; harita 2026-10-08: 50 test) her PR'da koşar; bu yüzden belge PR'ında bile seçim boş kalmaz, shard'lar kurulum yapar ve boş seçim yolu savunmadır. Bu işin kendi testlerinden beşi alt süreç (bash, git, esbuild) başlattığı için bu kümeye girer; en ağır üçü yerelde (Windows) 18-31 sn sürer ve süreleri `test-sureleri.json`da yazılıdır (yazılmasa dağıtıcı üçünü de varsayılan 0,1 sn sayıp aynı shard'a yığabilirdi). Belge hızlı yolunun kazancı `ci` işindeki kurulum, Lint, tip ve Deno atlamasıdır; `ci` son adımda shard'ları bekler, yani süre en yavaş shard'a da bağlıdır.

**Kabul edilen riskler.** (1) PR kodunun çalıştığı yerler: birinci geçiş (kurulumsuz, `bos` kararı) yalnız tabandan çıkan kodla koşar; ikinci geçişte vitest PR'ın `vitest.config.ts` ve `scripts/ci/` dosyalarını yükler ve testlerin kendisi PR kodudur. Garanti "PR'ın seçici kopyası koşmaz"dır, kötü niyetli PR'a karşı değil: `ci.yml`'i değiştirebilen PR her kapıyı değiştirebilir, kapı inceleme ve
`ci.yml`/`scripts/ci/` değişikliğinin küresel (tam) sayılmasıdır. (2) Kurulum atlanınca `setup-node`'un önbellek KAYIT adımı (iş sonunda), pnpm deposu önbelleğinde ıska varsa `Path Validation Error` ile işi kırmızı yapar (v7.0.0 kaynağı: `saveCache` hatası yakalanmaz; boş depoyu kaydetmek de önbelleği zehirlerdi). `ci` içindeki hızlı yol bunu
önler: kurulum yalnız önbellek isabetinde atlanır, ıskada koşar (en olası ıska: kilit dosyası değişip master önbelleği henüz kaydedilmemişken açılan belge PR'ı). Kalan yol: shard işindeki boş seçim (`bos=true`) kurulumu koşulsuz atlar; o yol pratikte açılmaz (belirsiz testler her PR'da seçilir) ve açılırsa
ıskada yeniden koşum çözer; `edited` aynasının kurulumu atladığı koşularda aynı yol seçimden önce de vardı.

**Dürüstçe ele alınmayanlar.** Harita bir ölçümdür (ölçümde çalışmayan kol eksik kalabilir: atlanan test `belirsiz` sayılır; master push tam koşar; haritanın gece yenilenmesi seçici cetvelindedir). Seçici ve harita tabandan geldiği için yeni seçici/harita ancak birleşince etkindir (ilk PR tam koşar). İlk ölçüm PR'ın kendi koşusundadır
(`ci` süresi: okunmayan belge, okunan belge, kod PR'ı); yerel ölçüm yalnız kurulumdur (postinstall açık 29 sn, `--ignore-scripts` 3 sn).

### 4.4 `admin-smoke` süresi: tip ve lint e2e'de kapalı, apt Build ile paralel (ALT-38f)

**Neden.** Kod PR'ında en uzun bekleyen zorunlu kontrol `admin-smoke` idi. Başlangıç ölçümü (88 başarılı koşu, 2026-10-04..07): iş medyanı 285 sn (p10 237, p90 310, en kısa 198, en uzun 640).
Adım medyanları (sn): kurulum 53 (bağımlılık kurulumu 35) · apt 15 · Build 166,5 · Playwright 39,5. Tek bir Build günlüğünde: 92 sn derleme, 51 sn "Linting and checking validity of types",
26 sn sayfa üretimi. apt adımı 3 koşuda (%3,4) 187, 339 ve 341 sn sürdü (ilk deneme 300 sn sınırını doldurdu, ikinci deneme geçti).

**İki kaldıraç.** Hiçbiri sınıf koşullarına (§4.1), iş adına (`admin-smoke`, zorunlu kontrol) ya da tarayıcı probuna dokunmaz; her adım hâlâ aynı tam koşulu taşır. Üçüncü bir kaldıraç (webpack derleme önbelleği) ölçüldü ve ÇIKARILDI (aşağıda).

1. **Tip ve lint yalnız e2e Build'inde kapalı** (`src/config/e2eHizliDerleme.mjs`, INV-E2E-HIZLI-1/2). `VENTHUB_E2E_TIP_LINT_ATLA=1`, YALNIZ `Build (real Supabase env)` adımının adım env'inde verilir ve `next.config.mjs`e
   `typescript.ignoreBuildErrors` ile `eslint.ignoreDuringBuilds` ekler (günlükte "Skipping validation of types" ve "Skipping linting"). Anahtar yok ya da tam `1` değilken yapılandırmaya HİÇBİR anahtar eklenmez
   (bugünkü ayarla birebir aynı). `ci`, Vercel, yerel derleme, package.json, vercel.json, `.env*` ve öteki iş akışları anahtarı HİÇ vermez ve vermemesi testle ölçülür. **Kapsam boşluğu yok**: tip ve lint hatası
   `ci` işinde üç yerde kırmızı verir (Lint, Type check, `Build (blocking)`) ve `ci` ile `admin-smoke` AYNI sınıf koşuluyla koşar/atlanır. **Önkoşul: `ci` zorunlu kontrol kalır.**
2. **apt adımı Build ile PARALEL** (`scripts/ci/arka-plan.sh`, cetvel `ci-runner-install-standard.md` §2.9, INV-E2E-HIZLI-3/4). `playwright install-deps` arka planda başlar, `bekle` adımı Build'ten sonra toplar; sınır 300 sn × 2'den 75 sn × 2'ye indi.
   Gerçek kapı değişmedi: tarayıcı probu `bekle`den SONRA ve fataldir.

**Çıkarılan kaldıraç: webpack derleme önbelleği (OPS hükmü 2026-10-09).** Bu PR'ın ilk sürümünde e2e'ye özgü bir `actions/cache` adımı vardı (`.next/cache/webpack`, `.rscinfo`, `.previewinfo`; anahtar öneki `e2e-nextjs-`). Ölçüm: sıcak önbellekle derleme 91 → 28-36 sn, iş 142-201 sn. Çıkarıldı, çünkü (a) kod PR'ının toplam süresini `ci` işi belirler (2026-10-07 ölçümü: `ci` işi 340 sn, `admin-smoke` zaten `ci`nin altında); `admin-smoke`u 142-201 sn'ye indirmek kod PR'ı toplamına en çok ~40 sn kazandırır; (b) depo önbellek kotası 10 GB'ın 9,94 GB'ında (55 giriş) ve her e2e anahtarı yaklaşık 137 MB ekler: kazanç küçük, kota riski gerçek. Önbellek yalnız hız olduğundan çıkarılması kapıyı değiştirmez. Yeniden eklemek yeni karar ister (kaydı yalnız master push'a çevirip PR'da yalnız geri yüklemek bir seçenekti). Ölçüm kaydı aşağıda kalır.

**Ölçüm** (PR #1742, gerçek CI koşuları, aynı iş, sn). Her sütunda tek tek koşular yazılır: GitHub koşucusunun hızı koşudan koşuya ±%30 oynar (önceki 88 koşuda iş toplamı 198-313, ilk bağımlılık kurulumu 25-45 sn),
bu yüzden tek koşuyu medyanla kıyaslamak yanıltır; aynı koşucu hızı için kurulum satırına bakılır. SOĞUK sütunlar (önbellek yok) bu PR'da KALAN iki kaldıracı temsil eder; SICAK sütunlar ÇIKARILAN webpack önbelleğini de içerir. SOĞUK koşulardaki 'diğer' satırının 5-6 sn'si önbellek kaydıdır; önbelleksiz hâlde yoktur.

| | önceki medyan (88 koşu) | SOĞUK (önbellek yok): koşu 1 · koşu 3 | SICAK (aynı anahtar, kaynak değişmeden): koşu 4 · koşu 5 · koşu 6 |
|---|---|---|---|
| **iş toplamı** | **285** (p10 237, p90 310) | **241 · 180** | **201 · 142 · 174** |
| kurulum (iş başlatma, checkout, pnpm, Node, bağımlılık) | 53 | 53 · 39 | 55 · 39 · 49 |
| tarayıcı + sistem bağımlılıkları (apt dahil) | 20 (apt 15; 3 koşuda 187-341) | 7 · 3 | 7 · 5 · 4 |
| Build | 166,5 | 128 · 92 | 76 · 62 · 73 |
| ↳ webpack derleme (günlükteki "Compiled successfully") | 92 | 91 · 66 | 31,6 · 28,1 · 36,1 |
| Playwright testi | 39,5 | 43 · 37 | 56 · 32 · 44 |
| diğer (adım sonrası, önbellek kaydı) | 1 | 6 · 5 | 3 · 1 · 2 |

Kaldıraç başına (koşu içi, günlükten): **tip ve lint kapalı** Build'ten ~40 sn düşürür (derleme 91 sn aynı, "Linting and checking" aşaması hiç koşmaz); **apt paralel** adımı iş süresinden çıkarır (arka planda 15-19 sn
sürdü, `bekle` adımında bekleme 0 sn, derleme süresi etkilenmedi); ÇIKARILAN **webpack önbelleği** derlemeyi 91 → 28-36 sn'ye indiriyordu (yalnız `.rscinfo` ile birlikte; yalnız `webpack/` saklanan ilk sürümde derleme 91 → 89 sn, iş 228 sn).
**Sonuç (kalan iki kaldıraç = SOĞUK sütunlar):** önbelleksiz iki koşuda iş 241 ve 180 sn (önceki medyan 285), ikisi de `ci`den (252 sn) kısa; çıkarılan kaldıraçla (SICAK) 142-201 sn idi. İki koşu küçük bir örnektir. Apt takılması (%3,4) bu 6 koşuda
tetiklenmedi: kuyruğun kesilmesi mekanizma ve test olarak kanıtlı, canlıda ÖLÇÜLMEDİ.

**Güvenlik yönü.** (a) Anahtar yanlış yere sızarsa `ci`/Vercel/yerel derleme tipsiz kalırdı: `INV-E2E-HIZLI-2` anahtarın adım düzeyi dışında hiçbir yerde olmadığını ölçer. (b) apt arka planda ölürse `bekle` komutu ön planda yeniden
koşar; bekleme süresi dolarsa komut öldürülmez ve kapıyı prob verir.

## 5. Kapılar ve görünen yüzler

| Kapı | Dosya | Neyi ölçer |
|---|---|---|
| `INV-CI-SINIF-1` | `ci-degisiklik-sinifi.test.ts` | sınıf kararının iki iş akışına bağı: dar küme sınıflayıcıdan türer ve `tam` içermez; YALNIZ `Build (blocking)` ve Next.js önbelleği sınıfı okur (Test ve öteki kapılar okumaz); `admin-smoke` iş düzeyinde `if`/`needs` taşımaz; her ağır e2e adımı tam koşulu taşır; iki sınıf adımı birebir aynı ve tabandan çıkarılır |
| `INV-CI-SINIF-2` | `ci-degisiklik-sinifi.test.ts` | "siteye dokunmayan" tanımının ölçümü: derleme girdisinin src/ ve public/ dışına giden her kenarı `tam`; dosya okuyan derleme girdisi yalnız bilinen iki dosya; package.json CI hattı betikleri ve e2e işinin betikleri `tam` |
| `INV-CI-SINIF-3` | `ci-degisiklik-sinifi.test.ts` | sınıf adımının GERÇEK gövdesi gerçek git ve bash ile koşar: belge farkı `belge`, kod farkı `tam`; sınıflayıcı çökerse adım kırmızı olmaz `sinif=tam` yazar (yedek silinirse kırmızı: kontrol testi); taban kopyası yoksa `tam`. bash yoksa atlanır, CI'da (ubuntu) her zaman koşar |
| `INV-TEST-KOSU-1` | `test-kosu-kapsami.test.ts`, `dunya-durumu.test.ts` | her test dosyası bir yerde koşar; listedeki her kaydın dosyası var, gerekçesi ve kanıtı dolu, yeni yeri `zamanli` içeriyor; `dislan` kümesi PR listesi ∩ taban listesi; yol süzgeci tabandan okunur, süzgeç yolları diskte var ve türü uyuşuyor, okunamayan (ve git'ten boş gelen) değişen dosya testi dışlamaz, `yalniz` kipinde süzgeç yok, kayıt şekli kapalı (bilinmeyen alan hata); iki süzgeçli kayıt ADIYLA süzgeç taşır ve bugünkü girdi dizinlerini kapsar, `session-board.cjs` grafı süzgeç içinde kalır, `dislan` yüklemesi tek `dışlanan/tutulan/değişen` özet satırı yazar (§3); koruyucu testler listeye giremez; `ci` işinin Test adımı `dislan` kipini yalnız `pull_request`te verir; zamanlı iş akışı `yalniz` kipinde ve `schedule` ile koşar |
| `INV-CI-EDITED-1` | `ci-edited-ayna.test.ts` | aynanın `ci.yml`'ye bağlantısı: ağır adımlar atlama koşulu taşır, hep koşan adımlar (kayıt kapısı, taban izi) taşımaz, iz adımı adı ve sırası, ayna adımı kayıt kapısından sonra ve karar betiğini TABAN kopyasından koşturur, `edited` ayrı grupta, izinler en az, tam geçmiş |
| `INV-CI-EDITED-2` | `edited-ayna.test.ts` | aynanın karar mantığı ve GitHub çağrısının biçimi: atla yalnız aynı head ve AYNI taban izli tam koşu `success` iken; taban değişti, mekanizmaya dokunuldu, merge-ref biçimi bozuk ya da iz yoksa TAM; çağrı bütçesi |
| `INV-DUNYA-SATIRI-1` | `dunya-durumu-satiri.test.ts` | kanca satırı: yalnız `master` sorgusu, eşikler, ölçüm hatasında ve 404'te bilinen kırmızının korunması, çözülemeyen damganın susmaması, dış metnin satıra girmemesi, kancaya bağlantı |
| `INV-CI-SHARD-1` | `ci-test-shard.test.ts` | `test-shard` işinin ve `ci` bekleme adımının `ci.yml` bağı: iş yalnız `pull_request` (edited hariç) koşar, `needs`/`continue-on-error`/`environment` yok, `fail-fast: false`, kabuk `bash`, adımlarda `if`/`continue-on-error`/hata yutma yok; matrix sayısı = `--toplam` = `SHARD_TOPLAM` = iş adındaki `/N` ve bekleyicinin beklediği adlar; `--shard "$SHARD"`, `dislan`, `VENTHUB_TEST_SHARD_DOSYALARI`; bekleme adımı `ci`nin SON adımı (`if`, ortam, `run` tam eşitlik, `KOSU_DENEME` dahil); `ci` Test koşulu shard olayının tersi; `actions: read`; YAML'ın verdiği ortamla bekleyici sahte API'de çalışır; ALT-38e ile dağıtım ve Test ayrı adımdır (Test'in ortamı yalnız `VENTHUB_DUNYA_DURUMU` ve `NODE_COMPILE_CACHE`, `SHARD`/`SECIM_*` yalnız dağıtım adımında) ve `if` yalnız bilinen adımlarda TAM beklenen satırla serbesttir. Sabotaj tablosu: 77 bozulma yakalanır |
| `INV-CI-SHARD-2` | `ci-test-shard.test.ts`, `test-shard.test.ts`, `test-shard-bekle.test.ts` | bölmenin KAPSAMI gerçek `vitest list` ile: birleşim = liste, kesişim 0, her parça dolu, en yüklü/ortalama <= 1,25, belirlenimli ve girdi sırasından bağımsız, süresi bilinmeyen dosya da dağıtılır; shard'lar ∪ dünya durumu listesi = tam paket; `VENTHUB_TEST_SHARD_DOSYALARI` ile gerçek `vitest list` her parça için TAM o parçayı döner; özel karakterli yollar düz metin eşleşir. Birim: dağıtıcının ve bekleyicinin karar tabloları, her hata kırmızı |
| `INV-CI-SECIM-1` | `ci-test-secimi.test.ts`, `ci-test-secimi-ifade.test.ts` (pinler: `ci-edited-ayna.test.ts`, `ci-test-shard.test.ts`, `ci-degisiklik-sinifi.test.ts`) | test seçiminin ve belge hızlı yolunun `ci.yml` bağı: seçici, harita ve sınıflayıcı YALNIZ `test-shard` işinde ve TABANDAN (`git show HEAD^1:`; PR kopyası, `HEAD:`, `HEAD^2:` ve çalışma ağacından harita yasak; sınıflayıcı seçicinin yanına konur, aksi hâlde seçici onu PR'dan yükler), seçim adımlarının GÖVDESİ tam eşitlik ve anlamsal değişmezler (tek `node`, `--kok`/`--harita`/`--cikti`, `--vitestsiz` yalnız birinci geçişte, çökme yedeği, seçici kendisi `tam=false` yazamaz; `bos` kararı yalnız birinci geçişte, seçicinin SON `tam`/`secilen-sayisi` değerinden, çökme yedeğinden SONRA ve gövdenin SON satırında); ifade doğruluk tablosu GERÇEK `if` metninden GitHub'ın tür dönüşümüyle değerlendirilir (kurulum/Test YALNIZ `bos` TAM `true` iken kapanır; çıktı eksik/boş/`false`/başka değer KOŞAR; eski `secilen-sayisi != '0'` biçimi yarım çıktıda ATLATIRDI); ÖLÇÜM (hızlı yolun dayanağı): tsconfig `include` yalnız .ts/.tsx, eslint yapılandırması docs/md/txt/csv okumaz, deno check kaynakları md/txt/csv içe aktarmaz; `ci`, öteki iş akışları ve `vitest.config.ts` seçiciyi bilmez (edited, push, elle koşum, zamanlı koşu tam); hızlı yol adımı (koşul, kimlik, sıra, çıktı tek yerde `belge=true`, yol süzgeci yalnız md/txt/csv) ve sekiz kod kapısının koşulu TAM eşitlik (kurulum: yalnız `cache-hit` isabetinde atlanır, `Setup Node` `id: node`); kayıt kapısı, Secret guard, Döküm kapısı, `ci` Test'i, Build ve bekleme adımı hızlı yolu OKUMAZ; shard kurulumu `--ignore-scripts`, `ci` kurulumu DEĞİŞMEZ; dağıtım adımı `id: dagit`; `ci` ve `test-shard` işlerinde iş akışı/iş düzeyinde `env:` ve adım düzeyinde `shell:`/`working-directory:` yasak (alt süreçlere sızıntı, pipefail kaybı). Sabotaj tablosu: 63 bozulma yakalanır |
| `INV-CI-SECIM-2` | `ci-test-secimi-kapsam.test.ts`, `ci-test-secimi-hizli.test.ts`, `ci-test-secimi-uyum.test.ts`, `test-shard-secim.test.ts` | UYUM (seçici ve harita repoda varsa; yoksa atlanır): GERÇEK seçicinin çıktısı dağıtıcıda uygulanır ya da seçici tam dediyse tam dağıtılır, dağıtıcı çıktıyı REDDETMEZ (uyarı yok: sözleşme kaymadı), kurulumsuz geçiş nihai geçişin üst kümesidir. DAVRANIŞ (gerçek bash + gerçek git + tabandan sahte seçici): taban kopyası koşar PR kopyası ASLA, kopya yoksa `tam=true`, seçici çökerse kırmızı olmaz `tam=true`; `bos=true` YALNIZ seçicinin SON `tam=false` VE `secilen-sayisi=0` değerinde yazılır, sessiz, yarım çıktılı, boş yazıp çöken ya da kendi `bos`unu yazan seçicide `bos=false` ve koşullar KOŞAR; hızlı yol yalnız md/txt/csv farkında `belge=true` (Türkçe ad, silinen belge dahil), `.cjs`/`.mjs`/`.ts`/`.json`/silinen-taşınan kod/boş fark/git hatasında çıktı YOK. KAPSAM (gerçek `vitest list`, kip `dislan`): tam ise birleşim = liste; seçim (K = 0, 1, 3, 37, 200, tümü) ise birleşim = seçim, kesişim 0, boş parça `[]` + `kos=false`; KARMA KİP: dört işin her tam/seçim kombinasyonunda (K = 1, 5, 60, 150) birleşim ⊇ seçim, kesişim 0 (bölme tam listede, seçim parçayı süzer); seçilen vitest listesinde yoksa TAM; gerçek `include` bağı; ci.yml'deki GERÇEK dağıtım komutu bash'te koşar. Birim: seçici çıktısı doğrulaması (tutarsız sayı, geçersiz yol, tekrar, diskte yok = TAM), boş seçimde `vitest list` ÇAĞRILMAZ, tam modda boş parça kırmızı |
| `INV-CI-SECIM-3` | `ci-test-secimi-uygulama.test.ts` | YEREL kip (`pnpm test:ilgili`) `apps/<ad>/` değişikliğini o uygulamanın KENDİ vitest'inde seçer (ALT-303): uygulama seçimi = değişen test dosyaları ∪ uygulamanın `related` grafiği ∪ dosya sistemini okuyan testler (statik tarama `FS_OKUMA_DESENI`: `related` bunları görmez); küresel girdi (package.json, tsconfig*.json, vitest*) ve silinmiş kod dosyası, `related` hatası ve oturum hatası uygulamanın TÜM testlerini seçer; kökte değişiklik yoksa kök seçimi atlanır (TAM yazılmaz), `vitest.config.*` olmayan uygulama açık UYARI verir; iki bölüm ayrı yazılır, çıkış kodu ikisinin en kötüsü, kök kolu hata verse de uygulama koşar; CI kolu (`--yerel` yok) DEĞİŞMEDİ (`apps/**` orada hâlâ TAM). ZORUNLU SABOTAJ KOLU gerçek apps/site verisiyle: `i18n/sozluk/tr.ts` değişince `components/kabuk/sozluk-sizma.test.ts` seçilir; dosya sistemi taraması kapanınca (enjekte ve kaynakta) kol KIRMIZI. Sabotaj tablosu: seçicinin kaynağına konan 26 tek hata en az bir senaryoyu kırmızıya çevirir |
| `INV-CI-SECIM-4` | `ci-test-secimi-sahte.test.ts` | `pnpm test:ilgili` (kök ve uygulama) değişen kod dosyasını `vi.mock`/`vi.doMock`/`vi.unmock`/`vi.doUnmock`/`vi.mock(import(...))` ile SAHTELEYEN testleri de seçer (ALT-503): `vitest related` grafiğinde sahteleyen test → modül kenarı yoktur, harita da sahte modülü okumaz; #4219'da yükleyiciye export bağlanınca iki sayfa testi (53 örnek) yalnız CI'da düştü. Çözüm göreli ve `@/` belirteçlerini ele alır (kökte `src/`, uygulamada uygulama kökü), uzantı ve `/index` atılır, paket adları kapsam dışı; kaynağı okunamayan test güvenli tarafta seçilir. Bilinen sınır: belirteç değişken/şablonluysa ya da sahteyi bir yardımcı dosya kuruyorsa görülmez. Gerçek `calistir` koşusu iki yükleyicinin `kaynakOku` verdiğini ölçer; sabotaj tablosu: 16 tek hata en az bir senaryoyu kırmızıya çevirir |
| `INV-TEST-KARNE-1` | `test-karnesi-yapisi.test.ts` | en yeni `docs/audits/test-karnesi-*.json` YAPISAL olarak tutarlıdır (§7.5): sürüm, tarih, sayı ve kayıt tekrarı; her kayıtta sekiz soru bloğu; `olculmedi` nedensiz yazılamaz; sabotajı `UYGULANAMADI`/`TABAN_ATLANDI` olan kayıt "ölçüldü" olamaz; ölçülmemiş test `KORU` önerisi alamaz; 8. sorunun kaynak, tetik ve yer alanları geçerli; `scripts/ci/dunya-durumu-testleri.json`daki HER test karnede yeni yeriyle görünür; kanarya (300+ kayıt). Sabotaj: yedi bozulma yolu yakalanır. Karne tazeliği bilerek ölçülmez (§7.5) |
| `INV-TEST-KARNE-2` | `ci-gecmis.test.ts` | CI geçmişi toplayıcısı (`ci-gecmis.cjs`): GitHub günlüğündeki iki renk biçimi (gerçek ESC ve iki karakterlik `^[` metni) soyulur; başarısız test dosyaları ayıklanır; `created=` pencereleri `total_count` ile doğrulanır, sayfalama sınırı uyarı verir; bayrak tablosu ve sayısal bayrakların tamsayı olması; süre örneği en yeni N başarılı koşu; `gh` çağrısının kendisi (URL, sayfa, bayrak) sahte GitHub'da assert edilir, kırmızı koşuda günlük çekilir; eşzamanlılık sınırı ve yeniden deneme; kullanım hatasında `gh` ÇAĞRILMAZ, çıkış kodu 1 |
| `INV-TEST-KARNE-3` | `sabotaj.test.ts` | Bozma koşucusunun (`sabotaj.cjs`) güvenlik vaadi: plan doğrulama ve hedef reddi (`.git`, `node_modules`, sınanan testin kendisi, depo dışı); hüküm tablosu (yakalanırsa KIRMIZI, yakalanmazsa YESIL, sabotajsız kırmızı TABAN_KIRMIZI); gerçek git deposunda dört bozma türü uygulanır ve geri alınır (içerik byte-byte eşit, indeks temiz, art arda adımlar ters sırayla, CRLF); bağlı olmayan ana ağaç reddi ve kanıtlanamıyorsa kapalı kalma; koşucu uçtan uca sahte vitest ile: ana ağaçta çıkış 3, kirli ağaçta çıkış 2 (kirli ağaca dokunmadan), alt sürece sır ve `CLAUDE*` gitmez, boş geçici ev, zaman aşımı ve yan etki temizliği |
| `INV-TEST-KARNE-4` | `karne-uret.test.ts` | Karne üreticisinin (`karne-uret.cjs`) karar kuralları: dünya olayı kümesi (aynı test en az 3 FARKLI dalda, ardışık en çok 12 saat arayla kırmızı; eşiklerin altı, kendisi ve üstü ayrı); kırmızıdan sonra aynı dalda ne olduğu; ortam hükmü (ölçüm sinyali > imza > hiçbiri); öneri sırası (taşındı > sahte yeşil > ortam > dünya durumu adayı > kısmi koruma > çoklu koruma > ölçülmedi > koru) ve her öncelik çifti; `UYGULANAMADI` / `TABAN_ATLANDI` ölçümü `OLCULMEDI` yapar, `KORU` yapmaz; kısmi koruma `KORU` yazılmaz; aynı test için çelişen iki hüküm sessizce çözülmez, yalnız gerekçeli `yerine-gecen.json` ilanı geçer; ek yoklama ana hükmü ezmez; `statik.cjs` ve `sabotaj.cjs` ile sözleşme |
| `INV-E2E-HIZLI-1` | `e2e-hizli-derleme.test.ts` | `VENTHUB_E2E_TIP_LINT_ATLA` okuyucusu YALNIZ tam `1` açar; açıkken `typescript.ignoreBuildErrors` + `eslint.ignoreDuringBuilds` (tam iki anahtar), kapalıyken `next.config.mjs`in dışa verdiği nesnede bu anahtarlar HİÇ yok ve adresler (redirects/headers/rewrites) aynı; yeni Node sürecinde anahtar yalnız o sürecin ortamından okunur. Sabotaj: 7 gevşek okuyucu, 6 bozuk ayar üreticisi |
| `INV-E2E-HIZLI-2` | `e2e-hizli-derleme.test.ts` | anahtar YALNIZ `e2e-smoke.yml`in `Build (real Supabase env)` adımının ADIM env'inde ve değeri tam `'1'`; iş/iş akışı env'i, `$GITHUB_ENV`, başka adım, başka iş akışı (`ci.yml` dahil), package.json, vercel.json, `.env*`, `scripts/` ve Playwright/Vitest ayarlarında YOK; yazım ayrışması kırmızı. Sabotaj: 9 iş akışı bozulması + `ci.yml` + 3 yüzey |
| `INV-E2E-HIZLI-3` | `e2e-smoke-paralel-kurulum.test.ts` | `admin-smoke` adım sırası (apt Build'ten önce başlar, `bekle` Build'ten sonra ve probtan ÖNCE, prob smoke'tan önce), apt sınırı ≤ 90 sn × 2 deneme ve kemer aritmetiği, `bekle` süresi ≥ en kötü süre, `bekle` en-iyi-çaba, prob `continue-on-error`suz ve fatal. Sabotaj: 14 bozulma |
| `INV-E2E-KAYIT-1` | `e2e-kayit.test.ts` | E2E Smoke anon katalog kaydı (ALT-460 m4): yalnız anon GET/HEAD `/rest/v1/` kayda girer (kullanıcı jetonlu, yazma, `/auth/`, başka köken, yanlış apikey ve 2xx dışı girmez); kayıt yok/bayat/bozuk/boş/gelecek tarihli → `kaydet`, taze → `oynat`, zamanlı-elle koşu zorlar; bozuk kayıt dosyası açık hata; damga yalnız `kaydet`te, boş kayıtta dizin silinir, adında `e2e-kayit` olmayan dizine dokunulmaz; iş akışı adım sırası, daraltma koşulu, Build/smoke env, smoke komutuna süzgeç eklenemez. özet satırı süreç sayısı + dizin doluluğu (dosya, bayt), oynatta kayıttan 0 ise ::warning, SIGKILL ile ölen süreç sayaç bırakır (exit olayına bağlı değil). Sabotaj: 17 iş akışı/paket bozulması (Build/smoke E2E_KAYIT_DIZIN dahil) + 11 kod mutantı (anahtar başlıkları accept/accept-profile/prefer/range/range-unit, atılan başlıklar content-encoding/content-length/transfer-encoding/set-cookie, HEAD ve 204 gövdesizliği) + sayaç kancası mutantı (elle, sha256 ile geri alındı); toplam 50 test |
| `INV-E2E-HIZLI-4` | `scripts/ci/__tests__/arka-plan.test.ts` | `arka-plan.sh` gerçek bash ile: `baslat` hemen döner ve çıktı borusunu tutmaz, `bekle` çıkış kodunu taşır (124 süre, 125 başlatılmamış, 2 kullanım), öldürülen işlem ön planda yeniden koşar (alıntı + ortam korunur), pid dosyası yok/sıfır/bozuksa süreç yaşıyor sanılmaz, eski sonuç karışmaz. Sabotaj: 9 betik bozulması |

Yeni bir dünya durumu kaydı ya da yeni bir `ci` adımı ekleyen değişiklik bu kapılardan geçer; kapı kırmızıysa kayıt ya da sınıflandırma
eksiktir, kapı gevşetilmez. Karne bölümü (§7) bu tabloya `INV-TEST-KARNE-1` ile `INV-TEST-KARNE-4` arasını ekledi.

## 6. Test seçimi (karar 308)

**Sürüm 1.1 · 2026-10-07 · Sahibi: ALTYAPI · Kaynak: Kanban ALT-38d (karar 308, OPS-91) · Ölçüm: `docs/audits/test-secimi-olcum-2026-10-07.md`**

Bu bölüm PR kapısında HANGİ testlerin koşacağını belirler: tam paket yerine yalnız değişenle ilgili olanlar. §2'deki "PR kapısı" satırını
daraltır, başka satırı değiştirmez: master push, zamanlı iş ve yerel `pnpm test` TAM kalır; seçim yalnız `pull_request` olayında, `ci` işinin
test dağıtımında uygulanır. Yerel kısayol `pnpm test:ilgili` aynı seçiciyi koşturur ama TAM'a düşerse hiçbir test koşmaz (yerelde tam paket yok;
CI koşar). Yerel kipte `apps/<ad>/` değişikliği o uygulamanın KENDİ vitest'inde koşar (değişen test dosyaları ∪ uygulamanın `related` grafiği ∪
dosya sistemini okuyan testler; kökte değişiklik yoksa kök seçimi atlanır, hata ve belirsizlikte uygulamanın tüm testleri); CI kolu değişmedi
(ALT-303, `INV-CI-SECIM-3`).

**İlke: seçici bir testi yanlışlıkla ELEMEZ.** Seçilmeyen testin koruduğu kural sessizce kırılır ve kimse kırmızı görmez; fazladan seçmenin
bedeli ise yalnız dakikadır. Bu yüzden şüphe, hata, bilinmeyen ve hesaplanamayan her durum `tam`dır (tam = vitest'in listelediği HER test),
`sec` hiçbir koşulda fırlatmaz ve `tam` sonucunda seçilen liste de TÜM testlerdir (`tam` bayrağını okumayı unutan tüketici bile hepsini
koşturur; boş liste "hiçbir şey koşma" demek olurdu, o yön asla varsayılan olmaz). Seçilmeyen testin korumasını master push (TAM) ve zamanlı
koşu taşır; bu bölüm yeni bir tam paket zamanlayıcısı kurmaz.

### 6.1 Karar sırası (`scripts/ci/test-sec.cjs`)

| Sıra | Koşul | Sonuç |
|---|---|---|
| 1 | Değişen yol KÜRESEL girdi (§6.2) | `tam` |
| 2 | Haritanın bilmediği kök ad (yeni üst dizin ya da kök dosya) | `tam`: sınıflanamayan yüzey |
| 3 | Silinmiş ya da taşınmış KOD dosyası | `tam`: içe aktaran test, dosya yokken `vitest related` grafiğinde görünmez |
| 4 | Değişen dosya bir TEST dosyası | o test seçilir |
| 5 | İçe aktarılabilir dosya değişti | `vitest related` (içe aktarma grafiği) sonucu eklenir |
| 6 | Testin koşarken okuduğu dosya/dizin ya da `import.meta.glob` deseni değişen yolu kapsıyor | o test seçilir |
| 7 | Haritada kaydı OLMAYAN test, kaynağı ölçümden sonra değişmiş (bayat kayıt) test, `belirsiz` test | HER ZAMAN seçilir |
| 8 | Değişen liste boş ya da 2000+ dosya; git, harita ya da vitest hatası; harita biçimi, sürümü ya da ölçüm aracı özeti uyuşmuyor | `tam` |

5 ve 6 BİRLEŞTİRİLİR: `related` vite'ın `?raw` ve `import.meta.glob` okumalarını görmez (78 test), harita ise içe aktarma grafiğini görmez;
biri öbürünün kör noktasını kapatır. Belge, CSV, SQL gibi içe aktarılamaz dosyada `related` hiç hesaplanmaz.

### 6.2 Küresel girdiler

Değişirse `tam`: `.github/`, `.githooks/`, `scripts/ci/`, `supabase/migrations/`, `scripts/assert-node-major.mjs`, `scripts/setup-hooks.mjs`,
`scripts/board/vitest-defter-ortami.cjs`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `.node-version`, `.gitignore`, `.gitattributes`, `tsconfig*.json`,
`vitest*`, `playwright*`, `next.config.*`, `eslint.config.*`, `.eslintrc*`, `tailwind.config.*`, `postcss.config.*`, `knip.*`, `middleware.*`; ek
olarak sınıflayıcının (`scripts/ci/degisiklik-sinifi.cjs`) "her zaman tam" listesi (`src/` ve `public/` HARİÇ: bunlar daraltılmak istenen
yüzeylerdir) ve haritanın kurulum evresinde okunan yolları. SSOT `KURESEL_GIRDILER`dir; her girdinin `INV-TEST-SEC-1` örnek tablosunda satırı
olmak ZORUNDADIR (yeni küresel girdi örneksiz eklenemez, listeyi daraltmak kırmızı verir).

**Koşum kapanımı.** Her vitest koşumunda yüklenen yerel dosyalar küreseldir, çünkü kaydedici worker'da çalışır ve ana süreçte yüklenenleri GÖRMEZ: global kurulum
(`vitest.global-setup.ts`) ana süreçte koşar ve `scripts/board/vitest-defter-ortami.cjs`i yükler; harita bu dosyayı yalnız kendi testine bağlıyordu ve değişince
seçim o testle sınırlı kalıyordu (alt38e bulgusu, 10-07). `INV-TEST-SEC-1` blok 7 `vitest*` kök dosyalarının (yapılandırma, kurulum, global kurulum) yerel
`import`/`require`/`createRequire` kapanımını KAYNAKTAN çıkarır; küresel listede olmayan dosyayı ve kanıtlanamayan yüklemeyi (dinamik argüman, `require` dışı adla
bağlanmış `createRequire`, çözülemeyen yerel belirteç) KIRMIZI yapar: yeni bir koşum bağımlılığı listeye yazılmadan birleşemez. Sınır: kapı yalnız YÜKLEME
kapanımını bilir; kurulum dosyalarının veri okumalarını (`readFileSync`) bilmez (şu an yalnız `scripts/ci/dunya-durumu.cjs`, o da küresel dizinde).

### 6.3 Test haritası (`scripts/ci/test-haritasi.json`)

**Harita bir ÖLÇÜMDÜR, tahmin değil.** Test kaynağına bakıp okunan yolu tahmin etmek hesaplanan yolu (`path.join(KOK, ad)`), döngüyle gezilen
dizini ve alt süreçte okunan dosyayı sessizce kaçırır. Bu yüzden üretici her testi GERÇEKTEN koşturur ve `fs` çağrılarını yakalar
(`test-haritasi-kaydedici.cjs`: vitest `setupFiles` ile yalnız ölçüm yapılandırmasında yüklenir, `vitest.config.ts`e dokunulmaz; PR kapısında ve
normal `pnpm test`te yüklenmez). Kaydedilen: okunan dosya, okunan dizin (doğrudan çocuklar), özyinelemeli alt ağaç, `import.meta.glob` desenleri
(vite bunları ana süreçte okuduğu için kaydedici görmez; üretici kaynaktan çıkarır ve ölçülen `?raw` genişlemesiyle doğrular), test kaynağının özeti (`sha`)
ve `belirsiz` işareti. `node` çocuklarının okumaları izlenir (çocuğa `NODE_OPTIONS=--require` verilir); `git` (repo içinde, dosyaya bağlı alt komut),
python, sh, cmd, esbuild, powershell izlenemez ve test `belirsiz` olur: HER PR'da koşar. Ölçümde atlanan ya da kırmızı olan test de `belirsiz`dir.

Çıktı BELİRLENİMLİDİR (tarih, makine adı, süre yok; hepsi sıralı): aynı ağaç + aynı ham kayıt = bayt bayt aynı dosya.

| Komut | Ne yapar |
|---|---|
| `node scripts/ci/test-haritasi-uret.cjs` | tam ölçüm koşusu (PR kapısıyla aynı küme, `VENTHUB_DUNYA_DURUMU=dislan`; parçalara bölünür, kesilirse en çok bir parça kaybolur) + harita yaz |
| `... --devam <ham klasör>` | yarım kalan koşuyu sürdürür (yalnız sonuç dosyası olmayan parçalar koşar) |
| `... --yalniz a.test.ts b.test.ts` | yalnız bu testleri yeniden ölçer, kalanını korur (ölçüm aracı özeti AYNI olmalı) |
| `... --ham <klasör>` | koşmadan, var olan ham kayıttan yazar |
| `... --kontrol` | haritayı ağaçla karşılaştırır, yazmaz; biçim, canonical bayt, ölçüm aracı özeti sorunu varsa çıkış 1 |
| `... --kontrol --esik N` | yukarıdakine ek: bayat + kayıtsız test sayısı N'yi AŞARSA çıkış 1 ve yenileme komutunu yazar (ALT-83) |
| `... --bayat` | bayat ve kayıtsız testleri kendisi bulur ve yalnız onları yeniden ölçer (`--yalniz` listesini elle çıkarmak gerekmez); taze ise bir şey yazmaz (ALT-83) |

Bakım kuralları:

| Olay | Ne olur | Ne yapılır |
|---|---|---|
| Yeni test dosyası | haritada yok → HER ZAMAN koşar (atlanamaz) | birleşmeden sonra `--bayat` ile kaydedilir; iki dalda aynı anda kaydetmeyin (aynı dosya çakışır) |
| Test dosyası değişti | bayat kayıt → HER ZAMAN koşar (zaten değişen testtir) | birleşmeden sonra `--bayat` |
| Ölçüm aracı değişti (kaydedici, kurulum dosyaları, `test-haritasi.vitest.config.ts`) | araç özeti uyuşmaz → TAM; `INV-TEST-HARITA-1` KIRMIZI | tam yeniden üretim (yaklaşık 20 dk, 6 işçi) |
| Test silindi | hayalet kayıt (zararsız) | sonraki üretimde düşer |
| Testin dolaylı bağımlılığı değişti (testin içe aktardığı yardımcı başka dosya okumaya başladı) | test kaynağı değişmediği için kayıt bayat görünmez; `related` o PR'da testi seçer, sonraki PR'lar yeni okumayı harita yenilenene dek görmez | master push TAM koşar (güvenlik ağı); gece yenileme önerisi §6.7 |

**Tazelik kapısı (ALT-83, 14 Ekim).** Yukarıdaki bakım kuralları yazılıydı ama onları tetikleyen yoktu: harita 8 Ekim'de tam ölçüldü (10 Ekim'de yalnız dört karne testi eklendi), 14 Ekim'de 739 testin 231'i
"her zaman koşan"dı (bayat 92, kayıtsız 99, belirsiz 39; ARAÇ'ın `test-sec.cjs --yerel --kuru` ölçümü, #1934) ve yerelde `pnpm test:ilgili` bu yüzden 309 test seçip
kimseye çekici gelmedi, kanca PR'larının kapıları iki kez yalnız CI'da yakalandı (#1932, #1934). Yenileme `--bayat` ile TEK komuta indi (bayat ve kayıtsız testleri
kendisi bulur) ve harita `INV-TEST-HARITA-1`in eşik kapısıyla korunur: bayat + kayıtsız test sayısı `git ls-files` test listesinin yüzde 20'sini aşarsa KIRMIZI
(mesaj yenileme komutunu yazar). Bayat/kayıtsız kayıt tek başına hâlâ kırmızı DEĞİLDİR (güvenli yön: o test her zaman koşar); kapı yalnız birikimi keser.
Yenileme maliyeti (ölçüldü, 191 test, bu makine, 2 işçi): yaklaşık 13 dk. Eşik gözleme dayanır: 191 test 4-6 günde biriktiği için (günde 30-48 test) yüzde 20 (yaklaşık 150 test) kabaca haftada bir tazelemeyi zorlar;
sıklığı sakin bulursa ALTYAPI eşiği düşürür. Sayı kapıda sabittir ve değişirse bu paragraf ile `INV-TEST-HARITA-1` birlikte güncellenir.
Yenileme sonrası ölçüm (aynı kuru koşu yöntemi, aynı ağaç): her zaman koşan 231 → 58 (bayat 1, kayıtsız 2: dislan kipinde `skip` olan iki test, belirsiz 55).
Erken uyarı (ALT-84, OPS kararı: yüzde 20 KIRMIZI kalır): bayat + kayıtsız oranı yüzde 10'u aşınca `test-sec.cjs` (`pnpm test:ilgili`, CI `neden` çıktısı) "her zaman koşan" satırının sonuna
`UYARI: harita yüzde N bayat/kayıtsız (a/b), tazele: node scripts/ci/test-haritasi-uret.cjs --bayat` ekler. Uyarı BLOKLAMAZ ve seçimi değiştirmez; yalnız 100 ve üstü test listesinde verilir.

### 6.4 Güvenlik ağı: hiçbir koruma sessizce düşmez

| Durum | Davranış | Kanıt |
|---|---|---|
| Küresel dosya, bilinmeyen kök ad, silinmiş kod dosyası | `tam` | `INV-TEST-SEC-1` blok 1 ve 3 |
| Boş değişen liste, 2000+ dosya, git/harita/vitest hatası, bozuk girdi | `tam`; `sec` fırlatmaz | `INV-TEST-SEC-1` blok 1 ve 5 |
| Harita bayat, bozuk, sürüm ya da araç özeti uyuşmuyor | `tam` | `INV-TEST-SEC-1`, `INV-TEST-HARITA-1` blok 6 |
| Haritada olmayan (yeni) test | her zaman seçilir | `INV-TEST-SEC-1` blok 1 |
| Bayat kayıt, `belirsiz` test | her zaman seçilir | `INV-TEST-SEC-1` blok 1 |
| `tam` sonucu | `secilen` = TÜM testler | `INV-TEST-SEC-1` blok 1 ve 5 |
| Seçicinin kaynağına konan tek hata (küresel liste daralır, harita yok sayılır, bilinmeyen test seçilmez, `tam` yerine boş seçim döner) | en az bir senaryo KIRMIZI | `INV-TEST-SEC-1` blok 2 (sabotaj tablosu) |
| Üreticiye konan tek hata | en az bir senaryo KIRMIZI | `INV-TEST-HARITA-1` blok 7 |
| master push, `workflow_dispatch`, `schedule`, yerel `pnpm test` | seçim UYGULANMAZ, TAM | §6.5 koşul 1 |

### 6.5 Bağlama koşulları (`ci.yml` ve `test-shard` için)

1. Seçim yalnız `pull_request` olayında, varsayılan (birleştirme commit'i) checkout'ta ve `fetch-depth >= 2` ile uygulanır (`HEAD^1` için); push ve elle
   koşumda seçim YOK SAYILIR.
2. Betik ve harita PR'ın kendi kopyasından değil TABANDAN (`git show HEAD^1:scripts/ci/test-sec.cjs`) çıkarılıp koşturulur (`--kok "$GITHUB_WORKSPACE"
   --harita "$RUNNER_TEMP/test-haritasi.json"`); PR bunlara dokunuyorsa `scripts/ci/` zaten küresel olduğundan `tam`dır.
3. Seçim yalnız DARALTIR: çıktı yoksa ya da okunamazsa HER ŞEY koşar. Tüketici önce `tam` çıktısına bakar. Çıkış kodu daima 0'dır, hata `tam` olarak
   yazılır; `$GITHUB_OUTPUT`a `tam=`, `secilen-sayisi=`, `toplam=`, `neden=` eklenir (`neden` tek satır, enjeksiyona kapalı).
4. Dağıtım: seçilen liste ∩ `vitest list --filesOnly` çıktısı shard'lara dağıtılır. Beklenen shard sayısı SABİT kalır; boş kalan shard bile `success`
   verir (bekleme adımı sayıya bakar). Seçim hiçbir zaman boş değildir (belirsiz testler her PR'da seçilir); boş yol yine de güvenli yazılır.
5. Kurulumdan ÖNCE koşan ilk geçiş `--vitestsiz`tir (`git ls-files` ile üst küme liste; yalnız belge/CSV/SQL gibi dosyalar değiştiyse kendi seçimini verir,
   içe aktarılabilir dosya değiştiyse `tam=true` ve "vitest gerekli" der); kurulumdan sonra ikinci geçiş bayraksız koşar.

### 6.6 Kapılar (bu bölümün kendi tablosu)

| Kapı | Dosya (`scripts/ci/__tests__/`) | Neyi ölçer |
|---|---|---|
| `INV-TEST-SEC-1` | `test-sec.test.ts` | seçicinin karar mantığı (senaryolar, SABOTAJ tablosu, küresel girdi örnek tablosu, glob eşleştirici, CLI çıktı sözleşmesi, `--yerel`, içe aktarma grafiğinin paralel kurulumu, sınıflayıcı yükleme sırası: önce seçicinin yanı sonra kök, koşum kapanımı kapısı); gerçek harita ve gerçek git ile belge değişimi daraltır, belirsiz testler HER ZAMAN seçilir |
| `INV-TEST-HARITA-1` | `test-haritasi-uret.test.ts` | üreticinin senaryoları ve sabotajı; depodaki harita seçicinin kabul ettiği biçimde, canonical baytlarla ve GÜNCEL ölçüm aracı özetiyle (bayat harita KIRMIZI), her okuma seçicinin indeksiyle geri bulunur; bayat + kayıtsız test sayısı `git ls-files` test listesinin %20'sini aşarsa KIRMIZI (ALT-83, §6.3 tazelik kapısı) |
| `INV-TEST-HARITA-KAYDEDICI-1` | `test-haritasi-kaydedici.test.ts` | yakalama (fs, dizin, glob, alt süreç sınıflaması, `node` çocuğu, belirlenimli kayıt) |
| `INV-TEST-SEC-GERIYE-1` | `test-sec-geriye.test.ts` | geriye dönük doğrulamanın sayım mantığı: kategori önceliği, kaçırma yalnız ASIL kategoriden, kaçırılanın açıklanması (açıklanamayan = GERÇEK kaçırma), CI günlüğünden süre modeli |

**Seçiciyi gevşeten her değişiklik (küresel listeyi daraltmak, `belirsiz` kapsamını azaltmak, yeni bir "atla" kuralı) önce B4 ile ölçülür:**
`node scripts/ci/test-sec-geriye.cjs --b4 <kırmızı koşular.json> --log-dizini <günlükler>` çıktısında `gercekKacirilan` listesi BOŞ olmadan
birleşmez. `kirmizi-kosular` kaydı: koşu başına değişen dosyalar, kırılan test dosyaları ve (günlükten) kırılan başlıklar.

### 6.7 Ölçülmüş durum ve açık konular (2026-10-07)

| Ölçü (ayrıntı ve ham veri: `docs/audits/test-secimi-olcum-2026-10-07.md` ve `.csv`) | Değer |
|---|---|
| Test evreni, harita kapsamı | 624 dosya; conformance 345/345 kayıtlı (312 kesin eşlenmiş, 33 `belirsiz`); tümü 622/624 (2 dosya tümüyle `describe.skip`) |
| Her zaman koşan | 43 (41 `belirsiz` + 2 haritada olmayan) |
| Güncel harita (2026-10-08, ALT-38e testleri kayıtlıyken; `test-haritasi-uret.cjs --kontrol`: sorun 0) | 636/639 kayıtlı (3 kayıtsız test); 50 `belirsiz` + 3 haritada olmayan = 53 her zaman koşan; conformance 355 kayıtlı (314 kesin, 41 `belirsiz`) |
| Belge-yalnız PR (12 gerçek PR) | ortalama 833 test (%11,0), CI günlüğünden modellenen Test süresi %12,8 |
| Kod PR (64 gerçek PR) | ortalama 1803 test (%23,8), süre %26,2 (medyan %22,5) |
| Küresel girdili PR | 13/94: hepsi TAM |
| Geriye dönük (259 kırmızı CI koşusu, 2026-09-07..10-07) | 171 değerlendirilebilir koşunun 43'ü ham kaçırma; 34'ü dünya durumu kolu (artık PR kapısında yok), 10'u devralınan kırmızı (kök master push TAM ya da seçilmiş PR); gerçek kaçırma 0 |
| `belirsiz` kümesini belge PR'ında atlamanın bedeli | son ayda 17 belge PR kırmızısının 10'u PR'da görünmezdi (`arac-envanteri`, `mutlak-yol-sizintisi`, `belge-tazelik`) |

Hedef (belge PR'ında Test ≤40 sn) bu ağaçta TUTMAZ: belge PR'ında Test tam paketin yaklaşık %13'üdür ve bunun %11 puanı `belirsiz` kümesinden gelir; seçim hiçbir belge PR'ında
boş değildir, kurulum atlanamaz. Kazanç Test adımındadır (yaklaşık %87 az işlemci süresi); PR duvar süresini bundan sonra kurulum, lint ve derleme belirler.

Açık konular (sahibi ALTYAPI; hiçbiri bu bölümü geçersiz kılmaz, hepsi daha dar seçim içindir):

1. **`belirsiz` kümesi** (izlenemeyen alt süreç) belge-yalnız PR'ın süresinin büyük kısmını oluşturur; yeni belge eklendiğinde sonucu gerçekten değişen
   belge yapısı kapılarını da içerir (`git ls-files`, `git log` ile `docs/` sayanlar), bu yüzden belge PR'ında bile atlanamaz. Kapatma yolları: (a) Linux'ta
   `strace -f` ile ölçüm (alt süreç okumaları görünür, `belirsiz` kümesi kapanır); (b) 40 haneli revizyona bağlı `git show|cat-file|ls-tree|log`
   komutlarının kaydedicide "dosyaya bağlı değil" sayılması (değişmez geçmiş, çalışma ağacına bağlı değil); (c) yalnız `git ls-files` kullanan testlerin
   yalnız EKLENEN/SİLİNEN dosyada seçilmesi (adlar kümesine bağlıdır, içeriğe değil). Üçü de ölçüm aracını değiştirir (tam yeniden üretim) ve B4 ile
   doğrulanmadan açılmaz.
2. **Haritanın yenilenmesi**: yeni test dosyaları birleşmeden sonra `--yalniz` ile kaydedilir (§6.3). Tam yenileme için yeni bir tam-paket zamanlayıcısı
   önerilmez; master push TAM koşusu zaten tüm testleri koşturuyor, haritanın ham kaydı o koşuda `test-haritasi.vitest.config.ts` ile alınıp yapıt olarak
   saklanabilir (`--ham` ile haritaya yazılır). Bu bir öneridir, kurulu değildir.
3. **Ölçüm makinesi**: harita Windows'ta ölçüldü; Linux'ta atlanan ya da farklı kolu izleyen test (platforma bağlı `skipIf`) ölçümde görünmeyebilir, bu testler
   atlandığında `belirsiz` işaretlenir. Linux ölçümü (1a) bunu da kapatır.
4. **Geriye dönük pencere** bir aydır (2026-09-07..10-07, `ci.yml` koşuları): `karne.json`un üç aylık `ci` özeti koşu başına değişen dosya taşımaz.
5. **Kod PR'ında seçimin kendi maliyeti.** `vitest related` (içe aktarma grafiği) tüm test dosyaları için kurulur: tek süreçte yerelde (Windows, 16 çekirdek) 41-57 sn,
   belge PR'ında 0,5-1,4 sn (grafik hesaplanmaz). Grafik 4 işçi sürecinde PARALEL kurulur (`grafikKur`; `VENTHUB_TEST_SEC_ISCI=1` sıralıya zorlar; işçi hatasında ya da tutarsız
   çıktıda sıralıya düşer, sonuç sıralıyla bayt bayt AYNI doğrulandı): 26 sn (2 işçi 31, 8 işçi 22 sn). 4 shard seçimi ayrı hesapladığı için kod PR'ında shard başına duvar süresi
   tam paketle aynı mertebede ya da biraz altında kalır (4 çekirdekli CI'da yerelden uzun olabilir); kazanç belge PR'ındadır. Kapatma yolu: her testin içe aktarma kapanımını ve
   kapanımdaki dosya özetlerini haritaya önbellek olarak yazmak; seçimde yalnız özeti uyuşmayan (ya da dosya eklenen/silinen) testlerin grafiğini canlı hesaplamak. Önbellek yalnız
   HIZ içindir, geçersizse canlı hesaba düşer (doğruluk haritanın tazeliğine bağlı olmaz). Ölçülmeden açılmaz: seçim `vitest related` sonucunun ÜST KÜMESİ olmalı (94 PR ve B4 ile karşılaştırılır).

## 7. Test karnesi (ALT-38b)

**Sürüm 1.2 · 2026-10-09 · Sahibi: ALTYAPI · Kaynak: Kanban ALT-38 (OPS emri 10-09; Recep'in "hangi test kalır, hangisi silinir" sorusu) ve karar 296 · Ölçüm: `docs/audits/test-karnesi-2026-10-09.json` (ham, makine okunur) ve `.md` (insan özeti) · Recep özeti: `docs/audits/test-karnesi-ozet-recep-2026-10-09.md`**

Karne, her test dosyası için sekiz sorunun cevabıdır ve **ölçülenle ölçülmeyen ayrı yazılır**. Bir ÖLÇÜM BELGESİDİR, hüküm vermez: `oneri` alanı bir ADAYDIR.
Silme ve taşıma kararı insanındır; silme listesi Recep onayıyla çıkar, onaysız hiçbir test silinmez. Ölçülemeyen şey "ölçülmedi" ve nedeniyle yazılır,
tahmin yazılmaz; ölçülmemiş test `KORU` önerisi alamaz.

### 7.1 Parçalar

| Parça | Dosya | Ne yapar |
|---|---|---|
| Üretici | `scripts/test-karnesi/karne-uret.cjs` | Ölçüm çıktılarını birleştirir ve sınıflar; **hiçbir şey ölçmez** |
| Bozma ölçümü | `scripts/test-karnesi/sabotaj.cjs` | Bir testin koruduğu şeyi bozan sabotajları ("bozma") sırayla uygular, testi yeniden koşar, bozmayı geri alır ve sha256 ile doğrular; **ilk yakalanışta durur**. Yalnız bağlı worktree'de koşar, ana ağaçta ve testin kendisini bozmayı reddeder |
| CI geçmişi | `scripts/test-karnesi/ci-gecmis.cjs` | GitHub'dan `ci.yml` koşularını ve kırmızılardaki başarısız test dosyalarını okur |
| Statik tarama | `scripts/test-karnesi/statik.cjs` | Kaynaktan ortam imzası, benzerlik adayı, INV/karar/cetvel atıfları ve testin kaynakta andığı yolları çıkarır |
| Tetik beyanı | `scripts/test-karnesi/beyan.cjs`, `beyan-tabani.json` | Testin başlığındaki `TETİK:` / `YER:` satırını okur (8. soru). Beyansız yeni testi reddeden kapı (`INV-TEST-BEYAN-1`) bu sürümde KURULU DEĞİLDİR (§7.7, madde 5) |
| Çıktı | `docs/audits/test-karnesi-YYYY-AA-GG.json` ve `.md` | Karne: her test dosyası için bir kayıt. Recep'e giden düz özet ayrı dosyadır (`test-karnesi-ozet-recep-*.md`) |

### 7.2 Sekiz soru

| Alan | Soru | Cevap biçimi |
|---|---|---|
| `q1_korur` | Bu test neyi koruyor? | `metin` (tek cümle; bilinmiyorsa `null`), `kaynak` (cevabı kimin yazdığı), `inv` / `kararlar` / `cetveller` (atıflar) |
| `q2_ci` | CI geçmişinde kaç kez kırmızı verdi, kaçı PR'dan bağımsız? | `kirmizi`, `dal`, `master`. `dunyaKumesi`: aynı testin, ardışık aralığı en çok 12 saat olan bir koşu zincirinde en az 3 farklı dalda kırmızı verdiği "dünya olayı" kümelerindeki kırmızılar (PR'ın hatası sayılmaz). Kümede olmayan `izole` kırmızılar, aynı daldaki sonraki koşuya göre `duzeldi` / `halaKirmizi` / `belirsiz` |
| `q3_sabotaj` | Koruduğu şey bozulunca kırmızı veriyor mu? | `durum`: `olculdu` / `olculmedi` (+ `neden`). Ölçen hükümler: `KIRMIZI` (bir bozma yakalandı), `YESIL` (hiçbiri yakalanmadı), `TABAN_KIRMIZI` (bozma yapılmadan kırmızı). Ölçmeyen hükümler: `UYGULANAMADI`, `TABAN_ATLANDI`; karne bunlara "ölçüldü" demez. `denenen` / `yakalanan` / `yakalanmayanlar` ana tur, `ekDenenen` / `ekYakalanmayan` ek yoklama; `kismi`: hüküm `KIRMIZI` ama en az bir bozma yakalanmadı |
| `q4_ortam` | Ortama (saat, ağ, ev dizini, makine, dünyanın durumu) bağlı mı? | `bagli`: sabotajsız taban koşusu ya da tam yerel koşu kırmızı, ya da CI kırmızılarının en az yarısı dünya olayı kümesinde. `supheli`: yalnız kaynak imzası (ev dizini, git geçmişi, ağ, veritabanı, sunucu, sabitlenmemiş saat) ya da ajan notu. `bagimsiz`: hiçbiri |
| `q5_sure` | Ne kadar sürüyor? | `dosyaMs`, `testMs`, `testSayisi`: tam yerel koşu, 3 işçi, çekişmeli; yalnız GÖRELİ sıralama içindir. CI'da dosya başına süre ölçülmez |
| `q6_kopya` | Aynı şeyi başka test de koruyor mu? | `olculen`: aynı bozmada kırmızı veren ve tabanda yeşil olan eş testler. `adaylar` / `olculenAday`: kaynak benzerliği, ölçüm değildir |
| `q7_kanban` | Artık Kanban ya da kokpit mi koruyor? | Ajan değerlendirmesi (`ajan`), ölçüm değildir |
| `q8_tetik` | Bu test hangi dosya değişince koşmalı? | `kaynak`: `beyan` (testin kendi `TETİK:` satırı), `statik` (kaynakta andığı yollar, KESİN DEĞİL), `yok` (+ `olculmedi` nedeni). `yer`: `PR` / `zamanli` |

### 7.3 Öneri sözlüğü

`oneri.tur` KAPALI bir sözlüktür. Sıra, üreticinin denetim sırasıdır; ilk eşleşen kazanır. Koşucuya yeni bir hüküm eklenirse, üreticinin "ölçen hükümler"
listesine girene kadar öneri `OLCULMEDI` olur (sessizce `KORU` olmaz).

| Sıra | `tur` | Koşul | Anlamı |
|---|---|---|---|
| 1 | `TASINDI` | PR kapısından zaten çıkmış (`scripts/ci/dunya-durumu-testleri.json`) | Dokunulmaz; yeni yeri `dunyaDurumu` alanında yazılı |
| 2 | `CELISKI-INCELE` | İki ölçüm aynı test için farklı hüküm verdi | İnsan çözer |
| 3 | `SAHTE-YESIL-ADAYI` | Denenen bozmaların hiçbiri yakalanmadı | Test mi bozma mı kör: yeniden ölçülür |
| 4 | `ORTAM-INCELE` | Bozma yapılmadan bile kırmızı | Ortam ya da gerçek hata incelenir |
| 5 | `TASI-ADAYI-DUNYA-DURUMU` | Ortama bağlı ve kırmızılarının en az yarısı dünya olayı kümesinde | PR kapısı dışına taşıma ya da bölme adayı (§7.4, madde 1) |
| 6 | `KISMI-KORUMA` | Test kırmızı veriyor ama denenen bozmalardan en az biri (ana tur ya da ek yoklama) yakalanmadı | Güçlendirme adayı; silme adayı DEĞİLDİR |
| 7 | `COKLU-KORUMA-ADAYI` | Aynı bozmayı başka test de yakalıyor ve test pencerede hiç kırmızı vermedi | Birleştirme adayı; silme için §7.4, madde 4 |
| 8 | `OLCULMEDI` | Bozma ölçümü yok ya da hiçbir şey ölçmedi | Dokunulmaz; `KORU` yazılmaz |
| 9 | `KORU` | Ölçüldü ve denenen bozmaların hiçbiri kaçmadı | Dokunulmaz. "Tam korunuyor" demek DEĞİLDİR: ana tur ilk yakalanışta durur, kalan bozmalar denenmez |

### 7.4 Taşıma, bölme, güçlendirme, birleştirme ve silme

1. **Taşıma ve bölme** (`TASI-ADAYI-DUNYA-DURUMU`): §3 geçerlidir. Bütün kırmızıları PR'dan bağımsız (dünya olayı) olan test `scripts/ci/dunya-durumu-testleri.json`a
   taşınır; neden, kanıt ve yeni yer yazılır, kanıt `q2_ci` sayılarıdır. Kırmızılarının bir kısmı PR'ın KENDİ hatası olan test (`izole` kırmızılar sonraki koşuda
   `duzeldi`) tümden taşınmaz: dünya durumu kolu ayrı dosyaya çıkar, PR kolu PR'da kalır (örnek: `taban-tazeligi` ve `taban-tazeligi-dunya`). Aksi hâlde PR'ın gerçek
   hatasını yakalayan kol da kaçar. Kolu ayırmak mümkün değilse ve testin girdisi PR'da değişebiliyorsa kayıt `yolFiltresi` taşır (§3): girdisine dokunan PR'da test kapıda kalır,
   dokunmayanda çıkar (örnek: `sessionstart-tavan`, `githooks-doc-scope`). Taşıma PR'ı karnenin `dunyaDurumu` ve `oneri` alanlarını aynı PR'da listeyle eşler (§7.5: listedeki HER test karnede görünür).
2. **Güçlendirme** (`KISMI-KORUMA`): test kalır. Yakalanmayan her bozma için bir kontrol eklenir ve o bozma yeniden uygulanıp testin kırmızı verdiği gösterilir.
   Sıra: para, yetki ve veritabanı kapıları önce.
3. **Birleştirme** (`COKLU-KORUMA-ADAYI`): iki testin bütün kontrolleri tek dosyada toplanır, hiçbiri düşmez. Kazanç dosya sayısıdır, süre değil (bugünkü üç adayın
   toplamı yaklaşık 16 sn); öncelik düşüktür.
4. **Silme listesi.** Karne kimseyi sildirmez. Bir test silme listesine ancak şu koşulların HEPSİYLE girer:
   - öneri `COKLU-KORUMA-ADAYI`;
   - adayın bozmaları, ilk yakalanışta DURMAYAN bir koşuda yeniden denenmiş; en az 3 FARKLI bozma çıkmış ve her birini en az bir eş test yakalıyor. Tek ya da
     çift bozmanın örtüşmesi rastlantı olabilir; bir bozmayı yalnız aday yakalıyorsa aday silinmez. Bugünkü ölçüm ilk yakalanışta durduğundan bu koşullar için
     AYRI bir ölçüm gerekir;
   - Recep onayı.

   Silme PR'ı adayın INV/karar atıflarını eşe taşır ve karneyi aynı PR'da yeniler.

### 7.5 Kapı

`INV-TEST-KARNE-1`, `src/__tests__/conformance/test-karnesi-yapisi.test.ts`: `docs/audits/` altındaki en yeni `test-karnesi-YYYY-AA-GG.json`u denetler.

- Şema: sürüm 1, tarih biçimi, `dosyaSayisi` kayıt sayısına eşit, kayıt tekrarı yok, küme geçerli.
- Her kayıtta sekiz soru bloğu var; `q4` hükmü sözlükte.
- `olculmedi` nedensiz yazılamaz; `UYGULANAMADI` / `TABAN_ATLANDI` hükmü "ölçüldü" yazılamaz; ölçülmemiş test `KORU` önerisi alamaz.
- 8. soruda `kaynak` geçerli; `beyan` / `statik` tetiği boş değil ve yalnız metin içerir; `yok` nedenli; `beyan` yeri `PR` ya da `zamanli`.
- `scripts/ci/dunya-durumu-testleri.json`daki HER test karnede, `dunyaDurumu` alanı ve yeni yeriyle görünür ("hiçbir koruma sessizce düşmez" sözünün mekanik karşılığı, §1).
- Kanarya: karne 300'den fazla kayıt taşır (boş belgeyle yeşil verilmez).

Yedi sabotaj vakası denetçinin her kolunu bozar (alan silme, nedensiz `olculmedi`, dünya durumu kaydının silinmesi / yer değişmesi / alanın boşalması, tekrar ve sayı,
8. soru kolları, sabotajı ölçmeyen hükmün "ölçüldü" yazılması).

Karneyi üreten üç aracın kendi birim testleri de kapıdır, çünkü araç bozulursa karne sessizce yanlış üretilir ve hiçbir şey kırmızı vermez:

- `INV-TEST-KARNE-2`, `scripts/test-karnesi/__tests__/ci-gecmis.test.ts`: CI geçmişi toplayıcısı. Doğum sebebi iki gerçek kusurdur (ALT-38, 2026-10-06 ölçüldü):
  GitHub günlüğünün renk kodu gerçek ESC değil `^[` metni gelir (yalnız ESC'yi soyan ilk sürüm 182 kırmızı koşuda 0 test dosyası buldu) ve
  `status=failure&page=N` sayfalaması kararsızdır (pencereler `total_count` ile doğrulanır).
- `INV-TEST-KARNE-3`, `scripts/test-karnesi/__tests__/sabotaj.test.ts`: bozma koşucusu. Tek vaadi "bozduğunu tam geri alır, ana ağaca dokunmaz, sır görmez"dir;
  vaat saf yüklemlerle değil koşucunun kendisi gerçek git deposunda ve sahte vitest ile uçtan uca koşarak ölçülür.
- `INV-TEST-KARNE-4`, `scripts/test-karnesi/__tests__/karne-uret.test.ts`: öneri adayının hangi kanıttan çıktığı. Ölçülmemiş test `KORU` olamaz, kısmi koruma
  `KORU` yazılamaz, çelişen iki hüküm sessizce çözülmez; her eşik üç yanıyla (altı, kendisi, üstü) ve her öncelik çifti ayrı satırdır.

**Bilerek YOK: karne tazelik kapısı** (karne yaşı ya da "karnede olmayan yeni test dosyası"). Takvimle kırmızı olan kapı, PR'dan bağımsız kırmızı üretir; §1'deki
`taban-tazeligi` örneği (55 kırmızı, 39 dal) aynı hatadır. Tazelik görev olarak yaşar (§7.6).

### 7.6 Yenileme (görev; kapı değil)

Karneyi ALTYAPI yeniler: ayda bir, ve bir kapıyı PR dışına çıkaran ya da yeni öneri türü / yeni soru ekleyen değişiklikten sonra. Sıra:

1. `node scripts/test-karnesi/ci-gecmis.cjs --cikti <dizin>/ci-gecmis.json` (`--baslangic` ve `--bitis` ile pencere);
2. tam yerel vitest JSON raporu (`--reporter=json --outputFile`);
3. bozma ölçümü: `node scripts/test-karnesi/sabotaj.cjs --repo <bağlı worktree> --plan <plan.json> --cikti <dizin>/gNN.jsonl`; önce karnede `olculmedi` olanlar
   (para, yetki ve veritabanı kapıları önce), sonra kaynağı değişenler;
4. `node scripts/test-karnesi/karne-uret.cjs --ci <ci-gecmis.json> --vitest <vitest.json> --sabotaj <dizin> --cikti-json docs/audits/test-karnesi-YYYY-AA-GG.json --cikti-md docs/audits/test-karnesi-YYYY-AA-GG.md`.

Eski tarihli karne silinmez. **Bilinen sınır:** ham bozma çıktıları (`gNN.jsonl`, yaklaşık 3 MB, test çıktı satırları taşır) ve bozma planları depoya girmez;
2026-10-09 karnesinin 347 ölçümü yalnız karne JSON'unda yaşar. Üretici önceki karneyi girdi olarak OKUMAZ, bu yüzden bir sonraki yenileme eski ölçümleri kaybeder;
önce `--onceki` bayrağı gerekir (§7.7, madde 4).

### 7.7 Ölçülmüş durum ve açık konular (2026-10-09)

| Ölçü (ham veri: `docs/audits/test-karnesi-2026-10-09.json`) | Değer |
|---|---|
| Test dosyası | 654 (conformance 361, birim 222, betik 46, e2e 17, edge 7, smoke 1) |
| Bozma ölçümü yapılan / yapılmayan | 347 / 307 (ölçülenlerin hepsi conformance) |
| Ölçülen 347'nin hükmü | 345 `KIRMIZI` · 1 `YESIL` · 1 `TABAN_KIRMIZI` |
| Denenen / kaçan bozma | 709 / 306 (ana tur 558 / 213; ek yoklama 151 / 93, 107 testte) |
| En az bir bozması kaçan test (`kismi`) | 221 |
| Öneri dağılımı | `OLCULMEDI` 306 · `KISMI-KORUMA` 218 · `KORU` 117 · `TASI-ADAYI-DUNYA-DURUMU` 5 · `COKLU-KORUMA-ADAYI` 3 · `SAHTE-YESIL-ADAYI` 1 · `ORTAM-INCELE` 1 · `TASINDI` 3 |
| 8. soru | 2 `beyan` · 292 `statik` (kesin değil) · 360 `yok` (hangi dosya değişince koşacağı belirlenemedi) |
| Silinecek test | 0: §7.4 madde 4 sağlanmadı, üç adayın her birinde yalnız 1 bozma denendi |
| CI penceresi | `ci.yml` koşuları, 2026-07-06..2026-10-07 |

**Okuma kuralı.** `yakalanan` ana turda en çok 1'dir (ilk yakalanışta durulur), bu yüzden "yakalanan / denenen" bir yakalama oranı DEĞİLDİR ve hiçbir belgede oran
olarak yazılmaz. Doğru okuma: ölçülen 347 testin 345'i en az bir bozmayı yakalar (gerçekten kırmızı verir); 221'inin en az bir bozması kaçar (güçlendirme listesi);
117 testin denenen bozmalarından hiçbiri kaçmaz, ama bu kalan bozmaların denenmediği anlamına da gelir. Bozmalar el yapımıdır, rastgele örnek DEĞİLDİR.

Açık konular (sahibi ALTYAPI; hiçbiri bu bölümü geçersiz kılmaz):

1. **307 test ölçülmedi** (birim, betik, e2e, edge, smoke ve ölçümden sonra eklenen conformance testleri); hiçbirine tahmini hüküm yazılmadı. Sıradaki ölçüm
   turu: para, yetki ve veritabanı kapıları önce (ALT-38k).
2. **İki ölçüm yeniden yapılacak:** `belge-kart-plan-kapisi.test.ts` (bozma yapılmadan kırmızı: ölçüm makinesinde satır sonu CRLF; `ORTAM-INCELE`) ve
   `instruction-surface-ppr.test.ts` (iki bozma yakalanmadı ama test yalnız kayıtlı dosyalara bakıyor, bozmalar kayıtlı değildi; `SAHTE-YESIL-ADAYI`).
3. **Uygulama kayıtları** (bu PR'ın dışında, ayrı Kanban kartları): ALT-38i, PR kapısından çıkacak 2 test (`sessionstart-tavan`, `githooks-doc-scope`; üç ayda 10
   kırmızı, ikisi de toplu olay; **2026-11-08'de yol süzgeçli olarak çıkarıldı, §3**; karnenin yalnız `dunyaDurumu`, `oneri`, `q8_tetik.yer` ve `ozet.oneriler` alanları listeyle eşlendi,
   ölçüm yenilenmedi, yukarıdaki dağılım bunu yansıtır) ve bölünen 4 test (`comment-scrubber-scheme-safety`, `companion-parity-coverage`, `standard-section-integrity`,
   `uretilmis-artefakt-tazeligi`; **2026-11-08'de PR kolu ve dünya kolu olarak bölündü, §3 tablosu**: her biri `…-dunya.test.ts` dünya kolu + PR kapısında KALAN PR kolu,
   PR kolu yalnız PR'ın değiştirdiği girdilerle sınırlı, değişen liste okunamazsa ya da kontrolün kendi kodu değişirse TAM, kanaryalar tam veriden; ortak okuyucu
   `src/__tests__/conformance/_ortak/pr-kapsami.ts`; bölünen dosyaların karne kayıtları üreticiyle eklendi, PR kolu kayıtlarının `oneri` alanı bir sonraki karne yenilemesinde güncellenir); ALT-38j, birleşecek 3 test (`bash-write-audit-uretilmis-sinifi`, `e1-kimlik-kontrolu`, `storage-yazma-nobetcisi`, eşleriyle);
   ALT-38k, güçlendirme dalgası 1 ve ölçülmeyen testlerin ölçümü.
4. **`--onceki` bayrağı** (ALT-38l): üretici önceki karnenin `q3_sabotaj` sonuçlarını, kaynağı değişmemiş testler için devralır; bunsuz yenileme eski ölçümleri
   kaybeder (§7.6).
5. **`INV-TEST-BEYAN-1` kurulu değil.** "Beyansız yeni test birleşmez" kuralı her yeni test başlığına `TETİK:` / `YER:` yazma zorunluluğu getirir; bu yeni bir
   zorunluluktur ve ayrı karar ister. Okuyucu ve taban (`beyan.cjs`, `beyan-tabani.json`) hazırdır; kapı karar sonrası eklenir.
6. **Ölçüm tek makinede** (Windows) yapıldı; Linux'ta farklı kolu izleyen test (platforma bağlı atlama) farklı çıkabilir. CI'da dosya başına süre ölçülmedi.

## 8. PR bekleme süresi hedefi (ALT-38 kapanışı, karar 351)

Bu bölüm testlerin kendisini değil, bir PR'ın birleşmeye kadar beklediği süreyi yönetir. Hedefler medyan içindir.

| Sınıf | Hedef (medyan) | Son ölçüm (11 Ekim 21:13 TR sonrası, 37 PR) | Durum |
|---|---|---|---|
| Belge PR | **≤ 2:00** | 1:46 (n=9), p90 1:59 | Tutuyor, örnek küçük |
| Kod PR | **≤ 4:00** | 4:35 (n=27), p90 4:56 | Tutmuyor; kaldıraç `ci` içinde Lint ∥ Build (ALT-80) |

- **Belge hedefi 1:00 idi, 2:00 oldu (karar 351, 13 Ekim 2026).** Seçenek A uygulandı: hedef ölçülen medyana göre çekildi, hiçbir kapı gevşemedi. Seçenek B (belge PR'ında 4 test dilimini atlamak) **reddedildi**; belge PR'ı belge yapısı kapılarına (`arac-envanteri`, `mutlak-yol-sizintisi`, `belge-tazelik` gibi) dokunan PR olduğundan atlama PR'da o korumayı kaldırır (§6.7 ölçümü: son ayda 17 belge PR kırmızısının 10'u PR'da görünmezdi).
- **Bekleme tanımı:** birleşen PR'ın son uç SHA'sındaki her kontrolün son koşusu; ilk başlama → son bitiş, Vercel hariç. Sınıf dosya yolundan yaklaşıktır (hepsi `docs/` ya da `.md` ise belge); CI'ın kendi sınıflayıcısı değildir. 15 dk üstü uç değerler ayrı sayılır. Ayrıntı: `docs/audits/pr-bekleme-kapanis-2026-10-13.md` §3.
- **Bu hedefi zorlayan kapı YOKTUR.** Süre bir test değil ölçümdür; yeniden ölçüm kartla yapılır (ALT-80 teslimi sonrası önce/sonra). Hedef tutmazsa tek yetkili yol kaldıracı (ALT-80) ilerletmektir; kapıyı ya da testi atlamak yol değildir.
- **Ölçülmedi:** belge PR'ında test dilimleri atlansaydı `ci` süresi (atlanmış koşu yok); Lint ∥ Build paralel koşunun gerçek kazancı.
