# CI Koşucu Kurulum Cetveli (INV-CI-INSTALL-1)

> **Kapsam:** `.github/workflows/**` içinde ağdan paket/tarayıcı indiren HER adım.
> **Sahip:** EDGE şeridi. **Yürürlük:** 2026-08-19.

## 1. Niçin bu cetvel var

2026-08-19'da filo, kod kusuru olmadan kilitlendi. Belirti "iş kırmızı" değildi —
**iş asılı kaldı ve bütçesini yedi.** Üç bağımsız koşumda ölçüldü:

| Koşum | Adım | Süre | Sonuç |
|---|---|---|---|
| 32225114226 | Install Playwright Chromium | 24dk 28sn | iş bütçesi doldu |
| 32225609438 | Install Playwright Chromium | 24dk 32sn | iş bütçesi doldu |
| 32224496574 | Install Playwright Chromium | 24dk 16sn | iş bütçesi doldu |
| 32229863553 | (sağlıklı karşılaştırma) | **1dk 18sn** | başarılı |

Aynı sınıf `supabase-migrate` işinde de görüldü: "Install PostgreSQL client" adımı
27 dakika asılı kalıp prod migration'ını geciktirdi.

### 1.1 Reçete ile kök sebep aynı şey değildi

İlk teşhis "tarayıcı indirmesi yavaş, önbellek koy" idi. Günlük bunu **çürüttü**:
asılan kısım `--with-deps` bayrağının çağırdığı **apt**'ydi.

```
Ign: http://azure.archive.ubuntu.com/ubuntu noble InRelease     (tekrar tekrar)
Hit: https://archive.ubuntu.com/ubuntu noble InRelease
Get:5 https://archive.ubuntu.com/ubuntu noble-security InRelease
...   24 dakika boyunca TEK SATIR ÇIKTI YOK, sonra iptal
```

Sağlıklı koşumdaki ayrışma: **apt ~70 saniye, tarayıcı indirmesi ~8 saniye.** Yani
`ms-playwright` önbelleği toplam sürenin yalnız 8 saniyesine dokunur ve asılmayı
hiç engellemez. **Ders:** bir reçete ne kadar makul görünürse görünsün, hangi
parçanın asıldığı ÖLÇÜLMEDEN uygulanırsa yanlış yarıya çare yazılır.

## 2. Kurallar

1. **Sınırsız kurulum adımı yasak.** Ağdan indiren her adım `timeout-minutes`
   ilan eder. Bu adımın kendisini öldürür — işin 25 dakikalık bütçesini değil.
2. **Tek deneme yasak.** Kurulum komutu `scripts/ci/retry-bounded.sh <saniye>
   <deneme> -- komut` üzerinden koşar. Geçici ayna/ağ arızası kalıcı kırmızıya
   dönüşmemeli; ama her deneme **sınırlı** olmalı.
3. **apt sertleştirilmeden çağrılmaz.** apt kullanan iş `scripts/ci/apt-hardening.sh`
   çalıştırır: `ForceIPv4`, `Retries 3`, 20 saniyelik http/https zaman aşımı.
   Varsayılan apt'nin zaman aşımı yoktur — sessizce sonsuza kadar bekler.
4. **İki kemer birden.** Betik (kural 2) ve `timeout-minutes` (kural 1) birbirinin
   yedeğidir. Betik bozulursa adım yine sınırlıdır; adım sınırı yanlış ayarlanmışsa
   betik yine tekrar dener.
5. **Sıfırla çıkmak yasak.** Kurulum sarmalayıcısı başarısızlıkta ASLA `0` dönmez.
   (İlk sürüm tam bunu yapıyordu: `if cmd; then …; fi` sonrasında `$?` — POSIX
   gereği — `0`'dır ve üç deneme de düşerken adım yeşil kalıyordu. Davranış
   testiyle yakalandı, varsayımla değil.)

### 2.6 ÖNCE KALDIR, kaldıramıyorsan SINIRLA

Sınırlamak iyidir; hiç çağırmamak daha iyidir. 2026-08-19'da başarılı bir advisor
koşumunun kurulum günlüğü açıldı ve şunu söyledi:

```
The following NEW packages will be installed:  postgresql-client
Need to get 11.6 kB of archives.
```

**Onbir kilobayt.** apt'nin kurduğu tek şey `postgresql-client` META paketiydi —
içinde ikili dosya yok, yalnız işaretçi. Gerçek istemci (`postgresql-client-16`)
koşucu imajında zaten vardı; olmasaydı NEW packages listesinde görünürdü. Yani
saatlerce süren asılmalar, hiçbir şey kurmayan bir tur için ödeniyordu.

