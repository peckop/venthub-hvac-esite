# apps/site — yeni site (vitrin + panel/ERP)

Plan ve geçici cetvel: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260). Dalga 0 kartı: ALT-261.

Next 16.5 uygulaması, pnpm çalışma alanı üyesi (`@venthub/site`). Kökteki eski siteden **ayrıdır**:

- kök `tsc`, ESLint, Vitest ve canlı imaj (`.dockerignore`) bu klasörü taramaz;
- kendi ESLint'i `eslint.config.mjs` (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`): `any`, tip susturma yorumu ve `console`
  yasak; react-hooks ve React Compiler kuralları **error**; satır içi yorumla kural kapatılamaz. Ölçen test:
  INV-YENI-SITE-ESLINT-1. Tailwind keyfi değer yasağı (kural 8) yerel kural `eslint-kurallari/tailwind-keyfi-deger.mjs`:
  gövdede köşeli değer ve değer taşıyan varyant (`min-[`, `max-[`) error; yalnız seçici varyantlar (`data-[..]`, `aria-[..]`,
  `[&..]`, `has-[..]`, `supports-[..]`) serbest. Ölçen test: INV-YENI-SITE-ESLINT-2. Sınır: değişkene yazılıp verilen sınıf dizgisi görülmez;
- ESLint (uyarı sınırı 0), tip denetimi, Vitest ve `next build` `.github/workflows/yeni-site.yml` işinde her PR'da koşar;
- şema tipleri tek dosyadan okunur (`@db/*` → `src/types/`); kopya yok;
- `VENTHUB_YAYIN=canli` verilmedikçe her yanıt `X-Robots-Tag: noindex, nofollow` taşır. Başlık **derleme anında**
  sabitlenir (ölçüldü: çalışma zamanı ortam değişkeni etkisiz); açmak imaj derleme argümanıdır, Coolify ortamı değil.
  Açılınca panel rotaları için `noindex` ayrıca sürmelidir (geçiş günü işi);
- imaj: `apps/site/Dockerfile` (bağlam depo kökü, süzgeç `Dockerfile.dockerignore`), `.github/workflows/yeni-site-imaj.yml`
  ile `ghcr.io/<depo>-site` olarak itilir; Coolify'da ayrı uygulama (yeni.venthub.com.tr), dağıtım
  `COOLIFY_YENI_SITE_UUID` depo değişkeniyle; sağlık ucu `/api/health`;
