# Yeni Site Standardı (`apps/site`) — v1.7

> **Ne yönetir:** Yeni sitenin (vitrin + panel/ERP, `apps/site`) KALICI kuralları: kapsam ve dosya sahipliği, mimari (iki kabuk, rota
> modülü, dil öneki, eski adres 308 haritası, yetki, tazeleme ucu, sözlük), dağıtım ve önizleme, dalga kapısı, dalga başlama şartları,
> şema ve migration sırası, geri alma. Eski sitenin kodu (`src/`) ve korunan arka uç bu cetvelin konusu değildir.
> **Niçin var:** 10 Aralık 2026'da yeni sitenin ortak temeli için cetvel yoktu; ALT-260 planı geçici cetvel işlevi gördü ve kalıcı cetveli
> Dalga 0'ın teslimi olarak bıraktı. Plan süreyi, ekran dağılımını ve çürütme turlarını da taşıyan tek seferlik bir belgedir; kurallar orada
> tarih ve tartışma arasında kalır. Bu cetvel yalnız bugün geçerli olan kuralı, kodda ölçülen karşılığıyla yazar; plan ile kod çeliştiğinde
> kod esastır. Kuralı olup kodu ya da kapısı henüz olmayan yerler §9'da tek tabloda, ölçülmeyenler §8'de açıkça yazılıdır.
> **Sahibi:** ALTYAPI (ortak temel; alt sahiplik §1)
> **Kayıt:** ALT-273 (OPS-709, kararlar 11 Aralık 2026). Geçici cetvel: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260; plan değişmez,
> süre ve ekran dağılımı orada kalır).
> **Son doğrulama:** 2026-12-11; yalnız Y15 `components/ds` satırları 2026-12-22'de yeniden ölçüldü (HRT-160: dizin ve `envanter.json` okundu), diğer satırlar 11 Aralık okumasıdır (ölçüm tabanı: `master` c32c1b907; kod okuması `apps/site` ağacı, `.github/workflows/yeni-site*.yml`, kök kapı dosyaları)
> **İlgili cetveller:** `yeni-site-sayfa-yapim-standard.md` (sayfa nasıl yapılır: şartname, kod, kabul; OPS-786) · `erp-workspace-design-standard.md` (tek kabuk, paket ≠ rol, görünürlük sunucuda) · `rendering-cache-standard.md`
> (tazeleme yolu) · `adres-semasi-standard.md` (§1A yeni site şeması; A12 için Y6'daki K3 notuna bak) · `rls-yetki-karari-standard.md` (karar
> yardımcısı, bayat belirteç) · `quote-standard.md` · `migration-safety-standard.md` · `edge-function-security-standard.md` ·
> `barindirma-standard.md` · `i18n-localization-standard.md` · `execution-method-standard.md`. Süreç defteri: `docs/defter/yeni-site-gecis.md`;
> G günü: `docs/plans/gecis-gunu-kitabi-2026-12-14.md`; katalog şeması: `docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md`.

**Dikkat (uygulama farkı):** K3 çakışma kuralı 11 Aralık 2026 akşamı DEĞİŞTİ (Y6 ve §4): farklı bölümlerde de adresin son parçası aynı olamaz.
`apps/site` kodu henüz ESKİ kuralı (farklı bölümde izinli) uygular; kapı güncellemesi ayrı iştir. Bugünkü tohumda yeni kuralı kıran adres
**0**'dır (ölçüm komutu Y6'da), yani güncelleme mevcut adresleri kırmaz.

---

## 1. Kapsam ve sahiplik

**Y1 — Dosya sahipliği `docs/roller/DEPARTMAN-HARITASI.md`'dedir** (üretilmiş; çelişirse harita kazanır). Aşağıdaki tablo 11 Aralık 2026 okumasıdır.

| Yol (`apps/site/` altında) | Sahip | Not |
|---|---|---|
| ortak temel: `package.json`, `proxy.ts`, `next.config.ts`, `Dockerfile`, `lib/rota/**`, `lib/yonlendirme/**`, `lib/yetki/**`, `lib/dil*`, rota düzenleri (`app/[lang]/**/layout.tsx`), `vitest.config.ts` | ALTYAPI | parçalar bu dosyalara dokunmaz; yeni paket gerekirse ALTYAPI'ya gider |
| `app/api/**` (sağlık ucu, tazeleme ucunun `route.ts` dosyası) | ALTYAPI | |
| `lib/tazeleme/**` (etiket, imza, olay, eşleme iş mantığı) | EDGE | `route.ts` yalnız ince bağdır, ALTYAPI'da |
| `components/kabuk/**` (SiteShell ve ortak kabuk kodu) | URUN | `components/kabuk/panel-shell.tsx` ADMIN |
| `styles/**` (token, yazı tipi köprüsü) | TASARIM | |
| `i18n/**` (sözlük, üretici betik çıktısı, K12 kaydı) | I18N | |
| `app/[lang]/(panel)/panel/**`, `lib/alan/**` | ADMIN | panel satış ekranları SATIS |
| `lib/odeme/**`, teklif, sepet, ödeme ve panel satış rotaları | SATIS | |
| `app/[lang]/(vitrin)/**` vitrin sayfaları | URUN (plan §4, K18) | `DEPARTMAN-HARITASI`'nda bu yol için dosya satırı yok; ölçüldü |
| şema: `supabase/migrations/**` (ERP-n, Katalog M3-M5) | ALTYAPI yazar | Recep sözüyle birleşir (kural 13); tip dosyası URUN alanı |
| `.github/workflows/yeni-site.yml`, `yeni-site-imaj.yml`, `yeni-site-canli.yml` | ALTYAPI | kanca ve ayar etkili PR kuralı (filo) geçerli |

Depo dışı sahipler: tasarım sistemi arşivi, prototip ve kural sınamaları (`sinama_s11.py` gibi) Vitrin-ERP'nindir (Design sohbeti); ALTYAPI bunları
değiştirmez, ölçer ve OPS üzerinden sahibine iletir.

**Y2 — Sayfaları departmanlar yazar (K18).** Ürün, Tasarım, Admin ve Satış alt ajan ve maestro dalgalarıyla yazar; her departman kendi PR'ını §6 kapısından
geçirip birleştirir. ALTYAPI ortak kalıbı, migration'ları ve kapıyı taşır, sayfa yazmaz. Aynı anda en çok dört **sayfa yazan** departman çalışır; ALTYAPI
kapı ve migration işi, Katalog veri kartları ve EDGE işi bu sınıra girmez. Bir modülde Vitrin-ERP'nin PR ile yazması deneme olarak ölçülür (modülü OPS seçer);
o modülde dış yazarın PR'ı `supabase/migrations/**`, `.github/**`, `Dockerfile` ve kök ayar dosyalarına dokunamaz, yazma kimliği ve izin kararı Recep'indir,
birleştirmeyi modülün sahibi departman yapar.

**Y28 — Referans haritası (24 Aralık 2026, kaynak OPS emri; ALT-404).** Yeni sitede **görünüş her yerde prototiptir**. İş mantığının kaynağı bölüme göre değişir:

| Bölüm | Görünüş | İş mantığı (ödeme, iade, hesap, sipariş, kupon, durum makinesi) |
|---|---|---|
| Vitrin | prototip | **canlı sitenin kodu** (`src/`; DI ve yetki kuralları yeni sitenin: `apps/site` kalıbı) |
| Panel (yönetim) | prototip | **canlı sitenin kodu** (`src/views/admin`) |
| ERP (satış, cari, stok, servis) | prototip | **tamamen prototip**; canlıdaki küçük ERP kodları kaynak değildir |
| Ürün verisi | prototip | UnoPIM + prototip (değişmedi) |

Prototipin doğrusu claude.ai tarafındaki Vitrin-ERP kopyasıdır; makinedeki kopya (vitrin, panel, satış, cari, stok, servis klasörleri) ondan üretilir, fark çıkarsa claude.ai kazanır. Canlı sitenin kodu **iş mantığı için uyarlanır**, yeniden yazılmaz; arayüzü, metni ve yerleşimi kaynak sayılmaz. Uyarlamada eski kodda karşılığı olmayan alan için yeni şema/migration yazılır; işin kartına "eski sitede var / uyarlanır / yok, yazılır" tablosu konur. Her sayfa şartnamesi hangi dosyalardan çıktığını başlıkta yazar (`yeni-site-sayfa-yapim-standard.md` S3b).

---

## 2. Mimari kurallar