**KURAL:** Bir kurulum adımı yazmadan önce sor: *bu araç koşucu imajında zaten var mı?*
Varsa adım silinir ve yerine **fail-closed bir bekçi** konur — araç yoksa gürültülü
düşsün. "Varsayalım ki vardır" demek, bu cetvelin onardığı sınıfın ta kendisidir.

### 2.7 Kemer aritmetiği — dış kemer içtekini KESMEZ

`timeout-minutes`, sarmalayıcının **en kötü** süresinden büyük olmalı:

```
en kötü = sınır × deneme + 10 sn × (deneme − 1)
```

Bu kuralı ilk sürümde yazdım ve **kendim ihlal ettim**: `retry-bounded.sh 300 3`
(en kötü 920 sn = 15,3 dk) yazıp adıma 12 dakika vermiştim — üçüncü deneme hiç
koşamazdı, yani "üç kez dener" iddiası kâğıt üstünde kalıyordu. Kusur ölçümde değil
**aritmetikte**ydi; bu yüzden kapıya ayrı bir iddia olarak girdi.

İkinci kısıt: **adım sınırlarının toplamı iş bütçesini aşmamalı.** Aşarsa sınırlama
işi kurtarmaz, yalnız kimin yaktığını değiştirir. Bu yüzden deneme sayısı 3'ten 2'ye
indi: sağlıklı süre 47 saniyeyken 300 saniyelik sınır zaten 6 kat pay bırakıyor —
üçüncü deneme pay değil kumardı.

### 2.8 Vekili değil ASIL ŞEYİ kapıya koy

Bir kurulum adımının çıkış kodu, yeteneğin **vekilidir** — asıl soru değildir. Asıl
soru "apt geçti mi" değil, "**tarayıcı açılıyor mu**"dur.

2026-08-19'da master'da ölçüldü: `a8854cf7` koşumunda apt iki denemede de 300 saniyeyi
doldurdu, üçüncüsü kesildi, `admin-smoke` KIRMIZI yandı — ama gerekli kütüphaneler
koşucu imajında zaten olabilirdi ve testler pekâlâ koşabilirdi. Kapı yanlış şeyi
soruyordu.

**KURAL:** Kurulum adımı, yeteneğin kendisini ölçen bir adımla eşleşiyorsa
**en-iyi-çaba** olabilir (`continue-on-error`), ama o zaman peşinden **gerçek yetenek
probu** ZORUNLUDUR ve o prob fataldir. Prob olmadan `continue-on-error` yazmak
fail-open'dır; probla birlikte yazmak kapıyı **güçlendirir**, çünkü vekil yerine
asıl şey ölçülür.

Burada uygulanışı: `playwright install-deps` en-iyi-çaba; ardından Chromium'u
gerçekten açıp bir sayfa render eden ~5 saniyelik prob fatal.

### 2.9 Paralel arka plan kurulumu (ALT-38f, 2026-10-07)

