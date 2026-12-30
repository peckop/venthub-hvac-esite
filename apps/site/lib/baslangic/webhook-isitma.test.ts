// @vitest-environment node
import { createHmac, randomBytes, randomUUID } from 'node:crypto'

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { imzaTekrarKumesiniSifirla } from '@/lib/tazeleme/imza'

/**
 * URN-436: `/api/webhook/supabase` hesapla veri setini düşüren bir olayda yanıttan SONRA `after` ile tek yerel ısıtma
 * kurar; ilgisiz olayda, geliştirmede ve kapatma anahtarında kurmaz. `next/cache`, supabase ve `after` taklittir.
 */
const mocks = vi.hoisted(() => ({ revalidateTag: vi.fn(), rpc: vi.fn(), createClient: vi.fn(), after: vi.fn(), isit: vi.fn() }))

vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))
vi.mock('next/server', async (orijinal) => ({ ...(await orijinal<typeof import('next/server')>()), after: mocks.after }))
vi.mock('./isitma-tetik', async (orijinal) => ({ ...(await orijinal<typeof import('./isitma-tetik')>()), webhookSonrasiIsit: mocks.isit }))

const KIRACI = randomUUID()
const SIR = randomBytes(24).toString('hex')

function istek(ham: string): NextRequest {
  const zaman = String(Math.floor(Date.now() / 1000))
  const baslik = { 'content-type': 'application/json', 'x-webhook-timestamp': zaman, 'x-webhook-signature': createHmac('sha256', SIR).update(`${zaman}.${ham}`).digest('hex') }
  return new NextRequest('http://yerel.test/api/webhook/supabase', { method: 'POST', headers: baslik, body: ham })
}

const govde = (table: string, record: Record<string, unknown>, old: Record<string, unknown> | null = null, type = 'UPDATE'): string =>
  JSON.stringify({ event_id: randomUUID(), type, table, record, old_record: old })

const model = { id: randomUUID(), tenant_id: KIRACI, sku: 'VRT-1', slug_tr: 'a', slug_en: 'a', durum: 'yayinda', teklif_modu: false, kdv_orani: 20 }

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  for (const m of [mocks.revalidateTag, mocks.after, mocks.isit]) m.mockReset()
  mocks.rpc.mockReset().mockResolvedValue({ data: 'yeni', error: null })
  mocks.createClient.mockReset().mockImplementation(() => ({ rpc: mocks.rpc }))
  mocks.after.mockImplementation((is: () => unknown) => { void Promise.resolve(is()).catch(() => undefined) })
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET', SIR)
  vi.stubEnv('SUPABASE_WEBHOOK_SECRET_NEXT', '')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.yerel.test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', randomBytes(8).toString('hex'))
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('PORT', '4567')
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  vi.unstubAllEnvs()
  stderr.mockRestore()
})

async function post(ham: string): Promise<number> {
  const { POST } = await import('../../app/api/webhook/supabase/route')
  return (await POST(istek(ham))).status
}

describe('webhook sonrası ısıtma bağlantısı (URN-436)', () => {
  it('model yayın durumu değişince tek ısıtma kurulur ve yerel porta gider', async () => {
    expect(await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))).toBe(200)
    expect(mocks.after).toHaveBeenCalledTimes(1)
    expect(mocks.isit).toHaveBeenCalledWith('4567')
  })

  it('ısıtma tazelemeden SONRA kurulur', async () => {
    mocks.after.mockImplementation(() => { expect(mocks.revalidateTag).toHaveBeenCalled() })
    await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))
    expect(mocks.after).toHaveBeenCalledTimes(1)
  })

  it('ısıtma webhook yanıtını GECİKTİRMEZ: after işi beklenmez, yanıt ısıtma bitmeden döner', async () => {
    let bitir: () => void = () => undefined
    mocks.isit.mockImplementation(() => new Promise<void>((coz) => { bitir = coz }))
    const yanit = await Promise.race([post(govde('katalog_model', { ...model, durum: 'arsiv' }, model)), new Promise<string>((coz) => setTimeout(() => coz('zaman-asimi'), 2000))])
    expect(yanit).toBe(200)
    expect(mocks.isit).toHaveBeenCalledTimes(1)
    bitir()
  })

  it('ısıtma hatası webhook\'u düşürmez: isit reddederse de, after kurulurken fırlatsa da yanıt 200', async () => {
    mocks.isit.mockRejectedValue(new Error('uç yok'))
    expect(await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))).toBe(200)
    mocks.after.mockImplementation(() => { throw new Error('istek bağlamı yok') })
    expect(await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))).toBe(200)
    expect(mocks.revalidateTag).toHaveBeenCalled()
  })

  it('veri setini etkilemeyen olayda (fiyat) ısıtma kurulmaz', async () => {
    expect(await post(govde('katalog_model_fiyat', { tenant_id: KIRACI, model_id: randomUUID() }))).toBe(200)
    expect(mocks.revalidateTag).toHaveBeenCalled()
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it('geliştirmede ve VENTHUB_ISITMA=0 ile kurulmaz', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('VENTHUB_ISITMA', '0')
    await post(govde('katalog_model', { ...model, durum: 'arsiv' }, model))
    expect(mocks.after).not.toHaveBeenCalled()
  })
})
