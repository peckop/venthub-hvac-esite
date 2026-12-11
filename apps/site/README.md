# apps/site — yeni site (vitrin + panel/ERP)

Plan ve geçici cetvel: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260). Dalga 0 kartı: ALT-261.

Next 16.5 uygulaması, pnpm çalışma alanı üyesi (`@venthub/site`). Kökteki eski siteden **ayrıdır**:

- kök `tsc`, ESLint, Vitest ve canlı imaj (`.dockerignore`) bu klasörü taramaz;
- kendi ESLint'i `eslint.config.mjs` (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`): `any`, tip susturma yorumu ve `console`
  yasak; react-hooks ve React Compiler kuralları **error**; satır içi yorumla kural kapatılamaz. Ölçen test:
  INV-YENI-SITE-ESLINT-1. i18n ve design token kuralları o katmanların kodu geldiğinde buraya eklenir;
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
| Oturum/rol kapısı | `lib/yetki/`, `lib/supabase/` | `panelKapisi(): Promise<void>` (geçmezse 404); iskelette KAPALI |
| Rota modülü | `lib/rota/` | `ROTA_TABLOSU`, `RotaKaydi`, `adresCakismalari()` |
| Eski adres 308 | `lib/yonlendirme/` | `yonlendirmeHedefi(yol)` |
| Dil öneki | `proxy.ts`, `lib/dil*` | `DILLER`, `dilMi()` |

Kapı testi: `lib/iskelet.test.ts` (INV-YENI-SITE-ISKELET-1).

## Kabuk metin anahtarları (sözlük birleşince eklenecek)

Kabuklar (`components/kabuk/`) düz Türkçe sabit yazmaz; erişilebilir adlar `metin` prop'undan gelir, verilmeyen anahtarın
kendisi görünür. Birleşik sözlük (PR #2874) girince `tr.json` ve `en.json`'a aynı 7 anahtar eklenecek, rota düzenleri
`metin={...}` verecek:

`kabuk.icerigeAtla` · `kabuk.menu` · `kabuk.vitrinGezinme` · `kabuk.dilSecici` · `kabuk.panelGezinme` ·
`kabuk.panelKirinti` · `kabuk.panelAraclar` (tek kaynak: `components/kabuk/metin.ts`).

## Token ve yazı tipi

`styles/tokens/` elle düzenlenmez: `node apps/site/scripts/token-kopyala.mjs --kaynak <DS arşivi> --prototip <panel prototipi>`
üretir, `KAYNAK.json` her dosyanın kaynağını ve dönüşümü (HEX → HSL, uzak `@import` çıkarma) yazar. Yazı tipleri
`next/font/google` ile derleme anında indirilip kendi barındırmamızdan sunulur (`app/[lang]/layout.tsx`); token
`--font-*` değişkenlerine bağlayan köprü `app/globals.css` sonundadır. Derleme Google'a erişebilen ortamda koşar.

Yerelde: kökte `pnpm install --frozen-lockfile --prefer-offline`, sonra `pnpm --filter @venthub/site test` ya da `build`.
