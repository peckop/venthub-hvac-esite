// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  anahtarFarki,
  KUPON_ALTYAPI_HATALARI,
  KUPON_ISTEGI_ALANLARI,
  KUPON_RED_SEBEPLERI,
  KUPON_YANITI_ALANLARI,
} from '@/lib/sozlesme/edgeSozlesmeleri'

/**
 * INV-SOZLESME-KUPON-1 · kupon sözleşmesi (ALT-126, OPS-180 §7 madde 4).
 *
 * Edge ayağı DAVRANIŞLA ölçülür: `supabase/functions/apply-coupon/index.ts` gerçek haliyle yüklenir,
 * `Deno.serve`'e verilen işleyici yakalanır, veritabanı ve hız limiti çağrıları sahte `fetch` ile
 * cevaplanır. Geçerli, süresi dolmuş, bulunamayan ve biçimsiz kod yolları uca gerçek istekle sorulur.
 * İstemci ayağı (`src/hooks/useCheckoutCoupon.ts`, vitrin değil) kaynak olarak okunur: gönderdiği gövde
 * ve okuduğu yanıt alanları şemadadır. Vitrin (src/views, src/components) import EDİLMEZ.
 */

const KOK = path.resolve(__dirname, '../../..')
const EDGE_YOLU = path.join(KOK, 'supabase/functions/apply-coupon/index.ts')
const EDGE = fs.readFileSync(EDGE_YOLU, 'utf8')
const HOOK = fs.readFileSync(path.join(KOK, 'src/hooks/useCheckoutCoupon.ts'), 'utf8')

type Isleyici = (req: Request) => Promise<Response>
type KuponSatiri = Record<string, unknown>

const GUN = 86_400_000
const KUPONLAR: Record<string, KuponSatiri> = {
  YUZDE10: {
    code: 'YUZDE10', discount_type: 'percentage', discount_value: 10, minimum_order_amount: null,
    valid_from: null, valid_until: new Date(Date.now() + GUN).toISOString(), is_active: true, usage_limit: null, used_count: 0,
  },
  ESKI10: {
    code: 'ESKI10', discount_type: 'percentage', discount_value: 10, minimum_order_amount: null,
    valid_from: null, valid_until: new Date(Date.now() - GUN).toISOString(), is_active: true, usage_limit: null, used_count: 0,
  },
  // STS-87 PR-2: tek yanıt kolları. Her biri ayrı bir "uygulanamaz" nedeni; dışarıdan hepsi AYNI görünmeli.
  PASIF10: {
    code: 'PASIF10', discount_type: 'percentage', discount_value: 10, minimum_order_amount: null,
    valid_from: null, valid_until: null, is_active: false, usage_limit: null, used_count: 0,
  },
  LIMIT10: {
    code: 'LIMIT10', discount_type: 'percentage', discount_value: 10, minimum_order_amount: null,
    valid_from: null, valid_until: null, is_active: true, usage_limit: 5, used_count: 5,
  },
  ALTSINIR: {
    code: 'ALTSINIR', discount_type: 'percentage', discount_value: 10, minimum_order_amount: 5000,
    valid_from: null, valid_until: null, is_active: true, usage_limit: null, used_count: 0,
  },
  SIFIR: {
    code: 'SIFIR', discount_type: 'fixed_amount', discount_value: 0, minimum_order_amount: null,
    valid_from: null, valid_until: null, is_active: true, usage_limit: null, used_count: 0,
  },
  // Başka kiracının kuponu: kiracı süzgeci yoksa bu kod da geçerli görünür.
  BASKA10: {
    code: 'BASKA10', discount_type: 'percentage', discount_value: 10, minimum_order_amount: null,
    valid_from: null, valid_until: null, is_active: true, usage_limit: null, used_count: 0,
    tenant_id: '00000000-0000-4000-8000-000000000002',
  },
}
const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'

/** Kuponlar tablosuna giden isteklerin `tenant_id` süzgeçleri (STS-87: kiracı süzgeci). */
let kuponSuzgecleri: Array<string | null> = []

/** Hız limiti RPC taklidi: normal / `allowed:false` / 200 + boş dizi (STS-60). RPC'ye giden `p_key`ler kaydedilir (STS-59). */
let rpcModu: 'ok' | 'ret' | 'bos' | 'hata' | 'firlat' = 'ok'
let rpcAnahtarlari: string[] = []

