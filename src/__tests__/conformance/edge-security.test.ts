import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV · edge-function güvenlik conformance (kalıcı bekçi · ratchet).
 *
 * 2026-08-14 denetimi: 26 edge fonksiyonunda **4 canlı kimlik-doğrulamasız açık**
 * (anonim çağrı service_role verisi döndürüyordu) + **2 yatay yetki açığı** bulundu.
 * Bunların HİÇBİRİNİ mevcut kapılar göremedi:
 *   • tsc — edge dosyaları proje tsconfig'inde değil,
 *   • lint — sözdizimi temiz (ölü import bile `_`-prefix codemod'undan sonra "kullanılıyor" görünür),
 *   • `deno check` — TİP hatası yakalar, DAVRANIŞ hatası (auth eksikliği) yakalamaz,
 *   • build/Vercel — supabase/ dizinini derlemez,
 *   • runtime smoke — mutlu-yol test eder, yetkisiz-yol denemez.
 * Yalnız bu invariant yakalar.
 *
 * AMAÇ: geriye dönük her şeyi temizlemek DEĞİL. Mevcut ihlaller `KNOWN_VIOLATIONS`'ta
 * ADLA sabitlenir (ratchet baseline); GELECEK kilitlenir. Baseline'daki bir ad artık
 * ihlal etmiyorsa test FAIL eder ("listeden SİL") — böylece liste çöplüğe dönmez ve
 * ratchet her düzeltmede SIKIŞIR.
 *
 * Zorlanan 11 kural için gerekçeler tek tek aşağıdaki describe bloklarının başındadır.
 * Cetvel: docs/standards/edge-function-security-standard.md
 *
 * Test kuralı ↔ cetvel maddesi eşlemesi (R-numarası ile E-numarası AYNI DEĞİLDİR):
 *   R1→E1 · R2→E3 · R3→E4 · R4→E5 · R5→E6 · R6→E2 ·
 *   R7→E7 (config kapsamı) · R8→E9 (admin rol kontrolü) · R9→E10 (webhook fail-closed) ·
 *   R10→E11 (çağıran sınıfı beyanı) · R11→E12 (tenant_id önceliği) ·
 *   R13→E16 (service_role REST adresinde tenant filtresi) · R14→E17 (sabit zamanlı sır karşılaştırması)
 *   (R8-EK, R8'in E9'unu önek dışı ayrıcalıklı uçlara adla genişletir.)
 * (E8 kod değil hat kuralıdır — `scripts/edge/select-functions.mjs` ile karşılanır.)
 *
 * §3.11 kuralları AYRI bir kapıdadır (`config-fail-closed.test.ts`, INV-CONFIG-1):
 *   E13 (healthz ölçemeden yeşil dönemez) · E14 (ortam değiştiren sessiz varsayılan).
 * **E12 ÖLÜ NUMARADIR** — `E12-B/C/D` ailesinin köküdür ve §3.9'a bağlıdır; yeni bir kurala
 * verilemez. 2026-08-19'da §3.11 satırı yanlışlıkla E12 olarak yazıldı, cetvel ile buradaki
 * eşleme çelişti ve hiçbir kapı görmedi. Aşağıdaki R12 kapısı o sınıfı kilitler.
 */

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { query: string; import: string; eager: true },
    ): Record<string, string>
    glob(
      pattern: readonly string[],
      options: { query: string; import: string; eager: true },
    ): Record<string, string>
  }
}

/* ------------------------------------------------------------------ *
 * Kaynaklar — glob kökü TAM LİTERAL olmalı (Vite statik analiz eder).
 * ------------------------------------------------------------------ */

