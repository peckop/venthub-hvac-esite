// @vitest-environment node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `quote-request-guest` HATA GÜNLÜĞÜ (STS-87 PR-2, STS-19 madde 6): PostgREST hata nesnesi günlüğe
 * BÜTÜNÜYLE yazılmaz; yalnız `code` + `metniMaskele(message)` gider. `details`/`hint`/yığın alanları
 * girdi değeri (e-posta, kimlik) taşıyabilir. GERÇEK `index.ts` çalışır; Deno.serve, fetch ve supabase istemcisi taklittir.
 */

type Isleyici = (req: Request) => Promise<Response>
type Tablo = { data?: unknown; error?: unknown }

const KOK = path.resolve(__dirname, '../../../..')
const UC = path.join(KOK, 'supabase/functions/quote-request-guest/index.ts')
const URUN = '11111111-1111-4111-8111-111111111111'

/** Sızıntı belirteçleri: bunlar günlükte HAM görünürse test kırmızıdır. */
const DETAY = 'SIZINTI-DETAY-7731'
const IPUCU = 'SIZINTI-IPUCU-5520'
const EPOSTA = 'ayse.gizli@example.com'

const hataNesnesi = () => ({
  code: '23503',
  message: `insert or update violates foreign key (kisi ${EPOSTA})`,
  details: `Key (product_id)=(${DETAY}) is not present`,
  hint: IPUCU,
})

let tmp = ''
let tablolar: Record<string, Tablo>
let fetchHatasi: Error | null
/** Hız sayaçları sırayla: 1 = IP, 2 = e-posta, 3 = idempotency damgası. Hata bu sıradan itibaren fırlar. */
let fetchHataSirasi = 1
let fetchSayisi = 0
let isleyici: Isleyici
let hataCagrilari: unknown[][]

function nodeKopyasi(metin: string): string {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quote-guest-hata-'))
  const istemciYolu = path.join(tmp, 'sahte-supabase.mjs')
  // Zincirlenebilir + beklenebilir sahte sorgu kurucusu; sonuç tablo adına göre `globalThis.__STS87_TABLOLAR`dan gelir.
  fs.writeFileSync(
    istemciYolu,
    `export const createClient = () => ({
  from: (ad) => {
    const sonuc = () => Promise.resolve(globalThis.__STS87_TABLOLAR[ad] ?? { data: null, error: null })
    const kurucu = new Proxy(function () {}, {
      get: (_h, p) => (p === 'then' ? (a, b) => sonuc().then(a, b) : () => kurucu),
    })
    return kurucu
  },
})\n`,
  )
  const paylasilan = pathToFileURL(path.join(KOK, 'supabase/functions/_shared')).href
  const cevrilmis = metin
    .replace(/["']https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+["']/, `'${pathToFileURL(istemciYolu).href}'`)
    .replace(/(['"])\.\.\/_shared\//g, `$1${paylasilan}/`)
  if (/https:\/\/esm\.sh|["']npm:|['"]\.\.?\//.test(cevrilmis)) {
    throw new Error('quote-request-guest yeni bir uzak/göreli içe aktarma eklemiş: nodeKopyasi güncellenmeli')
  }
  const yol = path.join(tmp, 'quote-request-guest.mts')
  fs.writeFileSync(yol, cevrilmis)
  return yol
}

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    fetchSayisi += 1
    if (fetchHatasi && fetchSayisi >= fetchHataSirasi) throw fetchHatasi
    if (String(url).includes('/rest/v1/rpc/bump_rate_limit')) {
      return new Response(JSON.stringify([{ allowed: true, remaining: 5, reset_at: '2026-12-24T10:00:00.000Z' }]), { status: 200 })
    }
    throw new Error(`beklenmeyen fetch: ${String(url)}`)
  })
  let yakalanan: Isleyici | null = null
  vi.stubGlobal('Deno', {
    env: { get: (k: string) => ({ SUPABASE_URL: 'https://ornek.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-anahtari' })[k] },
    serve: (h: Isleyici) => {
      yakalanan = h
    },
  })
  await import(/* @vite-ignore */ pathToFileURL(nodeKopyasi(fs.readFileSync(UC, 'utf8'))).href)
  if (!yakalanan) throw new Error('Deno.serve çağrılmadı')
  isleyici = yakalanan
})

afterAll(() => {
  vi.unstubAllGlobals()
  delete (globalThis as Record<string, unknown>).__STS87_TABLOLAR
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
})

beforeEach(() => {
  tablolar = {
    products: { data: [{ id: URUN, name: 'Fan', status: 'active' }], error: null },
    venthub_quotes: { data: { id: 'teklif-1' }, error: null },
    venthub_quote_items: { data: null, error: null },
    rate_limits: { data: null, error: null },
  }
  ;(globalThis as Record<string, unknown>).__STS87_TABLOLAR = new Proxy({}, { get: (_t, p) => tablolar[String(p)] })
  fetchHatasi = null
  fetchHataSirasi = 1
  fetchSayisi = 0
  hataCagrilari = []
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    hataCagrilari.push(a)
  })
})

