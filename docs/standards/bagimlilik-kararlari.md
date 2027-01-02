# Bağımlılık Sürüm Kararları — KAYIT

> **Bu bir belge değil, bir KAPININ VERİSİDİR.** `INV-DEP-KARAR-1`
> (`src/__tests__/conformance/bagimlilik-karar-kaydi.test.ts`) aşağıdaki tabloyu
> `package.json`'daki **gerçek** değerlerle satır satır karşılaştırır. Bir sürüm değişip bu
> tablo güncellenmezse **kapı kırmızı verir**. Yani tabloyu güncel tutan şey hatırlamak değil,
> değişikliğin kendisidir.
>
> Yöneten cetvel: `docs/standards/bagimlilik-guvenlik-yukseltme-standard.md` **§10**.

## 1 · Niçin var — Recep'in ilkesi (2026-09-19)

> *"her yapılanın izi olmalı takip edilebilmeli tetiklenebilmeli .. otonom bir yapıya gelemeyen
> herşey bir gün unutulacak."*

Sürüm kararları tam bu sınıftandı: `next` niçin 15.5.24'te sabitlendi, `undici` niçin üst sınırlı
yazıldı — cevapları PR gövdelerinde ve denetim kayıtlarında dağınık duruyordu. Üç ay sonra biri
sürümü değiştirdiğinde o gerekçelerin **hiçbiri karşısına çıkmayacaktı.** Kayıt bu boşluk için var:
gerekçe artık değişikliğin yolunun üstünde duruyor.

## 2 · Evren — kimler bu tabloda olmak ZORUNDA

Kapı evreni `package.json`'dan **ölçer**, buradan okumaz:

1. `dependencies` / `devDependencies` / `optionalDependencies` içinde **sabit pinlenmiş**
   (aralık işareti taşımayan, doğrudan sürümle yazılmış) her paket. Sabit pin bir tercihtir;
   tercihin gerekçesi olur.
2. `pnpm-workspace.yaml` → `overrides:` içindeki **her** girdi. Override zaten tanımı gereği
   bir müdahaledir. ⚠2026-09-21'e kadar `package.json` → `pnpm.overrides` altındaydı; pnpm 11
   o alanı okumadığı için Dependabot 22 override'ı kilit dosyasından düşürdü ve taşındı
   (cetvel §4.1). Eski yere geri dönüş `INV-DEP-KARAR-1`'de kırmızıdır.

`^` ile yazılmış aralıklar kapsam dışıdır — onlar bilerek akmaya bırakılmıştır, tekil bir karar
değildir. Bu sınır bilinçlidir, muafiyet listesi değildir: gönüllü olarak eklenen satır (evrende
olmasa da) aynı kurallara tabi olur.

### 2.1 · ⭐TAM PİN İSTİSNADIR — Recep kuralı, 2026-09-19

> *"salak saçma gereksiz sebeplerle kendimizi sabitlemeyelim; gerçek bir sebep varsa da bilelim."*

Tam pin (aralıksız, tek sürüm) **varsayılan değil istisnadır.** Gerekçesi **ölçülmemiş** her tam
pin bir **GEVŞETME ADAYI**dır: kaldırılması gerektiği değil, **sınanması gerektiği** anlamına
gelir. Kapı bunları ayrı sayar ve sayı **artamaz** (`GEVSETME_ADAYI_TAVANI`).

⛔"Sebep yok" demek bir **denemeyi** gerektirir, bir çıkarımı değil: ayrı dalda gevşet, derle,
testleri koştur, etkilenen ekranı **görsel olarak** doğrula. Deneme yapılmadan bir pin
gevşetilmez; ama gerekçesi de yazılmadan **KARAR** sayılmaz. İkisinin arası `BORÇ`tur.

## 3 · Sütunlar

| sütun | anlamı |
|---|---|
| **paket** | `package.json`'da yazdığı gibi, birebir |
| **aralık** | kayda geçen değer; `package.json`'daki **gerçek** değere birebir eşit olmalı |
| **tarih** | kararın alındığı gün |
| **durum** | `KARAR` (gerekçe kanıtlı) · `BORÇ` (gerekçe henüz ölçülmedi) |
| **gerekçe** | niçin bu sürüm. `KARAR` satırında **aralıktaki sürüm numarasını içermek zorundadır** — sürüm değişince metin de değişmek zorunda kalsın diye |

⛔**BORÇ satırı uydurma gerekçeye yeğdir.** Bir satırın gerekçesi ölçülmediyse `BORÇ` yazılır.
Borç sayısı teste **dondurulmuştur ve yalnız azalabilir**: yeni bir paket borç olarak doğamaz.

⭐**BU KURAL İLK GÜN BANA UYGULANDI.** Kaydın ilk hâlinde `react` / `react-dom` /
`@types/react` / `@types/react-dom` satırları `KARAR` yazılıydı; gerekçe olarak "React Compiler
RC eşleşmesi" gösteriliyor ve `0ab8b38e1` commit'ine dayandırılıyordu. **Ölçüldü: o commit
React'ten hiç söz etmiyor** (içeriği Supabase CLI pini, `"latest"` temizliği, Node 22 ve git
kancalarıdır). Tam pin aslında `06e940580` adlı ilgisiz bir commit'te, gerekçesiz doğmuş.
Yani gerekçe **çıkarımdı, ölçüm değildi** — tam olarak bu kaydın yasakladığı şey. Dördü de
`BORÇ`a alındı ve doğuş tavanı 16'dan **20**'ye düzeltildi. Tavan **doğduğu anda ölçümle
kurulur**; ondan sonra yalnız azalır. Bu bir gevşetme değil, ilk sayımın düzeltilmesidir.