- bağımlılık güncellemesi kökteki Dependabot girdisinden gelir (çalışma alanı üyesi; ayrı girdi pnpm'de desteklenmez).

## Parça sözleşmeleri (Dalga 0)

İskelet ortak dosyaları tek başına taşır: `package.json` ve kök kilit, rota düzenleri (`app/[lang]/**/layout.tsx`),
`proxy.ts` (geçirgen), `next.config.ts`, `vitest.config.ts`. Parçalar yalnız kendi klasörüne yazar ve aşağıdaki
imzaları korur; yeni paket gerekirse iskeletin sahibine (ALTYAPI) gider, parça kilide dokunmaz.

| Parça | Klasör | Korunan imza |
|---|---|---|
| Kabuklar | `components/kabuk/` | `SiteShell`, `PanelShell` ({ children }) |
| Oturum/rol kapısı | `lib/yetki/`, `lib/supabase/` | `panelKapisi(): Promise<void>` (geçmezse 404); her panel sayfası ve server action kapıyı kendisi çağırır |
| Rota modülü | `lib/rota/` | `ROTA_TABLOSU`, `RotaKaydi`, `RotaTuru`, `adresCakismalari()`; yeni: `adresUret(kayit, dil)`, `adresCoz(yol)`, `rotaAdresi(tur, kimlik, dil)`, `ortakSonParcalar()` |
| Eski adres 308 | `lib/yonlendirme/` | `yonlendirmeHedefi(yol)` |
| Dil öneki | `proxy.ts`, `lib/dil*` | `DILLER`, `dilMi()` |
| Sözlük | `i18n/` | `sozluk(dil)`, sözlük modülleri (`tr.ts`, `en.ts` üretilmiş + `site-ek.ts` elle; plan §2.3'teki `.json` DEĞİL, aşağıya bak) |

Kapı testi: `lib/iskelet.test.ts` (INV-YENI-SITE-ISKELET-1), `i18n/sozluk.test.ts` (INV-YENI-SITE-SOZLUK-1).

Sözlük (`i18n/sozluk/{tr,en}.ts`) elle düzenlenmez: `scripts/sozluk-birlestir.mjs` prototip sözlüklerinden üretir (panel esas,
vitrine özgü eklenir, çakışmada panel değeri kalır; K12 listesi `i18n/sozluk/k12-kararlar.json`). Yeniden üretim:
`node apps/site/scripts/sozluk-birlestir.mjs --kaynak <prototip kökü>` (`--kontrol` yazmaz, bayt bayt kıyaslar). CI kaynak klasörünü
görmez; kapı `i18n/sozluk/kaynak-ozeti.json` (kaynak sha256, sayımlar, K12 satırları) ve çıktı modüllerine bakar. Kaynak sözlük
sonradan değişirse (prototip canlıdır) yerel kapı kırmızıdır; betik yeniden koşulur.

**Plandan fark (json → ts):** plan §2.3 `i18n/sozluk/{tr,en}.json` yazar. Depo döküm kapısı (R1, `kisisel-alan-dolu`) düz JSON
sözlüğündeki etiket anahtarlarını (`ak.k-eposta`, `ca.tckn`, `ge.vkn`) kişisel alan saydığı için itmeyi durdurdu; kapı gevşetilmedi,
çıktı eski sitenin düzenine (`src/i18n/dictionaries/*.ts`) alındı. Anahtarlar yine düz noktalıdır (iç içe nesne değil).
Boş değer kapısı sayıyı sabitler (TR 6, EN 8 bilinçli boş yuva; artarsa kırmızı).

## Kabuk metin anahtarları

Kabuklar (`components/kabuk/`) düz Türkçe sabit yazmaz; erişilebilir adlar `metin` prop'undan gelir, verilmeyen anahtarın
kendisi görünür. Yedi anahtarın beşi prototipin mevcut anahtarına bağlıdır (prototip terimi esas): `pn.icerige-gec`,
`pn.menu-kisa`, `f.dil`, `pn.menu`, `tx.e_konumN`. Prototipte karşılığı olmayan iki anahtar (`kabuk.vitrinGezinme`,
`kabuk.panelAraclar`) elle yazılan `i18n/sozluk/site-ek.ts`'tedir (üretilmiş dosya yeniden üretimde ezilir). `sozluk(dil)` iki
kaynağı birleştirir; çakışma, TR/EN farkı ve üretilmiş sözlükteki bir değeri yineleyen ek değer kırmızıdır (derleme zamanı mührü
+ INV-YENI-SITE-SOZLUK-2). Rota düzenleri `components/kabuk/dilden-metin.ts` ile yalnız bu yedi anahtarı kabuğa verir; bir
`'use client'` dosyasının içe alma kapanışı `i18n/` ya da `dilden-metin`'e ulaşırsa kırmızı (INV-YENI-SITE-SOZLUK-3). Tek
kaynak: `components/kabuk/metin.ts`.

## Token ve yazı tipi

`styles/tokens/` elle düzenlenmez: `node apps/site/scripts/token-kopyala.mjs --kaynak <DS arşivi> --prototip <panel prototipi>`
üretir, `KAYNAK.json` her dosyanın kaynağını ve dönüşümü (HEX → HSL, uzak `@import` çıkarma) yazar. Yazı tipleri
`next/font/google` ile derleme anında indirilip kendi barındırmamızdan sunulur (`app/[lang]/layout.tsx`); token
`--font-*` değişkenlerine bağlayan köprü `app/globals.css` sonundadır. Derleme Google'a erişebilen ortamda koşar.

### Rota modülü (`lib/rota/`, plan §2.8 madde 1-4)

- Bağlantı ve sayfa adresi yalnız buradan: `rotaAdresi('kategori', 'konut', dil)`; tersi `adresCoz('/tr/urunler/x')`
  → `{ tur, kimlik, dil }` ya da `null`. Çözüm tam eşleşmedir (sondaki `/`, büyük harf, kanonik olmayan model metni
  `null`; bunların 308'i proxy ve sayfa katmanının işi). Elle `/tr/` yazmak yasak (kural 7).
- **Dalga 0'da `ROTA_TABLOSU` tohumdan üretilir** (`lib/rota/tohum/adres.json`, Vitrin-ERP prototipinin adres dosyasının
  değiştirilmemiş kopyası). Veritabanı yok; rota çözümünün `katalog_*` slug kolonlarından gelmesi sonraki dalgadır
  (yalnız `AdresKaydi` kaynağı değişir, `kural.ts` ve tablo biçimi kalır).
- Adres kuralı `kural.ts`: `/<dil>/<bölüm>/<ad>`; bölümler `urunler|products`, `uygulama-alanlari|applications`,
  `markalar|brands`, `bilgi-merkezi|knowledge-hub`. Rehber adresi tohumdaki (prototip, 11-20) `bilgi-merkezi`dir; plan §2.8
  ve `adres-semasi-standard.md` §1A hâlâ `/tr/rehber` yazar, K3 uyarınca prototip esastır.
- `RotaKaydi.adres[dil]` sayfası çizilmeyen dilde (EN slug'ı olmayan 5 rehber yazısı) boş dizgedir; okuyan
  `rotaAdresi()` ya da `kayitAdresi()` kullanır (`null` döner). `yonlenir` dolu kayıt (sığınak mekânı) ayrı sayfa çizmez.
- Çakışma kapısı K3 (OPS-698): AYNI bölümde aynı ad YASAK, FARKLI bölümde aynı son parça İZİNLİ. Bölüm = dil önekiyle
  son parça arasındaki yol (`adresParcala`). Testler: `rota.test.ts` (INV-YENI-SITE-ROTA-1, eşlik ve sayılar),
  `cakisma.test.ts` (INV-YENI-SITE-ROTA-2, bölüm tanımı `kural` alanından türer + sabotaj), `kural.test.ts`.
- Bu iş yönlendirmeyi (eski → yeni 308, parça E) ve A4 rezerve kelime kapısını kapsamaz.

Yerelde: kökte `pnpm install --frozen-lockfile --prefer-offline`, sonra `pnpm --filter @venthub/site test` ya da `build`.
