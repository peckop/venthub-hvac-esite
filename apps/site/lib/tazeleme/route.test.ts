// @vitest-environment node
import { createHmac, randomBytes, randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { etiket } from './etiket'
import { imzaTekrarKumesiniSifirla } from './imza'

/**
 * INV-YENI-SITE-TAZELEME-5 (ALT-261 parça H) · `/api/webhook/supabase` rotası GERÇEK istekle çağrılır: ortam değişkeni
 * adları, başlık adları, Supabase RPC çağrısı ve `revalidateTag` profili (anlik -> { expire: 0 }, içerik -> 'max').
 * `next/cache` ve `@supabase/supabase-js` taklittir; imza ve karar akışı gerçektir. Test sırrı her koşuda üretilir.
 */
const mocks = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))

const KIRACI = randomUUID()
const SIR = randomBytes(24).toString('hex')
const SIR_NEXT = randomBytes(24).toString('hex')
const URL_ADRESI = 'http://yerel.test/api/webhook/supabase'

function istek(ham: string, sir: string | null = SIR, ek: Record<string, string> = {}): NextRequest {
  const zaman = String(Math.floor(Date.now() / 1000))
  const baslik: Record<string, string> = { 'content-type': 'application/json', 'x-webhook-timestamp': zaman, ...ek }
  if (sir !== null) baslik['x-webhook-signature'] = createHmac('sha256', sir).update(`${zaman}.${ham}`).digest('hex')
  return new NextRequest(URL_ADRESI, { method: 'POST', headers: baslik, body: ham })
}

function govde(table: string, record: Record<string, unknown>, old: Record<string, unknown> | null = null, type = 'UPDATE'): string {
  return JSON.stringify({ event_id: randomUUID(), type, table, record, old_record: old })
}

async function rota() {
  return import('../../app/api/webhook/supabase/route')
}

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  mocks.revalidateTag.mockReset()
  mocks.rpc.mockReset().mockResolvedValue({ data: 'yeni', error: null })
  mocks.createClient.mockReset().mockImplementation(() => ({ rpc: mocks.rpc }))
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET', SIR)
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET_NEXT', '')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.yerel.test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', randomBytes(8).toString('hex'))
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  vi.unstubAllEnvs()
  stderr.mockRestore()
})

describe('rota yapılandırması', () => {
  it('dinamik ve Node çalışma zamanı (node:crypto), yalnız POST', async () => {
    const m = await rota()
    expect(m.dynamic).toBe('force-dynamic')
    expect(m.runtime).toBe('nodejs')
    expect(Object.keys(m).filter((k) => ['GET', 'PUT', 'DELETE', 'PATCH'].includes(k))).toEqual([])
    expect(typeof m.POST).toBe('function')
  })
})

describe('POST: kimlik doğrulama (eski uçla aynı ortam değişkenleri ve başlıklar)', () => {
  it('SUPABASE_WEBHOOK_SECRET tanımsız: FAIL-CLOSED 401, RPC ve tazeleme yok', async () => {
    vi.stubEnv('SUPABASE_WEBHOOK_SECRET', '')
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() }), SIR))
    expect(yanit.status).toBe(401)
    expect(await yanit.json()).toEqual({ error: 'Unauthorized' })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('imzasız, yanlış sırla imzalı istek 401', async () => {
    const { POST } = await rota()
    const ham = govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })
    expect((await POST(istek(ham, null))).status).toBe(401)
    expect((await POST(istek(ham, randomBytes(24).toString('hex')))).status).toBe(401)
    // Eski düz x-webhook-secret yolu kapalı: sırrı başlıkta göndermek imza yerine geçmez.
    expect((await POST(istek(ham, null, { 'x-webhook-secret': SIR }))).status).toBe(401)
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('imzadan önce boyut sınırı: sınırı aşan (doğru imzalı) gövde 413, olay tüketilmez, tazeleme yok', async () => {
    const { POST } = await rota()
    const { GOVDE_SINIRI_BAYT } = await import('./govde')
    const dolgu = 'a'.repeat(GOVDE_SINIRI_BAYT)
    const ham = govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID(), dolgu })
    const yanit = await POST(istek(ham, SIR))
    expect(yanit.status).toBe(413)
    expect(await yanit.json()).toEqual({ error: 'Payload too large' })
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('SUPABASE_WEBHOOK_SECRET_NEXT (rotasyon) ile imzalı istek kabul edilir', async () => {
    vi.stubEnv('SUPABASE_WEBHOOK_SECRET_NEXT', SIR_NEXT)
    const { POST } = await rota()
    const ham = govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })
    expect((await POST(istek(ham, SIR_NEXT))).status).toBe(200)
  })

  it('RPC ham gövde, zaman damgası ve imza ile çağrılır (webhook_olay_tuket)', async () => {
    const { POST } = await rota()
    const ham = govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })
    const r = istek(ham)
    await POST(r)
    expect(mocks.rpc).toHaveBeenCalledWith('webhook_olay_tuket', {
      p_zaman: r.headers.get('x-webhook-timestamp'),
      p_govde: ham,
      p_imza: r.headers.get('x-webhook-signature'),
    })
  })

  it('tekrar eden olay 401 (DB tekrar der), tazeleme yok', async () => {
    mocks.rpc.mockResolvedValue({ data: 'tekrar', error: null })
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })))
    expect(yanit.status).toBe(401)
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('FAIL-CLOSED: Supabase ortamı yoksa 503 (placeholder\'a düşülmez), RPC çağrılmaz', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })))
    expect(yanit.status).toBe(503)
    expect(mocks.createClient).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('RPC hatası 503, ham hata gövdeye sızmaz', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'ic-hata-ayrintisi' } })
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })))
    expect(yanit.status).toBe(503)
    expect(JSON.stringify(await yanit.json())).not.toContain('ic-hata-ayrintisi')
  })
})