// `!` deseni ŞART (isExcluded/filtre yetmez): eager glob içeriği filtre çalışmadan okur.
// tests/e2e/helpers/denoRuntime.ts, _shared/ içine geçici `*.compiled.<rastgele>.ts`
// yazıp siler; paralel vitest'te glob o dosyayı görüp okuyamadan kaybediyordu (ENOENT).
const EDGE_TS: Record<string, string> = import.meta.glob(
  ['/supabase/functions/**/*.ts', '!**/*.compiled.*.ts'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
)

const CONFIG_TOML: Record<string, string> = import.meta.glob('/supabase/config.toml', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const PER_FUNCTION_TOML: Record<string, string> = import.meta.glob(
  '/supabase/functions/*/supabase.toml',
  { query: '?raw', import: 'default', eager: true },
)

/* ------------------------------------------------------------------ *
 * RATCHET BASELINE
 * Buraya bir ad EKLEMEK = borç kabul etmek. Bir ihlali DÜZELTTİĞİNDE adı
 * buradan SİL (silmezsen stale-guard testi FAIL eder).
 * ------------------------------------------------------------------ */
const KNOWN_VIOLATIONS = {
  // R1 — 2026-08-14'te 16 fonksiyonda düzeltildi; baseline BOŞ (sıfır tolerans).
  R1: [] as string[],

  // R2 — codemod'un bıraktığı 9 ölü import 2026-08-14'te onarıldı; baseline BOŞ.
  R2: [] as string[],

  // R3 — apply-coupon kendi `buildCors()`'unu yazıyor (ALLOWED_ORIGINS mantığı
  // _shared/cors.ts'te ZATEN var; iki uygulama = iki farklı davranış riski).
  R3: ['supabase/functions/apply-coupon/index.ts'],

  // R4 — 6 yanıltıcı per-fonksiyon toml 2026-08-14'te silindi; baseline BOŞ.
  R4: [] as string[],

  // R5 — gövdesinde statik olarak görülebilir kimlik/imza kontrolü OLMAYAN,
  // `verify_jwt = false` ile açık duran uçlar. İkisi de BORÇ, "kabul edilmiş tasarım" değil:
  //  • iyzico-callback — kimliği yalnız iyzico'nun `token`'ı taşıyor; token yokken orderId
  //    ile DB'den geri-doldurulabiliyor (imza/HMAC doğrulaması YOK).
  // shipping-status 2026-11-05'te tabandan çıktı (ALT-138): uç T058-VH'de emekli edildi,
  // yalnız 410 döner. Borç değil, R5_EMEKLI'de adla duruyor; emeklilik bekçisi aşağıda.
  R5: ['iyzico-callback'],

  // R6 — _shared/tenant_config.ts JWT payload'ını İMZASIZ çözüp `tenant_id` seçiyor.
  // Sahte JWT ile tenant sınırı aşılabilir (data bleeding). ÇÖZÜM: tenant_id'yi
  // doğrulanmış `getUser()` sonucunun app_metadata'sından al.
  // T026-VH Adım 6 (2026-08-15): `resolveTenantId` SİLİNDİ — imzasız `atob` ile birlikte.
  // Baseline BOŞ = sıfır tolerans. Yeni bir `atob(` FAIL eder.
  R6: [] as string[],

  // R7 (E7) — `supabase/config.toml`'da [functions."<ad>"] BLOĞU OLMAYAN fonksiyonlar.
  // Blok yokken değer örtük `true` olur; bu güvenli TARAF ama BİLİNÇLİ karar değildir:
  // çağıran sınıfı (a/b/c/d) hiçbir yerde yazılı olmadığı için bir sonraki düzenleyen
  // "storefront'tan auth'suz çağrılıyor" diyerek sessizce `false` ekleyebilir (§3.7 · §3.1).
  // 2026-08-15 ölçümü: 26 fonksiyondan 13'ünde blok var, 13'ünde YOK. Her satır = BORÇ.
  // Gerekçe notları gövdedeki KANIT durumunu söyler, blok yokluğunu meşrulaştırmaz.
  R7: [
    'admin-create-coupon', // gövdede getUser+rol var; blok yazılıp sınıf (a) olarak sabitlenmeli
    'admin-update-shipping', // gövdede getUser+rol var; sınıf (a) — §3.2 canlı açığı buradaydı
    'apply-coupon', // gövdede kimlik sinyali YOK; sınıf belirsiz — blokla birlikte denetlenmeli
    'delivery-notification', // gövdede service-key (Bearer) karşılaştırması var; sınıf (b) adayı
    // healthz 2026-08-19'da listeden ÇIKTI (T100-VH): config.toml'a [functions."healthz"]
    // bloğu yazıldı (verify_jwt = true, prod'daki ölçülen değerle aynı — beyan, değişiklik değil).
    'iyzico-payment', // gövdede kimlik sinyali YOK; ödeme başlatan uç — sınıf yazılmalı
    'iyzico-refund', // gövdede getUser var (admin ya da sipariş sahibi); sınıf (a) adayı
    'log-client-error', // gövdede getUser var; tarayıcıdan çağrılıyor — sınıf (a) adayı
    'notification-service', // gövdede getUser var; sınıf (a)/(b) ayrımı yazılı değil
    'order-housekeeping', // gövdede getUser var; per-fonksiyon toml'u `false` diyordu (silindi)
    'order-validate', // gövdede getUser var; checkout doğrulaması — sınıf (a) adayı
    'release-expired-reservations', // service-key (Bearer) karşılaştırması var; sınıf (b)/(d) adayı
    'stock-alert', // service-key karşılaştırması + getUser var; 2026-08-14 anonim açığı buradaydı
  ],

  // R8 (E9) — admin-* uçlarında 'admin'/'superadmin' rol kontrolü YOK.
  // 2026-08-14'te `admin-orders-latest` + `admin-update-shipping` tam bu yüzden yatay
  // yetki açığıydı; ikisi de düzeltildi. Baseline BOŞ = sıfır tolerans.
  R8: [] as string[],

  // R9 (E10) — *webhook* uçlarında HMAC imza doğrulaması VE/VEYA zorunlu timestamp guard'ı
  // eksik. `shipping-webhook`'un "başlık varsa kontrol et" fail-OPEN guard'ı T025-VH'de
  // (2026-08-15) zorunlu hâle getirildi; `returns-webhook` zaten zorunluydu. Baseline BOŞ.
  R9: [] as string[],

  // R10 (E11) — dosya başında çağıran sınıfı (a/b/c/d) beyanı OLMAYAN fonksiyonlar.
  // Cetvel §2: "Fonksiyonun dosya başında, Deno.serve'den önce hangi sınıfa ait olduğu
  // yorumla yazılır." Bugün 26/26 fonksiyonda beyan YOK — bu, §3.1–§3.5'in hangi kuralının
  // hangi uca uygulanacağının hiçbir yerde yazılı olmaması demektir (26 fonksiyon,
  // 26 ayrı güvenlik duruşunun kök sebebi). Beyan biçimi: `// Çağıran sınıfı: (a) ...`
  // Tek tek düzeltilecek borç; YENİ fonksiyon beyansız eklenemez.
  R10: [
    // T053-VH (2026-08-16): `iyzico-refund` yeniden yazıldı ve `refund-order-mock` emekliye
    // ayrıldı (410 Gone); ikisi de sınıf beyanını aldı → stale-guard gereği iki ad da SİLİNDİ.
    // T058-VH (2026-08-16): `shipping-status` de emekliye ayrıldı (410 Gone, veri okumuyor)
    // ve sınıf beyanını aldı → adı buradan da SİLİNDİ. Liste yalnızca küçülür.
    // T026-VH Adım 2 (2026-08-15): admin-create-coupon · admin-update-order ·
    // admin-update-shipping beyanlarını aldı ve sınıf (a) tenant sözleşmesine geçti →
    // stale-guard gereği üç ad buradan SİLİNDİ.
    // T026-VH Adım 3 (2026-08-15): 5 bildirim ucu (order-confirmation ·
    // delivery-notification · return-status-notification · notification-service ·
    // shipping-notification) `(b)+(a)` beyanını aldı ve ortak `resolveCaller` kapısına
    // geçti → beş ad da SİLİNDİ.
    'supabase/functions/admin-iyzico-reconcile/index.ts',
    'supabase/functions/admin-order-inspect/index.ts',
    // OPS-211 (2026-11-03): admin-orders-latest · order-housekeeping · order-validate ·
    // release-expired-reservations ortak `resolveCaller` kapısına geçti ve beyanını aldı → SİLİNDİ.
    'supabase/functions/apply-coupon/index.ts',
    // healthz 2026-08-19'da listeden ÇIKTI (T100-VH): dosya başına "Çağıran sınıfı: (d) izleme ucu"
    // beyanı yazıldı; uç aynı turda ölçemediğinde yeşil dönmeyecek biçimde yeniden kuruldu.
    'supabase/functions/log-client-error/index.ts',
    // stock-alert 2026-08-17'de listeden ÇIKTI (T061-VH): elle yazılmış yetki kopyası
    // `resolveCaller` kapısına göçtü ve dosya başına çağıran-sınıfı beyanı eklendi.
    'supabase/functions/tcmb-rates-sync/index.ts',
  ],

  // R11 (E12) — `?tenant_id=` query parametresi DOĞRULANMIŞ kimlikten (getUser) ÖNCE
  // okunuyor → istekten gelen değer JWT'yi EZİYOR (cetvel §3.9, açık borç).
  // Tek tenant canlıyken etkisi sınırlı; Faz 2 açılır açılmaz doğrudan data-bleeding.
  // ÇÖZÜM (§3.9): resolveTenantId async olup tenant_id'yi auth.getUser(jwt) sonucunun
  // app_metadata'sından okumalı; query/gövde yalnız sınıf (c)/(d) uçlarında, imza
  // kontrolünden SONRA kabul edilmeli. R6 (atob) ile birlikte düzeltilir.
  // T026-VH Adım 6 (2026-08-15): doğrulanmamış `?tenant_id=` okuması SİLİNDİ.
  // Tenant artık `_shared/tenant.ts` üzerinden yalnız doğrulanmış kimlikten / kaynak
  // satırından türetiliyor. Baseline BOŞ = sıfır tolerans.
  R11: [] as string[],

  // R11-B (E12-B) — `_shared/tenant*.ts` istek nesnesine DOKUNAMAZ.
  // T026'nın kök sebebi buydu: modül `Request`'i görebildiği için `?tenant_id=`
  // okuyabiliyordu. Sıralamayı düzeltmek yeteneği bırakır; bu kural yeteneği siler.
  // Ölçüldü (2026-08-15): iki dosya da temiz → sıfır tolerans.
  R11B: [] as string[],

  // R11-D (E12-D) — `tenantFromServiceBody` çağıran dosya, aynı dosyada service_role
  // doğrulaması taşımalı. Bugün tek çağıran `_shared/caller.ts` ve orada
  // `timingSafeEquals(token, serviceRoleKey)` kapısı var → baseline BOŞ.
  R11D: [] as string[],

  // R13 (E16) — service_role ile kurulan PostgREST adresinde, tenant kapsamlı tabloya
  // `tenant_id=eq.` filtresi YOK. Kimlik biçimi: `<dosya> · <tablo>`.
  // Karne 2026-11 kök 2 / Y2. Bugün tek tenant canlı olduğu için zarar yok; Faz 2'de her
  // satır kiracılar arası okuma/yazma olur. Liste YALNIZ küçülür.
  // OPS-211 (2026-11-03) kapattı: order-validate (4 tablo, Y1), iyzico-refund (Y6),
  // admin-orders-latest (Y2'nin ölçülen kalemi). Kalan beş satırın her biri adıyla:
  R13: [
    // Tenant'ı TÜRETMEK için yapılan okuma: satırın kendisi tenant'ı söyler (sınıf c deseni).
    'supabase/functions/_shared/refund_guard.ts · venthub_orders',
    // DOKUNULMADI: ödeme durum makinesi PR'ı (kök 1) bu dosyada çalışıyor; filtre koşullu
    // (`${orderTenantFilter}` tenant türetilemezse boş) ve bir adres `${filter}` ile kuruluyor.
    'supabase/functions/iyzico-callback/index.ts · venthub_orders',
    // Zamanlanmış süpürme TÜM kiracıları gezer; Faz 2'de kiracı başına döngü gerekir (Y2).
    'supabase/functions/order-housekeeping/index.ts · venthub_orders',
    // İade satırı tenant'ı TÜRETMEK için okunur (imza sonrası); sipariş adresi o türetmeye
    // bağlı koşullu filtre taşır — türetme başarısızsa boş kalır (Faz 2'de zorunlu hâle gelmeli).
    'supabase/functions/returns-webhook/index.ts · venthub_orders',
    'supabase/functions/returns-webhook/index.ts · venthub_returns',
  ],

  // R14 (E17) — sır, imza ya da anahtar `===`/`!==` ile karşılaştırılıyor (sabit zamanlı
  // değil). Karne 2026-11 K4. Doğrusu `_shared/sabit_zaman.ts::timingSafeEquals`.
  // Kimlik biçimi: `<dosya>` (dosya başına bir). OPS-211 (2026-11-03) dört ucu kapattı:
  // shipping-webhook, returns-webhook, release-expired-reservations, order-housekeeping.
  R14: [
    // DOKUNULMADI: iyzico-callback ödeme kapısı (#2204) ve kök-1 durum makinesi PR'ı bu
    // dosyada çalışıyor. `istekToken !== siparisToken` iyzico ödeme token'ı karşılaştırması;
    // token tek kullanımlık ve İyzico retrieve ile ayrıca doğrulanıyor — yine de borçtur.
    'supabase/functions/_shared/odeme_yazim_kapisi.ts',
  ],
} as const

/** R5 muafiyeti — çağıran Authorization header'ı GÖNDEREMEZ. Ada göre, kapsam değil. */
const R5_EXEMPT: Record<string, string> = {
  // pg_cron `net.http_post` ile auth header'sız çağırır; uç dışarıya veri döndürmez,
  // TCMB kurlarını yazar. Muafiyet ADLA verilir ki yeni uçlara sessizce sızmasın.
  'tcmb-rates-sync': 'pg_cron auth header gönderemez (yalnız yazan, veri döndürmeyen uç)',
  // T058-VH: emekli uç, her isteğe 410 ENDPOINT_RETIRED döner, hiçbir veriye dokunmaz.
  // Muafiyet R5_EMEKLI bekçisine bağlıdır: uç yeniden iş yaparsa bekçi kırmızı verir.
  'shipping-status':'emekli uç: yalnız 410 döner, veri okumaz (T058-VH)',
  // STS-46 PR-B: sınıf (c) KİMLİKSİZ ziyaretçi (siteden talep formu). JWT/imza yoktur ve olamaz; kimliğin yerini kapılar alır
  // (honeypot, KVKK onayı, uçta doğrulama, HMAC anahtarlı hız limiti, mükerrer damgası) ve INV-SATIS-TALEP-2 bunları çiviler.
  // quote-request-guest bu muafiyete ihtiyaç duymaz çünkü e-posta özeti için `crypto.subtle` kullanır (sinyal tesadüfidir).
  'satis-talep-guest': 'kimliksiz ziyaretçi sınıfı (c): kimlik kapısı yoktur; kapılar INV-SATIS-TALEP-2 ile çivili (STS-46 PR-B)',
}

/**
 * Emekli olduğu için R5 muafiyeti alan uçlar. Bekçi: kaynak 410 + ENDPOINT_RETIRED dönmeli ve
 * Supabase istemcisi, sorgu ya da ortam sırrı okumamalı. Uç yeniden canlanırsa test kırmızı olur.
 */
const R5_EMEKLI: readonly string[] = ['shipping-status']

/** Emekli uç: 410 + ENDPOINT_RETIRED döner; Supabase istemcisi, sorgu ya da ortam sırrı yok. */
function emekliUcMu(code: string): boolean {
  return (
    /status:\s*410\b/.test(code) &&
    code.includes('ENDPOINT_RETIRED') &&
    !/\bcreateClient\b|\.from\s*\(|\.rpc\s*\(|Deno\.env\.get/.test(code)
  )
}

/* ------------------------------------------------------------------ *
 * Yardımcılar
 * ------------------------------------------------------------------ */

/** Glob anahtarını repo-göreli yola indirger: '/supabase/...' → 'supabase/...' */
const rel = (key: string): string => key.replace(/^\//, '')

/** '/supabase/functions/<ad>/index.ts' → '<ad>' */
const fnNameOf = (key: string): string => {
  const m = key.match(/\/supabase\/functions\/([^/]+)\//)
  return m ? m[1] : ''
}

/**
 * Yorum satırlarını siler; string/template içeriğine DOKUNMAZ (URL'lerdeki `https://`
 * yanlış-pozitif olurdu) ve satır numaralarını KORUR.
 * Gerekçe: `refund-order-mock/index.ts` içinde `// Auth check using auth.getUser()`
 * yorumu var — naif grep bunu R1 ihlali sanardı.
 */
function stripComments(src: string): string {
  let out = ''
  let mode: 'code' | 'line' | 'block' | 'sq' | 'dq' | 'tpl' = 'code'
  for (let i = 0; i < src.length; ) {
    const c = src[i]
    const d = src[i + 1]
    if (mode === 'code') {
      if (c === '/' && d === '/') {
        mode = 'line'
        i += 2
        continue
      }
      if (c === '/' && d === '*') {
        mode = 'block'
        i += 2
        continue
      }
      if (c === "'") mode = 'sq'
      else if (c === '"') mode = 'dq'
      else if (c === '`') mode = 'tpl'
      out += c
      i++
      continue
    }
    if (mode === 'line') {
      if (c === '\n') {
        mode = 'code'
        out += c
      }
      i++
      continue
    }
    if (mode === 'block') {
      if (c === '*' && d === '/') {
        mode = 'code'
        i += 2
      } else {
        if (c === '\n') out += c // satır numarası hizası korunur
        i++
      }
      continue
    }
    // string modları
    if (c === '\\') {
      out += c
      if (i + 1 < src.length) out += src[i + 1]
      i += 2
      continue
    }
    if (
      (mode === 'sq' && c === "'") ||
      (mode === 'dq' && c === '"') ||
      (mode === 'tpl' && c === '`')
    ) {
      mode = 'code'
    }
    out += c
    i++
  }
  return out
}

/** İlk eşleşmenin 1-tabanlı satır numarası (yoksa 0). */
function lineOf(src: string, re: RegExp): number {
  const m = src.match(re)
  if (!m || m.index === undefined) return 0
  return src.slice(0, m.index).split('\n').length
}

/**
 * Kaynak havuzu: fonksiyon .ts dosyaları (companion .md ve testler hariç).
 * `code` = yorumları ayıklanmış hâl (R1–R6, R8–R9, R11 için — yorumdaki metin ihlal değildir).
 * `raw`  = ham dosya (R10 için ŞART: çağıran sınıfı beyanı zaten bir YORUMDUR).
 */
const SOURCES: { key: string; path: string; fn: string; code: string; raw: string }[] =
  Object.entries(EDGE_TS)
    .filter(([k]) => !k.includes('.test.') && !k.includes('__tests__'))
    .map(([k, v]) => ({ key: k, path: rel(k), fn: fnNameOf(k), code: stripComments(v), raw: v }))

const INDEX_SOURCES = SOURCES.filter((s) => s.key.endsWith('/index.ts'))

/** supabase/config.toml'dan `verify_jwt = false` olan fonksiyon adlarını çıkarır. */
function parseVerifyJwtFalse(toml: string): string[] {
  const out: string[] = []
  let current: string | null = null
  for (const raw of toml.split('\n')) {
    const line = raw.trim()
    const header = line.match(/^\[functions\."?([^"\].]+)"?\]/)
    if (header) {
      current = header[1]
      continue
    }
    if (line.startsWith('[')) {
      current = null
      continue
    }
    const kv = line.match(/^verify_jwt\s*=\s*(true|false)\b/)
    if (kv && current && kv[1] === 'false') out.push(current)
  }
  return out
}

/** supabase/config.toml içindeki TÜM `[functions."<ad>"]` blok adlarını çıkarır. */
function parseFunctionBlocks(toml: string): string[] {
  const out: string[] = []
  for (const raw of toml.split('\n')) {
    const m = raw.trim().match(/^\[functions\."?([^"\].]+)"?\]/)
    if (m) out.push(m[1])
  }
  return out
}

/** İlk eşleşen SATIRIN 1-tabanlı numarası (yoksa 0). `re` global OLMAMALI. */
function firstLineMatching(src: string, re: RegExp): number {
  const lines = src.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) return i + 1
  }
  return 0
}

/**
 * ÇAĞIRAN SINIFI BEYANI — kanonik biçim (cetvel §2 · E11):
 *     // Çağıran sınıfı: (a) oturumlu admin tarayıcısı — getUser(jwt) + rol kapısı
 * Kabul: satır yorumu, "Çağıran sınıfı:" etiketi, parantez içinde tek harf a|b|c|d.
 * Dar tutulur (serbest metinde geçen "sınıf (a)" ifadesi yanlış-pozitif üretmesin).
 */
const CALLER_CLASS_RE = /^\s*\/\/\s*Çağıran sınıfı:\s*\(\s*[abcd]\s*\)/
/** `Deno.serve(` veya `serve(` — import satırındaki `{ serve }` eşleşmez. */
const SERVE_RE = /(?:^|[^.\w])(?:Deno\s*\.\s*)?serve\s*\(/
/** Beyanın bulunabileceği en son satır (dosya başı). */
const CALLER_CLASS_HEADER_LINES = 15

/**
 * DOĞRULANMAMIŞ tenant kaynağı (E12): query string `?tenant_id=` ya da istek gövdesi.
 * İkisi de saldırgan tarafından serbestçe yazılır — JWT'den ÖNCE okunurlarsa JWT'yi ezerler.
 */
const UNTRUSTED_TENANT_RE =
  /searchParams\s*\.\s*get\s*\(\s*['"]tenant_?[iI]d['"]\s*\)|\b(?:parsedBody|body|payload|input|req|requestData|formJson|parsed|json|data)\s*\??\s*(?:\.\s*tenant_?[iI]d\b|\[\s*['"]tenant_?[iI]d['"]\s*\])/
/** DOĞRULANMIŞ kimlik: imzayı Supabase'e doğrulatan tek çağrı. */
const VERIFIED_IDENTITY_RE = /\.auth\s*\.\s*getUser\s*\(/

/**
 * R11-B · YAPISAL KİLİT — tenant modülü isteği GÖREMEZ.
 *
 * T026'nın kök sebebi sıralama DEĞİLDİ: `_shared/tenant_config.ts` istek nesnesine
 * erişebiliyordu, dolayısıyla `?tenant_id=` okuyabiliyordu. Sıralamayı düzeltmek o
 * *yeteneği* yerinde bırakır — bir sonraki düzenleme aynı satırı geri koyabilir ve
 * R11-C (sıralama) o an yeşil kalabilir. Bu kural yeteneği dosya düzeyinde yok eder:
 * tenant kararı veren modül `Request`'i ADLANDIRAMAZ bile.
 *
 * HAM dosyaya bakılır (yorumlar dahil, bilinçli): yorumda duran `req.tenant_id` bir
 * sonraki geliştirici için "burada yapılabilir" davetidir; dedektör için görünmez olursa
 * kural yalnız bugünü korur.
 */
const TENANT_MODULE_FORBIDDEN: ReadonlyArray<{ ad: string; re: RegExp }> = [
  { ad: 'Request tipi', re: /\bRequest\b/ },
  { ad: 'req. erişimi', re: /\breq\s*\./ },
  { ad: 'request. erişimi', re: /\brequest\s*\./ },
  { ad: 'headers.get', re: /headers\s*\.\s*get\s*\(/ },
  { ad: 'searchParams', re: /\bsearchParams\b/ },
  { ad: 'atob (imzasız JWT çözme)', re: /\batob\s*\(/ },
]

/**
 * R11-D · sınıf-(b) kapısı. Gövdeden tenant okumanın tek meşru yolu
 * `tenantFromServiceBody`'dir; o da YALNIZCA service_role anahtarı DOĞRULANDIKTAN
 * sonra meşrudur (anahtarı bilen zaten her tenant'a yazabilir, gövdeye güvenmek yeni
 * yetki vermez). Çağıran dosya aynı kapsamda bir service_role karşılaştırması
 * taşımıyorsa gövde = doğrulanmamış girdi ve E12 ihlali geri gelmiş demektir.
 */
const SERVICE_BODY_CALL_RE = /\btenantFromServiceBody\s*\(/
/**
 * TANIM ≠ ÇAĞRI. İlk yazımda dedektör `_shared/tenant.ts:175`'i ihlal saydı — orası
 * fonksiyonun kendisi. Tanımlandığı dosyada service_role kapısı ARANMAZ; kapı, gövdeyi
 * ileten ÇAĞIRANIN sorumluluğudur. (Yanlış-pozitifi testin kendisi yakaladı; bu satır
 * onun kaydı.)
 */
const SERVICE_BODY_DECL_RE = /\b(?:export\s+)?(?:async\s+)?function\s+tenantFromServiceBody\b/
const SERVICE_ROLE_CHECK_RE =
  /timingSafeEquals\s*\([^)]*serviceRoleKey|===\s*serviceRoleKey|serviceRoleKey\s*===|kind\s*===\s*['"]service_role['"]/

/**
 * Webhook fail-closed dedektörü (§3.5 · E10). Eksik olan kapıların ADINI döndürür.
 * KRİTİK AYRIM: "başlık VARSA kontrol et" (`if (tsHeader) {...}`) fail-OPEN'dır —
 * başlığı hiç göndermeyen çağıran için guard çalışmaz. Zorunluluk ancak
 * `if (!tsHeader) return ... 401` biçiminde REDDEDEN bir dalla kanıtlanır.
 * Dedektörün bu ikisini ayırt ettiği R9 içinde ayrıca test edilir.
 */
function webhookGaps(code: string): string[] {
  const gaps: string[] = []

  // `webhookImzaGecerli` (ALT-138): zaman + olay kimliği + gövdeyi kapsayan paylaşılan HMAC yardımcısı.
  const hasHmacPrimitive = /crypto\s*\.\s*subtle/.test(code) || /\b(?:hmacValid|webhookImzaGecerli)\s*\(/.test(code)
  const readsSignature = /headers\s*\.\s*get\s*\(\s*['"][^'"]*signature[^'"]*['"]\s*\)/i.test(code)
  if (!hasHmacPrimitive || !readsSignature) gaps.push('HMAC-imza')

  // Atama parantezli de olabilir: `const ts = (req.headers.get('x-timestamp') || ...).trim()`.
  const tsVar = code.match(
    /(?:const|let)\s+(\w+)\s*=\s*\(?\s*\w+\s*\.\s*headers\s*\.\s*get\s*\(\s*['"][^'"]*(?:timestamp|event-time)[^'"]*['"]/i,
  )?.[1]
  const rejectsMissing = tsVar
    ? new RegExp(`if\\s*\\(\\s*!\\s*${tsVar}\\b[^)]*\\)[\\s\\S]{0,200}?\\b401\\b`).test(code)
    : false
  const hasStaleWindow = /Math\s*\.\s*abs\s*\(\s*Date\s*\.\s*now\s*\(\s*\)/.test(code)
  if (!tsVar || !rejectsMissing || !hasStaleWindow) gaps.push('zorunlu-timestamp')

  return gaps
}

/**
 * Ratchet + stale-guard tek yerde. `found` = ŞU ANKİ ihlal kimlikleri.
 * - baseline'da OLMAYAN yeni ihlal → FAIL (kural mesajı ile)
 * - baseline'da olup artık ihlal ETMEYEN ad → FAIL (listeden sil)
 */
function assertRatchet(rule: keyof typeof KNOWN_VIOLATIONS, found: string[], fixHint: string): void {
  const baseline = KNOWN_VIOLATIONS[rule] as readonly string[]
  const isNew = found.filter((f) => !baseline.includes(f)).sort()
  const stale = baseline.filter((b) => !found.includes(b)).sort()

  expect(
    isNew,
    `${rule} · YENİ İHLAL — ratchet kırıldı.\n${fixHint}\nİhlal eden:\n  ${isNew.join('\n  ')}\n` +
      `(Bilinçli borç kabul ediyorsan KNOWN_VIOLATIONS.${rule}'e gerekçesiyle ekle — ama önce DÜZELT.)`,
  ).toEqual([])

  expect(
    stale,
    `${rule} · BAYAT BASELINE — bu ad(lar) artık ihlal ETMİYOR, KNOWN_VIOLATIONS.${rule}'den SİL:\n  ` +
      stale.join('\n  ') +
      `\n(Ratchet ancak düzeltilen borç listeden çıkarılırsa sıkışır; çıkarmazsan regresyon sessizce geri döner.)`,
  ).toEqual([])
}

/* ------------------------------------------------------------------ *
 * Bayat-bekçi (vacuous-pass koruması)
 * ------------------------------------------------------------------ */

describe('edge-security · tarama sağlık kontrolü', () => {
  it('edge kaynakları gerçekten yükleniyor', () => {
    expect(SOURCES.length).toBeGreaterThan(20)
    expect(INDEX_SOURCES.length).toBeGreaterThan(20)
  })

  it('supabase/config.toml yükleniyor ve verify_jwt=false uçları çözülüyor', () => {
    expect(Object.keys(CONFIG_TOML).length).toBe(1)
    const open = parseVerifyJwtFalse(Object.values(CONFIG_TOML)[0])
    // Bilinen harici-webhook uçları; parser bayatlarsa burası düşer.
    expect(open).toContain('returns-webhook')
    expect(open).toContain('iyzico-callback')
    expect(open.length).toBeGreaterThanOrEqual(5)
    // `verify_jwt = true` satırları YANLIŞLIKLA toplanmamalı (2026-08-14'te dördü true'ya alındı).
    expect(open).not.toContain('admin-order-inspect')
  })

  it('yorum-ayıklayıcı doğru çalışıyor (R1 yanlış-pozitif koruması)', () => {
    const src = [
      `// Auth check using auth.getUser()`,
      `const url = 'https://esm.sh/x' // yorum`,
      `/* blok auth.getUser() */`,
      `await c.auth.getUser()`,
    ].join('\n')
    const out = stripComments(src)
    expect(out.split('\n').length).toBe(4) // satır hizası korunuyor
    expect(out).toContain(`'https://esm.sh/x'`) // string içi `//` KORUNDU
    expect(out.match(/\.auth\.getUser\(\s*\)/g)?.length).toBe(1) // yalnız GERÇEK çağrı
  })

  it('config.toml blok adları çözülüyor (R7 parser koruması)', () => {
    const blocks = parseFunctionBlocks(Object.values(CONFIG_TOML)[0])
    expect(blocks.length).toBeGreaterThanOrEqual(10)
    expect(blocks).toContain('iyzico-callback')
    expect(blocks).toContain('tcmb-rates-sync')
    // `[functions]` başlığının kendisi bir fonksiyon adı DEĞİLDİR.
    expect(blocks).not.toContain('functions')
  })

  it('çağıran-sınıfı beyan dedektörü dar (R10 yanlış-pozitif/negatif koruması)', () => {
    expect(CALLER_CLASS_RE.test('// Çağıran sınıfı: (c) harici kargo webhook — HMAC')).toBe(true)
    expect(CALLER_CLASS_RE.test('  //  Çağıran sınıfı:(a)')).toBe(true)
    // Serbest metinde geçen benzer ifadeler beyan SAYILMAZ:
    expect(CALLER_CLASS_RE.test('// bu uç sınıf (a) gibi davranıyor')).toBe(false)
    expect(CALLER_CLASS_RE.test("const s = 'Çağıran sınıfı: (a)'")).toBe(false)
    expect(CALLER_CLASS_RE.test('// Çağıran sınıfı: (e) yok böyle bir sınıf')).toBe(false)
  })

  it('serve dedektörü import satırını çağrı sanmıyor (R10 hizası)', () => {
    expect(SERVE_RE.test('import { serve } from "https://deno.land/std/http/server.ts"')).toBe(
      false,
    )
    expect(SERVE_RE.test('Deno.serve(async (req: Request) => {')).toBe(true)
    expect(SERVE_RE.test('serve(async (req) => {')).toBe(true)
  })

  it('E12 dedektörü çalışıyor (R11 bayat-tarama koruması)', () => {
    // Bu kontrolün AMACI: tarama bir gün bozulursa (glob boşalır, regex çürür) R11
    // SESSİZCE yeşile dönmesin — "hiçbir şey bulamadım" ile "ihlal yok" aynı şey değil.
    //
    // İLK HÂLİ YANLIŞTI: repoda EN AZ BİR ihlal bulunmasını şart koşuyordu. Yani
    // dedektörün sağlığını, kodda bir HATANIN var olmasına bağlıyordu; T026 Adım 6'da
    // son ihlal silinince kontrol kendini vurdu. Sağlık, repo durumundan BAĞIMSIZ
    // ölçülmeli: bilinen-kötü sentetik örnek + kaynakların gerçekten yüklendiği.
    expect(SOURCES.length).toBeGreaterThan(20) // glob boşalırsa burada patlar

    const KOTU = [
      `const t = url.searchParams.get('tenant_id')`,
      `const t = url.searchParams.get("tenantId")`,
      `const t = body.tenant_id`,
      `const t = parsedBody.tenantId`,
    ]
    for (const ornek of KOTU) {
      expect(UNTRUSTED_TENANT_RE.test(ornek), `yakalanmalıydı: ${ornek}`).toBe(true)
      UNTRUSTED_TENANT_RE.lastIndex = 0
    }

    const IYI = [
      `const { tenantId } = tenantFromVerifiedUser(user, profile)`,
      `const { tenantId } = tenantFromRow(order)`,
      `.eq('tenant_id', tenantId)`,
    ]
    for (const ornek of IYI) {
      expect(UNTRUSTED_TENANT_RE.test(ornek), `yanlış-pozitif: ${ornek}`).toBe(false)
      UNTRUSTED_TENANT_RE.lastIndex = 0
    }
  })

  it('E12-B dedektörü çalışıyor (yapısal kilit sentetik kanıtı)', () => {
    // Aynı sebep: hedef glob boşalır ya da regex çürürse R11-B sessizce yeşile döner.
    // Sağlığı repo durumundan bağımsız ölç.
    const KOTU = [
      `export function resolveTenantId(req: Request) {`,
      `  const url = new URL(req.url)`,
      `  return url.searchParams.get('tenant_id')`,
      `  const claims = JSON.parse(atob(jwt.split('.')[1]))`,
      `  const h = request.headers.get('x-tenant')`,
    ]
    for (const ornek of KOTU) {
      const yakalandi = TENANT_MODULE_FORBIDDEN.some(({ re }) => re.test(ornek))
      expect(yakalandi, `yakalanmalıydı: ${ornek}`).toBe(true)
    }

    const IYI = [
      `export function tenantFromVerifiedUser(user: VerifiedUser, profile: Profile | null) {`,
      `  if (!UUID_RE.test(candidate)) return { tenantId: DEFAULT_TENANT_ID }`,
      `export type TenantSource = 'user_profile' | 'service_body' | 'resource_row' | 'default'`,
    ]
    for (const ornek of IYI) {
      const yakalandi = TENANT_MODULE_FORBIDDEN.some(({ re }) => re.test(ornek))
      expect(yakalandi, `yanlış-pozitif: ${ornek}`).toBe(false)
    }

    // Hedef küme gerçekten var mı — dosya yeniden adlandırılırsa kural ölür.
    expect(SOURCES.filter((s) => /_shared\/tenant[^/]*\.ts$/.test(s.path)).length).toBeGreaterThanOrEqual(1)
  })

  it('E12-D dedektörü çalışıyor (sınıf-(b) kapısı sentetik kanıtı)', () => {
    expect(SERVICE_BODY_CALL_RE.test(`const d = tenantFromServiceBody(parsedBody)`)).toBe(true)
    expect(SERVICE_BODY_CALL_RE.test(`// tenantFromServiceBody anlatılıyor`)).toBe(false)
    // TANIM ≠ ÇAĞRI — ilk yazımda dedektör tam olarak bunu ihlal saydı.
    const decl = `export function tenantFromServiceBody(parsedBody: unknown): TenantDecision {`
    expect(SERVICE_BODY_CALL_RE.test(decl)).toBe(true) // ham desen eşleşir…
    expect(SERVICE_BODY_DECL_RE.test(decl)).toBe(true) // …ama tanım filtresi ayıklar
    expect(SERVICE_BODY_DECL_RE.test(`const d = tenantFromServiceBody(parsedBody)`)).toBe(false)

    // Kapının gerçekten tanındığı biçimler:
    expect(SERVICE_ROLE_CHECK_RE.test(`if (timingSafeEquals(token, serviceRoleKey)) {`)).toBe(true)
    expect(SERVICE_ROLE_CHECK_RE.test(`if (token === serviceRoleKey) {`)).toBe(true)
    expect(SERVICE_ROLE_CHECK_RE.test(`if (ctx.kind === 'service_role') {`)).toBe(true)
    // Kapı DEĞİL: yalnız adı geçiyor.
    expect(SERVICE_ROLE_CHECK_RE.test(`// service_role ile çağrılır`)).toBe(false)
    expect(SERVICE_ROLE_CHECK_RE.test(`const k = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')`)).toBe(false)

    // Bugünkü tek meşru çağıran gerçekten kapılı mı — kural boşa dönmesin.
    const caller = SOURCES.find((s) => s.path.endsWith('_shared/caller.ts'))
    expect(caller, '_shared/caller.ts bulunamadı — E12-D kör kalır').toBeTruthy()
    expect(SERVICE_BODY_CALL_RE.test(caller!.code)).toBe(true)
    expect(SERVICE_ROLE_CHECK_RE.test(caller!.code)).toBe(true)
  })
})

/* ------------------------------------------------------------------ *
 * R1 — argümansız auth.getUser()
 * ------------------------------------------------------------------ */

describe('R1 · auth.getUser() argümansız çağrılamaz', () => {
  /**
   * supabase-js v2'de argümansız `getUser()` ÖNCE oturum deposuna (localStorage/
   * cookie) bakar. Edge runtime'da oturum deposu YOKTUR → "Auth session missing"
   * → geçerli admin token'ı gönderilse bile 401. 2026-08-14'te 16 fonksiyonda vardı.
   * DOĞRUSU: JWT'yi AÇIKÇA geçir.
   */
  it('hiçbir edge fonksiyonu argümansız getUser() çağırmıyor', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      const re = /\.auth\s*\.\s*getUser\s*\(\s*\)/
      if (re.test(s.code)) found.push(`${s.path}:${lineOf(s.code, re)}`)
    }
    assertRatchet(
      'R1',
      found,
      "NEDEN: argümansız getUser() edge runtime'da oturum deposu arar, bulamaz → geçerli " +
        'token ile bile "Auth session missing"/401 (fonksiyon herkese kapanır, sessizce). ' +
        "ÇÖZÜM: JWT'yi açıkça geçir → getUser(authHeader.replace(/^Bearer\\s+/i, '')).",
    )
  })
})

/* ------------------------------------------------------------------ *
 * R2 — ölü getCorsHeaders import'u
 * ------------------------------------------------------------------ */

describe('R2 · getCorsHeaders import edilip çağrılmadan bırakılamaz', () => {
  /**
   * 2026-08-14: bir codemod 9 fonksiyonda import'u BIRAKIP çağrıyı sildi.
   * Sonuç: yanıtta ACAO başlığı yok → tarayıcıdan çağrılan fonksiyon tamamen kırık,
   * üstelik "import var, demek ki CORS var" diye okunuyor. lint bunu yakalamadı.
   */
  it('getCorsHeaders import eden her dosya onu çağırıyor', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      const imported = /import\s*\{[^}]*\bgetCorsHeaders\b[^}]*\}/.test(s.code)
      const called = /\bgetCorsHeaders\s*\(/.test(s.code)
      if (imported && !called) found.push(s.path)
    }
    assertRatchet(
      'R2',
      found,
      'NEDEN: ölü import = Access-Control-Allow-Origin başlığı ÜRETİLMİYOR → tarayıcı isteği ' +
        'CORS ile bloklanır (fonksiyon "deploy edilmiş ve sağlıklı" görünür, çağrı asla ulaşmaz). ' +
        "ÇÖZÜM: yanıt başlıklarına `...getCorsHeaders(req)` ekle (ve OPTIONS preflight'ı döndür), " +
        "gerçekten gereksizse import'u sil.",
    )
  })
})

/* ------------------------------------------------------------------ *
 * R3 — elle yazılmış CORS
 * ------------------------------------------------------------------ */

describe('R3 · elle yazılmış CORS objesi yasak (SSOT: _shared/cors.ts)', () => {
  /**
   * CORS politikası (izinli origin listesi, preflight, allow-headers) TEK yerde
   * yaşamalı. Kopyalar sessizce ayrışır: biri `*` döner, biri ALLOWED_ORIGINS boşken
   * herkese açar, biri yeni bir header'ı bilmez.
   * DETEKTÖR: 'Access-Control-Allow-Headers' yazan ama getCorsHeaders() ÇAĞIRMAYAN dosya.
   * (_shared/cors.ts SSOT'un kendisidir — muaf.)
   */
  it('_shared/cors.ts dışında elle CORS başlığı kuran dosya yok', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      if (s.path === 'supabase/functions/_shared/cors.ts') continue
      const handRolled = /Access-Control-Allow-Headers/.test(s.code)
      const usesSsot = /\bgetCorsHeaders\s*\(/.test(s.code)
      if (handRolled && !usesSsot) found.push(s.path)
    }
    assertRatchet(
      'R3',
      found,
      "NEDEN: CORS kopyaları ayrışır — allowlist'i tek yerde güncellersin, kopya eski " +
        'davranışta kalır (ya herkese açık ya tamamen kırık). ' +
        'ÇÖZÜM: `import { getCorsHeaders } from "../_shared/cors.ts"` ve elle kurulan objeyi sil.',
    )
  })
})

/* ------------------------------------------------------------------ *
 * R4 — per-fonksiyon supabase.toml
 * ------------------------------------------------------------------ */

describe('R4 · per-fonksiyon supabase.toml oluşturulamaz', () => {
  /**
   * Supabase CLI `supabase/functions/<ad>/supabase.toml` dosyalarını OKUMAZ — no-op.
   * Ama insanı yanıltır: 2026-08-14'te 6 tane vardı; biri `verify_jwt = false` diyordu
   * (prod TRUE'ydu), bir diğerinde "storefront'tan auth'suz çağrılıyor" yorumu YANLIŞTI.
   * Denetim sırasında yanlış dosyaya bakmak = açığı "yok" sanmak.
   * TEK KAYNAK: supabase/config.toml
   */
  it('hiçbir fonksiyon dizininde supabase.toml yok', () => {
    const found = Object.keys(PER_FUNCTION_TOML).map(rel).sort()
    assertRatchet(
      'R4',
      found,
      'NEDEN: CLI bu dosyaları okumaz (no-op) ama denetçiyi yanıltır — prod ayarıyla çelişen, ' +
        '"resmî görünümlü" bir yalan kaynak. ' +
        'ÇÖZÜM: dosyayı SİL, ayarı supabase/config.toml içindeki [functions."<ad>"] bloğuna taşı.',
    )
  })
})

/* ------------------------------------------------------------------ *
 * R5 — verify_jwt=false ⇒ gövdede kimlik/imza kontrolü ŞART
 * ------------------------------------------------------------------ */

/**
 * Gövdede kimlik/imza kontrolü sinyalleri.
 * DİKKAT: `Bearer ${...}` tek başına YETMEZ — o çoğunlukla PostgREST'e GİDEN bir
 * başlıktır (iyzico-callback'te 12 kez geçer, hiçbiri kimlik kontrolü değil).
 * Yalnız GELEN header ile KARŞILAŞTIRMA (`=== \`Bearer ...\``) sayılır.
 */
const IDENTITY_SIGNALS: { name: string; re: RegExp }[] = [
  { name: 'auth.getUser(<jwt>)', re: /\.auth\s*\.\s*getUser\s*\(\s*[^)\s]/ },
  { name: 'hmacValid()', re: /\bhmacValid\b/ },
  { name: 'crypto.subtle', re: /crypto\s*\.\s*subtle/ },
  { name: 'x-webhook-secret', re: /x-webhook-secret/i },
  { name: 'service-key karşılaştırması', re: /[!=]==\s*`Bearer\s/ },
  // T026-VH Adım 3 (2026-08-15) — DEDEKTÖRÜN KÖRLEŞMESİ.
  // Kimlik kapısı `_shared/caller.ts::resolveCaller`'a taşınınca yukarıdaki sinyallerin
  // HİÇBİRİ uç dosyasında kalmıyor: kapı GÜÇLENDİ ama R5 onu göremez oldu ve 3 ucu
  // yanlış-pozitif olarak ihlal saydı. Kural doğruydu, dedektör eskiydi.
  // İKİ PARÇA ŞART: yalnız `resolveCaller(` aramak, sonucu ÇÖPE ATAN bir dosyayı da
  // "kimlik var" sayardı — yani kuralı zayıflatırdı. `ctx.kind`/`caller.kind` okuması,
  // çağıranın kararı gerçekten kullandığının kanıtıdır.
  {
    name: 'resolveCaller() kapısı (+ kind okuması)',
    re: /\bresolveCaller\s*\([\s\S]*?\b(?:ctx|caller)\s*\.\s*kind\b/,
  },
]

describe('R5 · verify_jwt=false olan her fonksiyon gövdesinde kimlik doğrulamalı', () => {
  /**
   * EN DEĞERLİ KURAL. `verify_jwt = false` geçidi KAPATIR: istek gövdeye auth'suz
   * ulaşır. Gövde de kontrol etmiyorsa uç ANONİME AÇIKTIR. `admin-order-inspect`
   * tam bu yüzden service_role ile sipariş döndürüyordu (2026-08-14, prod'da CANLI).
   * Bu kural o kombinasyonu imkânsız kılar.
   */
  it('gövdesinde hiçbir kimlik/imza sinyali olmayan açık uç yok', () => {
    const open = parseVerifyJwtFalse(Object.values(CONFIG_TOML)[0])
    const found: string[] = []

    for (const fn of open) {
      if (fn in R5_EXEMPT) continue
      const src = INDEX_SOURCES.find((s) => s.fn === fn)
      if (!src) {
        // config.toml'da tanımlı ama kodu yok → ayrı bir tutarsızlık; yine de raporla.
        found.push(fn)
        continue
      }
      if (!IDENTITY_SIGNALS.some((sig) => sig.re.test(src.code))) found.push(fn)
    }

    assertRatchet(
      'R5',
      found.sort(),
      'NEDEN: verify_jwt=false geçidi kapatır — istek platform kontrolü OLMADAN gövdeye ulaşır. ' +
        "Gövde de doğrulamıyorsa uç ANONİME AÇIKTIR (admin-order-inspect prod'da tam böyle sızdırdı). " +
        'ÇÖZÜM (biri yeterli): auth.getUser(jwt) + rol kontrolü · HMAC imza doğrulaması ' +
        '(crypto.subtle/hmacValid) · x-webhook-secret karşılaştırması · gelen Authorization === ' +
        '`Bearer ${SERVICE_KEY}`. Çağıran JWT gönderebiliyorsa daha iyisi: config.toml\'da ' +
        "verify_jwt = true yap. Gerçekten auth gönderemeyen bir çağıran varsa (pg_cron) " +
        "R5_EXEMPT'e ADLA ve gerekçesiyle ekle.",
    )
  })

  it('R5 emekli muafiyetleri gerçekten emekli (410, veri yok)', () => {
    for (const fn of R5_EMEKLI) {
      expect(R5_EXEMPT[fn], `${fn} R5_EMEKLI'de ama R5_EXEMPT'te yok`).toBeDefined()
      const src = INDEX_SOURCES.find((s) => s.fn === fn)
      expect(src, `${fn}/index.ts bulunamadı`).toBeDefined()
      expect(emekliUcMu(src?.code ?? ''), `${fn} artık emekli değil: R5 muafiyetinden çıkar`).toBe(true)
    }
  })

  it('emeklilik bekçisi veri okuyan ucu yakalar (bilerek bozulmuş örnek)', () => {
    const emekli = INDEX_SOURCES.find((s) => s.fn === 'shipping-status')?.code ?? ''
    expect(emekliUcMu(emekli)).toBe(true)
    const canli = `${emekli}\nconst sb = createClient(url, key)\nawait sb.from('orders').select('*')`
    expect(emekliUcMu(canli)).toBe(false)
    expect(emekliUcMu(emekli.replace('status: 410', 'status: 200'))).toBe(false)
  })

  it('R5 muafiyetleri gerçekten verify_jwt=false uçlar (bayat muafiyet koruması)', () => {
    const open = parseVerifyJwtFalse(Object.values(CONFIG_TOML)[0])
    const staleExempt = Object.keys(R5_EXEMPT).filter((fn) => !open.includes(fn))
    expect(
      staleExempt,
      "Bu ad(lar) artık verify_jwt=false DEĞİL — R5_EXEMPT'ten sil, muafiyet listesi " +
        'gerçeği yansıtmalı:\n  ' +
        staleExempt.join('\n  '),
    ).toEqual([])
  })
})

/* ------------------------------------------------------------------ *
 * R6 — atob() ile imzasız JWT çözümü
 * ------------------------------------------------------------------ */

describe('R6 · atob() ile JWT çözüp yetki/kapsam kararı verilemez', () => {
  /**
   * `atob(token.split('.')[1])` JWT payload'ını İMZAYI DOĞRULAMADAN okur — yani
   * saldırganın yazdığı JSON'a güvenmek demektir.
   * 2026-08-14: `refund-order-mock` bununla `sub` okuyup admin kararı veriyordu →
   * elle uydurulmuş bir JWT ile iade tetiklenebiliyordu.
   * DOĞRUSU: `supabase.auth.getUser(jwt)` — imzayı Supabase doğrular; rol/tenant
   * bilgisini dönen user'ın `app_metadata`'sından oku.
   */
  it('hiçbir edge kaynağında atob( yok', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      const re = /\batob\s*\(/
      if (re.test(s.code)) found.push(`${s.path}:${lineOf(s.code, re)}`)
    }
    assertRatchet(
      'R6',
      found,
      "NEDEN: atob() JWT'yi İMZASIZ çözer — payload saldırgan tarafından serbestçe uydurulabilir; " +
        'ondan okunan sub/role/tenant_id ile verilen HER yetki kararı sahtelenebilir ' +
        '(tenant_id için = tenant sınırı aşımı / data bleeding). ' +
        'ÇÖZÜM: supabase.auth.getUser(jwt) ile imzayı doğrulat, kararı dönen user.app_metadata ' +
        'üzerinden ver.',
    )
  })
})

/* ------------------------------------------------------------------ *
 * R7 (E7) — config.toml kapsamı: her fonksiyonun bloğu OLMALI
 * ------------------------------------------------------------------ */

describe('R7 · her edge fonksiyonunun config.toml bloğu var', () => {
  /**
   * Blok yokken Supabase CLI değeri örtük `true` alır — güvenli TARAF, ama SESSİZ:
   * o ucun çağıran sınıfı (a/b/c/d) hiçbir yerde yazılı DEĞİLDİR (§3.7: "her blok tek
   * satırlık gerekçe yorumu taşır"). Yazılı olmayan karar savunulamaz: 2026-08-14'te
   * dört ucun `false` değeri tam da "gerekçesi konuşulmamış" olduğu için yıllarca durdu.
   * Blok zorunlu olduğunda `verify_jwt` + gerekçe tek dosyada, gözle sayılabilir olur.
   */
  it('config.toml, functions/ altındaki her fonksiyonu kapsıyor', () => {
    const declared = new Set(parseFunctionBlocks(Object.values(CONFIG_TOML)[0]))
    const found = INDEX_SOURCES.map((s) => s.fn)
      .filter((fn) => fn && !declared.has(fn))
      .sort()

    assertRatchet(
      'R7',
      found,
      'NEDEN: bloğu olmayan uçta verify_jwt örtük `true` olur — doğru taraf ama BİLİNÇSİZ: ' +
        'çağıran sınıfı (a/b/c/d) hiçbir yerde yazılı değildir, dolayısıyla bir sonraki ' +
        "düzenleyen gerekçesiz `false` ekleyebilir (2026-08-14'teki 4 canlı anonim açığın deseni). " +
        'ÇÖZÜM: supabase/config.toml\'a\n' +
        '  [functions."<ad>"]\n' +
        '  verify_jwt = true          # sınıf (a) — <kim çağırıyor, hangi kanıtı taşıyor>\n' +
        "bloğunu ekle. Değeri değiştirmeden ÖNCE prod'daki gerçek değeri doğrula (§3.7).",
    )
  })
})

/* ------------------------------------------------------------------ *
 * R8 (E9) — admin-* uçlarında rol kontrolü
 * ------------------------------------------------------------------ */

describe('R8 · admin-* uçları gövdede rol kontrolü yapmalı', () => {
  /**
   * §3.2: `verify_jwt = true` YETKİ DEĞİLDİR, yalnız "geçerli BİR JWT var" der.
   * 2026-08-14: `admin-orders-latest` ve `admin-update-shipping` tam bu boşluktaydı —
   * oturum açmış HERHANGİ bir müşteri tüm siparişleri sayfalayabiliyor, hatta kargo
   * bilgisini YAZABİLİYORDU. İkisi de düzeltildi; bu kural geri gelmesini imkânsız kılar.
   * DEDEKTÖR: dosyada hem `'admin'` hem `'super_admin'` STRING LİTERALİ geçmeli.
   *
   * ⚠️ DÜZELTİLDİ (M4 · 2026-08-17): bu bekçi 2026-08-17'ye kadar `'superadmin'` arıyordu —
   * DB'de OLMAYAN bir yazım (`user_profiles_role_check` yalnız `super_admin` kabul eder).
   * Yani bekçi ölü sözleşmeyi ÇİVİLİYORDU: kanonik yazıma geçen bir fonksiyon kırmızı
   * yanacak, ölü yazımda kalan yeşil kalacaktı. Kapı, kuralı korumak yerine hatayı
   * koruyordu. Aynı yazım cetvelin §3.2 kanonik ÖRNEĞİNDE de vardı — hata oradan yayıldı.
   */
  it("her admin-* fonksiyonu 'admin'/'super_admin' rolünü kontrol ediyor", () => {
    const adminFns = INDEX_SOURCES.filter((s) => s.fn.startsWith('admin-'))
    // Bayat-tarama koruması: admin ucu bulunamıyorsa kural vacuous-pass ederdi.
    expect(adminFns.length).toBeGreaterThanOrEqual(5)

    const found: string[] = []
    for (const s of adminFns) {
      const hasAdmin = /['"]admin['"]/.test(s.code)
      const hasSuper = /['"]super_admin['"]/.test(s.code)
      if (!hasAdmin || !hasSuper) found.push(s.path)
    }

    assertRatchet(
      'R8',
      found.sort(),
      'NEDEN: kimlik ≠ yetki. verify_jwt=true yalnız token GEÇERLİ der; rol kontrolü yoksa ' +
        'sıradan bir müşteri admin ucunu çağırabilir (yatay yetki açığı — 2026-08-14 canlı örneği: ' +
        'admin-orders-latest tüm siparişleri döndürüyordu). ' +
        "ÇÖZÜM (§3.2 kanonik deseni): getUser(jwt) ile kimliği doğrula → doğrulanmış user.id ile " +
        "supabaseAdmin üzerinden user_profiles.role oku → ['admin','super_admin'].includes(role) " +
        'değilse 403 dön. İstek gövdesinden gelen role/is_admin ASLA yetki kaynağı değildir.',
    )
  })
})

/* ------------------------------------------------------------------ *
 * INV-EDGE-ROLE-1 — rol literali DB sözlüğünün DIŞINA çıkamaz
 * ------------------------------------------------------------------ */

/**
 * NİÇİN VAR (M4 · T071 · 2026-08-17)
 *
 * 15 edge fonksiyonu yetki kapısında `'superadmin'` yazımını kullanıyordu. Bu değer DB'de
 * YOK: canlı `user_profiles_role_check` kısıtı yalnız
 * {super_admin, admin, moderator, warehouse, sales, viewer, user} kabul ediyor — yani
 * `'superadmin'` bir satıra yazılamaz bile. Sonuç: **en yetkili kullanıcı** (`super_admin`)
 * o uçlardan 403 alır; `admin` çalıştığı için arıza uzun süre görünmez.
 *
 * Bugün canlı zarar yoktu (henüz `super_admin` rolünde kullanıcı açılmamıştı) — ama bu,
 * arızanın yokluğu değil, **tetikleyicinin henüz gelmemiş olmasıydı**. İlk süper-admin
 * açıldığı gün 11+ uç sessizce reddedecekti.
 *
 * Ölü yazımı düzeltmek TEK BAŞINA yetmez, çünkü hata iki yerden yayılıyordu:
 *   1. cetvelin §3.2 kanonik ÖRNEĞİ `['admin','superadmin']` yazıyordu (kopyalayan hatayı alır),
 *   2. R8 bekçisi `'superadmin'` ARIYORDU — kanonik yazıma geçeni kırmızı yakacaktı.
 * Yani kaynak da bekçi de yanlışı öğretiyordu. Bu kural, sözlüğü tek doğruluk kaynağı yapar.
 *
 * SÖZLÜK NEREDEN: 2026-08-17'de canlı DB'den ÖLÇÜLDÜ (pg_constraint → user_profiles_role_check).
 * Kısıt değişirse bu liste elle güncellenir ve o an bu testin kırmızı yanması İSTENEN davranıştır.
 */
const DB_ROL_SOZLUGU = [
  'super_admin',
  'admin',
  'moderator',
  'warehouse',
  'sales',
  'viewer',
  'user',
] as const

/**
 * JWT `role` claim'i AYRI bir eksendir (`auth.jwt().role`): Supabase'in kendi değerleri.
 * `user_profiles.role` ile karıştırılmasın diye ayrı ve DAR tutulur.
 */
const JWT_ROLLERI = ['service_role', 'authenticated', 'anon'] as const

/** Rol karşılaştırmalarındaki string literalleri toplar. */
function rolLiteralleri(code: string): string[] {
  const bulunan: string[] = []
  const ekle = (s: string | undefined) => {
    if (s) bulunan.push(s)
  }

  // `role === 'x'` / `profile.userRole !== 'x'`.
  //
  // `typeof` ELENİR — ama saf lookbehind YETMEZ, sahada yakalandı: kod
  // `typeof record.role === 'string'` biçiminde ve `typeof` ile değişken arasına
  // `record.` giriyor, yani `(?<!typeof\s)` tutmuyordu. Bu yüzden `typeof` opsiyonel
  // GRUP olarak yakalanır ve eşleşirse atlanır (tip kontrolü rol karşılaştırması değildir).
  for (const m of code.matchAll(
    /(typeof\s+)?\b[\w.]*[Rr]ole\w*\s*(?:===|!==)\s*['"]([^'"]+)['"]/g,
  )) {
    if (m[1]) continue
    ekle(m[2])
  }
  // `'x' === role` (ters yazım) — burada da `typeof` elenir.
  for (const m of code.matchAll(
    /['"]([^'"]+)['"]\s*(?:===|!==)\s*(typeof\s+)?\b[\w.]*[Rr]ole\w*\b/g,
  )) {
    if (m[2]) continue
    ekle(m[1])
  }
  // `['a','b'].includes(role)` — satır içi dizi
  for (const m of code.matchAll(/\[([^\]]*)\]\s*\.\s*includes\s*\(\s*\w*[Rr]ole/g)) {
    for (const lit of m[1].matchAll(/['"]([^'"]+)['"]/g)) ekle(lit[1])
  }
  // `const ADMIN_ROLES = ['a','b']` — sabit dizi
  for (const m of code.matchAll(/\b\w*ROLES?\w*\b[^=\n]*=\s*\[([^\]]*)\]/gi)) {
    for (const lit of m[1].matchAll(/['"]([^'"]+)['"]/g)) ekle(lit[1])
  }
  return bulunan
}

describe('INV-EDGE-ROLE-1 · rol literali DB sözlüğünden gelir', () => {
  it('dedektör çalışıyor: rol karşılaştırması olan fonksiyonlar bulunabiliyor', () => {
    // Sıfır bulmak "temiz" değil, "dedektör kör" demektir — kuralın en olası sessiz ölüm biçimi.
    const rolKullananlar = INDEX_SOURCES.filter((s) => rolLiteralleri(s.code).length > 0)
    expect(
      rolKullananlar.length,
      'Hiçbir edge fonksiyonunda rol karşılaştırması bulunamadı. Yetki deseni değiştiyse ' +
        '`rolLiteralleri` güncellenmeli — boş liste kapının kapandığı anlamına GELMEZ.',
    ).toBeGreaterThanOrEqual(10)
  })

  it('hiçbir edge fonksiyonu sözlük DIŞI rol literali kullanmıyor', () => {
    const izinli = new Set<string>([...DB_ROL_SOZLUGU, ...JWT_ROLLERI])
    const ihlaller: string[] = []
    for (const s of INDEX_SOURCES) {
      for (const lit of new Set(rolLiteralleri(s.code))) {
        if (!izinli.has(lit)) ihlaller.push(`${s.path}: '${lit}'`)
      }
    }
    expect(
      ihlaller.sort(),
      [
        'Sözlükte olmayan bir rol literali yetki kararında kullanılıyor.',
        '',
        'DB kısıtı (`user_profiles_role_check`) bu değeri KABUL ETMEZ — yani o dal hiçbir',
        'zaman eşleşmez ve kapı sessizce yanlış cevap verir. 2026-08-17: 15 fonksiyon',
        "`'superadmin'` yazıyordu; kanonik değer `super_admin`. En yetkili kullanıcı 403 alıyordu.",
        '',
        `İzinli (DB): ${DB_ROL_SOZLUGU.join(', ')}`,
        `İzinli (JWT claim): ${JWT_ROLLERI.join(', ')}`,
        '',
        'Cetvel §3.2 · rapor docs/audits/vibe-coding-20-madde-v2-2026-08-16.md (M4)',
        ...ihlaller,
      ].join('\n'),
    ).toEqual([])
  })

  it('kendi kendini doğrular: dedektör gerçek biçimleri yakalıyor, tip kontrolünü yakalamıyor', () => {
    expect(rolLiteralleri("if (role === 'superadmin') {}")).toEqual(['superadmin'])
    expect(rolLiteralleri("if (userRole !== 'moderator') {}")).toEqual(['moderator'])
    expect(rolLiteralleri("['admin', 'superadmin'].includes(userRole)")).toEqual([
      'admin',
      'superadmin',
    ])
    expect(rolLiteralleri("const ADMIN_ROLES: readonly string[] = ['admin', 'superadmin']")).toEqual(
      ['admin', 'superadmin'],
    )
    // Yanlış-pozitif kontrolü: tip kontrolü rol karşılaştırması DEĞİLDİR.
    // İKİ biçim de sınanır — sahada kapıyı yanıltan, arada nokta olan ikinci biçimdi.
    expect(rolLiteralleri("if (typeof role === 'string') {}")).toEqual([])
    expect(rolLiteralleri("role: typeof record.role === 'string' ? record.role : null,")).toEqual(
      [],
    )
  })
})

/* ------------------------------------------------------------------ *
 * R9 (E10) — webhook uçları fail-CLOSED
 * ------------------------------------------------------------------ */

describe('R9 · *webhook* uçları HMAC + ZORUNLU timestamp guard taşımalı', () => {
  /**
   * Sınıf (c) uçlarında `verify_jwt = false` MEŞRUDUR (harici sistem JWT üretemez) —
   * bu yüzden TEK kimlik kanıtı gövdededir (§3.5): (1) ham gövde üzerinden HMAC-SHA256,
   * (2) ZORUNLU timestamp başlığı + dar pencere replay guard.
   * "Başlık varsa kontrol et" YETMEZ: göndermeyen çağıran için guard hiç çalışmaz = fail-OPEN.
   * `shipping-webhook` tam böyleydi, T025-VH'de (2026-08-15) zorunlu hâle getirildi.
   * DEDEKTÖR bu ikisini AYIRT ETMEK zorunda; ayırt ettiği aşağıda ayrıca test edilir.
   */
  it('her webhook ucu imza doğruluyor ve timestamp başlığını ZORUNLU tutuyor', () => {
    const webhooks = INDEX_SOURCES.filter((s) => s.fn.includes('webhook'))
    // Bayat-tarama koruması.
    expect(webhooks.length).toBeGreaterThanOrEqual(2)

    const found: string[] = []
    for (const s of webhooks) {
      const missing = webhookGaps(s.code)
      if (missing.length > 0) found.push(`${s.path} [${missing.join('+')}]`)
    }

    assertRatchet(
      'R9',
      found.sort(),
      "NEDEN: verify_jwt=false olan webhook ucunda platform kapısı YOKTUR; imza tek kimlik " +
        'kanıtıdır ve timestamp guard tekrar-oynatmayı (replay) engeller. Guard "başlık varsa" ' +
        'çalışıyorsa göndermeyen çağıran için hiç çalışmaz — kapı fail-OPEN olur (cetvel §3.5: ' +
        'yeni bir güvenlik kapısına ASLA geçiş modu konmaz). ' +
        'ÇÖZÜM (returns-webhook deseni): ham gövdeyi req.text() ile al → crypto.subtle ile ' +
        "HMAC-SHA256 doğrula (x-signature) → `const ts = req.headers.get('x-timestamp') || " +
        "req.headers.get('x-event-time') || ''` → `if (!ts) return json(..., 401)` → " +
        'Math.abs(Date.now() - t) > 5dk ise 401.',
    )
  })

  it("dedektör fail-OPEN guard ile fail-CLOSED guard'ı AYIRT EDİYOR", () => {
    const hmac = [
      `const key = await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])`,
      `const sig = req.headers.get('x-signature') || ''`,
    ].join('\n')
    const window = `if (!t || Math.abs(Date.now() - t) > SKEW_MS) return json({}, { status: 401 })`

    // ESKİ (T025 öncesi) fail-OPEN biçim: başlık yoksa guard hiç çalışmaz.
    const failOpen = [
      hmac,
      `const tsHeader = req.headers.get('x-timestamp') || req.headers.get('x-event-time') || ''`,
      `if (tsHeader) {`,
      window,
      `}`,
    ].join('\n')
    expect(webhookGaps(failOpen)).toContain('zorunlu-timestamp')

    // YENİ fail-CLOSED biçim.
    const failClosed = [
      hmac,
      `const tsHeader = req.headers.get('x-timestamp') || req.headers.get('x-event-time') || ''`,
      `if (!tsHeader) { return json({ error: 'Missing timestamp header' }, { status: 401 }) }`,
      window,
    ].join('\n')
    expect(webhookGaps(failClosed)).toEqual([])

    // ALT-138 biçimi: paylaşılan yardımcı + parantezli, kırpılmış atama da fail-CLOSED sayılır.
    const alt138 = [
      `const sig = req.headers.get('x-signature') || ''`,
      `const tsHeader = (req.headers.get('x-timestamp') || req.headers.get('x-event-time') || '').trim()`,
      `ok = await webhookImzaGecerli(secret, tsHeader, eventId, raw, sig)`,
      `if (!tsHeader) { return json({ error: 'Missing timestamp header' }, { status: 401 }) }`,
      window,
    ].join('\n')
    expect(webhookGaps(alt138)).toEqual([])
    expect(webhookGaps(alt138.replace('if (!tsHeader)', 'if (tsHeader)'))).toContain('zorunlu-timestamp')

    // İmzasız uç da yakalanmalı.
    expect(webhookGaps(failClosed.replace(/crypto\.subtle/g, 'noop'))).toContain('HMAC-imza')
  })
})

/* ------------------------------------------------------------------ *
 * R10 (E11) — çağıran sınıfı beyanı
 * ------------------------------------------------------------------ */

describe('R10 · her fonksiyon dosya başında çağıran sınıfını beyan etmeli', () => {
  /**
   * Cetvel §2: bir ucun güvenlik duruşu KİMİN ÇAĞIRDIĞINDAN türetilir; sınıf
   * belirlenmeden §3.1–§3.6'nın hangisinin uygulanacağı bilinemez. "26 fonksiyon,
   * 26 farklı güvenlik duruşu" sonucunun kök sebebi budur.
   * KANONİK BİÇİM (hem burada hem cetvel §2'de yazılı):
   *     // Çağıran sınıfı: (a) oturumlu admin tarayıcısı — getUser(jwt) + rol kapısı
   * KONUM: dosyanın ilk 15 satırı İÇİNDE **ve** serve/Deno.serve çağrısından ÖNCE.
   * (Beyan bir YORUM olduğu için bu kural ham kaynağı tarar, stripComments'i değil.)
   */
  it('her index.ts başında geçerli bir "Çağıran sınıfı: (a|b|c|d)" beyanı var', () => {
    const found: string[] = []
    for (const s of INDEX_SOURCES) {
      const declLine = firstLineMatching(s.raw, CALLER_CLASS_RE)
      const serveLine = firstLineMatching(s.code, SERVE_RE)
      const ok =
        declLine > 0 &&
        declLine <= CALLER_CLASS_HEADER_LINES &&
        (serveLine === 0 || declLine < serveLine)
      if (!ok) found.push(s.path)
    }

    assertRatchet(
      'R10',
      found.sort(),
      'NEDEN: çağıran sınıfı yazılı değilse ucun hangi kanıtı istemesi gerektiği (JWT mi, HMAC mi, ' +
        "hiçbiri mi) kimse tarafından bilinemez — cetvelin §3'ü uygulanamaz ve her fonksiyon kendi " +
        'güvenlik modelini icat eder. ' +
        'ÇÖZÜM: dosyanın en başına, serve() çağrısından ÖNCE (ilk ' +
        `${CALLER_CLASS_HEADER_LINES} satır içinde) tek satır ekle:\n` +
        '  // Çağıran sınıfı: (a) oturumlu kullanıcı tarayıcısı — getUser(jwt) + rol/sahiplik kapısı\n' +
        '  // Çağıran sınıfı: (b) sunucu→sunucu — Authorization === `Bearer ${SERVICE_KEY}`\n' +
        '  // Çağıran sınıfı: (c) harici sistem — HMAC + zorunlu timestamp (verify_jwt=false meşru)\n' +
        '  // Çağıran sınıfı: (d) pg_cron — auth header yok; idempotent, dışa veri sızdırmaz\n' +
        'Sınıfı yazmadan geçmek YASAK: sınıf, §3.1–§3.6 kurallarının giriş kapısıdır (§2).',
    )
  })
})

/* ------------------------------------------------------------------ *
 * R11 (E12) — tenant_id önce DOĞRULANMIŞ kimlikten
 * ------------------------------------------------------------------ */

describe('R11-C · tenant_id istekten önce doğrulanmış kimlikten okunmalı (sıralama)', () => {
  /**
   * §3.9 (AÇIK BORÇ). `_shared/tenant_config.ts::resolveTenantId` önce `?tenant_id=`
   * query parametresini okuyor (satır 20) — yani istekten gelen değer JWT'yi EZİYOR.
   * Tek tenant (DEFAULT_TENANT_ID) canlıyken etkisi sınırlı; Faz 2 açılır açılmaz bu
   * doğrudan DATA BLEEDING'dir: fonksiyonlar tenant_id'yi PostgREST filtresine koyduğu
   * için "başka tenant'ın satırını oku/yaz"a kadar gider (CLAUDE.md §12 ihlali).
   * NOT: sırayı çevirmek YETMEZ — JWT dalı da `atob` ile imzasız (R6). İkisi birlikte
   * düzeltilir: resolveTenantId async olup getUser(jwt).app_metadata'dan okumalı.
   */
  it('doğrulanmamış tenant kaynağı (query/gövde) getUser() sonrasına bırakılmış', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      const untrustedLine = lineOf(s.code, UNTRUSTED_TENANT_RE)
      if (!untrustedLine) continue
      const verifiedLine = lineOf(s.code, VERIFIED_IDENTITY_RE)
      if (verifiedLine === 0 || untrustedLine < verifiedLine) {
        found.push(`${s.path}:${untrustedLine}`)
      }
    }

    assertRatchet(
      'R11',
      found.sort(),
      "NEDEN: tenant sınırı istekten gelen bir değerle çizilirse sınır YOKTUR — `?tenant_id=<başkası>` " +
        "eklemek yeter. Bugün tek tenant canlı olduğu için görünmüyor; multi-tenant açılır açılmaz " +
        "başka tenant'ın satırlarını okumak/yazmak demektir (CLAUDE.md §12: data bleeding = felaket). " +
        'ÇÖZÜM (§3.9): resolveTenantId async olsun ve tenant_id\'yi ÖNCE ' +
        'auth.getUser(jwt) ile doğrulanmış user.app_metadata.tenant_id\'den okusun; query/gövde ' +
        'değeri YALNIZ sınıf (c)/(d) uçlarında ve o ucun HMAC kontrolünden SONRA kabul edilsin. ' +
        'Yarım düzeltme (sadece sırayı çevirmek) saldırıyı query-param\'dan sahte JWT\'ye taşır — ' +
        'R6 (atob) ile BİRLİKTE düzeltilmelidir.',
    )
  })
})


/* ------------------------------------------------------------------ *
 * R11-B (E12-B) — YAPISAL KİLİT: tenant modülü isteği göremez
 * ------------------------------------------------------------------ */

describe('R11-B · _shared/tenant*.ts istek nesnesine dokunamaz', () => {
  /**
   * NİÇİN AYRI BİR KURAL. R11-C sıralamaya bakar: "doğrulanmamış okuma `getUser`'dan
   * sonra mı?" Bu, DOLAYLI ihlali göremez — modül okur, çağıran sadece çağırır; iki
   * dosyanın hiçbirinde ihlal deseni yan yana görünmez. **T026'daki gerçek açık tam
   * olarak buydu** ve o gün R11 yeşildi.
   *
   * Bu kural sıralamaya değil YETENEĞE bakar: tenant kararı veren dosya istek nesnesini
   * adlandıramaz. Yeteneği olmayan modül, yanlış sırayla bile yazılsa güvenlidir.
   */
  it('tenant çözümleyen modüller Request/req/headers/searchParams/atob içermez', () => {
    const hedefler = SOURCES.filter((s) => /_shared\/tenant[^/]*\.ts$/.test(s.path))

    // Hedef küme boşalırsa (dosya yeniden adlandırılır) kural sessizce yeşile döner.
    expect(
      hedefler.length,
      '_shared/tenant*.ts bulunamadı — dosya adı değiştiyse bu kuralın globu da güncellenmeli, ' +
        'yoksa E12-B sessizce ölür.',
    ).toBeGreaterThanOrEqual(1)

    const found: string[] = []
    for (const h of hedefler) {
      for (const { ad, re } of TENANT_MODULE_FORBIDDEN) {
        // HAM dosya: yorumdaki `req.tenant_id` de davettir, ayıklanmaz.
        const satir = lineOf(h.raw, re)
        if (satir) found.push(`${h.path}:${satir} (${ad})`)
      }
    }

    assertRatchet(
      'R11B',
      found.sort(),
      "NEDEN: T026'nın kök sebebi sıralama değil, tenant modülünün isteği GÖREBİLMESİYDİ — " +
        "`?tenant_id=` okuyabildiği için JWT'yi eziyordu. Sıralamayı düzeltmek o yeteneği " +
        'yerinde bırakır ve bir sonraki düzenleme satırı geri koyabilir (sıralama testi yeşil kalır). ' +
        'ÇÖZÜM: tenant kararı SAF olsun — girdisi doğrulanmış kimlik ya da DB satırı olsun, ' +
        'istek nesnesi HİÇ geçmesin. İsteği okuman gerekiyorsa bu iş `_shared/caller.ts` gibi ' +
        'kimlik doğrulayan bir katmana aittir, tenant modülüne değil.',
    )
  })
})

/* ------------------------------------------------------------------ *
 * R11-D (E12-D) — sınıf (b) kapısı: gövde ancak service_role sonrası
 * ------------------------------------------------------------------ */

describe('R11-D · gövdeden tenant okuyan dosya service_role doğrulaması taşımalı', () => {
  /**
   * `tenantFromServiceBody` istek GÖVDESİNDEN tenant kabul eder — bu, yalnızca çağıran
   * service_role anahtarını kanıtladıysa meşrudur: o anahtarı bilen zaten her tenant'a
   * yazabilir, dolayısıyla gövdeye güvenmek YENİ yetki vermez. Anahtar doğrulanmadan
   * aynı çağrı yapılırsa gövde doğrulanmamış girdidir ve E12 ihlali geri gelmiştir.
   *
   * Dosya düzeyi kasıtlı: fonksiyon-içi akış takibi statik olarak kırılgan; "aynı
   * dosyada service_role karşılaştırması VAR mı" hem sağlam hem de yeterince dar
   * (bugün tek çağıran `_shared/caller.ts` ve kapısı orada).
   */
  it('tenantFromServiceBody çağıran her dosyada service_role karşılaştırması var', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      if (s.path.includes('__tests__')) continue // testler kasten kapısız çağırır
      // Yalnız ÇAĞRI satırları: fonksiyonun tanımlandığı satır kapı aramaz.
      const cagriSatiri = s.code
        .split('\n')
        .findIndex((l) => SERVICE_BODY_CALL_RE.test(l) && !SERVICE_BODY_DECL_RE.test(l))
      if (cagriSatiri === -1) continue
      if (!SERVICE_ROLE_CHECK_RE.test(s.code)) found.push(`${s.path}:${cagriSatiri + 1}`)
    }

    assertRatchet(
      'R11D',
      found.sort(),
      'NEDEN: gövdeden gelen `tenant_id` yalnızca çağıran service_role anahtarını KANITLADIKTAN ' +
        "sonra kabul edilebilir. Kanıt olmadan bu, saldırganın seçtiği tenant'a yazmak demektir " +
        '(CLAUDE.md §12: data bleeding = felaket). ÇÖZÜM: çağrıdan ÖNCE aynı kapsamda ' +
        '`timingSafeEquals(token, serviceRoleKey)` kapısı koy (bkz. `_shared/caller.ts`), ya da ' +
        'gövdeyi hiç okuma — `tenantFromRow` ile kaynak satırından türet.',
    )
  })
})

/* ================================================================== *
 * R13 (E16) — service_role REST adresinde tenant filtresi ZORUNLU
 * ================================================================== */

/**
 * NİÇİN VAR (karne 2026-11 kök 2, Y1 · Y2)
 *
 * Edge uçları service_role anahtarıyla PostgREST'e gider; o anahtar RLS'i tümüyle atlar.
 * Yani tenant sınırını çizen TEK şey adresin kendisidir. Karne, kapının her uçta elle ve
 * tutarsız yazıldığını ölçtü: kardeş uçlar `&tenant_id=eq.` taşırken `order-validate`
 * istemcinin verdiği `cart_id` ile başka kullanıcının sepetini, `iyzico-refund` tenant'sız
 * sipariş satırını okuyordu. Tek tenant canlıyken bunun bedeli küçük; Faz 2'de her satır
 * kiracılar arası sızıntıdır (CLAUDE.md kural 12).
 *
 * DEDEKTÖR: `/rest/v1/<tablo>?` ile başlayan URL ifadesi (şablon + `+` ile eklenen
 * parçalar) tenant kapsamlı bir tabloya gidiyorsa, ifadenin içinde `tenant_id=eq.`
 * LİTERALİ bulunmalı. Koşullu filtre değişkeni (`${orderTenantFilter}`) SAYILMAZ: boş
 * dize olabildiği sürece filtre zorunlu değildir — tam olarak ölçülen açık budur.
 *
 * KAPSAM DIŞI (bilinçli): SDK zinciri (`.from('x')`) — istemcinin service_role mu kullanıcı
 * JWT'si mi taşıdığı statik olarak ayırt edilemiyor; INSERT adresleri (`?` yok, filtre
 * anlamsız). Tablo listesi karnenin saydıkları + aynı ticari zincirin halkalarıdır;
 * `user_profiles` bilerek yok (yalnız doğrulanmış `user.id` ile kendi satırını okur).
 */
const TENANT_KAPSAMLI_TABLOLAR = [
  'venthub_orders',
  'venthub_order_items',
  'venthub_returns',
  'coupons',
  'cart_items',
  'shopping_carts',
  'price_lists',
  'product_prices',
] as const

const REST_TABLO_RE = /\/rest\/v1\/([a-z_]+)\?/g

/**
 * `idx` bir şablon dizesinin İÇİNDE. İfadenin tamamını döndürür: şablonun kapanışına
 * kadar (`${...}` iç içeliği sayılarak), ardından `+` ile eklenen her dize parçası.
 */
function urlIfadesi(code: string, idx: number): string {
  const dizeSonu = (bas: number, tirnak: string): number => {
    let derinlik = 0
    for (let i = bas; i < code.length; i++) {
      const c = code[i]
      if (c === '\\') {
        i++
        continue
      }
      if (tirnak === '`' && c === '$' && code[i + 1] === '{') {
        derinlik++
        i++
        continue
      }
      if (derinlik > 0 && c === '}') {
        derinlik--
        continue
      }
      if (derinlik === 0 && c === tirnak) return i
    }
    return code.length - 1
  }
  // Başlangıç dizesinin tırnağını geriye doğru bul.
  let bas = idx
  while (bas > 0 && !['`', "'", '"'].includes(code[bas])) bas--
  let son = dizeSonu(idx, code[bas] ?? '`')
  let ifade = code.slice(bas, son + 1)
  // `+` ile devam eden parçalar.
  for (;;) {
    const m = /^\s*\+\s*([`'"])/.exec(code.slice(son + 1))
    if (!m) break
    const parcaBas = son + 1 + m[0].length - 1
    son = dizeSonu(parcaBas + 1, m[1])
    ifade += code.slice(parcaBas, son + 1)
  }
  return ifade
}

function tenantFiltresizAdresler(code: string): string[] {
  const out = new Set<string>()
  for (const m of code.matchAll(REST_TABLO_RE)) {
    const tablo = m[1]
    if (!(TENANT_KAPSAMLI_TABLOLAR as readonly string[]).includes(tablo)) continue
    const ifade = urlIfadesi(code, m.index ?? 0)
    if (!/tenant_id=eq\./.test(ifade)) out.add(tablo)
  }
  return [...out]
}

describe('R13 · service_role REST adresinde tenant_id=eq. zorunlu (E16)', () => {
  it('dedektör çalışıyor: filtreli/filtresiz/koşullu/birleştirilmiş adresi ayırt ediyor', () => {
    const filtresiz = 'fetch(`${u}/rest/v1/venthub_orders?id=eq.${encodeURIComponent(id)}`, { headers })'
    const filtreli =
      'fetch(`${u}/rest/v1/venthub_orders?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(t)}`)'
    const kosullu = 'fetch(`${u}/rest/v1/venthub_orders?id=eq.${x}${orderTenantFilter}`)'
    const birlesik =
      "fetch(`${u}/rest/v1/cart_items?cart_id=eq.${c}` +\n  `&tenant_id=eq.${t}`, { headers })"
    const birlesikFiltresiz = "fetch(`${u}/rest/v1/cart_items?cart_id=eq.${c}` +\n  '&select=a')"
    const kapsamDisi = 'fetch(`${u}/rest/v1/user_profiles?id=eq.${user.id}&select=role`)'
    expect(tenantFiltresizAdresler(filtresiz)).toEqual(['venthub_orders'])
    expect(tenantFiltresizAdresler(filtreli)).toEqual([])
    expect(tenantFiltresizAdresler(kosullu)).toEqual(['venthub_orders'])
    expect(tenantFiltresizAdresler(birlesik)).toEqual([])
    expect(tenantFiltresizAdresler(birlesikFiltresiz)).toEqual(['cart_items'])
    expect(tenantFiltresizAdresler(kapsamDisi)).toEqual([])
  })

  it('KAPSAM KANARYASI — en az bir filtreli adres gerçekten bulunuyor', () => {
    let filtreli = 0
    for (const s of SOURCES) {
      for (const m of s.code.matchAll(REST_TABLO_RE)) {
        if (!(TENANT_KAPSAMLI_TABLOLAR as readonly string[]).includes(m[1])) continue
        if (/tenant_id=eq\./.test(urlIfadesi(s.code, m.index ?? 0))) filtreli++
      }
    }
    expect(filtreli, 'Hiç filtreli adres görülmedi — dedektör ölçmüyor.').toBeGreaterThan(5)
  })

  it('tenant kapsamlı tabloya giden her REST adresi tenant_id=eq. taşıyor', () => {
    const found: string[] = []
    for (const s of SOURCES) {
      for (const tablo of tenantFiltresizAdresler(s.code)) found.push(`${s.path} · ${tablo}`)
    }
    assertRatchet(
      'R13',
      found.sort(),
      'NEDEN: service_role RLS\'i atlar; tenant sınırını çizen tek şey adrestir. Filtresiz adres ' +
        "Faz 2'de kiracılar arası okuma/yazmadır (kural 12). ÇÖZÜM: tenant'ı `resolveCaller` " +
        '(sınıf a/b) ya da `tenantFromRow` (sınıf c) ile DOĞRULANMIŞ kaynaktan al ve adrese ' +
        '`&tenant_id=eq.${encodeURIComponent(tenantId)}` ekle. Koşullu (boş olabilen) filtre yetmez.',
    )
  })
})

/* ================================================================== *
 * R14 (E17) — sır karşılaştırması sabit zamanlı olmalı
 * ================================================================== */

/**
 * NİÇİN VAR (karne 2026-11 K4)
 *
 * `===` ilk farklı baytta döner; süre farkı, beklenen değerin önekini ölçülebilir kılar.
 * `_shared/caller.ts` service_role anahtarını sabit zamanlı karşılaştırıyordu, ama dört
 * uç (`shipping-webhook`, `returns-webhook`, `release-expired-reservations`,
 * `order-housekeeping`) aynı anahtarı ya da HMAC imzasını `===` ile karşılaştırıyordu.
 * Disiplin tek yerde yazılıydı, uçlara yayılmamıştı.
 *
 * DEDEKTÖR: `===`/`!==` işlecinin iki yanındaki ifadeden biri sır adı taşıyorsa (secret,
 * token, signature, key, hmac, computed, expected, given, `Bearer ${..}`) ve öbür yan bir
 * literal (null/undefined/sayı/düz dize) DEĞİLSE ihlaldir. `typeof x === ...`, `.length`
 * karşılaştırmaları sır karşılaştırması değildir, elenir.
 */
const SIR_ADI_RE =
  /(secret|token|signature|\bsig\b|\bsign\b|computed|expected|api_?key|service_?(?:role)?_?key|supabase_?key|hmac|\bbearer\b|\bgiven\b)/i
const KARSILASTIRMA_RE = new RegExp(
  // İşleç: katı (`===`, `!==`) VE gevşek (`==`, `!=`) eşitlik — ikisi de ilk farklı baytta döner.
  // OPS-213 (#2209 LOW): yalnız katı biçim aranıyordu; `if (sig != expected)` görünmüyordu.
  // Sol işlenen `!` içerdiğinden `a!==b` aynı eşleşmeyi `a!` `==` `b` diye bölebilir; sonuç (isabet) aynıdır.
  String.raw`(\x60[^\x60]*\x60|'[^']*'|"[^"]*"|[\w$.?!\[\]]+)\s*(===|!==|==|!=)\s*(\x60[^\x60]*\x60|'[^']*'|"[^"]*"|[\w$.?!\[\]]+)`,
  'g',
)
const DUZ_LITERAL_RE = /^(null|undefined|true|false|\d[\d.]*|'[^']*'|"[^"]*"|\x60[^$\x60]*\x60)$/

function sabitZamansizKarsilastirmalar(code: string): string[] {
  const out: string[] = []
  code.split('\n').forEach((hamSatir, i) => {
    // Çağrı ifadesi tek işlenene indirgenir; içindeki ad korunur (inceleme bulgusu 3, OPS-213):
    // `req.headers.get('x-signature') !== expected` → `cagri_x_signature_ !== expected`. Eskiden
    // işlenen sınıfında `(`/`)` olmadığı için çağrılı sol yan hiç eşleşmiyordu.
    let satir = hamSatir
    for (let onceki = ''; onceki !== satir; ) {
      onceki = satir
      satir = satir.replace(/[\w$.]+\(([^()]*)\)/g, (_c, ic: string) => `cagri_${ic.replace(/[^\w]/g, '_')}`)
    }
    for (const m of satir.matchAll(KARSILASTIRMA_RE)) {
      const sol = m[1]
      const sag = m[3]
      if (DUZ_LITERAL_RE.test(sol) || DUZ_LITERAL_RE.test(sag)) continue
      if (/\.length$|\.status$/.test(sol) || /\.length$/.test(sag)) continue
      if (/typeof\s+$/.test(satir.slice(0, m.index ?? 0))) continue
      if (SIR_ADI_RE.test(sol) || SIR_ADI_RE.test(sag)) out.push(`${i + 1}: ${m[0].trim()}`)
    }
  })
  return out
}

describe('R14 · sır karşılaştırmasında === yasak, sabit zamanlı karşılaştırma (E17)', () => {
  it('dedektör çalışıyor: sır karşılaştırmasını yakalıyor, literal/tip kontrolünü yakalamıyor', () => {
    expect(sabitZamansizKarsilastirmalar('return given === computed')).toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('if (expected && token === expected) ok = true')).toHaveLength(1)
    expect(
      sabitZamansizKarsilastirmalar('if (authHeader !== `Bearer ${serviceRoleKey}`) {'),
    ).toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('if (token === null) return ANON')).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar("if (kind === 'service_role') x()")).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('if (typeof token === x) y()')).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('if (token.length === n) y()')).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('return timingSafeEquals(given, computed)')).toHaveLength(0)
  })

  it('dedektör gevşek eşitliği de görür: `!=`, `==`, boşluksuz `!==` (sabotaj kolları, OPS-213)', () => {
    expect(sabitZamansizKarsilastirmalar('if (sig != expected) return 401'), '!=').toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('return given == computed'), '==').toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('if (token!==expected) deny()'), 'boşluksuz !==').toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('if (authHeader != `Bearer ${serviceRoleKey}`) {'), '!= Bearer').toHaveLength(1)
    // Literal ve tip kontrolü gevşek biçimde de serbest.
    expect(sabitZamansizKarsilastirmalar('if (token != null) use(token)')).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar("if (kind == 'service_role') x()")).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('if (token!=null) y()')).toHaveLength(0)
    // `<=`, `>=`, `=>` eşitlik değildir.
    expect(sabitZamansizKarsilastirmalar('if (token.exp <= now) refresh()')).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('const f = (token) => token')).toHaveLength(0)
    // Çağrı ifadeli işlenen (inceleme bulgusu 3).
    expect(sabitZamansizKarsilastirmalar("if (req.headers.get('x-signature') !== expected) deny()"), 'çağrı sol').toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar('if (hmac(body) != sig) deny()'), 'hmac çağrısı').toHaveLength(1)
    expect(sabitZamansizKarsilastirmalar("if (req.headers.get('x-signature') === null) deny()")).toHaveLength(0)
    expect(sabitZamansizKarsilastirmalar('if (timingSafeEquals(given, computed) === false) deny()')).toHaveLength(0)
  })

  it('hiçbir edge kaynağı sırrı === ile karşılaştırmıyor', () => {
    const found: string[] = []
    const ayrinti: string[] = []
    for (const s of SOURCES) {
      const isabet = sabitZamansizKarsilastirmalar(s.code)
      if (isabet.length > 0) {
        found.push(s.path)
        ayrinti.push(`${s.path}\n    ${isabet.join('\n    ')}`)
      }
    }
    if (found.some((f) => !(KNOWN_VIOLATIONS.R14 as readonly string[]).includes(f))) {
      console.error('R14 isabetleri:\n  ' + ayrinti.join('\n  '))
    }
    assertRatchet(
      'R14',
      found.sort(),
      'NEDEN: `===` ilk farklı baytta döner; yanıt süresi beklenen sırrın önekini sızdırır ' +
        '(karne 2026-11 K4). ÇÖZÜM: `import { timingSafeEquals } from "../_shared/sabit_zaman.ts"` ' +
        've `timingSafeEquals(gelen, beklenen)` kullan. Webhook imzası için HMAC çıktısını da ' +
        'aynı yardımcıyla karşılaştır.',
    )
  })
})