## 4 · KAYIT

| paket | aralık | tarih | durum | gerekçe |
|---|---|---|---|---|
| next | 15.5.29 | 2026-11-04 | KARAR | REC-323 (commit `193db1437`): 15.5.24 yükseltmesi iki CRITICAL kaydı kapattı. Sabit pin, çünkü Next ana/ara sürümü App Router ve derleme davranışını değiştiriyor; yükseltme kendi başına bir iş olarak ölçülür. 15.5.26 = aynı ara sürümde yama (bot #1464; `next/og` SVG serileştirme sertleştirmesi, Next güvenlik duyurusu 2026-09-22; dependabot ana sürüm ignore'u Next 16'yı doğru tuttu). 15.5.27 = aynı ara sürümde yama (bot #1749; Next'in üç orta düzey güvenlik bildirimini kapatır: `GHSA-f87g-xv8r-7p7x` metadata görsel rotalarında `dynamicParams` atlatmasıyla bilgi sızıntısı, `GHSA-4jqv-mc3x-m676` ve `GHSA-mcj8-r9mp-w47p` SSG/ISR önbellek zehirlenmesi; sürüm 2026-09-30'da yayımlandı). 15.5.28 = aynı ara sürümde güvenlik yaması (bot #1999; `GHSA-2464-fhr4-w9xw` kritik: görsel optimizasyonunun kullandığı `sharp` kaynaklı uzaktan kod çalıştırma, bizde `images.unoptimized: true` olduğu için maruziyet düşük; `GHSA-p3m5-59mp-jv5r` yüksek: Server Actions ile hizmet engelleme; sürüm 2026-10-14'te yayımlandı). 15.5.29 = aynı ara sürümde güvenlik yaması (ALT-153, 2026-11-03'te yayımlandı; Edge çalışma zamanında HttpOnly çerez sızıntısı ve görsel optimizasyonunda SVG engelinin atlatılması kapanır; `middleware.ts` Edge'de koştuğu için ilki doğrudan bizim yolumuzda). Alınma şartı: PR'ın CI kontrolleri yeşil. |
| react | ~19.2.8 | 2026-09-21 | KARAR | Tam pin 19.0.0 gevşetildi ama ÜST SINIRLI: `@react-three/fiber` 9.5.0 (son kararlı) peer `react: '>=19 <19.3'` ilan ediyor (reconciler iç API'sine bağlı) → 19.3 3D'yi kırabilir. ~19.2.8 = 19.2 yamaları akar. Kaldırma şartı: fiber peer'i 19.3'ü kapsayınca `^19`. |
| react-dom | ~19.2.8 | 2026-09-21 | KARAR | `react` ile aynı sınır: fiber 9.5.0 peer `react-dom: '>=19 <19.3'`. ~19.2.8, react ile aynı yama çizgisi. |
| react-day-picker | 10.0.2 | 2026-11-09 | KARAR | ALT-176 (Dependabot #2424): 9.14.0 → 10.0.2 ana sürüm geçişi. v10 yalnız v9'da kullanımdan kaldırılmış API'leri siler (fromYear/toYear, initialFocus, onDay* olayları, formatMonthCaption, labelDay, components.Button, jalali alt yolu ve diğerleri; v10.0.0 sürüm notları 2026-11-09'da okundu). Bizim yüzeyimiz bunların hiçbirini kullanmıyor: `DayPicker` için `mode="range"`, `defaultMonth`, `selected`, `onSelect`, `numberOfMonths`, `locale`, `showOutsideDays`, `classNames`, `modifiersClassNames`; tip olarak `ClassNames` ve `DateRange`; `@daypicker/*` takvim paketleri kullanılmıyor. 10.0.2 sabit (aynı gerekçe: tarih seçici bileşenini doğrudan besleyen API). Alınma şartı: PR'ın CI kontrolleri yeşil (admin-daypicker-classnames ve DateRangePicker davranış testleri dahil). |
| @types/react | ~19.2.18 | 2026-09-21 | KARAR | Tipler çalışma zamanıyla aynı ara sürümde tutulur: react ~19.2 (fiber sınırı) iken 19.3 tipleri var olmayan API'yi derletir. ~19.2.18. |
| @types/react-dom | ~19.2.7 | 2026-09-21 | KARAR | `@types/react` ile aynı gerekçe; react-dom ~19.2 çizgisi. ~19.2.7. |
| eslint-config-next | 15.5.29 | 2026-11-04 | KARAR | `next` ile AYNI sürümde tutulur: lint kuralları çalışan Next'in uyarılarını görsün. 15.1.0'da geride kalmıştı (gerekçesiz, §5 "kopukluk"); bot #1464 ikisini birlikte 15.5.26'ya taşıdı. Bot #1749 yalnız `next`i 15.5.27'ye taşıdı; kayma kalmasın diye `eslint-config-next` aynı PR'da 15.5.27'ye getirildi (ikisi de 2026-09-30'da yayımlandı). Bot #1999 ikisini birlikte 15.5.28'e taşıdı. ALT-153 ikisini birlikte 15.5.29'a taşıdı. Sabit pin, çünkü `next` sabit; ikisi aynı satırda yükselir. |
| eslint-plugin-react-compiler | 19.1.0-rc.2 | 2026-08-19 | KARAR | RC sürümü (19.1.0-rc.2) semver garantisi taşımaz — iki RC arası kırıcı değişiklik olağandır. Sabit pin zorunludur, aralık yazılamaz. |
| minimatch | >=11.0.8 <12.0.0 | 2026-12-01 | KARAR | OPS-209: Dependabot orta kaydı `GHSA-g3hv-75wg-m249` (globparts büyütmesiyle hizmet engelleme) `minimatch` <11.0.1 sürümlerinin tamamını kapsıyor; ağaçtaki 9.0.7 ve 10.2.4 ikisi de etkileniyordu. Eski üç satır (`minimatch` 9.0.7, `minimatch@3` >=3.1.4, `minimatch@9` 9.0.7) tek seçicisiz override'a indirildi, kilit 11.0.4'e çözüldü. Tüketiciler ESLint zinciri, `@typescript-eslint/typescript-estree` ve `glob`; hepsi geliştirme ve derleme aracı. Alt sınır 11.0.1 = yamalı sürüm, üst sınır `<12.0.0` cetvel §4 gereği. ALT-240 (2026-12-01): taban 11.0.8, kilit 11.0.9; `GHSA-cf2h-pxjq-68xw` (yüksek, 11.0.7'de kapandı) ile iki orta kayıt (`GHSA-c859-jr93-m5j4`, `GHSA-hqmv-qgp3-jx75`, 11.0.8'de kapandı). Kaldırma şartı §8'de. |
| basic-ftp | >=5.2.0 | — | BORÇ | — |
| glob | >=14.0.2 <15.0.0 | 2026-11-03 | KARAR | OPS-209: Dependabot orta kaydı `GHSA-3g3m-2fjr-6pw4` (AbortSignal iptalinden sonra dosya sistemi gezintisi sürüyor) `glob` 9.0.0 ile 14.0.1 arasını kapsıyor; ağaçta 13.0.6 vardı. Eski `glob@10` >=10.5.0 satırı açık uçluydu ve 13.0.6'ya çözülüyordu; seçicisiz aralığa çevrildi, kilit 14.0.3'e çözüldü. Tüketiciler `@sentry/bundler-plugins` (derlemede kaynak haritası yükleme) ve `sucrase` (Tailwind yapılandırma derleyicisi). Alt sınır 14.0.2 = yamalı sürüm, üst sınır `<15.0.0` cetvel §4 gereği. Kaldırma şartı §8'de. |
| @remix-run/router | >=1.23.2 | — | BORÇ | — |
| rollup@4 | >=4.59.0 | — | BORÇ | — |
| rollup | >=4.22.4 | — | BORÇ | — |
| flatted | 3.4.2 | 2026-07-xx | KARAR | Commit `966043401`: yüksek önemde `flatted` güvenlik kaydı kapatıldı. 3.4.2 sabit yazıldı; dolaylı bağımlılık olduğu için doğrudan yükseltilemiyor, override şart. |
| happy-dom | >=21.0.4 <22.0.0 | 2026-11-01 | KARAR | ALT-127: eski `>=20.8.8` override'ı, `package.json`'daki `^21.0.4`'ü (ALT-119, #2137) ezdi ve kilit 20.14.6'da kaldı; Dependabot #80 (import alias ile host kod çalıştırma, CVE-2026-33943 eksik düzeltme) ve #86 (SSRF) açık kaldı. Alt sınır 21.0.4 = iki kaydın düzeltildiği sürüm; üst sınır `<22.0.0` cetvel §4 gereği. Yalnız test ortamı (vitest `happy-dom` ortamı), canlıya girmez. Kaldırma şartı §8'de. |
| dompurify | >=3.4.0 | 2026-07-xx | KARAR | Commit `39fe49991` (PR #126): XSS ve JSON-LD enjeksiyon açığı kapatıldı. Paket depoya `isomorphic-dompurify` üzerinden dolaylı giriyor, o yüzden override şart; alt sınır 3.4.0. |
| ws | >=8.23.0 <9.0.0 | 2026-12-12 | KARAR | ALT-270: `GHSA-37g9-w4hg-h9qr` (yüksek; otomatik pong yanıtlarıyla bellek tüketme, hizmet engelleme) 8.x hattında 8.23.0 ile kapandı; kilit 8.23.2. Tüketiciler `happy-dom` (`^8.21.0`) ve `@next/bundle-analyzer` → `webpack-bundle-analyzer` 4.10.1 (`^7.3.1`; override onu 8.x hattına taşıyor, önceki `>=8.20.1` satırında da böyleydi). İkisi de geliştirme ve derleme aracı; denetim kapısı yalnız üretim ağacını taradığı için kaydı görmedi. Üst sınır `<9.0.0` cetvel §4 gereği; önceki satır BORÇ ve açık uçluydu. Kaldırma şartı §8'de. |
| uuid | >=11.1.1 | — | BORÇ | — |
| picomatch | >=2.3.2 | — | BORÇ | — |
| anymatch>picomatch | >=4.0.4 | — | BORÇ | — |
| readdirp>picomatch | >=4.0.4 | — | BORÇ | — |
| lodash | >=4.18.1 | — | BORÇ | — |
| postcss | >=8.5.19 <9.0.0 | 2026-09-16 | KARAR | Commit `8e74d8c5f` XSS kaydını kapattı, REC-326 (`7e7a586d2`) zinciri baştan ölçtü. Alt sınır 8.5.19; üst sınır `<9.0.0` **zorunlu** — cetvel §4, açık uçlu `>=` ana sürüm atlatır. |
| postcss-selector-parser@6 | >=6.1.5 <7.0.0 | 2026-11-03 | KARAR | OPS-209: Dependabot orta kaydı `GHSA-rj75-hqrm-r3gf` (düz seçici ayrıştırmada karesel karmaşıklık) için 6.x hattında yama çıktı: 6.1.5. Ağaçta 6.0.10 ve 6.1.4 vardı (Tailwind 3.4 zinciri); ikisi de 6.1.5'e toplandı. Seçici `@6`, çünkü yarın 7.x isteyen bir tüketici gelirse o hat bu override'dan etkilenmesin. Bu satır §7a'daki 2026-10-16 kabulünü kapatır. Kaldırma şartı §8'de. |
| brace-expansion@4 | >=5.0.6 | 2026-09-19 | KARAR | Commit `8e74d8c5f` hizmet-dışı-bırakma (DoS) kayıtlarını kapattı. 2026-09-19 ölçümünde kalan üç kayıt da bu paketin altından geliyor ve **derleme aracında** yaşıyor (`docs/audits/bagimlilik-2026-09-19.md` §2). Alt sınır 5.0.6. |
| brace-expansion@5 | >=5.0.6 | 2026-09-19 | KARAR | `brace-expansion@4` ile aynı karar; ağaçta iki ana sürüm birden bulunduğu için iki ayrı override yazılmak zorunda. Alt sınır 5.0.6. |
| undici | >=7.29.0 <8.0.0 | 2026-09-13 | KARAR | REC-323 (`193db1437`): 7.29.0 CRITICAL kaydı kapattı. ⭐Üst sınır ölçülmüş bir dersten geliyor — açık uçlu yazıldığında `undici` **8.10.2**'ye atladı ve bu ancak kilit dosyası okunarak yakalandı (cetvel §4). |
| sharp | >=0.35.4 | 2026-09-13 | KARAR | REC-323 (`193db1437`): 0.35.4 CRITICAL kaydı kapattı. Aynı işte "sharp'ı kaldır" önerisi **çürütüldü**: sekiz betik paketi `await import('sharp')` ile çalışma anında yüklüyor, kaldırılsaydı katalog görsel hattı kırılacak ve hiçbir kapı görmeyecekti (cetvel §5). |
| semver@6 | >=6.3.2 <7.0.0 | 2026-12-17 | KARAR | ALT-330: Dependabot #97, orta seviye `GHSA-rfgr-cjwv-66j6` (CVE-2026-137201; aralık ayrıştırmasında ReDoS) 6.x hattında 6.3.2 ile kapandı; kilitte 6.3.1 vardı. Tüketicilerin altısı da derleme ve lint zincirinde: `@babel/core`, `@babel/helper-compilation-targets`, `@babel/helper-create-class-features-plugin`, `eslint-plugin-import`, `eslint-plugin-react`, `node-exports-info`. Kilit 6.3.1'de kaldığı için yama kendiliğinden gelmedi (tüketicilerin kendi aralıkları ölçülmedi). §7a kuralı: yamayla kapanan orta kayıt yükseltilir. Yalnız 6.x hattı hedeflenir (`semver@6`), 7.x tüketicilerine dokunulmaz; üst sınır `<7.0.0` zorunlu (§4 kalıbı). |

### 4b · Yeni site (apps/site) sabitleri — ALT-261, 2026-12-11

Bu tablo kök `package.json`'u okur (kapı: `bagimlilik-karar-kaydi.test.ts`); `apps/site/package.json`'daki sabitler
burada madde olarak kayıtlıdır, kapı onları henüz okumaz (açık iş, Dalga 0 parça I).

- `next` 16.5.3 (KARAR): yeni sitenin ana çerçevesi; ara sürüm App Router ve derleme davranışını değiştirir, kökteki
  15.5 kararıyla aynı gerekçe. 16.5.3 = 2027-01-02 yama (16.5.1 2026-12-10 kararıydı); npm kaydında 16.5.x hattı; `@sentry/nextjs` 11.12 peer `next ^16`.
- `@next/eslint-plugin-next` 16.5.3 (KARAR): `next` ile aynı sürümde, kökteki `eslint-config-next` kuralı.
- `babel-plugin-react-compiler` 1.0.0 (KARAR): `next.config.ts` `reactCompiler: true` bu eklentiyi ister; 1.0.0 ilk
  kararlı sürüm, derleyici çıktısı sürümle değiştiği için sabit.
- `react` / `react-dom` ~19.2.9, `@types/react*` ~19.2: kökle aynı satır ve aynı sınır (fiber peer, 19.3 denenmez).

## 5 · Bu kaydın sınırları — adıyla

- **Gerekçe metninin doğruluğu ölçülmez.** Kapı metnin var olduğunu, yeterince uzun olduğunu ve
  sürüm numarasını içerdiğini ölçer; içeriğinin doğru olduğunu ölçemez. Sürüm numarası bağı,
  metni **değiştirmeden** sürüm değiştirmeyi imkânsız kılar; ama metnin kalitesi insan işidir.
- **BORÇ satırında bu bağ yoktur.** Borçlu bir paketin aralığı değiştiğinde kapı yine kırmızı
  verir (tablo güncellenmek zorundadır), ama değiştiren kişi yalnız sayıyı düzeltip geçebilir.
  Borcun kapatılması bu boşluğu da kapatır.
- **`^` aralıkları kapsam dışıdır** (§2). `@sentry/nextjs` gibi akan bir paketin sürüm kararı
  burada değil, çapalı hafızada duruyor (`01M2WT04K4DJ1N9FSEQ875GKR0`).
- Tarih sütunu `flatted` satırında gün hassasiyetinde ölçülemedi; commit ayını taşıyor.

## 6 · GÜNCELLİK ÖLÇÜMÜ — 2026-09-19 (`pnpm outdated`, yükseltme YAPILMADI)

Recep'in sorusu (2026-09-19, OPS üzerinden): *"belki pek çok paketin sürümünü artırmamız
gerekiyor, belki hiç sürüm kontrolü yapmadık da ondan kopukluklar oldu."* Cevap ölçülmüştür;
**hiçbir paket yükseltilmedi, `pnpm-lock.yaml` değişmedi.**

| Ölçüt | Değer |
|---|---:|
| Toplam bağımlılık | 77 |
| Yeni sürümü olan | **63** |
| Ana sürümü geride (kırıcı geçiş) | **28** |
| — üründe (canlı siteye giren) | 13 |
| — geliştirme araçlarında | 15 |

⭐**Kırıcı geçiş = ana sürüm farkı; `0.x` hatlarında ara sürüm farkı da kırıcı sayılır** (semver
kuralı: `0.x` ana sürüm garantisi vermez). `three` 0.183.2 → 0.186.0 bu yüzden listede.

### Üründe ana sürümü geride olan 13 paket

| paket | kurulu | son | not |
|---|---|---|---|
| `@sentry/nextjs` | 11.9.0 | 11.9.0 | ALT-46 (27 Ekim 2026): 8.55.2 → 11.9.0 geçildi, karar 17 ertelemesi kalktı; Sentry zincirindeki yedi güvenlik kaydı (iki OpenTelemetry kaydı dahil) kapandı, `pnpm audit --prod` 13 → 6 |
| `next` | 15.5.29 | 16.3.5 | tek başına bir iş; App Router davranışı değişir |
| `tailwindcss` | 3.4.19 | 4.3.3 | v4 yapılandırma biçimini tamamen değiştirdi (tasarım token'ları etkilenir) |
| `zod` | 3.25.76 | 4.6.5 | doğrulama şemaları uçtan uca yeniden sınanmalı |
| `framer-motion` | 11.18.2 | 13.4.0 | iki ana sürüm |
| `recharts` | 2.15.4 | 3.10.1 | admin grafikleri |
| `@hookform/resolvers` | 3.10.0 | 5.9.1 | iki ana sürüm; form doğrulama hattı |
| `isomorphic-dompurify` | 3.7.1 | 4.3.0 | XSS temizleyici — güvenlik yüzeyi |
| `tailwind-merge` | 2.6.1 | 3.7.0 | tailwindcss v4 ile birlikte düşünülür |
| `three` | 0.183.2 | 0.186.0 | 3D; görsel doğrulama ister → URUN şeridinin işi |
| `@types/three` | 0.183.1 | 0.186.0 | `three` ile aynı hatta olmalı |
| `lucide-react` | 0.468.0 | 1.47.0 | ikon kitaplığı 1.0'a çıkmış |

⭐**3D kısıtı diye bir şey ÖLÇÜLMEDİ.** `three`, `@react-three/fiber` ve `@react-three/drei`
sabit pinli **değil**, `^` ile yazılı — yani carousel mimarisi için konmuş bir sürüm kilidi
package.json'da **yok**. `@react-three/fiber` ve `drei` zaten güncel; geride olan yalnız `three`
ve tip paketi. (Kısıt kodun içinde olabilir; orası bu ölçümün kapsamı değil.)

### Ürünü etkilemeyen ama görünen kopukluk

✔**KAPANDI 2026-09-22 (bot #1293):** ikisi de 15.5.25; satır §4'te KARAR oldu, BORÇ tavanı 16→15.
Aşağıdaki paragraf kapanmadan önceki hâldir.

`next` 15.5.24 iken `eslint-config-next` **15.1.0** — aynı ana sürüm, ara sürüm geride. Bu bir
geliştirme aracıdır, canlıya girmez; etkisi lint kurallarının Next'in yeni uyarılarını
görmemesidir. Kayıtta **BORÇ** olarak duruyor çünkü niçin geride bırakıldığı ölçülemedi.

### ⭐`react` pini ÜÇ KÜÇÜK SÜRÜM ENGELLİYOR — ve gerekçesi yok

⛔**BU BÖLÜMÜN İLK HÂLİ YANLIŞTI.** *"`react` eskiyen listesinde hiç yok, 19.0.0 bugün son
sürüm, pin hiçbir şeyi engellemiyor"* yazmıştım. Hatanın mekaniği: kendi betiğimin **yalnız
ana-sürüm-geride** çıktısına baktım, `react` orada yoktu (19 → 19 ana sürüm farkı değil) ve
bundan "listede hiç yok" sonucunu çıkardım. **Tam listede vardı.** Ölçüm (`npm view`, aynı gün):

| paket | kurulu | son |
|---|---|---|
| `react` | 19.0.0 | **19.3.0** |
| `react-dom` | 19.0.0 | **19.3.0** |
| `@types/react` | 19.0.1 | **19.3.0** |
| `@types/react-dom` | 19.0.1 | **19.3.0** |

Yani tam pin **üç küçük sürümü engelliyor** ve bunu yapmasının **yazılı hiçbir sebebi yok**
(§4'te dördü de `BORÇ`). Alt küme çıktısından bütün hakkında hüküm kurmak, bu kaydın kendi
kurduğu kapıya düşmektir; hata ilk gün, kendi dosyamda yakalandı ve burada duruyor.

**GEVŞETİLDİ (2026-09-21, ilk gevşetme denemesi) — ve deneme GERÇEK bir sebep buldu.** İlk
deneme `^19.3.0` idi; kilit dosyası üretilirken `@react-three/fiber` 9.5.0'ın (son kararlı)
`react '>=19 <19.3'` peer sınırı çıktı. Yani 19.3 engelinin gerçek bir sebebi VARDI ama hiçbir
yerde yazılı değildi (pin ise onu değil, 18→19 göçünün temkinini taşıyordu). Dördü `~19.2.x`'e
alındı ve §4'te **KARAR** oldu (gönüllü satır: `~` evren dışı ama sebep kayda değer). BORÇ tavanı
20→16, gevşetme adayı tavanı 7→3. Bu, §2.1'in "gerçek bir sebep varsa da bilelim" cümlesinin
ilk sahadaki karşılığıdır. Bot'un `react-next` grubu (#1279) React ile **Next 16 ana sürümünü** birlikte
getiriyordu ve CI'da 16 tip hatası verdi (`revalidateTag` Next 16'da iki argüman istiyor) —
bu gevşetme değil **göç**tür, ayrı iş olarak ölçülür; `next` 15.5.24 satırı yerinde kalır
(2026-09-22: aynı ara sürümdeki yama 15.5.25 alındı, #1293).
Deneme ölçütü: CI (tsc + build + admin-smoke) yeşil + vitrin ve admin ekranlarının görsel
doğrulaması (URUN).

### Node motoru: uyuşmazlık YERELDE, canlıda değil

| yüzey | değer |
|---|---|
| `package.json` `engines.node` | `24.x` |
| GitHub Actions (8 iş akışı) | `24` |
| bu makinedeki yerel Node | **v22.16.0** |

`pnpm` uyarısı (*"Unsupported engine: wanted node 24.x"*) bu makinenin kendi kurulumundan
geliyor; CI ve dağıtım 24 üzerinde koşuyor. Yani **kopukluk canlı tarafta değil, yerel
tezgâhta.** `pnpm build` / `lint` / `test` zaten `scripts/assert-node-major.mjs` ile yerelde
reddediyor — cetvel: `docs/standards/runtime-version-alignment-standard.md`.

### Bu ölçümün sınırı

`pnpm outdated` **kayıt defterinin bugünkü hâlini** söyler; hangi yükseltmenin güvenli olduğunu
söylemez. Yükseltme kararı bu tablodan çıkmaz — her hat kendi PR'ında, cetvel §3 uyarınca
(*bir PR = bir zincir*) ölçülür.

## 7 · KABUL EDİLMİŞ AÇIKLAR — karar 52 (2026-09-21)

> Bu tablo `scripts/hijyen/bagimlilik-denetimi.cjs`'in **verisidir**. CI (`bagimlilik-denetimi.yml`)
> üretim ağacındaki her **yüksek / kritik** kaydı bu listeyle karşılaştırır — **iki yönde**:
> listede olmayan yeni kayıt KIRMIZI, listede kalan ama artık var olmayan kayıt da KIRMIZI.
> Kabul **bilinçli ertelemedir**, görmezden gelme değil: her satır bir **kaldırma şartı** taşır.
> Satır sayısı teste dondurulmuştur (`KABUL_TAVANI`), yalnız azalabilir.

⭐**Hepsinin ortak kökü aynı:** `@sentry/nextjs` → `@sentry/webpack-plugin` — yani **derleme
aracı**; ne sunucu yanıt yolunda ne tarayıcı paketinde (`docs/audits/bagimlilik-2026-09-19.md` §2).
Recep 2026-09-19'da Sentry'yi sıranın **sonuna** koydu (karar 17). O yüzden tek kaldırma şartı
hepsi için aynıdır.

⭐**2026-09-21 — İLK KAPANIŞ, bot eliyle:** Dependabot'un güvenlik grubu (#1285) `brace-expansion`'ı
5.0.6'dan 5.0.12'ye çekti ve üç kaydı (`GHSA-3jxr-9vmj-r5cp`, `GHSA-mh99-v99m-4gvg`,
`GHSA-rgw5-rvv9-x895`) **Sentry'yi beklemeden** kapattı. Denetim kapısı aynı PR'da "BAYAT KABUL"
diye kırmızı verdi — kapanan kayıt listede kalamaz; üç satır silindi, tavan 11 → 8. Kaldırma
şartı "Sentry 10.x" yazıyordu, gerçekte daha erken geldi: şart **yeterli** koşuldu, **gerekli**
değil. Bu yüzden kabul listesi elle değil ölçümle temizlenir.

⭐**2026-09-22 — İKİNCİ KAPANIŞ, yine bot eliyle:** `kucuk-ve-yama` grubu (#1315, 33 güncelleme)
browserslist zincirini tazeledi; denetim `GHSA-c83g-rgw3-j3cx` ve `GHSA-73wf-gq98-2v4g` için
"BAYAT KABUL" dedi (CI: yüksek/kritik 6, kabul 8, yeni 0). İki satır silindi, tavan 8 → 6.
Kalan altısının hepsi `fast-uri` (webpack şema zinciri).

⭐**2026-09-29 — ÜÇÜNCÜ KAPANIŞ, ALTYAPI eliyle (REC-424, karar 173):** kalan altı `fast-uri` kaydı,
kilit dosyasında geçişli paket 3.1.2 → 3.1.8 yükseltilerek (4 satır, override yok) kapandı; bu arada
yedinci bir kayıt (`GHSA-qw65-cvwx-89v3`, `fast-uri` <3.1.7) çıkmıştı, 3.1.8 onu da kapsıyor. Liste
BOŞ, tavan 6 → 0. Yeni bir yüksek/kritik kayıt çıkarsa yine kabul değil önce kapatma denenir.

⭐**2026-10-05 — DÖRDÜNCÜ KAYIT, KAPATILAMADI (ALT-32):** `GHSA-vfj7-8cjw-p6xm` (`braces` ≤3.0.3, derin iç içe
desenle yığın taşması, DoS) 09-18'de yayımlandı ve **düzeltme sürümü YOK** (GitHub `first_patched_version` boş,
`pnpm audit` "Patched versions <0.0.0", `npm view braces version` = 3.0.3 = son sürüm). Yükseltme ve override
imkânsız; yol derleme zamanı araçları: `@sentry/webpack-plugin` → `unplugin` → `chokidar` ve `tailwindcss` →
`fast-glob`/`micromatch`/`chokidar`. Desenleri **bizim yapılandırma dosyalarımız** verir, kullanıcı girdisi
braces'e hiç ulaşmaz; sunucu yanıt yolunda ve tarayıcı paketinde yok. İlk kabul satırı tavanı 0 → 1 yaptı (OPS hükmü, 10-05).

⭐**2026-10-25 — BEŞİNCİ KAYIT, KAPATILAMADI (ALT-100):** `braces` kaydı kapandı (audit artık vermiyor, bayat kabul silindi). Yerine `GHSA-mrhx-c7xc-m3w5` (`zod` <4.6.6, bellek tüketimi) girdi: düzeltme yalnız ana sürümde (zod 4), bizde `^3.24.1`. Tavan 1 kalır (braces çıktı, zod girdi). Kabul OPS hükmüne bağlıdır. Aynı gün `dompurify` 3.4.16→3.4.17 (iki kayıt: `GHSA-cg2g-xh64-v4q7` kritik, `GHSA-mrv2-3pqr-j5jr` yüksek) ve `undici` 7.29.1→7.30.1 (`GHSA-xjj6-f33q-929c`) kilit dosyasında geçişli paket olarak yükseltilerek kapandı (override yok); `next` iki kaydı #1999 ile kapanır.

⭐**2026-11-05 — ALTINCI DURUM, ÜRETİMDE KAPALI, GELİŞTİRMEDE KAPATILAMADI (OPS-225):** `GHSA-mrhx-c7xc-m3w5`
üretim ağacında kapandı (doğrudan `zod` artık `^4.6.6`, kilitli 4.6.7; `pnpm audit --prod --audit-level high` =
"No known vulnerabilities found"); bu yüzden §7 tablosunda satırı yok ve kapı (`--prod`) yeşil. Tam `pnpm audit
--audit-level high` hâlâ 1 yüksek gösterir: yol `.>eslint-plugin-react-compiler>zod`, kilitli `zod@3.25.76`.
Eklenti `19.1.0-rc.2` (son sürüm) `zod: ^3.22.4` istiyor; 3.x hattının son kararlısı 3.25.76 ve yamalı sürüm
yalnız `>=4.6.6`. Aynı ana sürümde yama YOK; override ana sürüm atlaması olur (eklentiye zod 4 dayatmak),
yapılmadı. Risk: yalnız `pnpm lint` sırasında, girdi bizim kaynak dosyalarımız; sunucu yanıt yolunda ve tarayıcı
paketinde yok. Kaldırma şartı: `pnpm why zod` çıktısında 3.x tüketicisi kalmadı (eklenti zod 4'e geçti ya da
`react-compiler/react-compiler` kuralı `eslint-plugin-react-hooks` 7'nin derleyici kurallarına taşınıp eklenti
kaldırıldı) veya 3.x hattına yama geldi (`pnpm view zod versions`).

| GHSA | paket | önem | kabul | gerekçe | kaldırma şartı |
|---|---|---|---|---|---|

## 7a · KABUL EDİLMİŞ ORTA ÖNEMLİ KAYITLAR — ALT-95 (OPS hükmü, 2026-10-16)

> Bu bölüm `bagimlilik-denetimi.cjs`'in verisi DEĞİLDİR: kapı yalnız yüksek/kritik kayıtları sayar ve §7'deki
> her kimliğin audit'te yüksek/kritik olarak var olmasını bekler; orta kayıt §7'ye yazılırsa kapı onu
> "BAYAT KABUL" sayıp kırmızı verir (ölçüldü, kapı mantığı: `agirKayitlar` + `bayat` süzgeci). Bu yüzden
> orta kabuller burada, el ile izlenir. **Kural (OPS, 10-16):** yama ya da küçük sürümle kapanan orta kayıt
> YÜKSELTİLİR; kapanmayan bu tabloya gerekçe, kaldırma şartı ve SON TARİHLE girer. Son tarihte kayıt yeniden
> ölçülür (`pnpm audit --prod`): kapanabilir hâle geldiyse yükseltilir, gelmediyse gerekçe yenilenip tarih
> ilerletilir. Tarihi geçmiş satır bayattır. Ölçüm: `docs/audits/bagimlilik-2026-10-16.md` §2-§3.

| kimlik | paket (kilitli) | kabul | gerekçe | kaldırma şartı | son tarih |
|---|---|---|---|---|---|


⭐**2026-11-03 — İLK KAPANIŞ (OPS-209):** `GHSA-rj75-hqrm-r3gf` satırı silindi. Kabul anında düzeltme
yalnız 7.x hattındaydı; sonradan 6.x hattına 6.1.5 yaması çıktı (`pnpm audit`: yamalı `>=6.1.5`).
Kural gereği küçük sürümle kapanan orta kayıt yükseltildi: `postcss-selector-parser@6` override'ı (§4).
Aynı gün iki orta kayıt daha kapandı: `GHSA-g3hv-75wg-m249` (`minimatch`) ve `GHSA-3g3m-2fjr-6pw4` (`glob`).
Tablo boş.

## 8 · OVERRIDE KALDIRMA ŞARTI — karar 52

Bir override **geçici bir müdahaledir**; ne zaman kaldırılacağı yazılmazsa kalıcılaşır ve
sebebi unutulur (§6'daki `react` pini bunun tam örneği: göç anının temkini iki ay kilit kaldı).
`KARAR` durumundaki her override için kaldırma şartı burada durur. Şart **ölçülebilir** yazılır:
"artık gerek yok" değil, **hangi komutun ne söylediği**.

`BORÇ` durumundaki override'ların şartı yazılamaz, çünkü niçin konduğu bilinmiyor; önce
gerekçe ölçülür (§4).

| override | kaldırma şartı (ölçüm komutuyla) |
|---|---|
| minimatch | `pnpm why minimatch` çıktısındaki her tüketicinin kendi aralığı 11.0.8 ve üstünü zorluyor (bugün ESLint zinciri `^3`/`^9`/`^10` istiyor, override o yüzden şart) |
| glob | `pnpm why glob` çıktısındaki her tüketicinin kendi aralığı 14.0.2 ve üstünü zorluyor (bugün `sucrase` `^10`, `@sentry/bundler-plugins` `^13` istiyor) |
| postcss-selector-parser@6 | `pnpm why postcss-selector-parser` çıktısında 6.x tüketicisi kalmadı (Tailwind 4 göçü) ya da her 6.x tüketicisi 6.1.5 ve üstünü kendisi çekiyor |
| flatted | `pnpm why flatted` çıktısındaki her tüketici 3.4.2 ve üstünü **kendi aralığıyla** çekiyor |
| happy-dom | `pnpm why happy-dom` yalnız doğrudan geliştirme bağımlılığını gösteriyor ve `package.json` aralığının tabanı 21.0.4 ve üstü (override o zaman tekrardır; ALT-127) |
| dompurify | `isomorphic-dompurify`'nin kendi `dompurify` aralığının tabanı 3.4.0 ve üstü (`pnpm view isomorphic-dompurify dependencies`) |
| postcss | `pnpm why postcss` çıktısındaki her tüketicinin aralığı 8.5.19 ve üstünü zorluyor |
| brace-expansion@4 | `pnpm why brace-expansion` çıktısında 4.x hattını çeken tüketici kalmadı ya da 5.0.6 ve üstünü kendisi çekiyor |
| brace-expansion@5 | aynı ölçüm, 5.x hattı için |
| undici | `jsdom`'un kendi `undici` aralığının tabanı 7.29.0 ve üstü (`pnpm view jsdom dependencies`) |
| sharp | `pnpm why sharp` doğrudan bağımlılık dışında tüketici göstermiyor (doğrudan bağımlılık zaten `^0.35.4` taşıyor, override o zaman tekrar olur) |
| ws | `pnpm why ws` çıktısındaki her tüketicinin kendi aralığı 8.23.0 ve üstünü zorluyor (bugün `happy-dom` `^8.21.0`, `webpack-bundle-analyzer` 4.10.1 `^7.3.1` istiyor) |
| semver@6 | `pnpm why semver` çıktısında 6.x hattını çeken tüketici kalmadı ya da her 6.x tüketicisinin kendi aralığı 6.3.2 ve üstünü zorluyor (bugünkü tüketiciler: Babel çekirdeği ve yardımcıları, `eslint-plugin-import`, `eslint-plugin-react`, `node-exports-info`) |