describe('POST: etiket tazeleme ve profil (plan §2.11, karar 412)', () => {
  it('fiyat değişimi { expire: 0 } ile iki dilde tazelenir', async () => {
    const modelId = randomUUID()
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 10 })))
    expect(yanit.status).toBe(200)
    expect(mocks.revalidateTag.mock.calls).toEqual([
      [etiket.fiyat(KIRACI, 'tr', modelId), { expire: 0 }],
      [etiket.fiyat(KIRACI, 'en', modelId), { expire: 0 }],
    ])
    expect(await yanit.json()).toMatchObject({
      revalidated: true,
      revalidatedTags: [
        { tag: etiket.fiyat(KIRACI, 'tr', modelId), profile: 'anlik' },
        { tag: etiket.fiyat(KIRACI, 'en', modelId), profile: 'anlik' },
      ],
    })
  })

  it('içerik değişimi (model adı) "max" ile, yayın durumu değişimi { expire: 0 } ile tazelenir', async () => {
    const { POST } = await rota()
    const eski = { id: randomUUID(), tenant_id: KIRACI, sku: 'VRT-1', slug_tr: 'a', slug_en: 'a', durum: 'yayinda', teklif_modu: false, kdv_orani: 20 }
    await POST(istek(govde('katalog_model', { ...eski, ad_tr: 'yeni' }, eski)))
    const icerik = mocks.revalidateTag.mock.calls.map((c) => c[1])
    expect(icerik.length).toBeGreaterThan(0)
    expect(new Set(icerik)).toEqual(new Set(['max']))

    mocks.revalidateTag.mockReset()
    await POST(istek(govde('katalog_model', { ...eski, durum: 'arsiv' }, eski)))
    const durum = mocks.revalidateTag.mock.calls.map((c) => c[1])
    expect(durum.length).toBeGreaterThan(0)
    expect(durum.every((p) => typeof p === 'object' && p !== null && (p as { expire: number }).expire === 0)).toBe(true)
  })

  it('etiket anahtarında kiracı ve dil var: başka kiracının etiketi hiç çağrılmaz', async () => {
    const baskaKiraci = randomUUID()
    const { POST } = await rota()
    await POST(istek(govde('katalog_model', { id: randomUUID(), tenant_id: KIRACI, sku: 'VRT-1', slug_tr: 'a', slug_en: 'a', durum: 'yayinda' }, null, 'INSERT')))
    const etiketler = mocks.revalidateTag.mock.calls.map((c) => String(c[0]))
    expect(etiketler.length).toBeGreaterThan(0)
    for (const e of etiketler) {
      expect(e.startsWith(`vh:${KIRACI}:`)).toBe(true)
      expect(e.includes(baskaKiraci)).toBe(false)
      expect(/^vh:[0-9a-f-]{36}:(tr|en):/.test(e)).toBe(true)
    }
  })

  it('eski vitrin tablosu (products) 200 + revalidated:false; tazeleme yok', async () => {
    const { POST } = await rota()
    const yanit = await POST(istek(govde('products', { id: 'p1', tenant_id: KIRACI })))
    expect(yanit.status).toBe(200)
    expect(await yanit.json()).toMatchObject({ revalidated: false, neden: 'eslesme-yok' })
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it('revalidateTag fırlatırsa 500 Internal error, ayrıntı sızmaz', async () => {
    mocks.revalidateTag.mockImplementation(() => {
      throw new Error('ic-ayrinti')
    })
    const { POST } = await rota()
    const yanit = await POST(istek(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() })))
    expect(yanit.status).toBe(500)
    expect(await yanit.json()).toEqual({ error: 'Internal error' })
  })
})