/* ================================================================== *
 * R8-EK — admin-* öneki taşımayan ayrıcalıklı uçlar (karne 2026-11 §10, Y6 · Y7)
 * ================================================================== */

/**
 * R8 yalnız `admin-` önekli uçları tarıyordu; karne dört ayrıcalıklı ucun dışarıda kaldığını
 * ölçtü. Bu kapsam ADLA genişler (önek kuralı bozulmasın diye ayrı liste): her biri rol
 * kapısı taşımalı. `healthz`'in kapısı ayrıntı görünürlüğü içindir (Y7): ayrıcalıksız
 * çağırana yalnız hüküm döner.
 */
const R8_EK_KAPSAM = [
  'healthz',
  'iyzico-refund',
  'order-housekeeping',
  'release-expired-reservations',
] as const

describe('R8-EK · önek dışı ayrıcalıklı uçlar da rol kontrolü yapmalı', () => {
  it('listedeki her uç var ve admin/super_admin rol kapısı taşıyor', () => {
    const eksik: string[] = []
    for (const ad of R8_EK_KAPSAM) {
      const s = INDEX_SOURCES.find((x) => x.fn === ad)
      expect(s, `${ad} bulunamadı — liste bayat`).toBeDefined()
      if (!s) continue
      const rolKapisi =
        (/['"]admin['"]/.test(s.code) && /['"]super_admin['"]/.test(s.code)) ||
        /\b(?:ayricalikliMi|yoneticiKullaniciMi)\s*\(/.test(s.code)
      if (!rolKapisi) eksik.push(ad)
    }
    expect(eksik, 'Rol kapısı olmayan ayrıcalıklı uç(lar)').toEqual([])
  })
})

/* ================================================================== *
 * R12 — CETVELİN KENDİSİ: E-kimlik ailesi tutarlılığı (INV-EDGE-E-ID)
 * ================================================================== *
 *
 * NİÇİN VAR (2026-08-20, T135-VH — kusur BENDEN çıktı)
 * ----------------------------------------------------
 * Cetveldeki her makine-denetimli kural bir E-numarası taşır ve bu dosyanın
 * başlığındaki R↔E eşlemesi ona atıfta bulunur. 2026-08-15'te E12 ÜÇE BÖLÜNDÜ:
 * E12-B / E12-C / E12-D, hepsi §3.9 (tenant_id). Yani E12 artık tek başına bir
 * kural değil, bir AİLENİN KÖKÜ.
 *
 * 2026-08-19'da §3.11 kuralını yazarken "sırada boş görünen numara" diye E12'yi
 * yeniden kullandım. Sonuç: aynı kimlik cetvelde §3.11'i, bu dosyanın başlığında
 * ise §3.9'u gösterir hâle geldi — SSOT çiftinin iki yarısı birbiriyle çelişti.
 *
 * HİÇBİR KAPI GÖRMEDİ, ve görmemesi şaşırtıcı değil: bütün edge kapıları
 * KAYNAK KODU ölçüyordu. Cetvelin kendisini okuyan bir kapı yoktu. 400 satırlık
 * bir belgenin kimlik listesini kimse elle saymaz — bu sınıf ("cetvel var, onu
 * ölçen kapı yok") aynı gün I18N tarafından bağımsız olarak da bulundu.
 *
 * NE KİLİTLİYOR
 * -------------
 *  1. Aynı sayısal kökü paylaşan TÜM satırlar aynı bölüme bakmak zorunda.
 *     (E12, E12-B, E12-C, E12-D → hepsi §3.9. E12'yi §3.11'e vermek = KIRMIZI.)
 *  2. Tam kimlik tekrar edemez (E7 iki kez tanımlanamaz).
 *
 * KAPSAM KANARYASI da var: desen bozulursa iki test sessizce yeşile döner —
 * boş listede ne mükerrer bulunur ne çelişkili aile. Kanarya önce "bakıyor
 * muyum" sorusunu kırmızı yakar.
 */
const CETVEL_YOLU = join(process.cwd(), 'docs', 'standards', 'edge-function-security-standard.md')

interface ESatiri {
  kimlik: string
  kok: string
  bolum: string
  satir: number
}

/** Cetvelin E-satırlarını ayıkla. CRLF normalize edilir (bu depoda kanıtlı bir körlük kaynağı). */
function eSatirlariniAyikla(kaynak: string): ESatiri[] {
  const out: ESatiri[] = []
  kaynak
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((satirMetni, i) => {
      const m = /^\|\s*\*\*(E\d+(?:-[A-Z])?)\*\*\s*\|\s*§\s*([\d.]+)/.exec(satirMetni.trim())
      if (!m) return
      const kimlik = m[1]
      const kokEsl = /^(E\d+)/.exec(kimlik)
      if (!kokEsl) return
      out.push({ kimlik, kok: kokEsl[1], bolum: m[2].replace(/\.$/, ''), satir: i + 1 })
    })
  return out
}

describe('R12 · cetvelin E-kimlikleri tutarlı (INV-EDGE-E-ID)', () => {
  const HAM = readFileSync(CETVEL_YOLU, 'utf8')
  const SATIRLAR = eSatirlariniAyikla(HAM)

  it('KAPSAM KANARYASI — ayıklayıcı cetveli GERÇEKTEN okuyor', () => {
    expect(
      SATIRLAR.length,
      'Cetvelden hiç E-satırı ayıklanamadı — kapı ölçmüyor, YEŞİL yanması ANLAMSIZ. ' +
        'Tablo biçimi değiştiyse eSatirlariniAyikla desenini güncelle.',
    ).toBeGreaterThan(10)
    expect(
      SATIRLAR.filter((r) => r.kok === 'E12').length,
      'E12 ailesi (E12-B/C/D) hiç görülmedi — ayıklayıcı alt-kimlikleri kaçırıyor.',
    ).toBeGreaterThan(2)
  })

  it('aynı sayısal kökü paylaşan satırlar AYNI bölüme bakar', () => {
    const aileler = new Map<string, ESatiri[]>()
    for (const r of SATIRLAR) {
      const liste = aileler.get(r.kok) ?? []
      liste.push(r)
      aileler.set(r.kok, liste)
    }
    const celiskili: string[] = []
    for (const [kok, uyeler] of aileler) {
      if (new Set(uyeler.map((u) => u.bolum)).size > 1) {
        celiskili.push(
          kok +
            ' -> ' +
            uyeler
              .map((u) => u.kimlik + ' (satir ' + u.satir + ', bolum ' + u.bolum + ')')
              .join(' · '),
        )
      }
    }
    expect(
      celiskili,
      'AYNI E-KOKU IKI FARKLI KURALI GOSTERIYOR. Bolunmus bir kimligin koku (or. E12) ' +
        'ailesine aittir ve YENI bir kurala verilemez; verilirse cetvel ile bu dosyanin ' +
        'basligindaki esleme birbiriyle celisir ve kimse gormez. COZUM: yeni kurala ' +
        'kullanilmamis bir numara ver (E12 bilerek olu birakildi) ve cetvelde nicin ' +
        'atlandigini yaz.\n' + celiskili.join('\n'),
    ).toEqual([])
  })

  it('tam E-kimliği tekrar etmiyor', () => {
    const sayac = new Map<string, number[]>()
    for (const r of SATIRLAR) {
      const l = sayac.get(r.kimlik) ?? []
      l.push(r.satir)
      sayac.set(r.kimlik, l)
    }
    const tekrar = [...sayac.entries()]
      .filter(([, satirlar]) => satirlar.length > 1)
      .map(([k, satirlar]) => k + ' (satirlar: ' + satirlar.join(', ') + ')')
    expect(
      tekrar,
      'Ayni E-kimligi cetvelde birden fazla kez tanimlanmis — hangisinin gecerli oldugu ' +
        'belirsiz.\n' + tekrar.join('\n'),
    ).toEqual([])
  })

  it('ayıklayıcı GERÇEK ihlali yakalar (yanlış-yeşil sigortası)', () => {
    const sabotaj = [
      '| **E12** | §3.11 ortam degistiren sessiz varsayilan yasak | x | y | z |',
      '| **E12-B** | §3.9 yapisal kilit | x | y | z |',
    ].join('\n')
    const r = eSatirlariniAyikla(sabotaj)
    expect(r.length).toBe(2)
    expect(new Set(r.map((x) => x.bolum)).size).toBe(2)
    expect(new Set(r.map((x) => x.kok)).size).toBe(1)
  })
})