function istek(): Request {
  return new Request('https://ornek.supabase.co/functions/v1/quote-request-guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://venthub.com.tr' },
    body: JSON.stringify({
      contact: { name: 'Test Kişi', email: 'test@example.com', phone: '+905550000000' },
      kvkkOnay: true,
      source: 'pdp',
      items: [{ productId: URUN, qty: 1 }],
    }),
  })
}

/** Günlüğe giden her şeyi, nesne alanları dahil, tek metne çevirir (ham nesne verilirse alanlar görünür). */
function gunlukMetni(): string {
  return hataCagrilari
    .flat()
    .map((a) => (a instanceof Error ? `${a.name}: ${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : JSON.stringify(a, Object.getOwnPropertyNames(Object(a)))))
    .join('\n')
}

function sizintiYok() {
  const m = gunlukMetni()
  expect(m, 'günlük boş: hata yolu çalışmadı').not.toBe('')
  expect(m).not.toContain(DETAY)
  expect(m).not.toContain(IPUCU)
  expect(m).not.toContain(EPOSTA)
}

describe('quote-request-guest · hata günlüğü yalnız code + maskeli message', () => {
  it('ürün doğrulaması düşünce: 503, günlükte code var, details/hint/ham e-posta yok', async () => {
    tablolar.products = { data: null, error: hataNesnesi() }
    const r = await isleyici(istek())
    expect(r.status).toBe(503)
    sizintiYok()
    expect(gunlukMetni()).toContain('23503')
  })

  it('başlık yazımı düşünce: 500, günlükte code var, sızıntı yok', async () => {
    tablolar.venthub_quotes = { data: null, error: hataNesnesi() }
    const r = await isleyici(istek())
    expect(r.status).toBe(500)
    sizintiYok()
    expect(gunlukMetni()).toContain('23503')
  })

  it('kalem yazımı düşünce: 500, günlükte code ve teklif kimliği var, sızıntı yok', async () => {
    tablolar.venthub_quote_items = { data: null, error: hataNesnesi() }
    const r = await isleyici(istek())
    expect(r.status).toBe(500)
    sizintiYok()
    expect(gunlukMetni()).toContain('23503')
    expect(gunlukMetni()).toContain('teklif-1')
  })

  it('damga geri alınamayınca: günlükte code var, sızıntı yok', async () => {
    tablolar.venthub_quotes = { data: null, error: { code: 'XX000', message: 'baska' } }
    tablolar.rate_limits = { data: null, error: hataNesnesi() }
    await isleyici(istek())
    sizintiYok()
    expect(gunlukMetni()).toContain('23503')
  })

  it('hız limiti çağrısı fırlatınca: 503, günlükte ham e-posta yok', async () => {
    fetchHatasi = new Error(`fetch failed for ${EPOSTA}`)
    const r = await isleyici(istek())
    expect(r.status).toBe(503)
    sizintiYok()
  })

  it('idempotency damgası fırlatınca: 503, günlükte ham e-posta yok', async () => {
    fetchHatasi = new Error(`fetch failed for ${EPOSTA}`)
    fetchHataSirasi = 3
    const r = await isleyici(istek())
    expect(r.status).toBe(503)
    expect(await r.json()).toEqual({ error: 'rate_limit_unavailable' })
    expect(gunlukMetni()).toContain('idempotency olculemedi')
    sizintiYok()
  })

  it('düz Error günlüğe MASKELİ mesajla gider, hata kodu olmayan nesne de çökmeden yazılır', async () => {
    tablolar.products = { data: null, error: new Error(`bozuk ${EPOSTA}`) }
    const r = await isleyici(istek())
    expect(r.status).toBe(503)
    sizintiYok()
  })
})
