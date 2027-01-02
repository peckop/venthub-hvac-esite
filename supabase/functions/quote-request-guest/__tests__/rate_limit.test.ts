// @vitest-environment node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `quote-request-guest` HIZ SINIRI DAVRANIŞI (STS-59/60 tur 2): GERÇEK `index.ts` çalıştırılır; `Deno.serve` ve `fetch` taklittir.
 *  - Sayaç ölçülemezse (RPC çöktü, 200 + boş dizi, 200 + bozuk gövde) uç 503 `rate_limit_unavailable` verir (fail-closed);
 *  - `allowed:false` 429 verir;
 *  - IP sayaç anahtarı istemcinin yazabildiği başlıklara (x-real-ip, x-forwarded-for ilk öğe) bağlı DEĞİLDİR; IPv6 /64'e iner.
 * Sayaç ilk RPC'de ölçülemezse sonraki hiçbir şey çalışmaz (createClient'e hiç gelinmez).
 */

type Isleyici = (req: Request) => Promise<Response>

const KOK = path.resolve(__dirname, '../../../..')
const UC = path.join(KOK, 'supabase/functions/quote-request-guest/index.ts')

let tmp = ''

/** Kalıp: satis-talep-guest/__tests__/index.test.ts `nodeKopyasi` (uzak `https:` ve göreli belirteçler dosya adresine çevrilir). */
function nodeKopyasi(metin: string): string {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quote-guest-'))
  const istemciYolu = path.join(tmp, 'sahte-supabase.mjs')
  fs.writeFileSync(istemciYolu, "export const createClient = () => { throw new Error('createClient: sayaç aşamasında çağrılmamalı') }\n")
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

let isleyici: Isleyici
let rpcAnahtarlari: string[]
type Yanit = { status: number; govde: string }
let rpcYaniti: (n: number) => Yanit

const fetchSahte = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
  if (url.includes('/rest/v1/rpc/bump_rate_limit')) {
    const g = JSON.parse(String(init?.body)) as { p_key: string }
    rpcAnahtarlari.push(g.p_key)
    const y = rpcYaniti(rpcAnahtarlari.length)
    return new Response(y.govde, { status: y.status })
  }
  throw new Error(`beklenmeyen fetch: ${url}`)
})

const IZIN = JSON.stringify([{ allowed: true, remaining: 5, reset_at: '2026-12-24T10:00:00.000Z' }])
const RET = JSON.stringify([{ allowed: false, remaining: 0, reset_at: '2026-12-24T10:00:00.000Z' }])

beforeAll(async () => {
  vi.stubGlobal('fetch', fetchSahte)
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
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
})

beforeEach(() => {
  rpcAnahtarlari = []
  rpcYaniti = () => ({ status: 200, govde: IZIN })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

const URUN = '11111111-1111-4111-8111-111111111111'

function istek(basliklar: Record<string, string> = {}): Request {
  return new Request('https://ornek.supabase.co/functions/v1/quote-request-guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://venthub.com.tr', ...basliklar },
    body: JSON.stringify({
      contact: { name: 'Test Kişi', email: 'test@example.com', phone: '+905550000000' },
      kvkkOnay: true,
      source: 'pdp',
      items: [{ productId: URUN, qty: 1 }],
    }),
  })
}

/** İlk (IP) sayacın anahtarını döner; sayaç hemen ret verir, böylece sonrası çalışmaz. */
async function ipAnahtari(basliklar: Record<string, string>): Promise<string> {
  rpcAnahtarlari = []
  rpcYaniti = () => ({ status: 200, govde: RET })
  const r = await isleyici(istek(basliklar))
  expect(r.status).toBe(429)
  return rpcAnahtarlari[0]
}

describe('quote-request-guest · sayaç ölçülemezse fail-closed', () => {
  it.each([
    ['RPC 500', { status: 500, govde: 'x' }],
    ['200 + boş dizi', { status: 200, govde: '[]' }],
    ['200 + bozuk gövde', { status: 200, govde: '{' }],
    ['200 + allowed boolean değil', { status: 200, govde: JSON.stringify([{ allowed: 'true', remaining: 1, reset_at: '2026-12-24T10:00:00.000Z' }]) }],
    ['200 + reset_at geçersiz', { status: 200, govde: JSON.stringify([{ allowed: true, remaining: 1, reset_at: 'dun' }]) }],
  ])('%s -> 503 rate_limit_unavailable', async (_ad, yanit) => {
    rpcYaniti = () => yanit
    const r = await isleyici(istek())
    expect(r.status).toBe(503)
    expect(await r.json()).toEqual({ error: 'rate_limit_unavailable' })
  })

  it('allowed:false -> 429 cok_fazla_istek', async () => {
    rpcYaniti = () => ({ status: 200, govde: RET })
    const r = await isleyici(istek())
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({ error: 'cok_fazla_istek' })
  })
})

describe('quote-request-guest · IP sayaç anahtarı', () => {
  it('cf sabitken x-real-ip ve x-forwarded-for ilk öğesi değişse de anahtar AYNI', async () => {
    const taban = await ipAnahtari({ 'cf-connecting-ip': '203.0.113.7' })
    expect(taban).toBe('quote-guest-ip:203.0.113.7')
    expect(await ipAnahtari({ 'cf-connecting-ip': '203.0.113.7', 'x-real-ip': '9.9.9.9' })).toBe(taban)
    expect(await ipAnahtari({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '8.8.8.8, 7.7.7.7' })).toBe(taban)
  })

  it('cf yokken x-forwarded-for SON öğe esas; sahte ilk öğe ve x-real-ip anahtarı değiştirmez', async () => {
    const a = await ipAnahtari({ 'x-forwarded-for': '1.1.1.1, 192.0.2.9', 'x-real-ip': '5.5.5.5' })
    const b = await ipAnahtari({ 'x-forwarded-for': '2.2.2.2, 192.0.2.9', 'x-real-ip': '6.6.6.6' })
    expect(a).toBe('quote-guest-ip:192.0.2.9')
    expect(b).toBe(a)
  })

  it('aynı IPv6 /64 içindeki iki adres aynı kova; başka /64 ayrı kova', async () => {
    const a = await ipAnahtari({ 'cf-connecting-ip': '2001:db8:1:2::1' })
    expect(a).toBe('quote-guest-ip:2001:db8:1:2::/64')
    expect(await ipAnahtari({ 'cf-connecting-ip': '2001:db8:1:2:ffff:ffff:ffff:ffff' })).toBe(a)
    expect(await ipAnahtari({ 'cf-connecting-ip': '2001:db8:1:3::1' })).not.toBe(a)
  })

  it('geçersiz başlık değeri ortak bilinmeyen kovaya düşer', async () => {
    expect(await ipAnahtari({ 'cf-connecting-ip': 'gecersiz' })).toBe('quote-guest-ip:bilinmeyen')
  })
})
