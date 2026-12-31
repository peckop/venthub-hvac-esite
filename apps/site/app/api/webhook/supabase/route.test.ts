import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fanVeriBellegindenOku, fanVeriBellegiSifirla } from '@/lib/katalog/sayfa/fan-veri-bellegi'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { etiket } from '@/lib/tazeleme/etiket'

const K = '11111111-1111-4111-8111-111111111111'
const durum = vi.hoisted(() => ({ etiketler: [] as string[] }))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))
vi.mock('next/server', async (orijinal) => ({ ...(await orijinal<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/baslangic/isitma', async (orijinal) => ({ ...(await orijinal<typeof import('@/lib/baslangic/isitma')>()), isitmaGerekli: () => false }))
vi.mock('@/lib/tazeleme/istemci', () => ({ webhookIstemcisi: () => null }))
vi.mock('@/lib/tazeleme/isle', () => ({
  webhookIsle: async (_g: unknown, b: { tazele: (e: string, p: 'anlik' | 'max') => void }) => {
    for (const e of durum.etiketler) b.tazele(e, 'anlik')
    return { durum: 200, govde: { ok: true } }
  },
}))

import { POST } from './route'

const istek = (): Request => new Request('http://localhost/api/webhook/supabase', { method: 'POST', body: '{}' })

describe('POST /api/webhook/supabase: süreç içi hesapla belleği (URN-436)', () => {
  beforeEach(() => {
    fanVeriBellegiSifirla()
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  })

  it('veri setini düşüren etiket tazelenince bellek bayatlar: eski değer sunulur, arkada yeniden okunur', async () => {
    let sira = 0
    const yukle = vi.fn(async () => ({ ...FAN_FIKSTUR, dal: { s: `s${++sira}` } }))
    await fanVeriBellegindenOku('tr', yukle)
    durum.etiketler = [etiket.liste(K, 'tr', 'urun')]
    const yanit = await POST(istek() as never)
    expect(yanit.status).toBe(200)
    expect((await fanVeriBellegindenOku('tr', yukle)).dal['s']).toBe('s1')
    await new Promise((coz) => setTimeout(coz, 0))
    expect((await fanVeriBellegindenOku('tr', yukle)).dal['s']).toBe('s2')
  })

  it('ilgisiz etiket belleği düşürmez', async () => {
    const yukle = vi.fn(async () => FAN_FIKSTUR)
    await fanVeriBellegindenOku('tr', yukle)
    durum.etiketler = [etiket.fiyat(K, 'tr')]
    await POST(istek() as never)
    await fanVeriBellegindenOku('tr', yukle)
    await new Promise((coz) => setTimeout(coz, 0))
    expect(yukle).toHaveBeenCalledTimes(1)
  })
})