**Y3 — Yer.** Aynı depo, ayrı uygulama: `apps/site`, pnpm çalışma alanı üyesi (`@venthub/site`; `pnpm-workspace.yaml`'da `apps/site`). Gerekçe (ölçülmüş): veritabanı ve
migration tek (`supabase/migrations/`, birleşince prod'a otomatik, kural 13); filo kapıları bu depoda; şema tipleri tek dosya (`src/types/database.types.ts`,
`apps/site` tsconfig yol takma adı `@db/*` → `../../src/types/*`, kopya yok). Ayrı depo önerisi (ALT-259 §8) K20 ile reddedildi. `apps/site` kalıcı yerdir; köke taşıma gerekmez.

**Y4 — Kök kapılar yeni uygulamayı taramaz, yeni uygulamanın kendi kapısı her PR'da koşar.**
- Dışlama: kök `tsconfig.json` `exclude: apps`; kök ESLint `ignores: apps/**`; kök Vitest `exclude: apps/**` (`include` EKLENMEZ: eklenirse `supabase/functions`, `tests/e2e` ve
  `e2e/` testleri sessizce düşer, INV-TEST-KOSU-1); canlı imaj kök `.dockerignore`'da `apps`; `test-kosu-kapsami` `VITEST_DISI` tablosunda `apps/**` satırı.
- Kapı: `.github/workflows/yeni-site.yml` (ALT-493: tek iş 15 dk sınırında kesildiği için parçalandı), her PR'da ve master'a itmede: `yeni-site-derleme` (`tsc -p apps/site/tsconfig.json --noEmit`, ESLint (`--max-warnings 0`, yapılandırma `apps/site/eslint.config.mjs`),
  `next build`), `yeni-site-test` (Vitest, 3 parça `--shard=n/job-total`), `yeni-site` TOPLAYICI (zorunlu kontrol adı; iki parça işi `success` değilse kırmızı, bekçi INV-YENI-SITE-PARCA-1) ve `tarayici`. `tarayici`: derlenmiş uygulamada gerçek tarayıcıda axe (Y22 madde 2). `paths:` filtresi YOK, bilinçli: elle yazılmış yol listesi derleme grafiğini yansıtmaz; zorunlu iş filtreyle ilgisiz PR'ı kilitler ya da atlatılır.
  Kurulum `--ignore-scripts` (kök `postinstall`'ın tam tsc'si koşmasın). `permissions: contents: read` zorunlu (depo PUBLIC); self-hosted runner YOK.
- `yayin-imaji.yml` PR süzgecinde `pnpm-lock.yaml`, `pnpm-workspace.yaml` ve `apps/**` vardır: kilide `apps/site` girdiren PR canlı imajı PR'da derler.
- Dependabot kök girdiden gelir (çalışma alanı üyesi için ayrı girdi pnpm'de desteklenmez).
- Sabotaj kanıtı (iki yönlü): `apps/site`'a bilerek tip hatası → yeni iş kırmızı, kök `ci` yeşil; kök `src`'ye tip hatası → tersi. Kayıt: **sabotaj kanıtı: <PR, eklenecek>**.

**Y5 — Sürümler.** Değişiklik cetvel değişikliğidir (tek satır + ölçüm); sürümde sırayı ve soruyu OPS kurar, ALTYAPI uygular. Ölçüm: `apps/site/package.json`, 11 Aralık 2026.

| Paket | Sürüm | Kural |
|---|---|---|
| next | 16.5.1 (tam sürüm) | `middleware.ts` yerine `proxy.ts` (Node çalışma zamanı, Edge yok); `revalidateTag` iki argümanlı (Y13); `cacheComponents` KAPALI (açmak `rendering-cache-standard.md` değişikliğidir, ayrı kart) |
| react, react-dom | ~19.2.9 (kökle aynı) | React Compiler açık (`reactCompiler: true`, `babel-plugin-react-compiler` 1.0.0) |
| typescript | ^5.7.2, `strict` | `any` ve tip susturma yorumu yasak (ESLint error) |
| zod | ^4.6.6 | |
| eslint-plugin-react-hooks | ^7.1.1 | derleyici kuralları dahil HEPSİ error; satır içi yorumla kural kapatılamaz (`noInlineConfig`) |
| tailwindcss | ^3.4.16 (kökle aynı) | token CSS değişkeni; keyfi değer yasağı yerel ESLint kuralıyla (kural 8) |
| vitest | ^4.1.12 + jsdom + testing-library + vitest-axe | jsdom'daki axe `color-contrast` kuralını koşmaz; kontrast yalnız tarayıcı koşusunda ölçülür (Y22) |
| Node, pnpm | 24, 10 | imaj ve CI |

**Y6 — Rota modülü ve K3 (çakışma kuralı).** Bağlantı ve sayfa adresi yalnız `lib/rota/`'dan üretilir (`rotaAdresi`, `adresUret`, `adresCoz`); elle `/tr/` yazmak yasak (kural 7).
Adres biçimi `/<dil>/<bölüm>/<ad>`; bölümler `urunler|products`, `uygulama-alanlari|applications`, `markalar|brands`, `bilgi-merkezi|knowledge-hub`; kök sayfalar ve öneksiz sabitlerde bölüm
boştur. Rehber adresi `bilgi-merkezi`'dir (adreslerde esas Vitrin-ERP prototipidir). Tohum `lib/rota/tohum/adres.json` Vitrin-ERP prototipinin adres dosyasının değiştirilmemiş kopyasıdır (depodaki LF'li içeriğin sha256'sı
`ce66a58d…`; Windows'ta CRLF'li çalışma kopyasının özeti farklı çıkar, `git show HEAD:<yol>` ile ölçülür); Dalga 0'da tablo bu tohumdan üretilir, veritabanı yoktur. Rota çözümünün `katalog_*` slug kolonlarından gelmesi
V1 işidir (dalga adları `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4) (yalnız `AdresKaydi` kaynağı değişir, kural ve tablo biçimi kalır). Tohumdaki her adres kuralın yeniden ürettiği adresle birebir aynı olmalıdır; sapan tohum yüklemeyi durdurur (fail-closed).

> **K3 (yeni site; OPS-698 kararı 11 Aralık 2026, OPS-709 ile değişti).** Bu K3, `adres-semasi-standard.md`'deki "K3-b" ile karıştırılmaz.
> **GEÇERLİ KURAL:** adresin **son parçası** (`ad`) site genelinde tekildir. Aynı dilde iki ayrı kaydın adresi, bölümleri farklı olsa da aynı son parçayı taşıyamaz. Bir kaydın TR ve EN
> adresinin son parçası aynı olabilir (aynı kaydın kendisidir). Anahtar: (dil, son parça) → kayıt kümesi; küme 1'den büyükse ihlal.
> **⚠ UYGULAMA FARKI:** `apps/site` kodu HÂLÂ ESKİ kuralı uygular (aynı bölümde aynı ad yasak, FARKLI bölümde aynı son parça İZİNLİ): `lib/rota/tablo.ts` `adresCakismalari` anahtarı (dil, bölüm, ad);
> `ortakSonParcalar()` yalnız rapordur, kapı değildir; `lib/rota/cakisma.test.ts` (INV-YENI-SITE-ROTA-2) "FARKLI bölüm, aynı son parça: yeşil (izinli)" ve "öneksiz sabit ile bölümlü bir kayıt aynı son
> parçayı taşıyabilir: yeşil" testleriyle bugün yeni kuralın TERSİNİ doğrular; `apps/site/README.md` ("Çakışma kapısı K3") ve plan §6 K3 satırı ("Önek farklıysa izinli") da eski kuralı yazar. Kapı güncellemesi (anahtarı (dil, ad)
> yapmak, iki testi ihlal beklentisine çevirmek, `ortakSonParcalar`'ı kapıya bağlamak, README'yi düzeltmek) **ayrı iştir**; bu cetvel kodu değiştirmez. Güncelleme gelene kadar K3'ün geçerli sözü bu
> paragraftır, kod ve README değil.
> **Ölçüm (bugünkü tohumda yeni kuralı kıran adres):** 1374 kayıt, 2743 adres; (dil, son parça) anahtarı 2743'ünde de tekil; paylaşılan son parça grubu **0**, paylaşan adres **0**. Aynı ölçü dilsiz
> okunsa da (yalnız son parçaya göre, TR/EN farkı gözetilmeden) ihlal 0'dır. Ölçüm tarihi 11 Aralık 2026, tohum `ce66a58d…`. Komut aşağıdadır.
> **Komşu cetvel:** `adres-semasi-standard.md` A12 "çakışma yalnız aynı önek içinde denetlenir" yazar (sahibi URUN); yeni K3 ile çelişir, güncelleme URUN'a gider. A4 rezerve kelime kapısı ayrı iştir ve kurulu
> değildir (`apps/site/README.md`).

K3 ölçüm komutu (depo kökünde koşar; kodu değiştirmez, dosya yazmaz). Beklenen değerler: `kayit` 1374, `adres` 2743, `tekilSonParca` 2743, `ihlalGrubu` 0, `ihlalAdresi` 0. Tohum (prototip) değişirse sayı yeniden ölçülür;
sıfırdan farklıysa ihlal listesi tohumun sahibine (Vitrin-ERP) gider. Komutun ayırt ediciliği 11 Aralık 2026'da bellekte bozulmuş tohumla sınandı (bir rehber adresinin son parçası bir kategorinin son parçasına eşitlendi): `ihlalGrubu` 1, `ihlalAdresi` 2 döndü; tohum dosyası değiştirilmedi.

```bash
node - <<'EOF'
const a = require('./apps/site/lib/rota/tohum/adres.json')
const kayit = []
const ekle = (tur, kimlik, uc) => kayit.push({ sahip: `${tur}:${kimlik}`, adres: [uc.tr, uc.en] })
for (const t of ['kok', 'kategori', 'aileSayfa', 'aile', 'model', 'marka', 'rehber', 'sabit']) {
  for (const [k, uc] of Object.entries(a[t])) ekle(t, k, uc)
}
for (const t of ['mekan', 'bina']) for (const [k, uc] of Object.entries(a.uygulama[t])) ekle('uygulama', k, uc)
const gruplar = new Map()
let adres = 0
for (const k of kayit) {
  k.adres.forEach((yol, i) => {
    if (!yol) return
    adres += 1
    const anahtar = `${i === 0 ? 'tr' : 'en'}|${yol.split('/').pop()}`
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, new Set())
    gruplar.get(anahtar).add(k.sahip)
  })
}
const ihlal = [...gruplar].filter(([, s]) => s.size > 1)
console.log({ kayit: kayit.length, adres, tekilSonParca: gruplar.size, ihlalGrubu: ihlal.length, ihlalAdresi: ihlal.reduce((n, [, s]) => n + s.size, 0) })
EOF
```

**Y7 — Dil öneki (`proxy.ts`, `lib/dil-oneki.ts`).** Karar sırası değişmez (A9, tek sıçrama): (1) dilden bağımsız yol (`/api`, `/_next`) geçer; (2) eski adres haritası 308; (3) kalkmış adres 410; (4) dil önekli yol
geçer (sondaki `/` varsa normalleştirilmiş yola tek 308; `skipTrailingSlashRedirect` açık, aksi ikinci sıçrama doğar); (5) dil önekli değilse dil tespiti ve önek enjeksiyonu: kök (`/`) dahil **307** (geçici, çünkü hedef
çereze ve başlığa bağlı; `Vary: Accept-Language, Cookie`). Dil tespiti (A10): `NEXT_LOCALE` çerezi, yoksa `Accept-Language` (`q` ağırlığı, `q=0` seçilmez), yoksa `tr`. Desteklenen diller `lib/dil.ts` `DILLER`
(`tr`, `en`); bilinmeyen önek dil sayılmaz. `proxy.ts` veritabanı sorgusu YAPMAZ (kural 12) ve `Location` yalnız isteğin kendi kökenine kurulur. Yanıt başlığı: yönlendirmelerde (308) ve 410'da `Cache-Control: max-age=0, must-revalidate`
(A11); aynı başlık 307'de de vardır. Matcher dışı: `/api/*`, `/_next/*`, `favicon.ico`, `robots.txt`, site haritası, statik dosya uzantıları; dilden bağımsız yeni kök rota (`/auth/*`, Sentry tüneli) matcher'a ayrıca yazılır, yoksa dile 307'lenir.
Kapı: INV-YENI-SITE-DIL-1 (`lib/dil-oneki.test.ts`).

**Y8 — Eski adres 308 haritası (`lib/yonlendirme/`).** `harita.ts`, `gone.ts`, `bekleyenler.ts` ve `kaynak-ozeti.json` ELLE düzenlenmez; `apps/site/scripts/yonlendirme-uret.mjs` üretir (`--kontrol` yazmaz, bayt bayt kıyaslar).
- Kaynak sırası (aynı eski adres için ilk geçerli hedef kazanır): karar girdisi, prototip `adres.json` `yonlenSabit`, ALT-263 çekişme tablosu, URN-157 `eski-yeni.csv`. `_sayim.yonlendirme` (2396) yalnız SAYIDIR; liste prototipte yoktur.
- **Karar girdisi** (`KARAR_GIRDILERI`: `eski`, `hedef`, `dayanak`): kaynaklarda olmayan ya da kaynakla çelişen hedef tek yerde, sahibinin kararıyla yazılır; en yüksek önceliktir; hedefi yayında olmayan ya da hiçbir kaynakta karşılığı bulunmayan girdi üreticiyi
  DURDURUR (bayat karar sessiz kalmaz). `GONE_GIRDILERI` aynı kalıpta kalkmış adres içindir (bugün boş).
- Yasak anahtarlar: yeni sitenin yaşayan adresi, panel kökü (`/{tr,en}/panel*`), eski uygulamada yaşayan admin kökü (`/{tr,en}/admin*`). Hedefte `?`, `#`, `//`, `\`, boşluk, denetim karakteri yok; zincir yok (tek sıçrama); `?sku=` taşıyan satırlar girmez.
- 410 yalnız gerçekten kalkmış adres içindir (hedefsiz, `X-Robots-Tag: noindex`); harita ile GONE kesişemez.
- Kapı INV-ADRES-HARITA-1 (`lib/yonlendirme/harita.test.ts`): hedef rota tablosunda ve 200 verecek bir sayfa, her satır proxy kararında tek 308 ve ikinci istek 200, sayı sabit. ALT-263 tablosu depoda yoktur (tıklama sütunları depoya girmez); kapı çıktıya ve özetteki sha256'ya bakar,
  yeniden üretim yalnız yerelde (`--alt263 <csv>`, `--kaynak <prototip kökü>`) koşar. Tohum, URN-157 tablosu ya da canlı site haritası görüntüsü değişirse harita bayatlar ve kapı kırmızı olur.
- Bu depo durumunda (`master` c32c1b907) harita 419 satır, hedefsiz bekleyen 43; ayrıntı `kaynak-ozeti.json` (ölçülmüş sayılar orada, burada elle çoğaltılmaz).

**Y9 — Oturum adresleri ve OAuth dönüşü (OPS-705).**
- `/{tr,en}/auth/*` bugün haritaya YAZILMAZ ve 410 OLMAZ; hedefsizde (`vrp36-bekliyor`) bekler. Oturum anahtarı haritaya yalnız `KARAR_GIRDILERI` ile girer: kaynak tablolarından gelen oturum satırı hedefi geçerli olsa da haritaya alınmaz,
  çünkü `callback` ve `confirm` gibi route handler'lar `app/[lang]/auth/**` altında yaşar, rota tablosu onları görmez ve proxy haritayı önce okuduğundan bir kaynak satırı OAuth dönüşünü vitrine 308'ler.
- **Karar (OPS-705, 11 Aralık 2026):** Google ile girişten sonra kullanıcı, girişe başladığı sayfaya döner. Dönüş hedefi callback'in hedefidir: giriş başlarken geçerli sayfa (dil önekli, site içi yol) taşınır; callback oturumu kurduktan sonra oraya yönlendirir; hedef yoksa ya da geçersizse dilin ana sayfasına.
- **Güvenlik kuralı (bu cetvelin eki; kararın kendisi yalnız dönüş sayfasını belirler):** dönüş hedefi yalnız aynı kökenli site içi yoldur (tek `/` ile başlar; `//`, `\`, boşluk ve denetim karakteri taşımaz; dil önekli olur; `/<dil>/auth/*` hedef olamaz, döngü) ve sunucuda doğrulanır; açık yönlendirme yasaktır
  (aynı mantık `lib/dil-oneki.ts` `guvenliHedefMi`'de bugün harita hedefi için vardır).
- Durum: `app/[lang]/auth/**` bugün YOKTUR (ölçüldü: yalnız `app/api/{health,webhook/supabase}` ve `(panel)`, `(vitrin)` düzenleri var); callback ve çıplak oturum formu yazılmadı. Dosya sahipliği `DEPARTMAN-HARITASI`'nda ayrıca yazılı değildir; yetki alanı (`lib/yetki`, `lib/supabase`) gereği ALTYAPI yazar, Giris sayfası Ürün'ün (V3, plan §4).
  Callback dilden bağımsız bir kök rota olarak açılırsa matcher kuralı Y7'ye göre yazılır.

**Y10 — Yetki.**
- Kimlik Supabase Auth; rol YALNIZ `app_metadata.user_role`'dür (kural 12; `raw_user_meta_data` / `user_metadata` hiçbir koldan okunmaz, `lib/yetki/kaynak-kapisi.test.ts` kaynakta o adların geçmediğini ölçer). Roller canlıdaki `user_profiles_role_check` ile birebir:
  `super_admin`, `admin`, `moderator`, `warehouse`, `sales`, `viewer`, `user` (ayna testi `roller.test.ts`).
- Doğrulama iki adım, ikisi şart (`lib/yetki/oturum.ts`): `getUser()` (iptal edilmiş oturum geçmez) ve `getClaims()` (rolün taşıyıcısı imzalı belirteç); `sub` eşleşmezse kimlik reddedilir. `getSession()` kullanılmaz. Hata ve oturum yokluğu fail-closed: kapı kapalıdır.
- Panel kapısı `panelKapisi()` (oturum yok ya da rol yetkisiz → 404). Her `page.tsx`, `route.ts` ve `'use server'` dosyası kapıyı KENDİSİ çağırır (dışa açık her işlevin ilk ifadesi `await panelKapisi()`); layout tek başına yetmez, çünkü istemci gezinmesinde ortak düzen yeniden çizilmeyebilir. Kapı: INV-YENI-SITE-PANEL-KAPI-1.
- **Panele giren roller bugün yalnız `super_admin` ve `admin`** (`PANEL_ROLLERI`); `user` plan gereği panelsizdir. Dar kümenin sebebi: modül×eylem izni DB'de henüz yok, dar rolleri kabuğun tüm modül menüsüyle içeri almak "UI izni ⊆ DB izni" ilkesini kırar. Genişletmek tek satırdır ve izin yardımcısı geldikten sonra yapılır.
- **K13 (OPS-709, 11 Aralık 2026):** panelde izleyici (`viewer`) yalnız okur; moderatör (`moderator`) içerik düzenler. Bu bir rol kuralıdır: hangi modül ve eylemin "okuma" ya da "içerik" sayıldığı ERP-1 izin tohumunda yazılır (§5), kod bugün bu iki rolü panele almaz (yukarıdaki dar küme).
- Modül×eylem izni (`{g,e,d,s}`) TEK KAYNAK DB'de olacaktır (`tenant_roles`, `role_permissions`, SECURITY DEFINER karar yardımcısı; yardımcı kendi tablosunu RLS'siz okur); arayüz aynı yardımcının sonucunu sunucuda alır, TS'te ikinci matris yoktur. İzin JWT'ye GİRMEZ (bayat belirteç,
  `rls-yetki-karari-standard.md` §9). Her panel eylemi için "UI izni ⊆ DB izni" kapı testi panel hattının (P1-P4, `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4) şartıdır (Y22 madde 9). Henüz kurulu değildir.
- Bilinen sınırlar (`lib/yetki/kapi.ts`): rolü düşürülen kullanıcının belirteci süresi dolana dek eski rolü taşır (oturum iptali prosedürü); kapı `tenant_id`'ye bakmaz (tek kiracı, Faz 2 PARK).

**Y11 — Kiracı.** Vitrin render yolunda `headers()` OKUNMAZ (okumak statik sayfayı sessizce dinamik yapar, `rendering-cache-standard.md`); vitrin sabit varsayılan kiracıyla çizilir (Faz 2 park). Panel dinamiktir (`force-dynamic`); kiracı JWT'deki `tenant_id`'den gelir. `proxy.ts` DB sorgusu yapmaz.
Kural 12'deki "Edge Config" Vercel'e özgüdür, Coolify'da yoktur; Faz 2 açılırsa kiracı çözümü ayrı karardır. Vitrin kiracı sabiti `lib/tazeleme/kiraci.ts`'te eski sitenin `DEFAULT_TENANT_ID`'sinin kopyasıdır; eşitliği INV-YENI-SITE-KIRACI-1 (kök test) ölçer ve eski site silinince (Dalga 6) tek sabite bağlanmalıdır (V1 işi).

**Y12 — Tazeleme ucu.** `app/api/webhook/supabase/route.ts` eski sitenin AYNI yoludur: canlı DB tetiği hedef olarak bu yolu çağırır; yol değişirse tetik 404 alır ve vitrin sessizce bayatlar. Sözleşme: yöntem POST; imza `HMAC-SHA256(secret, "<zaman damgası>.<ham gövde>")` hex, ham gövde
üzerinden, gövde boyut sınırı imzadan ÖNCE (aşan istek 413, olay kimliği tüketilmez); 5 dakikalık zaman penceresi; bellek içi ve DB (`webhook_olay_tuket`) tekrar koruması; **fail-closed**: sır yoksa 401, RPC yoksa 503 ("varsa kontrol et" fail-open'dır, yasak); sır rotasyonu için ikinci bir değer kabul edilir. Çağıran sınıfı (c) imzalı dış çağıran
(`edge-function-security-standard.md` §2 karşılığı; bu uç Edge Function değil Next rotasıdır). İş mantığı DB'siz ve Next'siz test edilir (`lib/tazeleme/isle.ts`). Kapı: INV-YENI-SITE-TAZELEME-1..10 (8-9: toplu `BATCH` zarfı, ALT-313 P1; zarf başına imza ve tekrar koruması, olay başına sonuç sınıfı, en çok 500 olay ve 256 KB; 10: katalog tazeleme kuyruğu tetik eşliği, ALT-313 P3, `lib/tazeleme/katalog-tetik.eslik.test.ts`, aşağıda).
**Gönderen tarafı (ALT-313 P3, `20261216110000_katalog_tazeleme_kuyrugu.sql`).** Katalog tablolarının yazımı satır başına istek atmaz: 24 tablonun satır tetiği `katalog_tazeleme_kuyrugu`'na (tekil `(tenant_id, tablo, kayit_id)`, surum sayacı) yazar; pg_cron işi (dakikada bir, karar 53) `katalog_tazeleme_bosalt()` ile kuyruk geneli 60 sn sessiz kalınca (ya da en eski satır 10 dk beklemişse) bekleyen satırları parçalara bölüp bu uca `BATCH` olarak gönderir. **Gönderen parçayı olay sayısına göre küçük tutar** (en çok 100 olay ve 200 KB): uç parça başına tekil etiket bütçesi uygulamaz, bu yüzden çok sayıda olayı tek istekte toplamak bu ucun işini (etiket başına `revalidateTag`) tek isteğe yığar; sürekli 500 dönen bir parça deneme ve yaş tavanıyla (24 saat) zehirlenir, sınırsız yeniden denenmez. Her denemede YENİ `event_id` ve zaman damgası kullanılır (aynı `event_id` tekrar korumasında 401 olur). Sonuç sınıfı olay başınadır: `tazelendi` (etiket sayısı > 0) ve `ilgisiz` satırı siler; `eslesme-yok`, 401, 5xx, zaman aşımı, yanıtsızlık, bozuk yanıt ve `etiket_sayisi` 0 GEÇİCİdir (30 sn × 2^deneme, en çok 30 dk); `kayit-yok` ve `kiraci-yok` KALICIdır. Silme, gönderilen SURUMA bağlıdır (uçuştaki satıra gelen yeni yazım silinmez: kayıp güncelleme yok). Eşlik kapısı (10): `ESLEME_TABLOLARI` − muaf = migration tetik listesi (iki yön); muaf = ürettiği etiket alanlarının tamamı `bekleme.ts`'te olan tablo (türetilir, gerekçesi yazılı: `katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok`, `site_settings`); DELETE tetiği yalnız `katalog_silme_engeli` istisnasında (`katalog_kategori_sss`); geri alma listesi migration ile aynı küme. Davranış kapısı (gerçek Postgres): INV-KATALOG-TAZELEME-PG-1 (`siparis-tetik-pg.yml` altıncı adım).

**Y13 — Etiket ve tazeleme profili (`lib/tazeleme/etiket.ts`, `esleme.ts`).** Etiket biçimi `vh:<kiracı>:<dil>:<alan>[:<kimlik>]`; kiracı ve dil HER etiketin içindedir (kural 12). Etiketi hem yazan (uç) hem tüketen (önbellekli okuma) yalnız bu kurucuları kullanır, etiket metni elle birleştirilmez.
Profil: fiyat, satış kipi ve yayın durumu değişimi `anlik` (`revalidateTag(t, { expire: 0 })`, ilk ziyaretçi eski HTML'i görmez, karar 412); içerik `max`. Aynı etiket iki kuraldan gelirse güçlü profil kazanır; daraltılamayan değişim atlanmaz, genişletilir. Etiketi taşıyan önbellekli okuma yoksa `revalidateTag` sessiz no-op'tur: tüketicisi
olmayan etiket alanı `lib/tazeleme/bekleme.ts` listesinde durur ve eşlik testi (`esleme.eslik.test.ts`) kaynak koddaki gerçek çağrılarla uyuşmazsa kırmızıdır. Bugün hiçbir alanın tüketicisi yazılmamıştır (V1: katalog okuma servisleri; yasal metinler V2; site haritası V4; plan §4). Statik vitrin sayfasında görünen HER tablonun DB tetiği ve eşleme dalı olmalıdır
(`rendering-cache-standard.md`); katalog tablolarının tetikleri `20261216110000_katalog_tazeleme_kuyrugu.sql` migration'ındadır (ALT-313 P3; M3 taslağındaki "satır başı istek" yerine kuyruk ve toplu istek, Recep onaylı 15 Aralık, OPS-752; taslak §6 M3).

**Y14 — Sözlük (`i18n/`).** İki kaynaktan tek sözlük: üretilmiş birleşik sözlük `i18n/sozluk/{tr,en}.ts` (düz noktalı anahtarlar, elle düzenlenmez, `apps/site/scripts/sozluk-birlestir.mjs` üretir; plandaki `.json` değil `.ts`, çünkü depo döküm kapısı düz JSON sözlükteki etiket anahtarlarını kişisel alan sayar ve kapı gevşetilmedi) ve
yeni sitenin elle yazılan `site-ek.ts`'i (ikisinin kesişimi boş olmak zorundadır; derleme mührü ve test). Birleşim kuralı: panel sözlüğü esas, yalnız vitrinde olan anahtarlar eklenir, iki tarafta farklı değerde **panel değeri kalır**.
- **K12 (OPS, URN-183; ALT-328 ile daraltıldı, 20 Aralık 2026): KAPANDI.** Aynı anahtarda farklı değer taşıyan satırda (ölçüm: TR 31, EN 40) PANEL değeri kalır; kaydın `vitrin` listesindeki 10 anahtarda (ziyaretçinin ya da müşterinin gördüğü metin) VİTRİN değeri kazanır, çünkü o ekranın tek kaynağı vitrin prototipidir (OPS-763). Kayıt `i18n/sozluk/k12-kararlar.json`; kapı `i18n/sozluk.test.ts` (INV-YENI-SITE-SOZLUK-1: her satır sınıfının değerini taşır, kayıtla veri birebir). Kayıtta olmayan yeni çakışma betiği durdurur: önce sınıf kararlaştırılır.
  Planın §1 ve §6'sındaki "TR 11, EN 24" sayısı ölçülmüş değerle (EN 20) uyuşmuyordu; ikisi de ilk ölçümdür, bugünkü sayı yukarıdadır (plan dosyası değiştirilmedi).
- Ölçülmüş sayılar (`i18n/sozluk/kaynak-ozeti.json`): birleşik sözlük TR ve EN 11090 yaprak (prototipteki 11092'den 2 anahtar `i18n/sozluk/cikarilan-anahtarlar.json` kaydıyla çıkarılır: ödeme öncesi geçici ayırma metni ck.tut ve ck.tut-bitti, OPS-732, STS-30; kayıt kaynak değerini taşır, prototip değişirse yerel üretim kırmızıdır); vitrine özgü 1136; bilinçli boş yuva TR 6, EN 8 (kapı sayıyı sabitler, artarsa kırmızı); TR=EN aynı metinli 138 anahtar çeviri kalitesi için ayrı listedir, kapı değildir.
- Kapı: TR ve EN anahtar kümeleri eşit (derleme mührü + `ANAHTAR_PARITESI` testi), boş değer yok (sabit istisna dışında), kaynak özeti ve çıktı modülleri uyuşur. Kaynak klasörü (prototip) CI'da yoktur; prototip değişirse yalnız yerel kapı kırmızıdır ve betik yeniden koşulur.
- Kabuk metni düz Türkçe sabit yazmaz; erişilebilir adlar `metin` prop'undan gelir ve sözlükten yalnız kabuk anahtarları (`components/kabuk/metin.ts`) prop olarak geçer. Bir `'use client'` dosyasının içe alma kapanışı `i18n/` ya da `dilden-metin`'e ulaşırsa kırmızı (INV-YENI-SITE-SOZLUK-3). İki dilin tamamı yaklaşık 1 MB'tır; istemci bileşeni sözlüğü içe almaz.

**Y15 — Token ve tasarım sistemi.** `styles/tokens/` elle düzenlenmez: `apps/site/scripts/token-kopyala.mjs` üretir, `KAYNAK.json` her dosyanın kaynağını ve dönüşümü yazar (HEX → HSL, uzak `@import` çıkarma); renkler HEX değil CSS özel özelliği (kural 8). Yazı tipleri `next/font/google` ile derleme
anında indirilip kendi barındırmamızdan sunulur; derleme Google'a erişebilen ortamda koşar. Eski `src/design-system/tokens.js` yeni siteye taşınmaz. **Tasarım sistemi kaynağı (K2: Yol A):** 155 bileşenin JSX kaynağı çalışma makinesinin Belgeler klasöründeki `venthub-ds-kaynak-2026-12-10/` arşivindedir (depo dışı; tam yol OPS kaydında;
zip sha256 `0f6d10ca534bf750…`; 409 dosya, 138 `.jsx`, kaynak = paket 138/138). Sayfa dalgaları (V1'den başlayarak, `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4) kaynağı **arşivden** alır, canlı tasarım sisteminden değil (`DataTable` düzeltmesi yalnız arşivdedir; canlıya yayın izni reddedildi). Dönüşüm mekaniktir (JSX → TSX, prop tipleri, `'use client'` yalnız etkileşimli bileşende). `apps/site/components/ds/` 12 Aralık 2026'dan beri VARDIR (TSR-105, #2909: 78 dışa aktarım, `envanter.json`; 22 Aralık 2026 okuması).

**Y16 — Servis katmanı ve alan kuralları (vitrin servisleri V1, panel alan mantığı UI'sız hazırlık olarak V1 ile aynı haftalarda; `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4; henüz yazılmadı).** `lib/services/*` her fonksiyonu ilk parametre `supabase: SupabaseClient<Database>` alır (kural 2); RSC'de tekrar eden okumalar `React.cache()` ile (kural 6). `lib/alan/belge.ts`: prototip `DURUM` veri tablosu TS'e alınır; SQL tetiği bundan ÜRETİLMEZ (SQL elle yazılır, **ayna testi** TS tablosu ile DB geçiş listesini karşılaştırır; emsal `quote-machine-ssot.test.ts`).
Durum değiştirmeyen eylemler (`hedef:null`) durum makinesi değil ayrı eylem sözleşmesidir. Geri kenarlar (kural 11 "yalnız ileri") iptal/iade belgesiyle ya da sahip kararıyla yazılı istisna olur (K17, açık). Stok miktarı = hareket toplamı − rezervasyon (plan önerisi; K19 henüz karara bağlanmadı, §8). Prototip davranışı aynı girdilerle aynı sonucu veren birim testle sabitlenir.

**Y23 — Vitrinde stok bitince (OPS-723, 14 Aralık 2026).** Kullanılabilir miktarı biten modelde sepet düğmesi kapanır, teklif düğmesi açık kalır;
ürün ve seri sayfasında "Stokta yok, teklif isteyin" metni görünür (metin sözlükten, Y14). Ölçü fiziki stok değil **kullanılabilir miktardır**
(K19 plan v2: `stok_adedi` − aktif `stok_rezervasyon` toplamı; ödemesi alınan sipariş, kapora dahil, rezerv doğurur, OPS-727). Vitrin bu değeri
kendisi hesaplamaz ve sayıyı okumaz: okuma yalnız evet/hayır döndüren ayrı bir "stokta mı" RPC'sinden gelir (K19 plan F12; imzası K19 Adım B'de
URUN ile yazılır, ALT-301). Kural `vitrin_ayari.stok_gosterimi` değerinden bağımsızdır: `gizle` yalnız stok sayısını gizler, bu davranışı kapatmaz.
Tazeleme, kullanılabilir stok var/yok geçişinde tetiklenir (K19 Adım B). Yalnız `stok_adedi` geçişine bağlanmaz: rezerv ödemede alınır,
fiziki çıkış sevkte yazılır, o yüzden son birim rezerve edildiğinde `stok_adedi` değişmez ve vitrin "stokta" göstermeye devam ederdi (ALT-302
çürütmesi). Hangi tablo ve tetiklerin (`katalog_model_stok`'a ek olarak `stok_rezervasyon`) bu geçişi yakalayacağını Adım B planı belirler
(`rendering-cache-standard.md` §5.2 stok satırı). Kapsam dışı: "gelince haber ver" ve kapora rezervi
(kapora rezervi K19 Adım B'de, OPS-727). Prototip (Vitrin-ERP) stoksuz modelde sepeti açık gösterir; kural kazanır, fark Vitrin-ERP'ye iletildi.
Sahibi URUN (görünüm Tasarım ile: `QuoteRequestButton` ve model satırı); uygulama kaydı URN-194. Numara notu: Y17-Y22 §3, §5 ve §6'da kullanıldığı
için bu kural Y23'tür.

**Y25 — Anonim uçlarda oran sınırı (ALT-329; ilk kullanıcı URN-203 arama önerisi ucu).** Kimliksiz ve veritabanına ya da maliyetli işe giden uçlar `lib/yetki/oran-siniri.ts` yardımcısıyla
sınırlanır; imzalı webhook (Y12) ve panel (kapı, Y10) için değildir. Kapı: INV-YENI-SITE-ORAN-1 (`lib/yetki/oran-siniri.test.ts`).
- **Kullanım:** `oranSiniri({ uc, pencereMs, azami }, request.headers)` → `{ izin, kalan, retryAfterSn }`; izin yoksa uç `cokFazlaIstek(retryAfterSn)` döner: 429, `Retry-After` (tam saniye, en az 1), `Cache-Control: no-store`.
  `oranSiniri` saat parametresi ALMAZ: saat depo kurulurken verilir (`oranDeposuKur(tavan, saat)`; genel depo monoton `performance.now()` kullanır, testler sahte saati yalıtılmış depoya verir). Gerekçe: bütün uçlar tek süpürme saatini paylaşır, çağrı başına saat verilebilseydi
  bir uç `Date.now` geçtiğinde süpürme başka ucun canlı sayaçlarını silerdi.
  `uc` uç başına sabit addır (uçlar birbirini etkilemez); aynı `uc` için pencere ve azami sabit kalır. `azami` en çok 200 (bellek, aşağıda); geçersiz ayar `RangeError` fırlatır, sessiz izin yoktur.
  **`uc` kodda sabit bir literaldir; istemci değeri (başlık, çerez, sorgu, gövde) `uc`'ye girmez.** Aksi hâlde saldırgan uç adı üreterek bellekte uç kaydı açar ve her yeni adla taze sayaç alır. Kodla savunulur: uç adı en çok 64 karakter (`UC_ADI_UZUNLUK_USTSINIR`), depodaki canlı uç sayısı en çok 64 (`UC_TAVANI`);
  aşılırsa `RangeError` (sessiz izin yok; sınırın kendisi kabul, +1 ret, testle kilitli).
  Kiracı imzada yoktur (uç tek kiracılı); çok kiracı açılırsa kiracı `uc` dizesine eklenir (kural 12). Kiracı kimliği YALNIZ çözümlenmiş kiracı kaydından gelir (`lib/tazeleme/kiraci.ts`), istek başlığından, çerezden ya da sorgudan asla.
- **İstemci anahtarı:** YALNIZ `x-real-ip`. `x-forwarded-for` hiç okunmaz (istemci istediği değeri yazabilir; testle kilitli). Başlık yoksa ya da geçerli IPv4/IPv6 değilse istek o ucun ortak kovasına (uç içinde `bilinmiyor` anahtarı) düşer ve aynı sınıra tabidir
  (fail-closed; "IP yoksa serbest" fail-open olurdu). IPv6 adresi /64 önekine indirilir (blok içinde adres değiştirerek sınır aşılamasın), IPv4-mapped adres IPv4 sayılır.
- **Algoritma ve bellek:** bellek içi kayan günlük (kesin `Retry-After`; reddedilen istek sayılmaz). Anahtar tavanı UÇ BAŞINA 10.000 (bir ucun anahtarları başka bir ucun yerini dolduramaz). Uç doluyken yeni anahtar gelirse önce SÜRESİ DOLMUŞ (hiç hak tüketmeyen, henüz süpürülmemiş) en eski girdi atılır; o yoksa o anda sınırı AŞMAMIŞ
  en eski girdi atılır ve yeni anahtar kendi kovasını alır; sınıra ulaşmış girdi ATILMAZ (atılsaydı tavanı yeni anahtarlarla dolduran saldırgan sınırı aşmış bir istemcinin sayacını sıfırlatırdı). Sınır-altı girdinin atılması bedelsiz değildir:
  sayacı sıfırlanır, tahliye edilen anahtar bir pencere içinde en çok 2·azami−1 istek alabilir (tahliyeden önce en çok azami−1, sonra taze azami); süresi dolmuşu önce seçmek bu payı gereksiz yere vermemek içindir. Yalnız uçtaki BÜTÜN girdiler sınırdaysa
  bilinmeyen anahtar uç başına tek taşma kovasına gider (aynı pencere ve azami, bilinmeyenlerin hepsi için ortak) ve ilk düşüşte `gunluk('uyari', 'oran-siniri-tasma')` ile BİR uyarı yazılır (izleme için; `console.warn` değil, `no-console` yasağı). Süresi dolanlar erişimde süpürülür
  (en çok saniyede bir tarama, zamanlayıcı yok).
  Ölçüm (17 Aralık 2026, Node 24, 10.000 dolu anahtar, heap farkı): azami 30 → 9,6 MB, azami 200 → 20,5 MB, azami 1000 → 116,5 MB (bu yüzden üst sınır 200; uygulama bellek sınırı 512 MB, Y20; uç sayısıyla çarpılır, bugün tek uç); tam süpürme çağrı başına yaklaşık 0,7-4 ms;
  yeni anahtar çağrısı (dolu uç, 10.000 anahtar, 200 çağrı): hepsi sınırdayken (taşma yolu) ortalama 0,22 ms; sınırın altında girdi varken ve süresi dolmuş yokken (tahliye yolu) 0,12-0,16 ms (p95 0,35 ms): süresi dolmuşu aramak dolu uçta bütün girdileri dolaştırır (süresi dolmuşu aramadan önce 0,003 ms idi).
- **Bilinen sınırlar:** (1) kapsayıcı yeniden başlayınca sayaçlar sıfırlanır; (2) çok örnekte her örnek kendi sayacını tutar, etkin sınır örnek sayısı × azami (bugün tek Coolify kapsayıcısı); (3) NAT arkasındaki IPv4 istemciler tek adrestir, IPv6'da /64 tek istemcidir
  ve /64'ten geniş blok sahibi çok sayıda /64 kullanabilir; (4) bir ucun BÜTÜN anahtarlarını sınıra getiren (10.000 farklı adres, her biri `azami` kabul edilmiş istek) saldırgan o uca gelen meşru YENİ istemcileri ortak taşma hakkına iter; var olan istemciler ve başka uçlar korunur, uyarı yazılır; (5) başlık yayında hiç gelmezse bütün istemciler tek ortak kovayı paylaşır; (6) `UC_TAVANI` (64) kodlama hatasına karşı üst sınırdır, bellek garantisi değildir: 64 dolu uç x uç başına ölçülen bellek 512 MB'ı aşabilir, gerçek kullanım birkaç uçtur.
- **ÖLÇÜLDÜ (ALT-333, 21 Aralık 2026, yayın 32e154938, Coolify Traefik, 188.166.85.165):** İKİ AĞ (kesin sonuç): ölçümü yapan makineden her istekte farklı `X-Real-Ip` ile 1200 GET atılıp kova doldurulurken (900'ü 429) GitHub koşucusu (genel adres 20.189.187.217, ölçümü yapan makineninkinden farklı) aynı uca 17 kez GET attı (11:36:03-11:37:27 UTC, sel sürerken) ve hepsi 400 (sınırdan geçti, `lang` yok); yani kova İSTEMCİYE ÖZGÜ, başlık yayında istemci başına geliyor ve istemcinin yazdığı değer anahtara girmiyor. Önceki iki ölçüm ve ayrıntı: (önceki ara ölçüm, eski sitenin `/api/csp-rapor` ucuyla, `text/plain` POST ile gövdesiz 415 yolu) (a) `X-Real-Ip` her istekte farklı 40 istek: 30'uncudan sonra 429 (istemci başına tavan 30), yani istemcinin yazdığı değer anahtara GİRMİYOR. Aynı sonuç `X-Forwarded-For` her istekte farklıyken de: vekil ikisini de istemciden almıyor. (b) Başlığın Traefik tarafından KONDUĞU (istemci IP'si) Traefik belgesine dayanıyor (varsayılan olarak `X-Forwarded-For` ve `X-Real-Ip` eklenir); bu ölçümde ayırt edilemedi, çünkü eski uç `x-real-ip` yokken `x-forwarded-for`'a düşer ve ikisi de benim adresimi verir; ayrı ağdan ikinci kaynak denenmedi. Başlık yayında hiç gelmezse yeni uç herkesi tek kovaya koyar: yeni ucun ilk yayın okumasında ikinci bir ağdan doğrulanacak. Eski gerekçe: üstüne yazmıyorsa istemci başlığı her istekte değiştirerek sınırı aşar ve başkasının kovasını doldurabilir; sınır o zaman koruma sağlamaz.
  Doğrulama tarifi (yayındaki adreste, kendi bağlantımızdan; yalnız GET): (a) `X-Real-Ip` değerini her istekte değiştirerek `azami + 1` istek at: başlık üstüne yazılıyorsa son istek 429 alır, hepsi 200 dönerse başlık istemciden geliyor demektir (Traefik ayarı gerekir);
  (b) başlıksız isteklerde başlığın gelip gelmediğini ayrı bir ağdan ölç: bir ağ kovayı doldurduktan sonra ikinci ağın ilk isteği de 429 alıyorsa yayında başlık hiç gelmiyor, herkes tek kovadadır.

**Y26 — Dile göre adı farklı sabit sayfa: tek klasör, iç yazım (ALT-320, ALT-291).** Sabit sayfanın klasörü TR adıyla durur
(`app/[lang]/(vitrin)/hesap`, `…/arama`). Başka dilde adı farklıysa adres dışarıda o dilin adıyla kalır (`/en/account`,
`/en/search`), `next.config.ts` `rewrites()` içeride klasöre yazar (proxy'de yazım YOK: sunucunun bağlandığı adresle
proxy'nin adresi farklı olunca istek dışarı sayılıp ikinci kez proxy'ye girer); `proxy.ts` iç yolu (`/en/hesap`, `/en/arama`)
404'ler (A9: tek adres). Eşleme
rota tablosunun `sabit` kayıtlarından türer (`lib/rota/ic-yazim.ts`); yeni sabit sayfa için elle satır EKLENMEZ, klasör TR
adıyla açılır. Kapı: INV-YENI-SITE-ICYAZIM-1 (birim) ve -2 (derlenmiş ve yayındaki site).

**Y27 — Proxy'de oturum yenileme (ALT-371 aşama 1; plan `docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md` §3).** Kural 12 farkı: `proxy.ts`
veritabanı sorgusu yapmaz, ama oturum çerezi varsa ve erişim belirtecinin kalan ömrü **120 sn'den azsa** Supabase Auth'a HTTP yenileme çağrısı yapar
(`lib/yetki/oturum-yenile.ts`; karar ve çerez okuması saf, `lib/yetki/oturum-cerezi.ts`). Kurallar:
- **Eşik SDK payından büyük:** SDK'nın kendi yenileme payı 90 sn; proxy eşiği ondan büyüktür, çünkü SDK yenilemeyi Server Component içinde başlatırsa çerez yazılamaz
  (`sunucu.ts` `setAll` hatayı yutar) ve yeni yenileme belirteci kaybolur. Büyüklük testle kilitli (SDK'nın gerçek davranışına karşı: 100 sn kalanı SDK yenilemez, 80 sn kalanı yeniler).
- **Çerez yoksa ya da taze ise ağ çağrısı YOK.** Erişim belirtecinin `exp` değeri imza denetlenmeden okunur; bu yalnız "yenileme denemeye değer mi" kapısıdır, yetki kararı değildir (yetki `getUser`+`getClaims`).
- **Sahte çerezle ortak kovayı doldurma (E1) engeli:** (a) SUNUCU istemcisi (`lib/supabase/sunucu.ts`) `grant_type=refresh_token` isteğini ağa ÇIKARMAZ (`yenileme-engeli.ts`, yeniden denenmeyen 429 sınıfı yanıt); yenilemenin TEK sahibi proxy'dir (aksi halde SDK çerezdeki `expires_at`'a bakıp Server Component'te sınırsız yenilerdi; üç kırılma girdisi testle kilitli). (b) Proxy'nin kendi çağrısı gerçek Auth çağrısı öncesi `x-real-ip` anahtarlı AYRI oran sınırından geçer: IP başına 10 dk'da 10 (`uc: 'oturum-yenile'`) ve site geneli 10 dk'da 100 (`'oturum-yenile-genel'`; saatte 600 = Auth `/token` IP kovasının (saatte 1800, A8) üçte biri; oran testle kilitli). Sınır aşılırsa yenileme yapılmaz, istek anonim devam eder, çereze dokunulmaz.
  Aynı yenileme belirteciyle eşzamanlı istekler (RSC önyüklemesi) tek çağrıyı paylaşır. Auth çağrısı 2 sn'de `AbortSignal` ile GERÇEKTEN iptal edilir ve sonra ağa çıkmaz (SDK yeniden denemesi yok). Başarılı yenileme 10 sn paylaşılır (eski çerezle yola çıkmış ön yüklemeler Auth'a gitmez). Başarı, yeni oturum çerezinin yazılmış olmasına bağlıdır (yalnız silme içeren tampon başarı sayılmaz).
  Kalan ömür JWT `exp` ile oturum nesnesinin `expires_at` alanının ERKENİNE göre ölçülür (SDK `expires_at`'a bakar; yalnız `exp`'e bakmak sahte çerezin sınırı atlamasına yol açardı); okunamayan/geçersiz değer yenilemeye değer sayılır.
  Yenileme yapılamadıysa (sınır, aşım, geçici hata) ve oturum SDK payının içindeyse çerez YALNIZ aşağı akışa giden istekten düşürülür (yanıta `Set-Cookie` yazılmaz, tarayıcı çerezi tutar): aksi halde SDK yenilemeyi Server Component'te sınırsız dener.
- **Çerez silme yalnız kesin retlerde** (`refresh_token_not_found`, `refresh_token_already_used`, `session_not_found`/`session_expired`). 429, 5xx, zaman aşımı, ağ hatasında çerez KALIR
  (SDK bu hatalarda oturumu siler; SDK yazımları tampona alınır, yalnız başarıda ya da kesin retle uygulanır). Fail-closed olan yetki kararıdır, çerezin varlığı değil.
- **Yenilenen çerez** aynı isteğe (`NextResponse.next({ request })`) ve yanıta yazılır; 307/308/404/410 dönüşleri de taşır; `Set-Cookie` taşıyan yanıt `Cache-Control: private, no-store` alır. Çerez bayrakları sunucu istemcisi ve proxy için tek nesnedir (`lib/supabase/cerez-secenekleri.ts`: canlıda `secure`).
- **Matcher:** dilsiz `/auth/callback` ve `/auth/signout` proxy dışıdır (dil önekine 307 verip oturum dönüşünü kırmasın); `lib/dil-oneki.ts` `MUAF_TAM_YOLLAR` (yalnız bu iki tam yol) ikinci savunmadır. Kapı: INV-YENI-SITE-AUTH-CALLBACK-1 (`lib/dil-oneki.test.ts` matcher bölümü).
- **Bilinen sınırlar:** oran sınırı bellek içidir (Y25 sınırları); doğrulanmamış `exp` ile en çok oran sınırı kadar boş yenileme denenir; SDK kalan ömür varken yenileme hatasını gizler (kesin ret, oturum gerçekten bitince temizlenir).
  Tarayıcı tarafı (bayrak çerezi, `autoRefreshToken:false`) ve uçlar (giriş, callback, çıkış) aşama 2'dedir.
Kapı: `lib/yetki/oturum-cerezi.test.ts`, `lib/yetki/oturum-yenile.test.ts` (gerçek SDK, sahte `fetch`), `proxy.test.ts`; sabotaj: matcher muafiyeti, eşik, 429'un kesin ret sayılması, oran sınırı kaldırılınca kırmızı.

---

## 3. Dağıtım ve önizleme

**Y17 — İmaj.** `apps/site/Dockerfile` (bağlam depo KÖKÜ; süzgeç `Dockerfile.dockerignore`, izin listesi: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `apps/site`, `src/types`). **Derleme sunucuda yapılmaz:** `.github/workflows/yeni-site-imaj.yml` derler ve GHCR'a iter:
`ghcr.io/peckop/venthub-hvac-esite-site` (etiketler `:sha-<kısa>` ve `:latest`); PR'da yalnız DERLER, itmez; master'a itme ve elle tetikleme iter ve dağıtır. İmaja yalnız halka açık `NEXT_PUBLIC_*` değerleri girer; `service_role` ve webhook sırrı bu imaja ve bu uygulamaya VERİLMEZ, sır yoktur. Kurulum `--ignore-scripts`, `--filter @venthub/site`
(kök paketler kurulmaz). Çalışma kullanıcısı kök değil (uid 1001); sağlık kontrolü kapsayıcı içinde `curl` ister (`bookworm-slim`'de yok, kurulur).

**Y18 — Sağlık ucu.** `GET /api/health` → 200 `{ "durum": "ok", "surum": "<commit>" }`, `Cache-Control: no-store`. Veritabanına GİTMEZ: süreç ayakta ve istek karşılıyorsa 200 (DB kesintisini görmez, bilerek). İmaj `HEALTHCHECK` (30 sn) ve Coolify sağlık kontrolü bunu kullanır. `surum` yayındaki commit'tir (ALT-317): `yeni-site-imaj.yml` `GIT_SHA=${{ github.sha }}` derleme argümanını verir, `Dockerfile` çalışma katmanında ortam değişkenine çevirir, uç her istekte okur (derlemede sabitlenmez). Değer yoksa ya da commit özeti biçiminde değilse `null` döner ve bu hata değildir (yerel geliştirme, eski imaj). Commit özeti sır değildir.

**Y19 — Coolify ve dağıtım.** Yeni site Coolify'da ayrı uygulamadır (**`venthub-yeni-site`**), canlı siteyle aynı sunucuda. Dağıtım master birleşmesinde imaj itildikten sonra `POST /api/v1/deploy` ile yapılır (GET istekleri Coolify tarafından reddedilir; OPS ölçümü 11 Aralık 2026). Uygulama kimliği depo
değişkeninden, API belirteci depo sırrından gelir; ikisi de bu belgede YAZILMAZ (kimlik ve belirteç adı dahil). Kimlik tanımsızsa dağıtım uyarıyla atlanır (imaj yine itilir); belirteç tanımsızsa dağıtım hata verir. Workflow dağıtımı `force=true` ile ister ve yanıt kodu 200 değilse kırmızı biter.

**Y20 — Önizleme ve dizine kapalılık.**
- Önizleme adresi **https://yeni.venthub.com.tr** (Let's Encrypt sertifikası; 11 Aralık 2026'da kuruldu). **Kaynak: OPS-709 kaydı; sertifika, alan adı ve sunucu ayarı depoda ölçülmedi.**
- **noindex:** `VENTHUB_YAYIN=canli` verilmedikçe her yanıt `X-Robots-Tag: noindex, nofollow` taşır (`next.config.ts`). Başlık DERLEME ANINDA sabitlenir (ölçüldü: çalışma zamanı ortam değişkeni etkisizdir); bu yüzden açmak imaj derleme argümanıdır, Coolify ortam değişkeni değil. Önizlemede `VENTHUB_YAYIN` VERİLMEZ, `Dockerfile` ve
  `yeni-site-imaj.yml` onu bilerek vermez; açmak geçiş günü (G) adımıdır. Açılınca panel rotaları için `noindex` ayrıca sürmelidir (geçiş günü işi).
- **Bellek:** uygulama bellek sınırı **512 MB**; canlı site ile aynı **2 GB** sunucuyu paylaşır (OPS-709 kaydı; sunucu tarafı depoda ölçülmedi). Derleme sunucuda yapılmadığı için sınır yalnız çalışma zamanı içindir; sınır altında gerçek bellek kullanımı ölçülmedi (§8).
- Mevcut canlı site önizlemeden etkilenmez: ayrı uygulama, ayrı imaj, ayrı alan adı.

**Y24 — Canlı tarayıcı testi (ALT-317, OPS-755).** `.github/workflows/yeni-site-canli.yml` yeni sitenin tarayıcı testlerini (`apps/site/e2e`, 1440 ve 390 piksel) YAYINDAKİ adrese (`https://yeni.venthub.com.tr`) karşı koşar. Niçin: `yeni-site.yml` `tarayici` işi derlenmiş uygulamayı kendi runner'ında, veritabanısız ve sahte Supabase değerleriyle ölçer; orada yeşil olan yayında kırık olabilir (15 Aralık 2026 gecesi menü bağlantılarının hedefleri yayında 404 iken tüm kapılar yeşildi).
- **İş akışı adı `yeni-site-canli` ve DEĞİŞMEZ:** Araç'ın Done kancası iş akışını bu adla okur. **Done kanıtı = bu iş akışının koşusunun yeşil olması**; yeşil "testler koştu" demektir, çünkü sürümü yerine geçilen ya da ölçülemeyen koşu KIRMIZI biter (ALT-384) ve test adımına `continue-on-error` ya da adım koşulu konamaz (bekçi INV-YENI-SITE-CANLI-1); `yeni-site.yml` yeşili yayında doğruluğun yerine geçmez (CI yeşili ile yayın yeşili ayrı kanıtlardır). **Dal eki (ALT-390):** kanıt komutu `--json workflowName,conclusion,headBranch` okur ve `.headBranch=="master"` şartını taşır; bir dalda elle başlatılan koşu (kendi eşzamanlılık grubunda, `yeni-site-canli-<dal>`, ALT-389) ölçüm ve tanı içindir, yeşili Done kanıtı SAYILMAZ: testi zayıflatılmış bir dalın yeşili kartı kapatmasın.
- **Ne zaman koşar:** `Yeni site imajı (GHCR)` iş akışı master'da BAŞARIYLA bitince (`workflow_run`; `head_branch` master, olay `pull_request` değil, çatal değil) ve elle (`workflow_dispatch`). `schedule` YOK (zamanlayıcı kararı 53, Recep onayı ister). `pull_request` YOK: birleşmeyi bloklamaz, zorunlu çekirdeğe girmez. Tetik adı imaj iş akışının `name:` değeriyle birebir olmalıdır; kayarsa iş akışı hiç koşmaz ve kimse görmez (INV-YENI-SITE-CANLI-1 ölçer). Eşzamanlılık: grup `yeni-site-canli` İŞ düzeyindedir (iş akışı düzeyinde atlanan PR koşuları gruba girip bekleyen master koşusunu düşürürdü, ALT-384), çalışan iptal edilmez; üst üste birleşmelerde GitHub yalnız en son bekleyeni tutar, aradaki commit'in koşusu "iptal" görünebilir. Bekleme sırasında canlı sürüm bu commit'ten daha yeniyse (compare `ahead`) koşu beklemeden "yerine geçildi, ölçülmedi" ile KIRMIZI düşer ve adım özetine yazılır; yeni sürümün kendi koşusu ölçer, ölçülmemiş koşu kanıt sayılmaz.
- **Sürüm beklemesi (ilk adım):** `/api/health` yanıtındaki `surum` (Y18) birleşen commit'e eşit olana kadar 20 sn arayla, en çok 15 dk yoklanır; dolarsa kırmızı ve "dağıtım yayına çıkmadı" yazar (eski sürümü ölçüp yeşil ya da kırmızı ilan etmek yanlış kanıt olurdu). Elle tetiklemede beklenmez, canlıdaki sürüm olduğu gibi ölçülür. Testler birleşen commit'in kendi ağacından koşar (`checkout ref` = `head_sha`). **Ölçüm sonrası denetim (ALT-326 Y1):** ilk adım ölçüm başındaki sürümü `OLCUM_SURUM` olarak not eder (birleşme olayında doğrulanan `head_sha`; elle tetikte o anki sürümün tek okunuşu); testler bittikten sonra, kırmızı bitseler de (`!cancelled()`), son bir adım `/api/health` `surum` değerini yeniden okur. Değişmişse ölçüm sırasında yayın değişmiştir ve iş akışı ayrı bir iletiyle ("ölçüm sırasında yayın değişti, yeniden koş") kırmızı düşer: karışık sürümde alınan sonuç yeşil ya da kırmızı kanıt sayılmaz. Sürüm okunamazsa (ölçüm başında ya da sonunda) yalnız uyarı yazılır ve koşu bu yüzden kırmızı yapılmaz (ölçülemeyen sürüm değişim kanıtı değildir). Bilinen sınır: iki birleşme arka arkaya gelip ikincisi önce yayına çıkarsa birincinin koşusu "yayına çıkmadı" diye kırmızı olabilir; ikincisinin koşusu doğru sürümü ölçer.
- **Testler ve kipler:** `a11y.e2e.ts` ve `cerez.e2e.ts` yerel kiple aynı koşar. `menu.e2e.ts` (INV-YENI-SITE-MENU-1): ana sayfanın (`/tr`, `/en`) üstbilgi, altbilgi ve gezinme bağlantılarının her biri GET ile açılır, durum 400'ün altında olmalıdır; başarısızlar adresle listelenir. Bağlantı TOPLAMA testi her kipte koşar (toplayıcı bozulursa hedef testi hiçbir şey ölçmeden yeşil olmasın); HEDEF DURUM testi yalnız `E2E_CANLI=1` kipte koşar, çünkü menünün gösterdiği sayfaların çoğu henüz yazılmadı (`app/` altında yalnız ana sayfa, hesap ve `[bolum]/[slug]` var) ve yerel CI'da bu test her zaman kırmızı olup her PR'ı kilitlerdi. Kısmi "yalnız var olanlar" listesi seçilmedi (yeni menü sayfası listeden unutulursa kapsam sessizce eksik kalırdı); bunun yerine ters yön kullanılır: liste yalnız bilinen EKSİKLERİ (bekleyen sayfalar) taşır, her menü hedefi yine ölçülür ve listede olmayan her 4xx kırmızıdır (sonraki madde).
- **Bekleyen menü sayfaları (ALT-326, INV-YENI-SITE-MENU-2).** Kapı gevşemez; yazılmamış menü hedefleri `apps/site/e2e/bekleyen-menu.ts`'te TAM adresle (yol, varsa sorgu; yol düzeyinde tam eşitlik) bir Ürün kartına (URN-…) bağlanır. `startsWith`, ön ek, `includes` ve düzenli ifade eşleşmesi YASAKTIR (metin kuralı testle kilitli): ön ekli bir "bilinen" liste bir kez 75 gerçek kusuru gizledi (`docs/audits/rec-300-taban-2026-10-09.md` satır 127-128) ve `/tr/markalar` listedeyse `/tr/markalar/vortice` listede değildir. Karar: listede + kart AÇIK + durum 404 ya da 410 → "bilinen" (test geçer; her koşuda adıyla çıktıya ve `bekleyen-sayfa` annotation'ına yazılır); listede + kart Done + 404/410 → KIRMIZI; listede olmayan 4xx → KIRMIZI; listede olup kartı dosyada olmayan → KIRMIZI; listede olup 404/410 dışı bir durum veren adres (5xx, 401, 403, 429: sayfanın yokluğunu değil bir arızayı ya da erişim sorununu gösterir) → KIRMIZI "beklenmeyen durum", kart dosyasına bakılmadan; listede olup AÇILAN (2xx/3xx) adres → KIRMIZI "listeden çıkar: <adres>" (liste sessizce eskimez); ağ hatası → KIRMIZI. Adres tohumda (`adres.json`) ve menüde (`bant-menu.ts`, `dilden-metin.ts`) bulunmak zorundadır (DB'siz eşlik testi, her PR'da). **Kart durumu** CI'da Kanban olmadığı için commit'li `apps/site/e2e/kart-durum.json`'dadır; YALNIZ `node scripts/board/kart-durum.cjs --yaz` üretir (Kanban SQLite'ı salt okur; kart KİMLİĞİYLE eşler, numara tekil değildir; kart başına id, sütun, durum, Done'da zorunlu `completedAt`; içerik hash'i; aynı numaralı belirsiz kart ya da Done kartta `completedAt` yokluğu üretimi reddeder). **Tazelik:** `generatedAt` 3 günden eskiyse ya da hash içerikle tutarsızsa (elle düzenleme) ya da dosya okunamıyorsa hiçbir adres bilinen sayılmaz, canlı test KIRMIZIDIR ve komutu söyler ("kart-durum.json bayat, node scripts/board/kart-durum.cjs --yaz"); tazelik yalnız dosya KULLANILIRKEN (4xx veren listeli adres varken) ölçülür. **Otomatik tazeleme:** bir kart Done'a geçince (hedef sütun/aşama alanı `done`; başlıkta ya da açıklamada "done" sözcüğü geçmesi sayılmaz; kart kimliği tam ya da tek eşleşen önek) mevcut `.claude/hooks/kanban-tutarlilik-onarimi.cjs` PostToolUse kancası (yeni kanca kaydı yok), kart listedeyse VE kancanın çalıştığı ağaç bağlı bir worktree ise (git-common-dir'den türeyen ana yol ≠ proje dizini) VE `kart-durum.json`'da commit'lenmemiş değişiklik yoksa `kart-durum.cjs --yaz --degisirse` koşar ve "commit + PR gerekli" satırını basar. Ana depoda, kirli dosyada ve ağaç türü belirlenemezse (fail-closed) YAZMAZ: `--dogrula` ile (salt okuma) bayatlığı ölçer ve yalnız bayatsa "kart-durum.json bayat: ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --yaz" der (ana ağaç kancayla kirlenmez). Kanca git'ten yalnız okur (`rev-parse`, `status`); commit ve push YAPMAZ, engellemez. **Doğrulama (yerel, ritüelde):** `node scripts/board/kart-durum.cjs --dogrula` dosyayı panonun o anki okumasıyla karşılaştırır; çıkış 0 tamam, 1 fark ya da bozuk dosya, 3 ÖLÇÜLEMEDİ (pano dosyası yok, "geçti" DEĞİLDİR); merge ritüeli madde 10 bunu yalnız PR `kart-durum.json`, `bekleyen-menu.ts`, `menu.e2e.ts` ya da `kart-durum.cjs` dosyasına dokunuyorsa koşar; dosyaları çalışma ağacından değil `origin/<dal>` blob'larından, doğrulayıcıyı `origin/master`'dan ölçer ve eklenen/çıkarılan adres sayısını detaya yazar (INV-RITUEL-9, `fleet-mechanism-standard.md` §20.1). Sayfa yayına çıkınca adres listeden çıkarılır, dosya yeniden üretilir ve aynı PR'da commit'lenir. Bilinen bedel: bekleyen sayfa varken dosya en geç 3 günde bir yenilenmelidir (yalnız `generatedAt` değişen bir commit); yenileme ALTYAPI'nın Pazartesi açılışı, Çarşamba açılışı ve Cuma kapanışı rutininde yapılır (`node scripts/board/kart-durum.cjs --yaz`, `docs/roller/ALTYAPI-kurallar.md`). Cuma kapanış yenilemesi Pazartesi açılışa 3 günlük sınırdan en az 9 saat pay bırakır; 4 günlük bir bayat penceresi yoktur. Bilinen sınır: yenileme saatte gecikirse (Cuma kapanış atlanırsa ya da geç kalırsa) kısa bir bayat penceresi açılır ve gerçek bir eksik yokken canlı menü testi kırmızı olabilir.
- **İlk koşular bilinen bekleyen sayfaları listeler (ALT-326).** Ölçüm (16 Aralık 2026, yayındaki site, `menu.e2e.ts` yerelden canlıya, 1440 piksel): `/tr` için 17 bağlantıdan 13'ü, `/en` için 17'den 14'ü 404; hepsi bekleyen listededir (27 adres, 10 kart: URN-202, 204, 205, 206, 208, 233, 237, 240, 241, 242) ve liste dışı 4xx YOKTU. Test bu durumda yeşildir ve 27 adresi her koşuda adıyla basar; listede olmayan ya da kartı Done olan bir 404 kırmızıdır. Öncesi (ALT-317'nin ilk hâli): aynı 404'ler testi sürekli kırmızı tutuyordu.
- **Çıktı yüklenmez.** Playwright çıktısı hiçbir yerde yüklenmez (INV-E2E-CIKTI-1; `apps/site/playwright.config.ts` trace, video ve ekran görüntüsü kapalı). Başarısızlık adresle hata iletisinde yazılır. Sır yok, self-hosted runner yok, canlıya yalnız GET atılır.

---

## 4. Karar kaydı (11 Aralık 2026, kaynak OPS-709)

| No | Karar (kural olarak) | Kodda | Kapı |
|---|---|---|---|
| K1 | Eski sitede gerçek satış yoktur. Teklif ve sipariş MEVCUT tablolarında (`venthub_quotes`, `venthub_orders` ve kalem tabloları) kalır; ERP alanları bu tablolara genişletme olarak eklenir (ERP-2); `belge` yalnız irsaliye, fatura, alış, satınalma, mal kabul ve servis içindir. Eski iyzico test kayıtları yeni yapıya TAŞINMAZ | migration yok (ERP-2 bekliyor) | `quote-standard.md` değişikliği (`onay_bekliyor`, `kismi_siparis`) ve ayrı migration PR'ı (kural 13) |
| K3 | Son parça site genelinde tekildir (Y6) | **ESKİ kural uygulanıyor, güncelleme ayrı iş** | INV-YENI-SITE-ROTA-2 eski kuralı doğruluyor |
| K12 | Çakışan sözlük satırında (TR 31, EN 40) panel değeri kalır; kayıtlı 10 vitrin anahtarında vitrin değeri kazanır (Y14, ALT-328) | uygulandı | INV-YENI-SITE-SOZLUK-1 |
| K13 | Panelde izleyici yalnız okur, moderatör içerik düzenler (Y10) | modül×eylem tablosu yok; iki rol panele alınmıyor | ERP-1 izin tohumu ve "UI ⊆ DB" testi (kurulu değil) |
| OPS-705 | Google ile girişten sonra kullanıcı girişe başladığı sayfaya döner (Y9) | `app/[lang]/auth/**` yok | callback ile birlikte |
| K2 | Tasarım sistemi kaynağı Yol A, arşiv diskte (Y15) | arşiv depo dışı | — |
| K18, K20 | Sayfaları departmanlar yazar (Y2); depo aynı depo, `apps/site` (Y3) | uygulandı | — |
| OPS-723 (14 Aralık 2026) | Kullanılabilir miktarı biten modelde sepet kapanır, teklif açık kalır; ürün ve seri sayfasında "Stokta yok, teklif isteyin" (Y23). Gelince haber ver ve kapora rezervi (K19 Adım B, OPS-727) kapsam dışı | YOK (evet/hayır RPC'si K19 Adım B'yi, ALT-301'i bekliyor) | URN-194 uygulama PR'ında birim test: stokta değil → sepet yok, teklif var, metin var; `gizle` iken de aynı |

Başka karar bu tabloda yoksa verilmiş sayılmaz; açık kararlar §8'dedir.

---

## 5. Şema ve migration sırası

**Y21 — Bütün yeni tablolarda:** `tenant_id uuid not null` (DEFAULT yok, karar 413); RLS açık ve **kolon grant'leri**; yeni fonksiyonda açık `revoke … from public, anon`; yalnız SECURITY DEFINER'ın yazdığı tabloda restrictive yasak politikası (ALT-173); durum kolonu monoton tetikli (SQL elle, ayna testi); olay tabloları yalnız ekleme; para `numeric(18,4)` + para birimi kolonu; CHECK kısıtları `NOT VALID` kalıbıyla (INV-MIGRATION-3);
damga 14 hane. Her migration'dan sonra tip dosyası **aynı saatte** (INV-TIP-DRIFT-1) ve şema tabanı aynı gün (INV-TABAN-TAZE-1). **`tenant_id`'siz canlı tablo yeniden kullanılmaz** (`payment_transactions`, `site_settings`, `user_projects`, `project_items`): yalnız okunur ya da yeni tabloya kaynak alanıyla bağlanır. Her migration ayrı PR, ayrı Recep sözü, gölge DB'de tetik ve
DEFINER davranışı denenir (`scripts/db/golge-kur.mjs`). Migration içeren PR'ı kapı "birleştirme şartı" saymaz, ENGEL sayar.

**ERP-n sırası** (adlar katalog M-numaralarıyla çakışmasın diye ERP-n; her biri gerektiği dalga başlamadan önce Recep sözüyle birleşmiş olmalıdır):

| Ad | İçerik | Gerektiği dalga |
|---|---|---|
| ERP-0 | iletişim formu RPC'si (sunucu tarafı uzunluk ve hız sınırı, ALT-173) ve `contact_messages.tenant_id`; site haritası tetiği M3'e taşındı (OPS, 12 Aralık 2026) | V2'deki Iletisim formu |
| Katalog M3 | katalog tablolarının imzalı webhook tetikleri, site haritası etiketi (SEO-68) ve webhook adresinin yeni siteye geçişi | V1'in yayına (G) çıkma şartı; başlama şartı değil |
| ERP-1 | yetki (`tenant_roles`, `role_permissions`, `tenant_modules`, karar yardımcısı), cari, proje/yer, ayar/tercih | P1 |
| ERP-2 | stok (depo, hareket, rezervasyon, sayım), teklif/sipariş genişletmesi (K1; katalog dışı kalem = pasif ürün kaydı, ayrı tablo yok, `quote-standard.md` §3.2) | P2; V3'teki TeklifFormu, TeklifOnayYeni |
| ERP-3 | belge (irsaliye…servis), ön muhasebe, `gelen_efatura`, aktivite, fırsat | P3 |
| ERP-4 | servis kadro, cihaz | P4 |
| Katalog M4 | 14 FK'nin `katalog_model`'e dönüşü, eski katalog tablolarının emekliliği | G günü; G-1..G+1 migration dondurması geçerli |

Katalog tabloları (17 `katalog_*` + `katalog_yukle`, M1/M2) canlıdadır, hepsi `tenant_id`'li; `katalog_model` 0 satırdır (plan §1, 10 Aralık ölçümü; bugün yeniden ölçülmedi). Karar 413: `inventory_movements` eski `products`'a bağlı kalır, yeni stok modeli yeni katalog tablolarına bağlanır.

---

## 6. Dalga kapısı

**Y22 — Her sayfa PR'ında CI koşar; dalga sonunda ALTYAPI toplu sonucu okur; geçmeyen birleşmez.** Yerelde `next build` ve tam test koşulmaz, kapılar CI'dadır. Hedef düzen iki iştir: (a) hızlı iş (tip, lint, birim test, i18n parite, rota eşliği, sözleşme testleri) ve (b) tarayıcı işi (derleme HTML sayımı, gölge DB, gerçek tarayıcıda axe, kelime sayımı,
piksel fark). **Bugün (a)'nın bir kısmı ve (b)'nin yalnız axe maddesi vardır:** `yeni-site.yml` içinde `yeni-site` (hızlı iş) ve `tarayici` (derlenmiş uygulamada gerçek tarayıcıda axe) işleri. (b)'nin öteki maddeleri (HTML sayımı, gölge DB, kelime sayımı, piksel fark) kurulu değildir. Sabotaj kanıtı (bilerek kontrastsız düğme → yalnız `tarayici` kırmızı, geri alınınca yeşil): **PR 2886** (kırmızı koşu 48852499286, `color-contrast` 1.38:1; yeşil koşu 48853394644). Taranan sayfa listesi tek kaynaktır (`apps/site/e2e/sayfalar.ts`); eşlik testi INV-YENI-SITE-A11Y-2 listeyi `app/**/page.tsx` ile karşılaştırır, listeye girmeyen vitrin sayfası kırmızıdır.

| # | Kapı maddesi | Bugün (11 Aralık 2026, ölçüldü) |
|---|---|---|
| 1 | Tip denetimi, lint (react-hooks 7 error, keyfi Tailwind değeri yok, `any` yok), değişen alanın birim testi | **Kurulu:** `yeni-site.yml` (tsc, ESLint `--max-warnings 0`, Vitest, `next build`); INV-YENI-SITE-ESLINT-1 (kök, `yeni-site-eslint.test.ts`) ve -2 |
| 2 | a11y: değişen her sayfada axe **0 ihlal** (tavan yok), GERÇEK tarayıcıda `@axe-core/playwright`; kontrast (çerez bandı dahil) yalnız tarayıcı koşusunda | **Kurulu:** `yeni-site.yml` işi `tarayici` (INV-YENI-SITE-A11Y-1, `apps/site/e2e/a11y.e2e.ts`; /tr ve /en, 1440 ve 390 piksel); sabotaj kanıtı PR 2886. Sayfa listesi eşliği INV-YENI-SITE-A11Y-2. Sınır: axe'ın karar veremediği (`incomplete`) kontrast düğümleri sayılır ama kapıyı düşürmez; çerez bandı henüz yok |
| 3 | i18n parite: TR ve EN anahtar kümeleri eşit, boş değer yok, sayfada sabit metin yok (`react/jsx-no-literals`) | **Kısmen:** parite ve boş değer INV-YENI-SITE-SOZLUK-1/2/3'te kurulu; `jsx-no-literals` `apps/site` ESLint yapılandırmasında YOK (ölçüldü) |
| 4 | Rota: yeni sayfanın adresi rota modülünden; tohum eşliği ve çakışma kapısı yeşil; eşlik GÖLGE DB'de `katalog_*` üzerinde koşar, tohumda satır sayısı 0 ise kırmızı | **Kısmen:** tohum eşliği ve çakışma INV-YENI-SITE-ROTA-1/2'de (DB'siz, tohum JSON'dan; sayılar sabit). Gölge DB eşliği yok (rota henüz veritabanından gelmiyor). Çakışma kapısı K3'ün eski hâlini uygular (§2 Y6) |
| 5 | Sunucu HTML'i: statik olması gereken sayfa derlemede HTML dosyası üretir; prototipteki aynı ekranın kelime sayısının en az %80'i, tek H1, kategori adı sunucuda; Suspense sınırı yalnız uçta | **Kurulu değil** (`next build` koşar, HTML dosya sayımı ve kelime sayımı kapısı yok) |
| 6 | Fiyat sızıntısı: teklif kipindeki ürünün fiyatı hiçbir anon yükte yok (RSC yükü + RPC dönüşü taraması, karar 412) | **Kurulu değil** (fiyat yüzeyi V1) |
| 7 | Sözleşme testleri (10 sözleşme) yeşil; tazeleme eşlik testi yeşil | **Kısmen:** tazeleme eşliği kurulu (INV-YENI-SITE-TAZELEME-4, `esleme.eslik.test.ts`); 10 sözleşme testi yok (V1, UI'sız) |
| 8 | Görsel karşılaştırma: Playwright ekran görüntüsü, 1440 ve 390 piksel (otomatik test genişliği; elle kabul ölçümü 1366 ve 375'tir, `yeni-site-sayfa-yapim-standard.md` S4 ve S12), prototip ekranı ile yeni sayfa, iki taraf AYNI sabit veriyle; piksel fark eşiği Dalga 0'da üç örnek ekranda ölçülüp bu cetvele yazılır; eşik üstü fark listesi Tasarım'a | **Kurulu değil; eşik ölçülmedi** (§8) |
| 9 | Yetki: yeni panel eylemlerinin her biri için UI izni ⊆ DB izni testi | **Kurulu değil** (modül×eylem tablosu ERP-1) |
| 10 | Migration içeren PR ayrı ve Recep sözüyle birleşir; kapı bunu birleştirme şartı değil ENGEL sayar | **Kural:** birleştirmeyi Recep sözü belirler; `supabase-migrate.yml` birleşince prod'a otomatik uygular (kural 13), yeni-site kapısının ölçtüğü bir şey değildir |

Ek: sabotaj kanıtı olmayan kapı kör sayılır (`belge-yonetimi-standard.md` B7.4): yeni kapı bilerek bozuk girdiyle kırmızı gösterilir, geri alınır, dosyanın özeti doğrulanır ve bozuk hâl commit edilmez; sabotaj yalnız çalışma kopyasında yapılır.

---

## 7. Dalga başlama şartları

**14 Aralık 2026'dan önce** (Design projesi kapanıyor, OPS-228; Dalga 0'ı beklemez): (a) K2: tasarım sistemi kaynakları ALINMIŞ olmalı (Yol A, arşiv diskte: **kapandı**); (b) prototip yerel kopyası s-77..81 farklarıyla (s-81 Servis zaman çizelgesi dahil) güncellenip depo dışı kalıcı yere alınmış olmalı (**durum bu depoda ölçülemez**, OPS kaydı).

**Dalga 0 başlar:** OPS planı onaylamış (10 Aralık, yapıldı), K20 verilmiş (yapıldı), BELLEK uyarısı yok ya da OPS `pnpm install` için onay vermiş. Dalga 0'ın ilk PR'ı kök ayırmadır (Y4) ve sabotaj kanıtı olmadan yeni uygulama kodu yazılmaz.

**Dalga sırası ve başlama şartları** (15 Aralık 2026 revizyonu, ALT-316; Recep kararı OPS üzerinden, OPS-754: önce vitrin, sonra panel/ERP) tek yerde yazılıdır: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §4 (dalga tablosu) ve §8 (başlama şartları). Özü: vitrin hattı (V1-V4) ERP migration'larına bağlı değildir; panel hattı (P1-P4) §3'teki ERP migration'larına bağlıdır. "Önce vitrin" yalnız sayfa sırasıdır: Supabase şeması (ERP migration'ları dahil) vitrinle aynı anda paralel şeritte, ERP'yi kapsayacak biçimde kurulur ve Recep sözüyle birleşir. Eski "Dalga 1-4" numaraları emeklidir; bu cetvel sırayı tekrar yazmaz.
Dalga 0 teslim kalemleri ve bugünkü hâl: iki kabuk ve panel kapısı VAR; dil öneki VAR; rota modülü VAR (tohumdan); birleşik sözlük VAR; token'lar VAR; tazeleme ucu VAR; `yeni-site.yml` ve imaj hattı VAR; önizleme açıldı (OPS-709 kaydı); bu cetvel VAR; **çıplak oturum formu YOK**, tarayıcı işi yalnız axe maddesiyle VAR (Y22 madde 2), **görsel fark eşiği YOK**, **`@sentry/nextjs` (Sentry 11, ALT-46) `apps/site/package.json`'da YOK**.

K19 stok kuralı P2'nin başlama şartıdır ve bu cetvele yazılır (karar henüz verilmediği için yazılamadı; §8).

**Dalga 6 (G+14..G+21, G sonrası):** eski vitrin kodunun ve testlerinin mekanik silinmesi (karar 413). Sahibi ALTYAPI; geri dönüş penceresi (geçiş kitabı §6, §7) kapanınca başlar. Bitiş ölçüsünün sayım komutu Dalga 6 kartında bu cetvele eklenir; bugün yazılı değildir.

---

## 8. Açık sorular ve ölçülmeyenler

**Panel hattı hazırlığında (P3 ekranlarından önce) Admin'e gidecek iki doğruluk sorusu (Mevzuat ile birlikte; OPS 11 Aralık 2026):** (1) banka ekstresi metni: Excel, fatura eşleşmesi ve eşleme penceresi ifadeleri; (2) e-Fatura iptal süresi ifadesi. İkisi de metin doğruluğudur; mevzuata dayanan sayı ve süre resmi kaynakla doğrulanmadan metne yazılmaz. Cevap gelince PanelEkstre ve ilgili ekran metinlerine işlenir.

**Açık kararlar** (kayıtlı kapanışı bulunamadı; plan §6 okuması, 11 Aralık): K4 (E4 telefon teklif formu tam mı sade mi), K5 (sevkiyat A/B/C), K6 (belge şablonları ve e-postalar telefonda ölçeklensin mi), K7 (teklif ayarları etiketi), K8 (KDV "Varsayımlar" bölümü; Recep + Muhasebe), K9 (alan sözlüğü ekranı üst menüye),
K10 (Belge-Kabugu boş), K14 (`product_costs` yeni şemada nerede), K15 (Tailwind 3.4 mü 4 mü: kod 3.4 ile başladı, 4 ölçülmedi), K16 (G'de eski admin eski uygulamada `/admin` yolunda geçici yaşar mı; kapanış ölçüsü yeni paneldeki dört karşılık ve ters vekil günlüğünde 7 gün `/admin/**` isteği 0, en geç G+30), K17 (prototipteki üç geri kenar),
K19 (stokun tek kaynağı: plan önerisi hareket tablosu kaynak, `katalog_model_stok.stok_adedi` türetilmiş özet ve yalnız hareket tetiğiyle yazılır; **karar kaydı bulunmadığından kural olarak yazılmadı**; panel dalgası P2 bu kapanmadan başlamaz). K11 netleşti (Cari ekranlarının davranış eşlik testi düzeltilmiş `sinama_s11.py`'den beslenir).

**Ölçülmeyenler / bilinen boşluklar:**
- 512 MB sınırında uygulamanın gerçek bellek kullanımı; Let's Encrypt yenileme izleme; önizlemenin gerçek yanıt başlıkları (bu belgenin yazımında canlı istek atılmadı).
- İki uygulama tek alan adı topolojisi (K16: `/_next` yolu çakışması, `assetPrefix`, eski imajın yeniden derlenmesi, `auth/{callback,signout}` ve `sb-claims-cache` çerezi): ölçülmedi, Dalga 0 önizleme alt alanında denenmedi.
- `knip`'in çalışma alanını nasıl gördüğü ölçülmedi.
- `yeni-site-canli.yml` (Y24) GitHub'da henüz koşmadı: `workflow_run` ve `workflow_dispatch` tetikleri yalnız varsayılan daldaki dosyada çalışır, birleşmeden önce denenemez. Bekleme adımının betiği iş akışından çıkarılıp gerçek bash ile yerel bir sunucuya karşı ölçüldü (INV-YENI-SITE-CANLI-1); `workflow_run` tetik adının GitHub tarafında eşleşmesi (parantezli ve Türkçe harfli ad) ilk koşuda doğrulanır.
- Canlı koşunun telefon genişliğinde (390) ana sayfa ekran görüntüsünü artefakt olarak yüklemek YAPILMADI: INV-E2E-CIKTI-1'in üçüncü ayağı ("hiçbir iş akışı Playwright çıktısını yüklemez") ve `apps/site/playwright.config.ts`'in "çıktı hiçbir yerde yüklenmez" ilkesi buna karşıdır; istisna kararı ALTYAPI müdürüne aittir (ALT-317).
- `user_projects`, `site_settings`, `order_attachments` kolon anlamları okunmadı; ERP-1 öncesi okunur. Sepet deposu prototipte yok; sepet canlıdaki sunucu sepeti sözleşmesiyle kurulur.
- `next` sürümü tam sürüme sabit (16.5.1) ve `@next/eslint-plugin-next` aynı sürüme; sabitleme gerekçesi depoda yazılı değil (ölçülmedi). Gerekçesi ölçülmemiş sabitleme gevşetme adayıdır.
- Traefik'in `x-real-ip` başlığını koyduğu (Y25 oran sınırının tek IP kaynağı): ÖLÇÜLDÜ (ALT-333, 21 Aralık 2026, iki ağ): kova istemciye özgü ve istemci değeri anahtara girmiyor (ayrıntı Y25). Kalan sınır: yalnız tek vekil (Traefik) varken geçerli; yeni vekil katmanı eklenirse yeniden ölçülür.
- `lib/tazeleme/kiraci.ts` başlık yorumu kiracı eşitliğini ölçen kapı olmadığını söylüyor; kök testi INV-YENI-SITE-KIRACI-1 vardır (yorum eski kalmış; kod değiştirilmedi).
- Süre tahminleri (her V ve P dalgası beşer iş günü) **tahmindir**, ölçülmedi.
- Prototip vitrin `belge.js`/`katalog.js` kopyaları panelden farklıdır (6 dosya); panel çekirdeği esastır, vitrine özgü davranışı V1'de Ürün listeler.
- Plan ile kod çelişkileri (kod esas alındı): K12 sayısı (plan EN 24, ölçülmüş 20); K3 (plan §6 ve README eski kural, karar yeni); sabit sayfa sayısı (plan §1 22, tohumda 24); vitrine özgü sözlük anahtarı (plan 60, ölçülmüş 66); sözlük biçimi (plan `.json`, kod `.ts`); `@sentry/nextjs` (plan §2.2 ve §7 Dalga 0, kodda yok); çıplak oturum formu (plan §4 Dalga 0, kodda yok).
  Planın kök ayırma tablosundaki satır numaraları (§2.1) bu turda yeniden okunmadı.

---

## 9. Uygulama durumu (tek bakış)

| Kural | Hâl |
|---|---|
| Y3, Y4 (yer, kök kapılar, yeni kapı) | VAR |
| Y5 sürümler | VAR (Sentry 11 eksik) |
| Y6 rota modülü | VAR; **K3 yeni kuralı kodda YOK** |
| Y7 dil öneki, Y8 eski adres haritası | VAR |
| Y9 OAuth dönüşü (OPS-705) | **YOK** (`app/[lang]/auth/**` yok) |
| Y10 yetki | KISMEN: kapı VAR, modül×eylem DB tablosu ve K13 izin içeriği YOK |
| Y12, Y13 tazeleme | VAR; tüketen okuma YOK (bekleme listesinde) |
| Y14 sözlük, K12 | VAR, kapalı |
| Y15 token | VAR; `components/ds` VAR (TSR-105, 12 Aralık) |
| Y16 servis ve alan kuralları | YOK (V1) |
| Y17-Y20 dağıtım, önizleme | VAR (önizleme OPS kaydı) |
| Y24 canlı tarayıcı testi (`yeni-site-canli`) | YAZILDI, GitHub'da koşmadı (§8); ilk koşular menü testinden KIRMIZI beklenir |
| Y22 dalga kapısı | KISMEN (tablo §6) |
| Y23 vitrin stok kuralı (OPS-723) | YOK (ALT-301 bekliyor; kayıt URN-194) |
| Y25 anonim uçlarda oran sınırı (ALT-329) | YARDIMCI VAR, test kapılı (INV-YENI-SITE-ORAN-1); ilk kullanıcı (arama önerisi ucu, URN-203) henüz yok; `x-real-ip` güveni ÖLÇÜLDÜ: kova istemciye özgü, istemci değeri anahtara girmiyor (iki ağ, §2 Y25, ALT-333) |

---

## 10. Geri alma ve riskler

**Geri alma.**
- `apps/site` canlı siteye dokunmaz; önizleme ayrı uygulamadır. Önizleme sorunluysa Coolify'da uygulama durdurulur ya da önceki `:sha-<kısa>` imajına döndürülür (imaj etiketleri workflow'da itilir; **geri döndürme denenmedi**). Canlı site bundan etkilenmez.
- Kök ayırma değişiklikleri (`tsconfig`, `.dockerignore`, ESLint, Vitest, `yayin-imaji.yml`) ayrı PR'lardır: geri alma `git revert` ile PR başınadır; geri alınınca yeni uygulama kök kapılara görünür hâle gelir ve canlı imaj derlemesini bozabilir (Y4 sabotaj kanıtının nedeni).
- noindex'i kaldırmak (G): `VENTHUB_YAYIN=canli` derleme argümanı. Geri almak argümansız yeniden derleme ve dağıtımdır; yalnız çalışma zamanı ortamından değişkeni kaldırmak yetmez (başlık derlemede sabit).
- Migration'lar: her biri ayrı PR ve Recep sözüyle; geri alma notu migration dosyasının başında yazılır (`create-migration`); migration birleşince prod'a otomatiktir, geri alma ancak yeni (ileri) migration ile olur.
- K3 kapı güncellemesi geri alınırsa kural değil yalnız kapı eski hâle döner; kural bu cetvelde kalır.
- G günü geri dönüşü: `docs/plans/gecis-gunu-kitabi-2026-12-14.md` §6.

**Riskler.** (1) Kuralın kodu ve kapısı geride: K3 (§2 Y6), OAuth dönüşü (Y9), jsx-no-literals ve tarayıcı işinin axe dışındaki maddeleri (Y22): bu cetvel "uygulanıyor" demez, §9 farkı gösterir. (2) Tasarım sistemi arşivi depo dışıdır; arşiv kaybolursa Yol B'ye düşülür (takvimi en çok kaydıran kalem). (3) Önizleme canlıyla aynı 2 GB sunucuda; 512 MB sınırı aşılırsa canlıya yan etki riski ölçülmedi. (4) Tazeleme etiketinin tüketicisi yok: V1'de katalog okuma servisleri yazılana kadar vitrin
tazelenmez (vitrin henüz katalog okumuyor). (5) Hiçbir kapı sabotajsız doğrulanmış sayılmaz (Y22 notu).

---

## Değişiklik kaydı

- **v1.7 (2026-12-24, ALT-404):** Y28 referans haritası eklendi (görünüş prototip; iş mantığı vitrin ve panelde canlı site kodundan uyarlanır, ERP ve ürün verisi prototip/UnoPIM). Yalnız bu parça doğrulandı; "Son doğrulama" satırı değişmedi.
- **v1.6 (2026-12-22, ALT-371):** Y27 proxy'de oturum yenileme eklendi (kural 12 farkı: yalnız sınırlı Auth HTTP çağrısı; eşik 120 sn > SDK payı 90 sn; oran sınırı; kesin retlerde silme; `/auth/callback` ve `/auth/signout` matcher muafiyeti).
- **v1.5 (2026-12-20, ALT-320):** Y26 eklendi (dile göre adı farklı sabit sayfa: tek klasör, `rewrites()` iç yazımı, iç yol 404).
- **v1.4 (2026-12-20, ALT-328):** Y14 sözlük prototipten tazelendi (10020 → 11090 yaprak); K12 sınıflı oldu: kayıtlı 10 vitrin anahtarında vitrin değeri kazanır, gerisinde panel kalır. Yalnız bu parça doğrulandı.
- **v1.3 (2026-12-17, ALT-329):** Y25 anonim uçlarda oran sınırı eklendi (`x-real-ip` tek kaynak, IPv6 /64, tavan uç başına, sınırdaki girdi atılmaz, süresi dolmuş önce tahliye ve 2·azami−1 payı, saat depo kurulurken, uç sayısı ve uç adı tavanı, `uc` sabit literal ve kiracı kuralı, bilinen sınırlar, Traefik başlığı için doğrulama tarifi); §8 ve §9'a satırlar. Yalnız bu parça doğrulandı; "Son doğrulama" satırı değişmedi.
- **v1.2 (2026-12-16, ALT-317):** Y24 canlı tarayıcı testi eklendi (iş akışı `yeni-site-canli`, Done kanıtı, sürüm beklemesi, iki kip, ilk koşuların kırmızı beklentisi); Y18'e `surum` alanı; Y1, §8 ve §9'a satırlar. Yalnız bu parçalar doğrulandı; "Son doğrulama" satırı değişmedi.
- **v1.1 (2026-12-14, URN-194):** Y23 vitrin stok kuralı (OPS-723) eklendi; §4 ve §9'a satır. Yazan URUN, sahip ALTYAPI onayıyla (ölçü kullanılabilir miktar, evet/hayır RPC'si, var/yok geçişinde tazeleme, kapora OPS-727 düzeltmeleri ALTYAPI'nın).
- **v1.0 (2026-12-11, ALT-273):** ilk sürüm. Geçici cetvel ALT-260 planından (§2, §5, §6, §7, §8, §10) kalıcı kurala çevrildi; kod `apps/site` ağacından doğrulandı. K1, K3 (yeni kural; kod henüz eski), K12 (kapandı, 11/20), K13 ve OPS-705 kararları (OPS-709, 11 Aralık 2026) işlendi.