/** PostgREST + hız limiti RPC taklidi. Yalnız apply-coupon'un çağırdığı iki adres cevaplanır. */
async function sahteFetch(girdi: RequestInfo | URL, secenek?: RequestInit): Promise<Response> {
  const url = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
  if (url.pathname.endsWith('/rpc/bump_rate_limit')) {
    rpcAnahtarlari.push((JSON.parse(String(secenek?.body)) as { p_key: string }).p_key)
    if (rpcModu === 'bos') return Response.json([])
    if (rpcModu === 'hata') return new Response('x', { status: 500 })
    if (rpcModu === 'firlat') throw new Error('fetch failed ayse.gizli@example.com')
    const reset_at = new Date(Date.now() + 60_000).toISOString()
    return Response.json([rpcModu === 'ret' ? { allowed: false, remaining: 0, reset_at } : { allowed: true, remaining: 59, reset_at }])
  }
  if (url.pathname.endsWith('/rest/v1/coupons')) {
    const kod = (url.searchParams.get('code') ?? '').replace(/^eq\./, '')
    const suzgec = url.searchParams.get('tenant_id')
    kuponSuzgecleri.push(suzgec)
    const aday = KUPONLAR[kod]
    // Gerçek PostgREST gibi: süzgeç VARSA yalnız o kiracının satırı döner; yoksa kiracıya bakılmaz.
    const adayKiraci = (aday?.tenant_id as string | undefined) ?? KIRACI
    const satir = aday && (suzgec === null || suzgec === `eq.${adayKiraci}`) ? aday : undefined
    const basliklar = new Headers(secenek?.headers ?? (girdi instanceof Request ? girdi.headers : undefined))
    const tekNesne = (basliklar.get('accept') ?? '').includes('vnd.pgrst.object')
    if (tekNesne) {
      return satir
        ? Response.json(satir)
        : Response.json({ code: 'PGRST116', message: 'no rows' }, { status: 406 })
    }
    return Response.json(satir ? [satir] : [])
  }
  throw new Error(`beklenmeyen fetch: ${url.href}`)
}

/**
 * Edge kaynağını geçici dizine yazar; yalnız İKİ içe aktarma belirteci yerel dosyaya çevrilir
 * (esm.sh supabase-js → depodaki paket, `../_shared/rate_limit.ts` ve `../_shared/istemci_ip.ts` → depodaki dosya). Gövde
 * BAYT BAYT aynıdır. Niçin kopya: dinamik içe aktarmada vitest dönüşümü devreye girmiyor, modül
 * Node'a (tip ayıklamalı yerel TS) gidiyor ve https belirtecini çözemiyor — ilk yazışta ölçüldü.
 */
