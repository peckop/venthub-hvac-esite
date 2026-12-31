import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fanVeriBellegindenOku, fanVeriBellegiSifirla, type OkunmusFanVeri } from '@/lib/katalog/sayfa/fan-veri-bellegi'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { etiket } from '@/lib/tazeleme/etiket'

const K = '11111111-1111-4111-8111-111111111111'
const durum = vi.hoisted(() => ({ etiketler: [] as string[], profil: 'max' as 'max' | 'anlik' }))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))
vi.mock('next/server', async (orijinal) => ({ ...(await orijinal<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/baslangic/isitma', async (orijinal) => ({ ...(await orijinal<typeof import('@/lib/baslangic/isitma')>()), isitmaGerekli: () => false }))
vi.mock('@/lib/tazeleme/istemci', () => ({ webhookIstemcisi: () => null }))
vi.mock('@/lib/tazeleme/isle', () => ({
  webhookIsle: async (_g: unknown, b: { tazele: (e: string, p: 'anlik' | 'max') => void }) => {
    for (const e of durum.etiketler) b.tazele(e, durum.profil)
    return { durum: 200, govde: { ok: true } }
  },
}))

import { POST } from './route'

const istek = (): Request => new Request('http://localhost/api/webhook/supabase', { method: 'POST', body: '{}' })
const bekle = (): Promise<void> => new Promise((coz) => setTimeout(coz, 0))
const uyku = async (): Promise<void> => undefined
const deger = (ad: string): OkunmusFanVeri => ({ veri: { ...FAN_FIKSTUR, dal: { s: ad } }, okunduMs: Date.now() })
const gecikme = (): Promise<void> => new Promise((coz) => setTimeout(coz, 3))

describe('POST /api/webhook/supabase: süreç içi hesapla belleği (URN-436)', () => {
  beforeEach(() => {
    fanVeriBellegiSifirla()
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  })

  it('max profil: veri setini düşüren etiket tazelenince eski değer sunulur, arkada yeniden okunur', async () => {
    let sira = 0
    const yukle = vi.fn(async () => deger(`s${++sira}`))
    await fanVeriBellegindenOku('tr', yukle, { uyku })
    await gecikme()
    durum.etiketler = [etiket.liste(K, 'tr', 'urun')]
    durum.profil = 'max'
    expect((await POST(istek() as never)).status).toBe(200)
    expect((await fanVeriBellegindenOku('tr', yukle, { uyku })).dal['s']).toBe('s1')
    await bekle()
    expect((await fanVeriBellegindenOku('tr', yukle, { uyku })).dal['s']).toBe('s2')
  })

  it('anlik profil (yayın durumu): eski değer sunulmaz, okuma taze değeri bekler', async () => {
    let sira = 0
    const yukle = vi.fn(async () => deger(`s${++sira}`))
    await fanVeriBellegindenOku('tr', yukle, { uyku })
    await gecikme()
    durum.etiketler = [etiket.liste(K, 'tr', 'urun')]
    durum.profil = 'anlik'
    await POST(istek() as never)
    await gecikme()
    expect((await fanVeriBellegindenOku('tr', yukle, { uyku })).dal['s']).toBe('s2')
    expect(yukle).toHaveBeenCalledTimes(2)
  })

  it('ilgisiz etiket belleği düşürmez', async () => {
    const yukle = vi.fn(async () => deger('a'))
    await fanVeriBellegindenOku('tr', yukle, { uyku })
    await gecikme()
    durum.etiketler = [etiket.fiyat(K, 'tr')]
    durum.profil = 'anlik'
    await POST(istek() as never)
    await fanVeriBellegindenOku('tr', yukle, { uyku })
    await bekle()
    expect(yukle).toHaveBeenCalledTimes(1)
  })
})
