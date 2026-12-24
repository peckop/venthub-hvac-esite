// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import {
  EVET_HAYIR,
  ILLER,
  KANALLAR,
  PROJE_DURUMLARI,
  ROLLER,
  SEKTORLER,
  SES_SINIRLARI,
  SIKLIKLAR,
  SINIR,
  TELEFON_DESENI,
  ZAMANLAR,
} from '../../../supabase/functions/satis-talep-guest/dogrulama'

/**
 * INV-SATIS-TALEP-2 · STS-46 PR-B: `satis-talep-guest` ucunun KAPILARI kaynakta VAR ve DOĞRU YERDE (kardeş kapı: INV-SATIS-TALEP-1,
 * migration; davranış kanıtı: supabase/functions/satis-talep-guest/__tests__/index.test.ts).
 *
 * NİÇİN VAR: uç KİMLİKSİZDİR (sınıf c) ve `service_role` ile yazar; service_role RLS'i ATLAR, yani tabloda anon/authenticated için
 * duran RESTRICTIVE false politikaları burada İŞE YARAMAZ. Gövdedeki kapıların sessizce kaldırılması, kişisel veri tutan tabloyu
 * internete açık bırakır ve hiçbir yerde ses çıkmaz.
 *
 * NİÇİN AST, METİN DEĞİL: yorumlar ve dizgeler regex'i kandırır (INV-ALTGRUP-GORSEL-1 dersi). Kaynak `ts.createSourceFile` ile
 * ayrıştırılır, yorumlar yazıcıyla atılır; CRLF'ye karşı önce LF'ye çevrilir.
 *
 * BU KAPININ ÖLÇMEDİĞİ (sınır gizlenmiyor): kapıların ETKİLİ olduğunu değil VAR olduğunu ölçer (etki: uç davranış testi); canlıda
 * IP başlığının gerçekten güvenilir olduğunu ölçmez (DOĞRULANMADI, çağrı yolu ölçülecek); gerçek Postgres CHECK'ine örnek koşmaz
 * (kısıt metni ile uç sınırları arasındaki EŞİTLİĞİ ölçer, kısıtın davranışını değil).
 *
 * SABOTAJ: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir (`boz` değişikliğin UYGULANDIĞINI doğrular: CRLF'de
 * çok satırlı kalıp sessizce eşleşmeyebilir ve sahte "geçti" verirdi).
 */

const KOK = path.resolve(__dirname, '../../..')
const UC = path.join(KOK, 'supabase/functions/satis-talep-guest')
const oku = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')

interface Kaynaklar {
  index: string
  anahtar: string
  bildirim: string
  dogrulama: string
  sentry: string
  config: string
}

function yukle(): Kaynaklar {
  return {
    index: oku(path.join(UC, 'index.ts')),
    // IP ayrıştırma/kova/başlık sırası STS-59'dan beri `_shared/istemci_ip.ts`'te: IP kuralları anahtar.ts + ortak dosyanın birleşimine uygulanır
    // (yalnız ayrıştırılır, tip denetimi yok; `const`/içe aktarma çakışması sorun değildir).
    anahtar: oku(path.join(UC, 'anahtar.ts')) + '\n' + oku(path.join(KOK, 'supabase/functions/_shared/istemci_ip.ts')),
    bildirim: oku(path.join(UC, 'bildirim.ts')),
    dogrulama: oku(path.join(UC, 'dogrulama.ts')),
    sentry: oku(path.join(UC, 'sentry_sinirli.ts')),
    config: oku(path.join(KOK, 'supabase/config.toml')),
  }
}

const agac = (ad: string, kaynak: string): ts.SourceFile => ts.createSourceFile(ad, kaynak, ts.ScriptTarget.Latest, true)

/** Yorumsuz, normalleştirilmiş kod metni (yazıcı yorumları atar). */
function yorumsuz(sf: ts.SourceFile): string {
  return ts.createPrinter({ removeComments: true }).printFile(sf)
}

function gez(sf: ts.SourceFile, f: (n: ts.Node) => void): void {
  const ziyaret = (n: ts.Node): void => {
    f(n)
    ts.forEachChild(n, ziyaret)
  }
  ziyaret(sf)
}

/** Çağrı ifadeleri: `ad(...)` ya da `x.ad(...)`. */
function cagrilar(sf: ts.SourceFile, ad: string): ts.CallExpression[] {
  const cikti: ts.CallExpression[] = []
  gez(sf, (n) => {
    if (!ts.isCallExpression(n)) return
    const e = n.expression
    if ((ts.isIdentifier(e) && e.text === ad) || (ts.isPropertyAccessExpression(e) && e.name.text === ad)) cikti.push(n)
  })
  return cikti
}

/** Dizge değişmezi düğümleri (AST: yorumda değil). */
function dizgeler(sf: ts.SourceFile): string[] {
  const cikti: string[] = []
  gez(sf, (n) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) cikti.push(n.text)
  })
  return cikti
}

/** Zincirin kökündeki `.from('tablo')` tablo adı. */
function zincirTablosu(c: ts.CallExpression): string | null {
  let e: ts.Expression = c.expression
  for (;;) {
    if (ts.isPropertyAccessExpression(e)) {
      e = e.expression
      continue
    }
    if (ts.isCallExpression(e)) {
      if (ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'from') {
        const a = e.arguments[0]
        return a && ts.isStringLiteral(a) ? a.text : null
      }
      e = e.expression
      continue
    }
    if (ts.isAwaitExpression(e) || ts.isParenthesizedExpression(e)) {
      e = e.expression
      continue
    }
    return null
  }
}

/** Düğüm bir `try { … }` BLOĞUNUN içinde mi (catch/finally içinde değil). */
function tryIcinde(n: ts.Node): boolean {
  let onceki: ts.Node = n
  let p: ts.Node | undefined = n.parent
  while (p) {
    if (ts.isTryStatement(p) && p.tryBlock === onceki) return true
    onceki = p
    p = p.parent
  }
  return false
}

const konum = (sf: ts.SourceFile, n: ts.Node): number => n.getStart(sf)

function ilkKonum(sf: ts.SourceFile, bul: (n: ts.Node) => boolean): number {
  let en = Number.POSITIVE_INFINITY
  gez(sf, (n) => {
    if (bul(n)) en = Math.min(en, konum(sf, n))
  })
  return en
}

/** `${kiraciOnek}:${tenantId}` biçimli kiracı yazım tavanı anahtarı (önek tur başına iki sabit dizgeden biridir). */
function kiraciAnahtariMi(a: ts.Expression | undefined): boolean {
  return (
    !!a &&
    ts.isTemplateExpression(a) &&
    a.head.text === '' &&
    a.templateSpans.length === 2 &&
    ts.isIdentifier(a.templateSpans[0].expression) &&
    a.templateSpans[0].expression.text === 'kiraciOnek' &&
    a.templateSpans[0].literal.text === ':' &&
    ts.isIdentifier(a.templateSpans[1].expression) &&
    a.templateSpans[1].expression.text === 'tenantId'
  )
}