function nodeKopyasi(ad: string, metin: string): string {
  if (!tmp) tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kupon-sozlesme-'))
  const supabaseJs = pathToFileURL(createRequire(path.join(KOK, 'package.json')).resolve('@supabase/supabase-js')).href
  const paylasilan = pathToFileURL(path.join(KOK, 'supabase/functions/_shared')).href
  const cevrilmis = metin
    .replace(/'https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+'/, `'${supabaseJs}'`)
    // Ortak yardımcılar (rate_limit, istemci_ip, maske, cors, origins ...) depodaki dosyaya çevrilir.
    .replace(/(['"])\.\.\/_shared\/([\w.]+)\1/g, `'${paylasilan}/$2'`)
  if (cevrilmis.includes('esm.sh') || cevrilmis.includes("'../_shared/")) {
    throw new Error('apply-coupon yeni bir uzak/göreli içe aktarma eklemiş: nodeKopyasi güncellenmeli')
  }
  const yol = path.join(tmp, `${ad}.mts`)
  fs.writeFileSync(yol, cevrilmis)
  return yol
}

/** Edge ortam değişkenleri taklidi (işleyici ortamı İSTEK anında okur: sınanan kol için kurulup sonra varsayılana dönülür). */
const VARSAYILAN_ORTAM: Record<string, string> = {
  SUPABASE_URL: 'https://ornek.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-anahtari',
  ALLOWED_ORIGINS: '',
}
function ortamKur(ortam: Record<string, string> = {}, serve?: (f: Isleyici) => void) {
  const tam = { ...VARSAYILAN_ORTAM, ...ortam }
  vi.stubGlobal('Deno', { serve: serve ?? (() => {}), env: { get: (k: string) => tam[k] } })
}

async function isleyiciYukle(dosya: string, ortam: Record<string, string> = {}): Promise<Isleyici> {
  let yakalanan: Isleyici | null = null
  ortamKur(ortam, (f) => {
    yakalanan = f
  })
  await import(/* @vite-ignore */ pathToFileURL(dosya).href)
  if (!yakalanan) throw new Error('Deno.serve çağrılmadı')
  return yakalanan
}

const istek = (govde: unknown, ekBasliklar: Record<string, string> = {}) =>
  new Request('https://ornek.supabase.co/functions/v1/apply-coupon', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://venthub.com.tr', ...ekBasliklar },
    body: JSON.stringify(govde),
  })

async function sor(isleyici: Isleyici, govde: unknown, ekBasliklar: Record<string, string> = {}) {
  const r = await isleyici(istek(govde, ekBasliklar))
  return { durum: r.status, govde: (await r.json()) as Record<string, unknown> }
}

/** Günlük çağrılarını metne çevirir; `JSON.stringify(Error)` `{}` verir (kör nokta), bu yüzden mesaj ve yığın açıkça eklenir. */
const gunlukMetni = (cagrilar: unknown[][]): string =>
  cagrilar
    .flat()
    .map((a) => (a instanceof Error ? `${a.name}: ${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : JSON.stringify(a)))
    .join('\n')

const literaller = (kaynak: string, alan: string) =>
  [...new Set([...kaynak.matchAll(new RegExp(`${alan}:\\s*'(\\w+)'`, 'g'))].map((m) => m[1]))]

function edgeStatikFarklar(kaynak: string) {
  return {
    redSebepleri: anahtarFarki(literaller(kaynak, 'reason'), KUPON_RED_SEBEPLERI),
    altyapiHatalari: anahtarFarki(literaller(kaynak, 'error'), KUPON_ALTYAPI_HATALARI),
    okunanGovde: anahtarFarki([...new Set([...kaynak.matchAll(/\bbody\??\.(\w+)/g)].map((m) => m[1]))], KUPON_ISTEGI_ALANLARI),
    yanitTipi: anahtarFarki(
      [...(kaynak.match(/type ApplyCouponResp = \{([^}]*)\}/)?.[1] ?? '').matchAll(/(\w+)\??\s*:/g)].map((m) => m[1]),
      KUPON_YANITI_ALANLARI,
    ),
  }
}

const TEMIZ = { eksik: [], fazla: [] }
let gercek: Isleyici
let tmp = ''

beforeAll(async () => {
  vi.stubGlobal('fetch', sahteFetch)
  gercek = await isleyiciYukle(nodeKopyasi('gercek', EDGE))
})

afterAll(() => {
  vi.unstubAllGlobals()
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
})

describe('INV-SOZLESME-KUPON-1 · apply-coupon davranışı ortak şemaya uyar', () => {
  it('geçerli yüzde kupon: 200, valid=true, indirim ve son tutar doğru, alanlar şemada', async () => {
    const { durum, govde } = await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
    expect(durum).toBe(200)
    expect(govde).toEqual({ valid: true, discount_amount: 100, final_total: 900, normalized_code: 'YUZDE10' })
    expect(anahtarFarki(Object.keys(govde), KUPON_YANITI_ALANLARI).fazla).toEqual([])
  })

  it('süresi dolmuş kupon: TEK yanıt (200, valid=false, reason=invalid_code; indirim alanı YOK)', async () => {
    const { durum, govde } = await sor(gercek, { code: 'ESKI10', subtotal: 1000 })
    expect(durum).toBe(200)
    expect(govde).toEqual({ valid: false, reason: 'invalid_code' })
  })

  it('bulunamayan kupon: süresi dolmuşla AYNI tek yanıt', async () => {
    const { durum, govde } = await sor(gercek, { code: 'YOKBOYLE', subtotal: 1000 })
    expect(durum).toBe(200)
    expect(govde).toEqual({ valid: false, reason: 'invalid_code' })
  })

  it('biçimsiz kod ve geçersiz ara toplam: 400, şemadaki sebeplerle', async () => {
    expect(await sor(gercek, { code: 'ab', subtotal: 1000 })).toEqual({ durum: 400, govde: { valid: false, reason: 'invalid_code' } })
    expect(await sor(gercek, { code: 'YUZDE10', subtotal: 0 })).toEqual({ durum: 400, govde: { valid: false, reason: 'invalid_subtotal' } })
  })

  it('Edge kaynağındaki her red sebebi ve altyapı hatası şemada, şemadaki her değer kaynakta', () => {
    expect(edgeStatikFarklar(EDGE)).toEqual({ redSebepleri: TEMIZ, altyapiHatalari: TEMIZ, okunanGovde: TEMIZ, yanitTipi: TEMIZ })
  })
})

describe('INV-SOZLESME-KUPON-3 · hız sınırı kolu (STS-59/60)', () => {
  beforeEach(() => {
    rpcModu = 'ok'
    rpcAnahtarlari = []
  })
  afterEach(() => {
    rpcModu = 'ok'
    vi.restoreAllMocks()
  })

  it('allowed:false: 429 rate_limited, kupon sorgusuna geçilmez', async () => {
    rpcModu = 'ret'
    const { durum, govde } = await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
    expect(durum).toBe(429)
    expect(govde).toEqual({ error: 'rate_limited' })
  })

  it.each([
    ['RPC 200 + boş dizi', 'bos'],
    ['RPC 500', 'hata'],
  ] as const)('%s: sayaç ölçülemedi → 503 + {valid:false, reason} (fail-closed, OPS kararı), kupon sorgusuna GEÇİLMEZ, konsola yazılır', async (_ad, mod) => {
    rpcModu = mod
    kuponSuzgecleri = []
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { durum, govde } = await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
    expect(durum).toBe(503)
    expect(govde).toEqual({ valid: false, reason: 'internal' })
    expect(kuponSuzgecleri).toEqual([])
    expect(hata.mock.calls.some((c) => String(c[0]).includes('rate_limit'))).toBe(true)
  })

  it('sayaç çağrısı istisna fırlatınca: 503 ve günlükte HAM e-posta yok (maskeli özet)', async () => {
    rpcModu = 'firlat'
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { durum } = await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
    expect(durum).toBe(503)
    const gunluk = gunlukMetni(hata.mock.calls)
    expect(gunluk).toContain('rate_limit')
    expect(gunluk).not.toContain('ayse.gizli@example.com')
  })

  it('p_key istemcinin yazabildiği başlıklardan bağımsız: cf sabitken x-real-ip ve XFF ilk öğesi değişse de AYNI', async () => {
    const anahtar = async (ek: Record<string, string>) => {
      rpcAnahtarlari = []
      await sor(gercek, { code: 'YUZDE10', subtotal: 1000 }, ek)
      return rpcAnahtarlari[0]
    }
    const taban = await anahtar({ 'cf-connecting-ip': '203.0.113.7' })
    expect(taban).toBe('coupon:203.0.113.7')
    expect(await anahtar({ 'cf-connecting-ip': '203.0.113.7', 'x-real-ip': '9.9.9.9' })).toBe(taban)
    expect(await anahtar({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '8.8.8.8, 7.7.7.7' })).toBe(taban)
    // cf yokken XFF SON öğe esas; sahte ilk öğe etkisiz
    const a = await anahtar({ 'x-forwarded-for': '1.1.1.1, 192.0.2.9', 'x-real-ip': '5.5.5.5' })
    expect(a).toBe('coupon:192.0.2.9')
    expect(await anahtar({ 'x-forwarded-for': '2.2.2.2, 192.0.2.9' })).toBe(a)
    // IPv6: aynı /64 aynı kova
    expect(await anahtar({ 'cf-connecting-ip': '2001:db8:1:2::1' })).toBe(await anahtar({ 'cf-connecting-ip': '2001:db8:1:2:ffff::9' }))
  })
})

describe('INV-SOZLESME-KUPON-4 · tek yanıt ve kiracı süzgeci (STS-87 PR-2)', () => {
  beforeEach(() => {
    rpcModu = 'ok'
    kuponSuzgecleri = []
  })

  it.each([
    ['var olmayan kod', 'YOKBOYLE', 1000],
    ['süresi dolmuş', 'ESKI10', 1000],
    ['pasif', 'PASIF10', 1000],
    ['kullanım limiti dolmuş', 'LIMIT10', 1000],
    ['alt sınırın altında', 'ALTSINIR', 1000],
    ['sıfır indirim', 'SIFIR', 1000],
    ['başka kiracının kuponu', 'BASKA10', 1000],
  ] as const)('%s: dışarıdan AYNI durum ve AYNI gövde (kodun varlığı sızmaz)', async (_ad, kod, araToplam) => {
    const { durum, govde } = await sor(gercek, { code: kod, subtotal: araToplam })
    expect({ durum, govde }).toEqual({ durum: 200, govde: { valid: false, reason: 'invalid_code' } })
  })

  it('alt sınırın ÜSTÜNDE aynı kupon geçerlidir (tek yanıt yalnız reddi örter)', async () => {
    const { durum, govde } = await sor(gercek, { code: 'ALTSINIR', subtotal: 6000 })
    expect(durum).toBe(200)
    expect(govde).toMatchObject({ valid: true, normalized_code: 'ALTSINIR' })
  })

  it('kupon sorgusu kiracı süzgeciyle gider: tenant_id=eq.<varsayılan kiracı> (gövdeden/başlıktan ALINMAZ)', async () => {
    await sor(gercek, { code: 'YUZDE10', subtotal: 1000, tenant_id: '00000000-0000-4000-8000-000000000002' }, { 'x-tenant-id': 'baska' })
    expect(kuponSuzgecleri).toEqual([`eq.${KIRACI}`])
  })

  it('kiracı kaynağı sunucu ortamıdır (emsal: quote-request-guest): DEFAULT_TENANT_ID geçerli UUID ise o, değilse depodaki sabit', async () => {
    const DIGER = '00000000-0000-4000-8000-000000000002'
    try {
      ortamKur({ DEFAULT_TENANT_ID: DIGER })
      await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
      ortamKur({ DEFAULT_TENANT_ID: 'uuid-degil' })
      await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
      expect(kuponSuzgecleri).toEqual([`eq.${DIGER}`, `eq.${KIRACI}`])
    } finally {
      ortamKur()
    }
  })

  it('iç hata (kurulum istisnası): gövdede ham istisna metni (details) YOK; günlüğe maskeli düşer', async () => {
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    // Kiracı okuması istisna fırlatır ve mesajı kişisel veri taşır: dış catch'e düşer.
    vi.stubGlobal('Deno', {
      serve: () => {},
      env: {
        get: (k: string) => {
          if (k === 'DEFAULT_TENANT_ID') throw new Error('erisim reddedildi: ayse.gizli@example.com')
          return VARSAYILAN_ORTAM[k]
        },
      },
    })
    try {
      const { durum, govde } = await sor(gercek, { code: 'YUZDE10', subtotal: 1000 })
      expect(durum).toBe(500)
      expect(govde).toEqual({ valid: false, reason: 'internal' })
      expect(gunlukMetni(hata.mock.calls)).not.toContain('ayse.gizli@example.com')
      expect(hata.mock.calls.length).toBeGreaterThan(0)
    } finally {
      ortamKur()
      hata.mockRestore()
    }
  })
})

describe('INV-SOZLESME-KUPON-5 · köken denetimi liste boşken de KAPALI (STS-87 PR-2, STS-19 madde 4)', () => {
  const kokenIle = async (koken: string | null, ortam: Record<string, string> = {}, yontem = 'POST') => {
    ortamKur(ortam)
    try {
      const basliklar: Record<string, string> = { 'content-type': 'application/json' }
      if (koken !== null) basliklar.origin = koken
      const r = await gercek(
        new Request('https://ornek.supabase.co/functions/v1/apply-coupon', {
          method: yontem,
          headers: basliklar,
          body: yontem === 'POST' ? JSON.stringify({ code: 'YUZDE10', subtotal: 1000 }) : undefined,
        }),
      )
      return { durum: r.status, acao: r.headers.get('access-control-allow-origin'), metotlar: r.headers.get('access-control-allow-methods') }
    } finally {
      ortamKur()
    }
  }

  it.each([
    'https://evil.example',
    'https://venthub.com.tr.evil.example',
    'https://venthub-hvac-esite.evil.example',
    'https://x.yeni.venthub.com.tr',
    'null',
  ])('ALLOWED_ORIGINS boş + yabancı köken %s: 403, izin başlığı o kökeni YANSITMAZ', async (koken) => {
    const s = await kokenIle(koken)
    expect(s.durum).toBe(403)
    expect(s.acao).toBe('null')
  })

  it('köken başlığı hiç yoksa (liste boş): 403', async () => {
    expect((await kokenIle(null)).durum).toBe(403)
  })

  it.each([
    'https://venthub.com.tr',
    'https://www.venthub.com.tr',
    'https://yeni.venthub.com.tr',
    'https://venthub-hvac-esite.vercel.app',
  ])('ALLOWED_ORIGINS boş + kanonik/bilinen köken %s: kabul, izin başlığı o kökeni yansıtır', async (koken) => {
    const s = await kokenIle(koken)
    expect(s.durum).toBe(200)
    expect(s.acao).toBe(koken)
  })

  it('ortamdaki liste ve site adresi değişkenleri kabul edilir; listede olmayan hâlâ reddedilir', async () => {
    expect((await kokenIle('https://ozel.example', { ALLOWED_ORIGINS: 'https://ozel.example, https://baska.example' })).durum).toBe(200)
    expect((await kokenIle('https://site.example', { PUBLIC_SITE_URL: 'https://site.example' })).durum).toBe(200)
    expect((await kokenIle('https://evil.example', { ALLOWED_ORIGINS: 'https://ozel.example' })).durum).toBe(403)
  })

  it('preflight (OPTIONS): yabancı kökene izin başlığı verilmez; izinli kökene verilir; yöntem listesi POST, OPTIONS kalır', async () => {
    const kotu = await kokenIle('https://evil.example', {}, 'OPTIONS')
    expect(kotu.acao).toBe('null')
    const iyi = await kokenIle('https://venthub.com.tr', {}, 'OPTIONS')
    expect(iyi).toMatchObject({ durum: 204, acao: 'https://venthub.com.tr', metotlar: 'POST, OPTIONS' })
  })
})

describe('INV-SOZLESME-KUPON-2 · istemci (useCheckoutCoupon) şemaya uyar', () => {
  it('gönderdiği gövde = {code, subtotal}', () => {
    const m = HOOK.match(/body:\s*JSON\.stringify\(\{([^}]*)\}\)/)
    expect(m, 'istek gövdesi bulunamadı').not.toBeNull()
    const alanlar = m![1].split(',').map((p) => p.split(':')[0].trim()).filter(Boolean)
    expect(anahtarFarki(alanlar, KUPON_ISTEGI_ALANLARI)).toEqual(TEMIZ)
  })

  it('okuduğu yanıt alanları şemada (error = altyapı reddi gövdesi) ve başarıyı valid ile ölçer', () => {
    const okunan = [...new Set([...HOOK.matchAll(/\bjson\??\.(\w+)/g)].map((m) => m[1]))]
    expect(okunan.filter((a) => a !== 'error' && !(KUPON_YANITI_ALANLARI as readonly string[]).includes(a))).toEqual([])
    expect(HOOK).toMatch(/!resp\.ok \|\| !json\?\.valid/)
  })
})

describe('INV-SOZLESME-KUPON · sabotaj: bağ kopunca ölçüt KIRMIZI', () => {
  const boz = (eski: string, yeni: string) => {
    const b = EDGE.replace(eski, yeni)
    if (b === EDGE) throw new Error(`sabotaj hedefi bulunamadı: ${eski}`)
    return b
  }

  it('süre kontrolü kaldırılırsa süresi dolmuş kupon İNDİRİM verir (davranış kolu kırmızı)', async () => {
    const bozuk = await isleyiciYukle(nodeKopyasi('sabotaj-sure', boz('const endsOk = !row.valid_until ||', 'const endsOk = true ||')))
    const { govde } = await sor(bozuk, { code: 'ESKI10', subtotal: 1000 })
    expect(govde.valid).toBe(true)
  })

  it('Edge yeni bir red sebebi üretirse (şemada yok) statik kol kırmızı', () => {
    expect(edgeStatikFarklar(boz("reason: 'invalid_subtotal'", "reason: 'yok'")).redSebepleri).toEqual({ eksik: ['invalid_subtotal'], fazla: ['yok'] })
  })

  it('Edge gövdeden şemada olmayan alan okursa kırmızı', () => {
    expect(edgeStatikFarklar(boz('Number(body?.subtotal || 0)', 'Number(body?.total || 0)')).okunanGovde.fazla).toEqual(['total'])
  })
})