Kural 1-5 ve 2.8 DEĞİŞMEZ; yalnız kurulumun NEREDE koştuğu değişti. `admin-smoke` işinde `playwright install-deps`, Build ile PARALEL arka planda koşar
(`scripts/ci/arka-plan.sh baslat`); sonucunu Build'ten sonraki `bekle` adımı toplar. Ölçüm (88 başarılı koşu, 2026-10-04..07): adım sıralıyken medyan 15 sn
(p90 23 sn, sağlıklı en uzun 52 sn) ve 3 koşuda (%3,4) 187, 339, 341 sn (ilk deneme 300 sn sınırını doldurdu). Build medyan 166 sn olduğundan adımın onu beklemesi için sebep yoktu.
Paralel yolun canlı ölçümü (PR #1742, 6 koşu): komut arka planda 15-25 sn sürdü, `bekle` adımında bekleme 0 sn, derleme süresi etkilenmedi (derleme 91 sn, önceki 92 sn). Takılma bu koşularda
tetiklenmedi: kuyruğun kesilmesi mekanizma ve test (INV-E2E-HIZLI-3/4) olarak kanıtlı, canlıda ÖLÇÜLMEDİ.

- **Başlatan adım kural 1-2'ye uyar.** Adım `timeout-minutes` ilan eder ve komut `retry-bounded.sh` ile koşar; kapı (INV-CI-INSTALL-1) bu paralel yolu da tarar,
  çünkü komut metni adımın gövdesindedir. Kemer aritmetiği (2.7): 75 sn × 2 + 10 = 160 sn < 4 dk.
- **Sınır 300 sn'den 75 sn'ye indi** (sağlıklı en uzunun 1,4 katı): takılan ilk deneme 75 sn'de kesilir, ikinci deneme geçer; eskiden kuyruk 340 sn'ye çıkıyordu. Sağlıklı süre
  Build'in içinde kaldığı için kuyruk işin süresini uzatmaz. En kötü durumda (iki deneme de takılır) `bekle`, `baslat`tan 240 sn sonrasına kadar bekler.
- **`bekle` en-iyi-çabadır** (`continue-on-error`): 2.8 ile aynı gerekçe, asıl kapı prob. Prob `bekle`den SONRA koşar ve fataldir; eksik kütüphanede iş ADIYLA kırmızıdır
  (sessiz yeşil yok). Prob yarım kurulumu görmesin diye `bekle` probtan ÖNCE gelir (INV-E2E-HIZLI-3 sırayı ölçer).
- **Süreç ölürse yeniden koşar.** Arka plan işlemi sonuç yazmadan ölürse (ör. runner öldürürse) `bekle` komutu ön planda yeniden koşturur ve uyarı verir: mekanizma bozulsa bile
  iş eski sıralı davranışına düşer, paralellik kaybolur, doğruluk kaybolmaz. Süre dolarsa (124) komut ÖLDÜRÜLMEZ: kendi sınırı vardır, kapıyı prob verir.
- **Ne kuruyor.** Günlükte komutun YENİ kurduğu tek şey yazı tipleridir (`fonts-freefont-ttf`, `fonts-ipafont-gothic`, `fonts-unifont`, `fonts-wqy-zenhei` ve xfonts paketleri) ve beş mesa/freetype
  yükseltmesi; Chromium'un çalışma kütüphaneleri koşucu imajında zaten kurulu ("already the newest version"). Adım 2.6'ya göre KALDIRILABİLİR görünür, ama yazı tipi kümesini
  değiştirir: test ortamının yazı tipi kümesi değişirse reflow ve axe ölçümleri etkilenebilir. O karar ayrı bir iştir ve ÖLÇÜLMEDİ; bu işte yalnız adımın maliyeti gizlendi.

### 2.10 Canlı veritabanı okuma cetveli: hangi kontrol, ne zaman canlıyı okur (OPS-780 / ALT-332 / ALT-344, 21-22 Aralık 2026)

**Karar (Recep, yazılı: 21 Aralık yol süzgeci; 22 Aralık genişletme, kart OPS-791).** Canlı proje Free planda Nano (0,5 GB; IO tabanı 250 IOPS / 5 MB/s). CI koşucuları 20 Aralık 14Z-20Z'de 6 saatte ~209 bin okuma
yaptı; 21 Aralık'ta (13:29Z ve ~14:00Z-22:16Z) disk IO bütçesi tükenip veritabanı bağlantı kabul etmedi. Bu yüzden canlıyı okuyan kapılar PR ve master itmesinde YALNIZ değişiklik canlıyı ilgilendiriyorsa koşar;
geri kalan her şeyi GÜNDE 1 zamanlı koşu ve elle tetikleme denetler. Karar `scripts/ci/canli-db-gerekli-mi.cjs`'te; betik PR'ın/itmenin kendisinden değil TABANDAN (`git show HEAD^1:`) çıkarılır, taban kopyası
yoksa ya da herhangi bir hata varsa kapılar KOŞAR. Zorunlu kontrol adları (`ci`, `admin-smoke`, `yeni-site`, `tarayici`) değişmez; `admin-smoke`ta atlama ADIM düzeyindedir (iş ADI yeşil biter ve koşu sayfasına
"bu koşuda canlı okunmadı" yazar), db-advisor işleri zorunlu kontrol değildir (`gh api .../branches/master/protection` → `required_status_checks.contexts`, 21 Aralık'ta ölçüldü). Dal koruma ayarı DEĞİŞMEZ.
**Canlıyı ilgilendiren yollar** (bu listedeki bir dosya değişirse kapılar KOŞAR; E2E Smoke için PR'da `supabase/`, `scripts/db/` vb. altı yol bunun DIŞINDADIR, bkz. aşağıdaki ALT-416 notu): `supabase/**` (migration, edge fonksiyonu, ayar), `scripts/db/**` (kapı betikleri), `e2e/**`, `src/types/database.types.ts`,
`docs/anon-yazma-politika-ilani.json` (anon-yazma nöbetçisinin girdisi), `scripts/katalog/katalog-sayim.mjs` ve `.github/ci-bagimliliklari/**` (kapıların içe aktardığı/çağırdığı dosyalar), `src/lib/rbac.ts`,
`src/views/admin/**`, `src/lib/admin/**`, `src/components/admin/**` (rls-role-coverage bu üç yüzeyi YEREL tarar), `src/app/admin/**` ve `src/app/**/admin/**` (eski kuralın devamı, ihtiyatlı), `.github/workflows/db-advisor.yml`,
`.github/workflows/e2e-smoke.yml`, `scripts/ci/canli-db-gerekli-mi.cjs`. ALT-350: admin-smoke'un SINADIĞI giriş ve ödeme hunisi yolları da listededir (`e2e/admin-smoke.e2e.ts` ve `e2e/checkout-smoke.e2e.ts`'in dokunduklarından
türetildi: `src/middleware.ts`, `src/app/[lang]/{auth,cart,checkout}/`, `src/views/checkout/`, `src/contexts/{AuthContext,AuthContextDefinition,CartContext,CartProvider}`, `src/lib/{ensureSessionFresh,order,orderStatusService}.ts`,
`src/lib/supabase/`, `src/app/api/{webhook,health}/`, `src/views/{LoginPage,CheckoutPage,CartPage}.tsx`, `src/hooks/{useAuth,useCartHook}.ts`, `src/utils/router.ts`; denetçi turu giriş formu ve checkout orkestrasını ekletti); bu dosyalar nadiren değişir, DB yükü artmaz. Bekçi listedeki her yolun depoda var olduğunu ölçer (taşıma listeyi sessizce boşaltamaz). `src/**` tamamı ve
`package.json`/kilit dosyası DIŞARIDA kalır. Master itmesinde süzgeç yalnız `HEAD^1 == github.event.before` iken (tek commit) geçerlidir; çok commit'li itme, ilk itme ya da sıfır SHA'da kapılar koşar. **İSTİSNA (ALT-361, #3294, 22 Aralık): db-advisor'da süzgeç master itmesinde YOKTUR**, yalnız PR'da çalışır; master itmesinde kapılar her zaman koşar (aşağıdaki "db-advisor master itmesi" paragrafı). e2e-smoke aynı kalır. Şüpheli yol (`..`, `\`, kontrol karakteri,
mutlak yol, 1024+ karakter), boş/okunamayan liste ve 2000+ dosya da kapıları koşturur. Git farkı `--no-renames` ile okunur (taşıma, eski yolu gizleyemez).

**E2E Smoke için PR'da daha dar kapsam (ALT-416, OPS-889, 24 Aralık 2026).** 24 Aralık sayımı (Supabase edge günlüğü, 09:00-11:10Z): ~18,8 bin REST istek, GitHub koşucuları %69; en büyük kalem `E2E Smoke` işinin "Build (real Supabase env)" adımı (`vars.E2E_SUPABASE_URL` canlı projeyi gösterir; eski site tabloları ~6,7 bin istek). Aynı karar betiği iki iş akışına hizmet ettiği için migration ve veri paketi PR'ları, eski sitenin kodunu değiştirmedikleri halde E2E derlemesini de tetikliyordu. `e2e-smoke.yml` karar adımına `KAPSAM: e2e` verir; betik bu kipte YALNIZ `pull_request` olayında `supabase/`, `scripts/db/`, `scripts/katalog/katalog-sayim.mjs`, `.github/ci-bagimliliklari/`, `docs/anon-yazma-politika-ilani.json` ve `.github/workflows/db-advisor.yml` yollarını ilgili saymaz (eski sitenin kodu, `src/types/database.types.ts`, `e2e/`, `playwright.config.ts`, kapının kendi iş akışı ve betiği listede KALIR). Master itmesi, zamanlı ve elle koşu aynen tam; DB Advisor `KAPSAM` vermez ve eski listeyle karar verir. Zorunlu kontrol adı (`admin-smoke`) değişmez, atlanan iş yeşil biter. BEDEL (açık yazılır): migration PR'ı canlıya birleşmeden E2E ile denenmez; migration canlıya inince master itmesindeki tam koşu ve günlük koşu bunu yakalar. Bekçi: INV-CANLI-DB-YOL-SUZGECI-1 (ALT-416 bloğu).

**E2E Smoke anon katalog kaydı (ALT-460 madde 4, 26 Aralık 2026).** Aynı sayımda E2E Smoke'un `next build` ve `next start` adımları anon katalog tablolarını (`/rest/v1/`) her koşuda canlıdan baştan okuyordu (~6,7 bin istek, çıkış verisinin en büyük tek kalemi; ölçüm kaynağı yukarıdaki sayım, bu iş canlı günlükten yeniden ölçmedi). `scripts/ci/e2e-kayit.cjs` bu okumaların yanıtlarını günde bir kez kaydeder (Actions önbelleği; anahtar DEĞİŞMEZ olduğundan her kayıt benzersiz `e2e-anon-kayit-v1-<gün UTC>-<run_id>-<run_attempt>` anahtarıyla yazılır, geri yüklemede `restore-keys` önce bugünün kayıtlarını sonra tümünü dener ve GitHub en yeni eşleşeni verir; `oynat` kipinde kopya YAZILMAZ, damga adımı geri yüklenen anahtarı verir ve yazma eylemi "zaten var" diyerek geçer, böylece dünün kaydı bugünün anahtarına taşınıp 36 saat sınırını uzatamaz); kayıt taze (en çok 36 saat) oldukça diğer koşular aynı anon GET'leri kayıttan alır. Yalnız GET/HEAD, Supabase kökeni, `/rest/v1/`, yetki başlığı yok ya da anon anahtar olan istekler girer; kullanıcı jetonlu (admin, sepet, ödeme), `/auth/`, `/storage/`, `/functions/` ve her yazma isteği hep canlıdır. Kapı gevşemez: testler, derleme ve beklentiler aynı; `playwright test` komutuna süzgeç eklenemez (bekçi). Kayıt yok, bayat (>36 saat), boş ya da bozuksa canlıya sessizce düşülmez: `kaydet` kipi açıkça seçilir (`::notice`), koşu bugünkü gibi canlıdan okur ve yeşil bitince kaydı üretir; zamanlı ve elle koşu kaydı her zaman yeniler. Kayıtta olmayan sorgu (PR bir sorguyu değiştirdi) canlıya gider ve özet satırında sayılır; bozuk kayıt dosyası açık hata verir. Kırmızı koşu kayıt üretmez (damga ve önbelleğe yazma örtük `success()` ile). `build:ci` `NODE_OPTIONS`u `${E2E_KAYIT_NODE}` ile genişletir (boşsa davranış aynı); `next start` ön yüklemeyi `NODE_OPTIONS` ile miras alır. BEDEL (açık yazılır, kapı içeriği aynı ama ÖDÜNLEŞİM var): PR koşusu canlı anon okuma sağlığını en çok 36 saat gecikmeyle görür; canlı veritabanı değişikliği master itmesinde ya da 05:00 UTC zamanlı koşuda yakalanır; sepet, ödeme ve her yazma yolu hep canlıdır. ÖLÇÜM: sayaç `exit` olayına bağlı değildir (CI'da `next build` işçileri ve `next start` sinyalle ölünce `exit` ateşlenmedi, özet 0 süreç gösterdi); her değişimde (en çok 250 ms'de bir) atomik yazılır ve özet satırı `kayıttan N, canlıdan M, kaydedilen K (S süreç); dizin: F dosya, B bayt` biçimindedir; oynat kipinde kayıttan 0 ise `::warning` verir. Bekçi: INV-E2E-KAYIT-1 (`src/__tests__/conformance/e2e-kayit.test.ts`: kayıt mantığı gerçek geçici dizinde, iş akışı sabotajları).

| Kontrol | PR / master itmesi, değişiklik canlıyı ilgilendirmiyor | PR / master itmesi, canlıyı ilgilendiriyor | Günlük zamanlı koşu ve elle tetikleme |
|---|---|---|---|
| db-advisor › advisor (SQL denetimleri) | PR: ATLANIR; master itmesi: KOŞAR (ALT-361) | koşar | koşar (04:30 UTC) |
| db-advisor › catalog-integrity (arama davranışı, aile-kategori dahil; 8 sn sorgu sınırı, tek sıra) | PR: ATLANIR; master itmesi: KOŞAR (ALT-361) | koşar | koşar |
| db-advisor › rls-role-coverage (anon-yazma, storage-yazma, webhook-yanıt, maliyet-kolon, RLS-sarma, denetim izi nöbetçileri) | PR: ATLANIR; master itmesi: KOŞAR (ALT-361) | koşar | koşar |
| db-advisor › tip-drift (Management API, canlı SQL değil) | KOŞAR (daraltılmadı) | koşar | koşar |
| e2e-smoke › admin-smoke (kurulum, derleme ve test adımları) | adımlar ATLANIR, iş yeşil biter | koşar (PR'da `supabase/`, `scripts/db/` vb. hariç, ALT-416; master itmesinde hepsi) | koşar (05:00 UTC) |
| webhook-nobetcisi (ayrı iş akışı, ALT-353; tek sorgu) | koşmaz (PR tetiği yok) | koşmaz | her 2 saatte (UTC 01:17, 03:17, …, 23:17; günde 12 koşu) ve elle |
| ci, yeni-site, tarayici | KOŞAR (canlı okumaz) | koşar | yalnız PR/itme |

**db-advisor master itmesi (ALT-361, #3294, 22 Aralık).** DB Advisor master'da her birleşme için ayrı koşuyordu (SHA başına grup, iptalsiz; 22 Aralık'ta 11+ kuyruk, canlı veritabanı zaman aşımı). Artık master itmesi TEK grupta (`db-advisor-master`) ve iptallidir: kuyrukta ya da koşarken yeni commit gelince eskisi iptal edilir, yalnız en yeni commit koşar. Yol süzgeci (`kapi` işi, `id: karar`) bu yüzden YALNIZ PR'dadır: iptalli grupta A (migration) iptal edilip B (ilgisiz) gelirse süzgeç yalnız B^1..B farkına bakar ve A hiç denetlenmezdi. Master'da kapılar her zaman koşar. Ölçüm (7 gün, 15-22 Aralık): 248 master itmesi, 216'sı (%87) canlıyla ilgisiz; tam koşunun aktif SQL süresi ~1-2,5 dk (advisor 16-33, catalog-integrity 13-76, rls-role-coverage 11-38 sn), başarılı koşu süresi kuyruk dahil medyan 118 sn, p90 2240 sn. Bilinçli olarak YAPILMADI: süzgeci push'ta "son başarılı koşunun commit'inden bu yana" farka bağlamak (gh API + `actions: read` + fetch-depth 0 + karar betiği yeniden yazımı; kazanç burst başına ~2 dk SQL). Yeniden açma eşiği: veritabanı bir kez daha tıkanır ve DB Advisor SQL'inin payı ölçülürse (kart ALT-363). Bekçi: INV-DB-ADVISOR-SIRA-1, INV-CANLI-DB-YOL-SUZGECI-1.

**Master'da admin-smoke sırası.** admin-smoke master itmesinde kendi grubunda İPTALSİZ sıradadır (`cancel-in-progress: false`, `queue: max`): atlanan bir itme de işe girer ve iptalli grup olsaydı canlıyı ilgilendiren önceki
commit'in smoke'unu iptal ederdi (denetçi bulgusu). Atlanan koşu saniyeler sürer. İmaj işleri ayrı gruplardadır (ALT-340), bu sıra yalnız smoke'ları dizer. Listede olmayan `scripts/ci/font-preload-olc.cjs` ve
`scripts/ci/degisiklik-sinifi.cjs` gibi admin-smoke yardımcıları da aynı açık bedel sınıfındadır.

**Görünür uyarı.** Günlük DB Advisor koşusunda bir kapı kırmızıysa `gunluk-uyari` işi koşu sayfasına kırmızı açıklama ve özet yazar ve kendisi kırmızı biter; GitHub zamanlı koşu başarısızlığını depo sahiplerine
e-postayla da bildirebilir (bildirim cron satırını son düzenleyene gider, garanti değildir). Kalıcı bir kayıt (issue) açmak ek yazma izni ister; izin değişikliği bu işin dışındadır.

**BEDEL (açık).** `src/` ve `apps/` değişikliğinde admin-smoke duman testi (render-döngüsü, ödeme hunisi) PR'da koşmaz: bozuk bir değişiklik birleşebilir ve ancak ertesi günkü zamanlı koşuda ya da elle tetiklemede
görünür. catalog-integrity `src/**/*.ts(x)` içindeki kategori slug değişmezlerini (`Routes.category('…')`, `categorySlug:`) canlı kategorilerle karşılaştırır; bugün bunu yalnız dört dosya taşır ve DAR yol olarak listededir
(`kategoriSayfasi.tsx`, `CategoryShowcase.tsx`, `ApplicationSolutions.tsx`, `CategoryLandingView.tsx`); bekçi testi desenleri `catalog-integrity.mjs`'ten okuyup slug taşıyan her dosyanın listede olduğunu ölçer (yeni dosya slug
değişmezi taşırsa test kırmızı verir, dosya listeye eklenir). Admin-smoke girdilerinden `playwright.config.ts` listededir; `package.json` ve `pnpm-lock.yaml` bilerek DEĞİL (her bağımlılık PR'ı canlıyı okutmasın; bozulma günlük
koşuda görünür; OPS kararı). Kalan açık bedel: bu dört dosya dışında, listede olmayan bir dosyaya eklenen slug değişmezi test tarafından PR'da yakalanır (kırmızı vitest), canlı doğrulaması ertesi sabah yapılır. Ek sınır: zamanlı
koşu ile elle tetikleme `refs/heads/master` üzerinde aynı eşzamanlılık grubundadır ve birbirini iptal edebilir (iş akışı düzeyi `github.ref` anahtarı bekçilerle sabit; ayrı karar). `webhook-yanit-nobetcisi` yalnız son ~6 saati
görür (pg_net.ttl, 22 Aralık ölçüldü: 6 saat) ve db-advisor içinde günde bir koşar; bu körlüğü ALT-353 DARALTIR (kapatmaz: GitHub schedule gecikir/düşürür; bu depoda 6 saatlik nominal cron 7-10 saatte koşuyor, 22 Aralık ölçüldü): ayrı iş akışı `webhook-nobetcisi.yml` (UTC 01:17, 03:17, …, 23:17; günde 12 koşu; en uzun NOMİNAL boşluk 2 saat; sıklık kararı: proje sahibi, 22 Aralık 2026, OPS penceresi) yalnız bu TEK sorguyu koşar (kilitli pg sürücüsü, 8 sn statement_timeout (PGOPTIONS; Supavisor uygulaması ölçülmedi, asıl sınır adım zaman aşımı), 8 dk iş sınırı, yalnız `contents: read`). Diğer canlı kontroller günde bir kalır. Bekçi: INV-WEBHOOK-NOBETCI-SIK-1 (`webhook-nobetcisi-is-akisi.test.ts`). Zamanlı koşu kırmızı bildirimi GitHub'da son cron düzenleyene gider, depo sahiplerine garanti değildir. Bu, yük kararının bilinçli bedelidir; ikinci aşama (geçici Postgres kopyası, ayrı kart) bu bedeli kaldırmayı hedefler.

Bekçi: INV-CANLI-DB-YOL-SUZGECI-1 (`src/__tests__/conformance/canli-db-yol-suzgeci.test.ts`; sabotaj: ilgili listeden `supabase/`, `scripts/db/`, kapı iş akışı ya da karar betiği düşerse ve olay listesine `schedule` girerse kırmızı).

**GERİ DÖNÜŞ ŞARTI.** Kopya veritabanı ya da Türkiye sunucusu (ALT-247) kurulup CI okumaları canlı projeye gitmez olunca bu daraltma KALDIRILIR ve her PR'da kapılar tam koşar. Bu geçici bir yük kalkanıdır,
kalıcı kapı kararı değildir; kaldırma işi ALT-247 kapanışının maddesidir. **Kapıyı gevşettiği için** sahibi Recep'tir: kapsamı genişletmek (başka yol eklemek) Recep kararı ister.

### 2.11 İmaj derlemesi ve dağıtım sonucu (ALT-462, 26 Aralık 2026)

**Olay.** Üretim sunucusunun diski doldu (48 GB'ın 99 MB'ı boş; sunucuda 111 sürüm kopyası, 100'ü 25 Aralık'ta oluşmuş) ve iki sitenin yeni sürümü yayına çıkamadı. İki neden birden vardı: (1) master'a her itme, imaja giremeyen yollar (`scripts/`, testler) için bile eski site imajını derleyip dağıtıyordu; (2) "Coolify'a dağıt" adımı yalnız isteğin kabulüne (HTTP 200) bakıyordu, Coolify içinde düşen dağıtım iş akışında yeşil kalıyor ve ancak aşağı akıştaki sürüm beklemesinin zaman aşımında görünüyordu.

**Kural 1 — atlama listesi türetilir, elle yazılmaz.** `scripts/ci/imaj-gerekli-mi.cjs` değişen dosyaları `.dockerignore` kurallarına (Docker anlamı: son eşleşen kazanır, `!` geri alır, üst klasör eşleşmesi sayılır; BuildKit `Dockerfile.dockerignore` varsa onu okur) ve kök `Dockerfile`'ın bağlam-içi `COPY`/`ADD` kaynaklarına karşı denetler. Dışlanan yol imaja giremez: yalnız onlar değiştiyse imaj derlenmez. Dışlanmayan yol, `Dockerfile`, `.dockerignore` ve `Dockerfile`'da adıyla kopyalanan yol DERLER. Şüphede derlenir: ayrıştırılamayan desen, şüpheli yol, boş liste, push olmayan olay, taban bulunamaması, her hata. `.dockerignore`'a eklenen satır atlamayı otomatik genişletir; bunun için ikinci bir liste yoktur. ALT-462 ile `.dockerignore`'a `scripts/*` (istisna: `!scripts/assert-node-major.mjs`, Dockerfile'ın okuduğu tek dosya), `**/__tests__`, `**/*.test.ts` ve `**/*.test.tsx` eklendi; `.github/`, `.claude/`, `docs/`, `apps/` zaten dışlıydı. Bekçi: INV-YAYIN-IMAJI-ATLA-1 (`yayin-imaji-atlama.test.ts`): Dockerfile'da ve `next.config.mjs`'te geçen her depo yolunun dışlanmadığını ölçer. BEDEL: `.github/` değişikliği artık master'da imajı derletmez (iş akışı değişikliği PR'da `paths` ile zaten derlenir; elle koşma her zaman derler). `supabase/` bilerek dışlanmadı (şüphede derle; ayrı karar).

**Kural 2 — dağıtım adımı sonucu bekler.** `scripts/ci/coolify-dagitim-bekle.cjs` (iki iş akışında): `POST /api/v1/deploy` yanıtından `deployments[0].deployment_uuid` alır, `GET /api/v1/deployments/{uuid}` ile 15 sn aralıkla en çok 15 dk yoklar (adım sınırı 20 dk). `finished` yeşil; `failed` ve `cancelled-by-user` HEMEN kırmızı ve günlükten sorunu anlatan son satırlar (ör. `no space left on device`) iş günlüğüne yazılır; `queued` ve `in_progress` beklenir. `status` değerleri Coolify dokümanında listelenmiyor (alan yalnız `string`); yukarıdaki beş değer Coolify kaynağından beklenen kümedir. Tanınmayan değer kırmızı VERMEZ: `::warning::BELİRSİZ` notu düşer ve zaman aşımına kadar sürer. `skipped` son durumdur: uyarıyla çıkış 0 (dağıtım yapılmadı, canlı sürüm bekçisi karar verir). Durum okuması 401/403 dönerse (belirtecin okuma yetkisi yok) beklemeden `::warning::BELİRSİZ, belirtecin okuma yetkisi yok` yazılır ve çıkış 0 verilir (kuyruk 15 dk tutulmaz; GitHub belirtecinin yerel belirteçle aynı olduğu kanıtlı değil, ölçülmedi). İstek kabul edilip yanıtta dağıtım kimliği YOKSA kırmızıdır (sessiz yeşil yok). Zaman aşımı kırmızıdır. Belirteç yalnız `Authorization` başlığında gider. **Ham günlük basılmaz (PUBLIC depo, iş günlüğü herkese açık; Coolify günlüğü ortam değişkeni, anahtar, URL kimliği taşıyabilir, maskeleme yetmez):** günlük yalnız sabit kalıp listesine eşlenir (disk dolu, imaj çekilemedi, bellek yetersiz, sağlık kontrolü, port kullanımda, derleme başarısız); eşleşme yoksa "Sebep Coolify panelinde (dağıtım `<uuid>`)" yazılır. Dağıtım kimliği ve durum kelimesi (yalnız kısa harf biçimindeyse) yazılabilir. Yeni gizli anahtar yoktur. Bekçi: INV-COOLIFY-DAGITIM-DURUM-1 (`coolify-dagitim-bekle.test.ts`).

Disk bütçesi ve sunucu tarafı ölçüm: `docs/plans/tasima-do-coolify-2026-11-15.md` "Disk bütçesi".

## 3. Muafiyetler — ADLA yazılır

**Şu an muafiyet YOK.** Liste bilerek boş: tek muafiyet (`db-advisor.yml`) yazıldığı
gün filoyu üç kez kilitledi ve 2026-08-19'da kaldırıldı.

> ⚠️ **MUAFİYET YAZARKEN SORULACAK SORU — acıyla öğrenildi.** *Bu dosya yalnız kendi
> işini mi bloke eder, yoksa PAYLAŞILAN bir kaynağı mı tüketir?* `db-advisor.yml`'in
> zaman sınırsız apt adımı asıldı, iş düzeyi `timeout-minutes` de olmadığı için
> GitHub'ın 6 saatlik varsayılanı devreye girdi ve **aynı anda 19 koşum** eşzamanlılık
> yuvalarını tuttu; gün boyunca 34 koşum elle iptal edildi.
>
> İkinci ders: o adımda `continue-on-error: true` VARDI ve yetmedi. **"Hata sayılmıyor"
> ile "kaynak yakmıyor" aynı şey değildir** — iş kırmızı olmuyordu ama yuvayı yine
> saatlerce tutuyordu.
>
> Paylaşılan kaynak tüketen bir dosyada doğru hamle sessiz muafiyet değil, sahibine
> acil not + devir talebidir. Yeni bir muafiyet yazılırsa yanına "paylaşılan kaynak:
> EVET/HAYIR" notu ZORUNLUDUR.

Muafiyet listesi kapının kendi dosyasındadır; süresiz muafiyet yoktur — her satır
bir kaldırma koşuluyla birlikte yazılır.

## 4. Kapı

`src/__tests__/conformance/ci-install-bounded.test.ts` — INV-CI-INSTALL-1.
Kapı, iş akışı dosyalarını okur; ağdan indiren her adımda kural 1 ve 2'yi arar.
Yeni bir iş akışı sınırsız `apt-get` ya da `playwright install` yazarsa kırmızı yanar.

Paralel yol (2.9) için ek kapılar: `INV-E2E-HIZLI-3` (`e2e-smoke-paralel-kurulum.test.ts`: adım sırası, sınır ve deneme sayısı, `bekle` süresi ve en-iyi-çaba,
probun fatal olması ve `bekle`den sonra gelmesi) ve `INV-E2E-HIZLI-4` (`scripts/ci/__tests__/arka-plan.test.ts`: betik gerçek bash ile, sabotajlı).