const UUID_PARCASI =/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** Ham kaynaklardan ihlal listesi; boş dizi = temiz. Her ihlal `[ETIKET] açıklama` biçimindedir. */
function denetle(k: Kaynaklar): string[] {
  const ihlal: string[] = []
  const sf = agac('index.ts', k.index)
  const kod = yorumsuz(sf).replace(/\s+/g, ' ')
  const anahtarSf = agac('anahtar.ts', k.anahtar)
  const sentrySf = agac('sentry_sinirli.ts', k.sentry)
  const yanSf = [agac('bildirim.ts', k.bildirim), agac('dogrulama.ts', k.dogrulama), anahtarSf, sentrySf]

  // ── service_role YALNIZ index.ts'te; tek istemci; tek INSERT; UPDATE yalnız bildirim_durumu ──────────────────────
  if (!dizgeler(sf).includes('SUPABASE_SERVICE_ROLE_KEY')) ihlal.push('[SERVICE_ROLE] index.ts service_role anahtarını okumuyor (kayıt yazılamaz)')
  for (const y of yanSf) {
    if (dizgeler(y).includes('SUPABASE_SERVICE_ROLE_KEY') || cagrilar(y, 'createClient').length > 0) {
      ihlal.push(`[SERVICE_ROLE] ${y.fileName}: service_role/createClient yalnız index.ts'te olmalı`)
    }
  }
  if (cagrilar(sf, 'createClient').length !== 1) ihlal.push('[SERVICE_ROLE] createClient tam bir kez çağrılmalı')

  const eklemeler = cagrilar(sf, 'insert')
  if (eklemeler.length !== 1 || eklemeler.some((c) => zincirTablosu(c) !== 'satis_talep')) {
    ihlal.push('[TEK_INSERT] satis_talep üzerinde TAM BİR insert olmalı, başka tabloya insert yok')
  }
  if (cagrilar(sf, 'upsert').length > 0 || cagrilar(sf, 'rpc').length > 0) ihlal.push('[TEK_INSERT] upsert/rpc yok (yazım tek INSERT)')
  for (const c of cagrilar(sf, 'delete')) {
    if (zincirTablosu(c) !== 'rate_limits') ihlal.push('[TEK_INSERT] delete yalnız rate_limits damga geri almasında')
  }
  const guncellemeler = cagrilar(sf, 'update')
  if (guncellemeler.length < 1) ihlal.push('[UPDATE] bildirim durumunu güncelleyen update yok')
  for (const c of guncellemeler) {
    const a = c.arguments[0]
    const anahtarlar =
      a && ts.isObjectLiteralExpression(a)
        ? a.properties.map((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) ? p.name.getText(sf) : '?'))
        : ['?']
    if (zincirTablosu(c) !== 'satis_talep' || anahtarlar.length !== 1 || anahtarlar[0] !== 'bildirim_durumu') {
      ihlal.push(`[UPDATE] update yalnız satis_talep.bildirim_durumu olabilir (bulunan: ${zincirTablosu(c)}: ${anahtarlar.join(',')})`)
    }
  }

  // ── sıra: honeypot → KVKK → doğrulama → HMAC sırrı → hız limiti → veri tabanı ───────────────────────────────────
  const honeypot = ilkKonum(sf, (n) => ts.isPropertyAccessExpression(n) && n.name.text === 'website')
  const kvkk = ilkKonum(sf, (n) => ts.isPropertyAccessExpression(n) && n.name.text === 'kvkkOnay')
  const dogrulama = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'talepDogrula')
  const hiz = cagrilar(sf, 'checkRateLimit').map((c) => konum(sf, c))
  const ilkHiz = hiz.length ? Math.min(...hiz) : Number.POSITIVE_INFINITY
  const ilkVt = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'from')
  if (!(honeypot < Number.POSITIVE_INFINITY)) ihlal.push('[HONEYPOT] website (honeypot) alanı okunmuyor')
  if (!/if \(typeof govde\.website === ['"]string['"] && govde\.website\.trim\(\)\.length > 0\) \{ return json\(\{ ok: true, referans: /.test(kod)) {
    ihlal.push('[HONEYPOT] honeypot dolu ise sahte {ok:true, referans} dönmeli ve hemen çıkmalı')
  }
  if (!(honeypot < dogrulama && honeypot < ilkHiz && honeypot < ilkVt)) ihlal.push('[HONEYPOT] honeypot doğrulama, hız limiti ve veri tabanından ÖNCE olmalı')
  if (!(kvkk < Number.POSITIVE_INFINITY)) ihlal.push('[KVKK] kvkkOnay okunmuyor')
  if (!/govde\.kvkkOnay !== true\) return json\(\{ error: ["']kvkk_onay_gerekli["'] \}, 400/.test(kod)) {
    ihlal.push('[KVKK] `kvkkOnay !== true` ise 400 kvkk_onay_gerekli dönmeli (yalnız === true geçer)')
  }
  if (!(kvkk < dogrulama && kvkk < ilkHiz && kvkk < ilkVt)) ihlal.push('[KVKK] KVKK denetimi doğrulama, hız limiti ve veri tabanından ÖNCE olmalı')
  if (!(dogrulama < ilkHiz)) ihlal.push('[DOGRULAMA] alan doğrulaması (talepDogrula) hız limitinden önce olmalı')

  // ── tenant ENV'den; kod içi UUID yok; yoksa 500 ve işlem yok ────────────────────────────────────────────────────
  for (const d of dizgeler(sf)) if (UUID_PARCASI.test(d)) ihlal.push('[TENANT] kod içi UUID sabiti var (tenant yalnız DEFAULT_TENANT_ID ortam değişkeninden)')
  if (!dizgeler(sf).includes('DEFAULT_TENANT_ID')) ihlal.push('[TENANT] DEFAULT_TENANT_ID ortam değişkeni okunmuyor')
  if (!/!UUID_DESENI\.test\(tenantId\)\) \{.*?return json\(\{ error: ["']CONFIG_MISSING["'] \}, 500/.test(kod)) {
    ihlal.push('[TENANT] tenant yoksa/UUID değilse 500 CONFIG_MISSING dönmeli (işlem yapılmaz)')
  }
  const tenantOku = ilkKonum(sf, (n) => ts.isStringLiteral(n) && n.text === 'DEFAULT_TENANT_ID')
  const govdeOku = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'govdeyiSinirliOku')
  if (!(tenantOku < govdeOku && tenantOku < ilkVt)) ihlal.push('[TENANT] tenant denetimi gövde okumadan ve veri tabanından ÖNCE olmalı')
  if (!/tenant_id: tenantId,/.test(kod)) ihlal.push('[TENANT] INSERT tenant_id: tenantId yazmalı')
  if (!cagrilar(sf, 'eq').some((c) => zincirTablosu(c) === 'katalog_model' && /tenant_id/.test(c.arguments[0]?.getText(sf) ?? ''))) {
    ihlal.push('[TENANT] katalog_model sorgusu tenant_id ile kapsanmalı')
  }

  // ── hız limiti: her checkRateLimit bir try bloğunun İÇİNDE; anahtar HMAC'li; sır yoksa 503 ─────────────────────────
  if (hiz.length < 5) ihlal.push('[HIZ] beklenen sayaç çağrıları yok (ip, e-posta, telefon, idempotency, bildirim tavanı)')
  for (const c of cagrilar(sf, 'checkRateLimit')) {
    if (!tryIcinde(c)) ihlal.push('[HIZ_TRY] checkRateLimit try bloğu DIŞINDA: sayaç düşerse istek yakalanmaz/korumasız geçer')
    const a0 = c.arguments[0]
    const hmacli =
      !!a0 &&
      ((ts.isAwaitExpression(a0) && ts.isCallExpression(a0.expression) && ts.isIdentifier(a0.expression.expression) && a0.expression.expression.text === 'sayacAnahtari') ||
        (ts.isIdentifier(a0) && a0.text === 'imzaAnahtari') ||
        (ts.isTemplateExpression(a0) &&
          ((a0.head.text === 'satis-talep-bildirim-kiraci:' && a0.templateSpans.length === 1 && ts.isIdentifier(a0.templateSpans[0].expression) && a0.templateSpans[0].expression.text === 'tenantId') ||
            kiraciAnahtariMi(a0))))
    if (!hmacli) ihlal.push(`[HMAC] sayaç anahtarı HMAC'li değil: ${a0?.getText(sf).slice(0, 60)}`)
  }
  // İKİ catch: hız sayaçları ve idempotency damgası; ikisi de 503 dönmeli (biri sessiz geçerse fail-open).
  if ([...kod.matchAll(/catch \{ console\.error\([^)]*\); return json\(\{ error: ['"]rate_limit_unavailable['"] \}, 503/g)].length < 2) {
    ihlal.push('[HIZ_TRY] sayaç düşünce 503 rate_limit_unavailable dönmeli (fail-closed; hız sayaçları ve idempotency için iki catch)')
  }
  if (!/if \(hmacSirri\.length < HMAC_SIRRI_EN_AZ\) \{.*?return json\(\{ error: ["']hmac_sirri_eksik["'] \}, 503/.test(kod)) ihlal.push('[HMAC] HMAC sırrı yoksa/kısaysa 503 dönmeli (fail-closed)')
  if (!/HMAC_SIRRI_EN_AZ = 32\b/.test(kod) || !/SATIS_TALEP_HMAC_SIRRI['"]\) \|\| ['"]['"]\)\.trim\(\)/.test(kod)) ihlal.push('[HMAC] sır kırpıldıktan sonra en az 32 karakter olmalı')
  // kiracı geneli yazım tavanı: ayrı anahtar, kiracıya bağlı, try içinde (yukarıdaki döngü try/HMAC-anahtar biçimini zaten denetler)
  const kiraciCagrilari = cagrilar(sf, 'checkRateLimit').filter((c) => kiraciAnahtariMi(c.arguments[0] as ts.Expression | undefined))
  if (kiraciCagrilari.length !== 1) ihlal.push('[KIRACI_TAVAN] kiracı geneli INSERT tavanı tam bir checkRateLimit çağrısı olmalı (anahtar `${kiraciOnek}:${tenantId}`)')
  const dizgeSet = dizgeler(sf)
  if (!dizgeSet.includes('satis-talep-kiraci-yazim-teklif') || !dizgeSet.includes('satis-talep-kiraci-yazim-geri')) {
    ihlal.push('[KIRACI_TAVAN] teklif ve geri arama için AYRI kiracı tavanı anahtarı olmalı (-teklif / -geri)')
  }
  for (const ad of ['KIRACI_YAZIM_TEKLIF_SAATLIK', 'KIRACI_YAZIM_GERI_SAATLIK']) {
    const tavan = new RegExp(`${ad} = (\\d+)`).exec(kod)
    if (!tavan || Number(tavan[1]) < 100 || Number(tavan[1]) > 1000) ihlal.push(`[KIRACI_TAVAN] ${ad} 100..1000 aralığında bir sabit olmalı`)
  }
  if (!/kiraci\.allowed\) \{ await damgayiGeriAl\(\); return json\(\{ error: ["']cok_fazla_istek["'] \}, 429/.test(kod)) {
    ihlal.push('[KIRACI_TAVAN] tavan aşılınca damga geri alınıp 429 dönmeli')
  }
  // SIRA: kiracı sayacı doğrulama, KVKK, honeypot, mükerrer damgası, SKU çözümü ve boyut kontrolünden SONRA, INSERT'ten ÖNCE artar
  // (bozuk istek kiracı bütçesini tüketmez).
  const damgaCagri = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'checkRateLimit' && !!n.arguments[0] && ts.isIdentifier(n.arguments[0]) && n.arguments[0].text === 'imzaAnahtari')
  const sigdir = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'urunleriSigdir')
  const insertKonum = ilkKonum(sf, (n) => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'insert')
  for (const c of kiraciCagrilari) {
    const p = konum(sf, c)
    if (!(damgaCagri < p && sigdir < p && dogrulama < p && kvkk < p && honeypot < p)) {
      ihlal.push('[KIRACI_SIRA] kiracı tavanı erken: doğrulama, KVKK, honeypot, mükerrer damgası ve SKU/boyut kontrolünden SONRA olmalı')
    }
    if (!(p < insertKonum)) ihlal.push('[KIRACI_SIRA] kiracı tavanı INSERT öncesinde olmalı')
  }
  // IPv6 kaba kova (/56): ayrı anahtar, ayrı tavan; /64 sınırı yerinde kalır
  if (!dizgeSet.includes('satis-talep-ip56') || !dizgeSet.includes('satis-talep-geri-ip56') || cagrilar(sf, 'istemciIp56').length < 1) {
    ihlal.push('[IP56] IPv6 /56 kaba kovası (satis-talep-ip56 / satis-talep-geri-ip56, istemciIp56) yok')
  }
  const ip56 = /IP56_LIMIT = (\d+)/.exec(kod)
  if (!ip56 || Number(ip56[1]) < 10 || Number(ip56[1]) > 100) ihlal.push('[IP56] IP56_LIMIT 10..100 aralığında bir sabit olmalı')

  // ── SENTRY: tek çıkış kapısı, anahtar başına 5 dakikada bir, en çok 2 sn bekler, hata yutulur ───────────────────────
  if (cagrilar(sf, 'sentryCaptureMessage').length > 0 || cagrilar(sf, 'sentryCaptureException').length > 0) {
    ihlal.push('[SENTRY] Sentry doğrudan çağrılamaz: yalnız sinirliSentry sarmalayıcısından (sentryBildir) geçer')
  }
  if (cagrilar(sf, 'sinirliSentry').length !== 1 || !/const sentryBildir = sinirliSentry\(sentryCaptureMessage\)/.test(kod)) {
    ihlal.push('[SENTRY] index.ts tek bir `sentryBildir = sinirliSentry(sentryCaptureMessage)` kurmalı (modül düzeyi)')
  }
  const snKod = yorumsuz(sentrySf).replace(/\s+/g, ' ')
  if (!/SENTRY_ARALIK_MS = 5 \* 60 \* 1000/.test(snKod) || !/t - onceki < aralikMs\) return/.test(snKod)) {
    ihlal.push('[SENTRY] anahtar başına 5 dakikada bir sınırı yok (SENTRY_ARALIK_MS + son-gönderim karşılaştırması)')
  }
  const bekleme = /SENTRY_BEKLEME_MS = (\d+)/.exec(snKod)
  if (!bekleme || Number(bekleme[1]) > 2000 || !/Promise\.race\(/.test(snKod) || !/setTimeout\(/.test(snKod) || !/catch \{/.test(snKod)) {
    ihlal.push('[SENTRY] gönderim en çok 2 sn beklenmeli (Promise.race + zaman aşımı) ve hata yutulmalı')
  }
  if (!dizgeler(sf).includes('SATIS_TALEP_HMAC_SIRRI')) ihlal.push('[HMAC] SATIS_TALEP_HMAC_SIRRI okunmuyor')
  const sirOku = ilkKonum(sf, (n) => ts.isStringLiteral(n) && n.text === 'SATIS_TALEP_HMAC_SIRRI')
  if (!(sirOku < ilkHiz)) ihlal.push('[HMAC] sır denetimi ilk sayaçtan ÖNCE olmalı')
  const anKod = yorumsuz(anahtarSf).replace(/\s+/g, ' ')
  if (!/crypto\.subtle\.importKey\(.*name: ['"]HMAC['"].*['"]SHA-256['"]/.test(anKod) || !/crypto\.subtle\.sign\(['"]HMAC['"]/.test(anKod)) {
    ihlal.push('[HMAC] anahtar.ts HMAC-SHA256 (importKey + sign) kullanmıyor')
  }
  for (const y of [...yanSf, sf]) {
    if (cagrilar(y, 'digest').length > 0) ihlal.push(`[HMAC] ${y.fileName}: düz özet (digest) yasak, sunucu sırrıyla HMAC kullan`)
  }

  // ── IP sırası: cf-connecting-ip → x-forwarded-for SON öğe; x-real-ip YOK ────────────────────────────────────────
  for (const y of [sf, ...yanSf]) {
    if (dizgeler(y).includes('x-real-ip')) ihlal.push(`[IP] ${y.fileName}: x-real-ip kullanılmaz (istemci yazabilir)`)
  }
  const cf = ilkKonum(anahtarSf, (n) => ts.isStringLiteral(n) && n.text === 'cf-connecting-ip')
  const xff = ilkKonum(anahtarSf, (n) => ts.isStringLiteral(n) && n.text === 'x-forwarded-for')
  if (!(cf < xff && xff < Number.POSITIVE_INFINITY)) ihlal.push('[IP] sıra cf-connecting-ip → x-forwarded-for olmalı')
  if (!/zincir\[zincir\.length - 1\]/.test(anKod)) ihlal.push('[IP] x-forwarded-for SON öğesi alınmalı (ilk öğe istemci yazabilir)')
  if (/zincir\[0\]/.test(anKod)) ihlal.push('[IP] x-forwarded-for İLK öğesi alınamaz')
  if (!/::\/64/.test(anKod) || !/slice\(0, 4\)/.test(anKod) || !/istemciIp[\s\S]*ipKovasi\(/.test(anKod)) ihlal.push('[IP64] IPv6 /64 önekine indirilmiyor (ipKovasi + istemciIp)')
  if (!/n\[6\] >> 8/.test(anKod)) ihlal.push('[IP64] IPv4-eşlenmiş IPv6 (::ffff:a.b.c.d) IPv4e indirilmiyor')
  if (!/::\/56/.test(anKod) || !/slice\(0, 3\)/.test(anKod) || !/n\[3\] & 0xff00/.test(anKod) || !/istemciIp56/.test(anKod)) {
    ihlal.push('[IP56] IPv6 /56 kaba kovası (ilk üç grup + dördüncü grubun üst baytı) anahtar.ts içinde yok')
  }
  if (cagrilar(sf, 'istemciIp').length < 1) ihlal.push('[IP] index.ts istemciIp yardımcısını kullanmıyor')
  if (dizgeler(sf).some((d) => d === 'x-forwarded-for' || d === 'cf-connecting-ip')) ihlal.push('[IP] IP başlıkları yalnız anahtar.ts içinde okunur')
  // 24 Aralık 2026: başlık varlığı kısmen ölçüldü (`_shared/istemci_ip.ts` başlığı: kapsam ve boşluklar). İşaret "tam doğrulandı"ya
  // YÜKSELTİLEMEZ: eski "DOĞRULANMADI" ya da yeni "KISMEN ÖLÇÜLDÜ" kalır; ikisi de yoksa beyan sessizce kaybolmuş demektir.
  const ISARET = /DOĞRULANMADI|KISMEN ÖLÇÜLDÜ/
  if (!ISARET.test(k.index) || !ISARET.test(k.anahtar)) {
    ihlal.push('[IP] IP varsayımı "KISMEN ÖLÇÜLDÜ" (ya da DOĞRULANMADI) diye işaretli değil (index.ts ve anahtar.ts)')
  }

  // ── bildirim: yalnız satıcıya; müşteriye e-posta YOK ──────────────────────────────────────────────────────────────
  const resend = cagrilar(sf, 'fetch').filter((c) => c.arguments[0] && ts.isStringLiteral(c.arguments[0]) && c.arguments[0].text.includes('resend.com'))
  if (resend.length !== 1) ihlal.push('[MUSTERI_EPOSTA] tam bir Resend çağrısı (satıcı bildirimi) olmalı')
  let alici = 0
  gez(sf, (n) => {
    if (!ts.isPropertyAssignment(n) || !(ts.isIdentifier(n.name) && n.name.text === 'to')) return
    alici += 1
    const v = n.initializer
    if (!(ts.isArrayLiteralExpression(v) && v.elements.length === 1 && ts.isIdentifier(v.elements[0]) && v.elements[0].text === 'bildirimEposta')) {
      ihlal.push('[MUSTERI_EPOSTA] e-posta alıcısı yalnız `[bildirimEposta]` (kiracı ayarı) olabilir; müşteri adresi to içinde yok')
    }
  })
  if (alici !== 1) ihlal.push('[MUSTERI_EPOSTA] tam bir `to` alanı olmalı')
  if (!/talep_saklama_ay/.test(k.index) || !/bildirim_eposta/.test(k.index)) ihlal.push('[AYAR] saklama süresi ve bildirim alıcısı firma_ayar teklif ayarından okunmalı')
  if (!/saklamaAy === null\) \{.*?return json\(\{ error: ["']saklama_ayari_eksik["'] \}, 503/.test(kod)) ihlal.push('[AYAR] saklama ayarı yoksa/geçersizse 503 dönmeli (fail-closed)')
  if (!/TABLO_YOK_KODLARI = \[["']42P01["']/.test(kod)) ihlal.push('[TABLO_YOK] 42P01 (tablo yok) 503 olmalı')
  if (!/\{ error: ["']tablo_yok["'] \}, 503/.test(kod)) ihlal.push('[TABLO_YOK] tablo yoksa 503 tablo_yok dönmeli')

  // ── kişisel veri loglanmaz ───────────────────────────────────────────────────────────────────────────────────────
  gez(sf, (n) => {
    if (!ts.isCallExpression(n) || !ts.isPropertyAccessExpression(n.expression)) return
    const nesne = n.expression.expression
    if (!ts.isIdentifier(nesne) || nesne.text !== 'console') return
    const metin = n.arguments
      .filter((a) => !ts.isStringLiteral(a) && !ts.isNoSubstitutionTemplateLiteral(a))
      .map((a) => a.getText(sf))
      .join(' ')
    if (/\b(veri|govde|eposta|telefon|ihtiyac|okunan|kayit|ayar|katalog|urunler)\b/.test(metin) || /\.message\b|\.details\b|\.hint\b/.test(metin)) {
      ihlal.push(`[LOG] kişisel veri taşıyabilecek log argümanı: ${metin.slice(0, 80)}`)
    }
  })

  // ── fail-closed dalları görünür: yalnız KOD loglanır ve Sentry'ye gider ─────────────────────────────────────────
  for (const kodAdi of ['CONFIG_MISSING', 'hmac_sirri_eksik', 'saklama_ayari_eksik']) {
    const desen = new RegExp(`console\\.error\\('satis-talep-guest: ${kodAdi}'\\); await sentryBildir\\('${kodAdi}', 'satis-talep-guest: ${kodAdi}'\\);`)
    if (!desen.test(kod)) ihlal.push(`[FAILCLOSED_GORUNUR] ${kodAdi} dalı console.error + sentryBildir(kod) çağırmıyor`)
  }

  // ── eski uç ve teklif tablosu değişmez ──────────────────────────────────────────────────────────────────────────
  for (const y of [sf, ...yanSf]) {
    if (dizgeler(y).some((d) => /venthub_quote|quote-request-guest/.test(d))) ihlal.push(`[ESKI_UC] ${y.fileName}: venthub_quotes / quote-request-guest'e dokunulmaz`)
  }

  // ── config.toml bloğu ────────────────────────────────────────────────────────────────────────────────────────────
  const bloklar = [...k.config.matchAll(/^\[functions\."satis-talep-guest"\]\s*\n([^\[]*)/gm)]
  if (bloklar.length !== 1) ihlal.push('[CONFIG] config.toml içinde TAM BİR [functions."satis-talep-guest"] bloğu olmalı')
  else if (!/^verify_jwt\s*=\s*false\b/m.test(bloklar[0][1])) ihlal.push('[CONFIG] satis-talep-guest verify_jwt = false olmalı (kimliksiz ziyaretçi sınıfı)')
  else if (!/sınıf \(c\)/.test(bloklar[0][1])) ihlal.push('[CONFIG] verify_jwt=false bloğunda gerekçe (sınıf c) yok')

  return ihlal
}

const TEMIZ = yukle()

describe('INV-SATIS-TALEP-2 · satis-talep-guest kapıları (STS-46 PR-B)', () => {
  it('kaynak temiz: hiçbir kapı eksik değil', () => {
    expect(denetle(TEMIZ), 'Edge kapısı eksik/yanlış yerde').toEqual([])
  })

  it('evren kör değil: beş kaynak okundu ve AST bulundu', () => {
    for (const [ad, icerik] of Object.entries(TEMIZ)) expect(icerik.length, `${ad} boş`).toBeGreaterThan(300)
    expect(cagrilar(agac('i.ts', TEMIZ.index), 'checkRateLimit').length).toBeGreaterThanOrEqual(5)
  })

  it('uç dosyası R10 sınıf beyanını taşır (kimliksiz ziyaretçi, c)', () => {
    const ilk15 = TEMIZ.index.split('\n').slice(0, 15).join('\n')
    expect(ilk15).toMatch(/\/\/ Çağıran sınıfı: \(c\)/)
  })
})

/** Değişikliğin GERÇEKTEN uygulandığını doğrulayan bozucu (CRLF'de sessiz eşleşmeme sahte yeşil verir). */
function boz(kaynak: string, bul: string | RegExp, yerine: string): string {
  const sonuc = kaynak.replace(bul, yerine)
  if (sonuc === kaynak) throw new Error(`sabotaj UYGULANMADI (kalıp bulunamadı): ${String(bul)}`)
  return sonuc
}

describe('INV-SATIS-TALEP-2 · sabotaj: kapı bozulunca bekçi KIRMIZI olur (kör kapı değil)', () => {
  const SABOTAJLAR: Array<{ ad: string; etiket: string; uygula: (k: Kaynaklar) => Kaynaklar }> = [
    {
      ad: 'honeypot silinince',
      etiket: 'HONEYPOT',
      uygula: (k) => ({ ...k, index: boz(k.index, "typeof govde.website === 'string' && govde.website.trim().length > 0", 'false') }),
    },
    {
      ad: 'hız limiti try dışına alınınca',
      etiket: 'HIZ_TRY',
      uygula: (k) => ({
        ...k,
        index: boz(
          boz(k.index, "  try {\n    const ipKovasi", "  {\n    const ipKovasi"),
          "  } catch {\n    console.error('satis-talep-guest: hiz limiti olculemedi')\n    return json({ error: 'rate_limit_unavailable' }, 503, cors)\n  }\n",
          '  }\n',
        ),
      }),
    },
    {
      ad: 'hız limiti catch dalı 503 yerine sessiz geçince (fail-open)',
      etiket: 'HIZ_TRY',
      uygula: (k) => ({ ...k, index: boz(k.index, "return json({ error: 'rate_limit_unavailable' }, 503, cors)\n  }\n\n  const supabase", 'void 0\n  }\n\n  const supabase') }),
    },
    {
      ad: 'KVKK denetimi gevşeyince',
      etiket: 'KVKK',
      uygula: (k) => ({ ...k, index: boz(k.index, 'govde.kvkkOnay !== true', "govde.kvkkOnay === undefined") }),
    },
    {
      ad: 'tenant koda gömülünce',
      etiket: 'TENANT',
      uygula: (k) => ({ ...k, index: boz(k.index, "Deno.env.get('DEFAULT_TENANT_ID') || ''", "Deno.env.get('DEFAULT_TENANT_ID') || 'd3b07384-d113-495f-a558-8c38634e0000'") }),
    },
    {
      ad: 'tenant denetimi 500 vermeyince',
      etiket: 'TENANT',
      uygula: (k) => ({ ...k, index: boz(k.index, "!UUID_DESENI.test(tenantId)) {", '!SUPABASE_URL) {') }),
    },
    {
      ad: 'x-real-ip okununca',
      etiket: 'IP',
      uygula: (k) => ({ ...k, anahtar: boz(k.anahtar, "const cf = (basliklar.get('cf-connecting-ip') ?? '').trim()", "const cf = (basliklar.get('cf-connecting-ip') ?? basliklar.get('x-real-ip') ?? '').trim()") }),
    },
    {
      ad: 'x-forwarded-for ilk öğe alınınca',
      etiket: 'IP',
      uygula: (k) => ({ ...k, anahtar: boz(k.anahtar, 'zincir[zincir.length - 1]', 'zincir[0]') }),
    },
    {
      ad: 'IP "doğrulanmadı" işareti silinince',
      etiket: 'IP',
      uygula: (k) => ({ ...k, index: k.index.replace(/KISMEN ÖLÇÜLDÜ/g, 'ölçüldü').replace(/DOĞRULANMADI/g, 'doğrulandı') }),
    },
    {
      ad: 'UPDATE başka kolona dokununca',
      etiket: 'UPDATE',
      uygula: (k) => ({ ...k, index: boz(k.index, '.update({ bildirim_durumu: bildirimDurumu })', ".update({ bildirim_durumu: bildirimDurumu, durum: 'kapandi' })") }),
    },
    {
      ad: 'müşteriye e-posta gidince',
      etiket: 'MUSTERI_EPOSTA',
      uygula: (k) => ({ ...k, index: boz(k.index, 'to: [bildirimEposta],', 'to: [bildirimEposta, veri.eposta ?? bildirimEposta],') }),
    },
    {
      ad: 'sayaç anahtarı HMAC yerine ham e-posta olunca',
      etiket: 'HMAC',
      uygula: (k) => ({ ...k, index: boz(k.index, "await sayacAnahtari(hmacSirri, 'satis-talep-eposta', eposta)", "'satis-talep-eposta:' + eposta") }),
    },
    {
      ad: 'HMAC yerine düz SHA-256 özeti olunca',
      etiket: 'HMAC',
      uygula: (k) => ({ ...k, anahtar: k.anahtar + "\nexport const duz = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))\n" }),
    },
    {
      ad: 'HMAC sırrı yokken 503 verilmeyince',
      etiket: 'HMAC',
      uygula: (k) => ({ ...k, index: boz(k.index, "return json({ error: 'hmac_sirri_eksik' }, 503, cors)", "return json({ error: 'hmac_sirri_eksik' }, 200, cors)") }),
    },
    {
      ad: 'HMAC sırrı uzunluk eşiği 32 yerine 1 olunca',
      etiket: 'HMAC',
      uygula: (k) => ({ ...k, index: boz(k.index, 'HMAC_SIRRI_EN_AZ = 32', 'HMAC_SIRRI_EN_AZ = 1') }),
    },
    {
      ad: 'kiracı yazım tavanı kaldırılınca',
      etiket: 'KIRACI_TAVAN',
      uygula: (k) => ({ ...k, index: boz(k.index, '`${kiraciOnek}:${tenantId}`', '`satis-talep-kiraci-x:${tenantId}`') }),
    },
    {
      ad: 'kiracı tavanı aşılınca 429 verilmeyince',
      etiket: 'KIRACI_TAVAN',
      uygula: (k) => ({ ...k, index: boz(k.index, "if (!kiraci.allowed) {\n        await damgayiGeriAl()\n        return json({ error: 'cok_fazla_istek' }, 429, cors)\n      }", 'void kiraci') }),
    },
    {
      ad: 'kiracı tavanı 429 verirken damgayı geri almayınca',
      etiket: 'KIRACI_TAVAN',
      uygula: (k) => ({ ...k, index: boz(k.index, "if (!kiraci.allowed) {\n        await damgayiGeriAl()\n", 'if (!kiraci.allowed) {\n') }),
    },
    {
      ad: 'geri arama için ayrı kiracı tavanı anahtarı kalkınca',
      etiket: 'KIRACI_TAVAN',
      uygula: (k) => ({ ...k, index: boz(k.index, "geriArama ? 'satis-talep-kiraci-yazim-geri' : 'satis-talep-kiraci-yazim-teklif'", "'satis-talep-kiraci-yazim-teklif'") }),
    },
    {
      ad: 'kiracı tavanı doğrulamadan/damgadan ÖNCEYE (hız limiti bloğuna) alınınca',
      etiket: 'KIRACI_SIRA',
      uygula: (k) => ({
        ...k,
        index: boz(
          k.index,
          '  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } })\n',
          "  try {\n    const kiraciOnek = 'satis-talep-kiraci-yazim-teklif'\n    await checkRateLimit(`${kiraciOnek}:${tenantId}`, SUPABASE_URL, SERVICE_ROLE, { limit: 200, windowSec: SAAT_SN })\n  } catch {\n    return json({ error: 'x' }, 503, cors)\n  }\n  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } })\n",
        ),
      }),
    },
    {
      ad: 'IPv6 /56 kaba kovası kalkınca (anahtar.ts)',
      etiket: 'IP56',
      uygula: (k) => ({ ...k, anahtar: boz(k.anahtar, '::/56', '::/64') }),
    },
    {
      ad: 'IPv6 /56 sayacı uçtan çıkarılınca',
      etiket: 'IP56',
      uygula: (k) => ({ ...k, index: boz(k.index, "'satis-talep-geri-ip56' : 'satis-talep-ip56'", "'satis-talep-geri-ip' : 'satis-talep-ip'") }),
    },
    {
      ad: 'fail-closed dalı Sentry\'ye haber vermeyince',
      etiket: 'FAILCLOSED_GORUNUR',
      uygula: (k) => ({ ...k, index: boz(k.index, "await sentryBildir('saklama_ayari_eksik', 'satis-talep-guest: saklama_ayari_eksik')", 'void 0') }),
    },
    {
      ad: 'uçta doğrudan (sınırsız) Sentry çağrısı eklenince',
      etiket: 'SENTRY',
      uygula: (k) => ({ ...k, index: boz(k.index, "    await sentryBildir('hmac_sirri_eksik', 'satis-talep-guest: hmac_sirri_eksik')", "    await sentryCaptureMessage('satis-talep-guest: hmac_sirri_eksik', 'error', { kod: 'hmac_sirri_eksik' })") }),
    },
    {
      ad: 'Sentry sarmalayıcısı kalkınca (ham sentryCaptureMessage atanınca)',
      etiket: 'SENTRY',
      uygula: (k) => ({ ...k, index: boz(k.index, 'const sentryBildir = sinirliSentry(sentryCaptureMessage)', 'const sentryBildir = async (a: string, m: string) => sentryCaptureMessage(m, "error", { kod: a })') }),
    },
    {
      ad: 'Sentry 5 dakikada bir sınırı kalkınca',
      etiket: 'SENTRY',
      uygula: (k) => ({ ...k, sentry: boz(k.sentry, 'if (onceki !== undefined && t - onceki < aralikMs) return', '') }),
    },
    {
      ad: 'Sentry bekleme sınırı (2 sn) uzayınca',
      etiket: 'SENTRY',
      uygula: (k) => ({ ...k, sentry: boz(k.sentry, 'SENTRY_BEKLEME_MS = 2000', 'SENTRY_BEKLEME_MS = 60000') }),
    },
    {
      ad: 'Sentry zaman aşımı yarışı kalkınca (yanıt bekler)',
      etiket: 'SENTRY',
      uygula: (k) => ({ ...k, sentry: boz(k.sentry, 'await Promise.race([', 'await Promise.all([') }),
    },
    {
      ad: 'IPv6 /64 indirgemesi kalkınca',
      etiket: 'IP64',
      uygula: (k) => ({ ...k, anahtar: boz(k.anahtar, "::/64", "::/128") }),
    },
    {
      ad: 'IPv4-eşlenmiş indirgeme kalkınca',
      etiket: 'IP64',
      uygula: (k) => ({ ...k, anahtar: boz(k.anahtar, 'n[6] >> 8', 'n[6] >> 7') }),
    },
    {
      ad: 'service_role başka dosyaya sızınca',
      etiket: 'SERVICE_ROLE',
      uygula: (k) => ({ ...k, bildirim: k.bildirim + "\nexport const sizinti = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')\n" }),
    },
    {
      ad: 'ikinci INSERT eklenince',
      etiket: 'TEK_INSERT',
      uygula: (k) => ({ ...k, index: boz(k.index, "    const talepId = String((kayit as { id: string }).id)", "    await supabase.from('satis_talep').insert({ tenant_id: tenantId })\n    const talepId = String((kayit as { id: string }).id)") }),
    },
    {
      ad: 'log satırına kişisel veri girince',
      etiket: 'LOG',
      uygula: (k) => ({ ...k, index: boz(k.index, "console.error('satis-talep-guest: hiz limiti olculemedi')", "console.error('satis-talep-guest: hiz limiti olculemedi', veri.eposta)") }),
    },
    {
      ad: 'config.toml verify_jwt true olunca',
      etiket: 'CONFIG',
      uygula: (k) => ({ ...k, config: boz(k.config, /(\[functions\."satis-talep-guest"\]\s*\nverify_jwt\s*=\s*)false/, '$1true') }),
    },
    {
      ad: 'config.toml bloğu silinince',
      etiket: 'CONFIG',
      uygula: (k) => ({ ...k, config: boz(k.config, '[functions."satis-talep-guest"]', '[functions."baska-uc"]') }),
    },
    {
      ad: 'eski uca dokunulunca',
      etiket: 'ESKI_UC',
      uygula: (k) => ({ ...k, index: k.index + "\nconst x = 'venthub_quotes'\n" }),
    },
  ]

  for (const s of SABOTAJLAR) {
    it(s.ad, () => {
      const bozuk = s.uygula(TEMIZ)
      const ihlal = denetle(bozuk)
      expect(ihlal.some((i) => i.startsWith(`[${s.etiket}]`)), `kör kapı: ${s.ad} → ${JSON.stringify(ihlal)}`).toBe(true)
    })
  }
})

// ── uç sınırları ↔ migration CHECK'leri (kopya sapmasın) ────────────────────────────────────────────────────────────

const MIG = oku(path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'))
  .split('\n')
  .filter((l) => !/^\s*--/.test(l))
  .join('\n')

function migrasyonUzunluklari(): Record<string, number> {
  const cikti: Record<string, number> = {}
  for (const m of MIG.matchAll(/char_length\((\w+)\)\s*(?:<=|between 1 and)\s*(\d+)/g)) cikti[m[1]] = Number(m[2])
  return cikti
}

describe('INV-SATIS-TALEP-2 · uç doğrulama sınırları = tablo CHECK sınırları', () => {
  const DB = migrasyonUzunluklari()

  it('metin uzunlukları birebir aynı', () => {
    expect(DB.ad).toBe(SINIR.ad)
    expect(DB.eposta).toBe(SINIR.eposta)
    expect(DB.telefon).toBe(SINIR.telefon)
    expect(DB.firma).toBe(SINIR.firma)
    expect(DB.rol).toBe(SINIR.rol)
    expect(DB.il).toBe(SINIR.il)
    expect(DB.proje_adi).toBe(SINIR.projeAdi)
    expect(DB.ek_not).toBe(SINIR.ekNot)
    expect(DB.ihtiyac).toBe(SINIR.ihtiyac)
    expect(DB.kvkk_aydinlatma_surumu).toBe(SINIR.kvkkSurum)
  })

  it('kümelerin en uzun değeri tablo sütun sınırının altında', () => {
    const enUzun = (l: readonly string[]) => Math.max(...l.map((x) => Array.from(x).length))
    expect(enUzun(ROLLER)).toBeLessThanOrEqual(DB.rol)
    expect(enUzun(ILLER)).toBeLessThanOrEqual(DB.il)
    expect(enUzun(PROJE_DURUMLARI)).toBeLessThanOrEqual(DB.proje_durumu)
    expect(enUzun(ZAMANLAR)).toBeLessThanOrEqual(DB.zaman)
    expect(enUzun(EVET_HAYIR)).toBeLessThanOrEqual(DB.muadil)
    expect(enUzun(EVET_HAYIR)).toBeLessThanOrEqual(DB.montaj)
    expect(enUzun(SIKLIKLAR)).toBeLessThanOrEqual(DB.siklik)
  })

  it('telefon deseni, kalem sayısı, jsonb ve dizi sınırları aynı', () => {
    expect(MIG).toContain(`telefon ~ '${TELEFON_DESENI.source}'`)
    expect(MIG).toMatch(new RegExp(`jsonb_array_length\\(urunler\\) between 1 and ${SINIR.kalem}\\b`))
    const urunlerSiniri = Number(/octet_length\(urunler::text\) <= (\d+)/.exec(MIG)?.[1])
    expect(urunlerSiniri).toBeGreaterThan(SINIR.urunlerJson)
    const teknikSiniri = Number(/octet_length\(teknik::text\) <= (\d+)/.exec(MIG)?.[1])
    expect(teknikSiniri).toBe(1024)
    expect(Number(/cardinality\(sektorler\) <= (\d+)/.exec(MIG)?.[1])).toBe(SEKTORLER.length)
    // teknik en kötü hâli: debi + basınç dört baytlık karakterlerle + ses
    const enKotuTeknik = JSON.stringify({ debi: '😀'.repeat(SINIR.teknikDeger), basinc: '😀'.repeat(SINIR.teknikDeger), ses: 'cok-sessiz' })
    expect(new TextEncoder().encode(enKotuTeknik).length).toBeLessThan(teknikSiniri)
  })

  it('dönüş kanalı kümesi tablo CHECK kümesiyle aynı', () => {
    const m = /donus_kanallari <@ array\[([^\]]+)\]/.exec(MIG)
    expect(m, 'kanal kümesi CHECK bulunamadı').not.toBeNull()
    const kume = [...(m?.[1] ?? '').matchAll(/'([^']+)'/g)].map((x) => x[1])
    expect([...kume].sort()).toEqual([...KANALLAR].sort())
  })

  it('saklama: tablo kısıtı 120 ay üst sınırını koyar (uç ayarı 1..120 ile sınırlar)', () => {
    expect(MIG).toMatch(/saklama_bitis <= kvkk_onay_zamani \+ interval '120 months'/)
  })
})

// ── il / sektör / rol / seçenek kümeleri ↔ apps/site formu (eşitlik ölçülür, kopya sapmasın) ──────────────────────────

const VERI = agac('veri.ts', oku(path.join(KOK, 'apps/site/lib/teklif/form/veri.ts')))
const FORM = agac('form-durumu.ts', oku(path.join(KOK, 'apps/site/lib/teklif/form/form-durumu.ts')))

function dizi(sf: ts.SourceFile, ad: string): ts.ArrayLiteralExpression {
  let bulunan: ts.ArrayLiteralExpression | null = null
  gez(sf, (n) => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== ad || !n.initializer) return
    let v: ts.Expression = n.initializer
    while (ts.isAsExpression(v) || ts.isParenthesizedExpression(v)) v = v.expression
    if (ts.isArrayLiteralExpression(v)) bulunan = v
  })
  if (!bulunan) throw new Error(`${ad} dizisi bulunamadı (kaynak yeniden adlandırıldı mı?)`)
  return bulunan
}

function dizgeDizisi(sf: ts.SourceFile, ad: string): string[] {
  return dizi(sf, ad).elements.map((e) => {
    if (!ts.isStringLiteral(e)) throw new Error(`${ad}: dizge olmayan öğe`)
    return e.text
  })
}

function birlesim(sf: ts.SourceFile, ad: string): string[] {
  let t: ts.TypeNode | null = null
  gez(sf, (n) => {
    if (ts.isTypeAliasDeclaration(n) && n.name.text === ad) t = n.type
  })
  if (!t) throw new Error(`${ad} türü bulunamadı`)
  return birlesimDegerleri(t)
}

function birlesimDegerleri(t: ts.TypeNode): string[] {
  const parcalar = ts.isUnionTypeNode(t) ? [...t.types] : [t]
  return parcalar.flatMap((p) => (ts.isLiteralTypeNode(p) && ts.isStringLiteral(p.literal) ? [p.literal.text] : []))
}

describe('INV-SATIS-TALEP-2 · kümeler apps/site formuyla AYNI (il, sektör, rol, seçenekler)', () => {
  it('il: 81 ilin tamamı, aynı yazım ve sıra', () => {
    expect([...ILLER]).toEqual(dizgeDizisi(VERI, 'ILLER'))
  })

  it('sektör kimlikleri: aynı küme ve sıra', () => {
    const formdaki = dizi(VERI, 'SEKTORLER').elements.map((e) => {
      if (!ts.isObjectLiteralExpression(e)) throw new Error('SEKTORLER: nesne olmayan öğe')
      const id = e.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText(VERI) === 'id')
      if (!id || !ts.isStringLiteral(id.initializer)) throw new Error('SEKTORLER: id yok')
      return id.initializer.text
    })
    expect([...SEKTORLER]).toEqual(formdaki)
  })

  it('rol, proje durumu, zaman, kanal, evet/hayır, ses, sıklık kümeleri aynı', () => {
    expect([...ROLLER]).toEqual(dizgeDizisi(FORM, 'ROLLER'))
    expect([...PROJE_DURUMLARI].sort()).toEqual(birlesim(FORM, 'ProjeDurumu').sort())
    expect([...ZAMANLAR].sort()).toEqual(birlesim(FORM, 'ZamanSecimi').sort())
    expect([...KANALLAR].sort()).toEqual(birlesim(FORM, 'DonusKanali').sort())
    expect([...EVET_HAYIR].sort()).toEqual(birlesim(FORM, 'EvetHayir').sort())
    expect([...SES_SINIRLARI].sort()).toEqual(birlesim(FORM, 'SesSiniri').sort())
    let siklik: string[] = []
    gez(FORM, (n) => {
      if (ts.isPropertySignature(n) && n.name.getText(FORM) === 'siklik' && n.type) siklik = birlesimDegerleri(n.type)
    })
    expect([...SIKLIKLAR].sort()).toEqual(siklik.sort())
  })

  it('sabotaj: kümeden bir değer düşünce eşitlik KIRMIZI olur', () => {
    const eksik = ILLER.slice(1)
    expect(eksik).not.toEqual(dizgeDizisi(VERI, 'ILLER'))
    expect([...SEKTORLER].reverse()).not.toEqual(dizi(VERI, 'SEKTORLER').elements.map((e) => e.getText(VERI)))
  })
})
