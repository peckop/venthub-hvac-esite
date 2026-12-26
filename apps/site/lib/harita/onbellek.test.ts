// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { YayinKumeleri } from './kumeler'

const okuma = vi.hoisted(() => ({ kumeler: vi.fn<() => Promise<YayinKumeleri>>(), secenekler: [] as { tags?: string[]; revalidate?: number }[] }))
vi.mock('next/cache', () => ({
  unstable_cache: <T extends (...a: never[]) => unknown>(fn: T, _anahtar?: string[], secenek?: { tags?: string[]; revalidate?: number }) => {
    if (secenek !== undefined) okuma.secenekler.push(secenek)
    return fn
  },
}))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: () => ({}) }))
vi.mock('./kumeler', () => ({ yayinKumeleriniOku: okuma.kumeler }))

import { haritaXmlUret, haritaXmlYukle, sonIyiHaritayiSifirla } from './onbellek'

const DOLU: YayinKumeleri = {
  kategori: { tr: ['kanal-fanlari'], en: ['duct-fans'] },
  aile: { tr: ['vortice-lineo-serisi'], en: ['vortice-lineo-range'] },
  aileSayfa: { tr: [], en: [] },
  urun: { tr: ['x-p-vrt-1'], en: ['y-p-vrt-1'] },
  marka: [],
  uygulama: [],
  yazi: [{ kod: 'cati-tipi-fan', slugTr: 'cati-tipi-fan-nedir-nasil-secilir' }],
}

beforeEach(() => {
  okuma.kumeler.mockReset()
  sonIyiHaritayiSifirla()
  vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://venthub.com.tr')
})

describe('haritaXmlUret', () => {
  it('dolu kümeden XML üretir', async () => {
    okuma.kumeler.mockResolvedValue(DOLU)
    const xml = await haritaXmlUret({} as never, 'https://venthub.com.tr')
    expect(xml).toContain('<loc>https://venthub.com.tr/tr</loc>')
  })

  it.each([
    ['kategori', { ...DOLU, kategori: { tr: [], en: [] } }],
    ['seri', { ...DOLU, aile: { tr: [], en: [] } }],
    ['model', { ...DOLU, urun: { tr: [], en: [] } }],
    ['rehber yazısı', { ...DOLU, yazi: [] }],
  ])('%s kümesi boşsa fırlatır (boş ya da yarım harita üretilmez)', async (_ad, kume) => {
    okuma.kumeler.mockResolvedValue(kume as YayinKumeleri)
    await expect(haritaXmlUret({} as never, 'https://venthub.com.tr')).rejects.toThrow(/boş ya da yarım/)
  })
})

describe('haritaXmlYukle (önbellek + son iyi harita)', () => {
  it('başarıda XML döner', async () => {
    okuma.kumeler.mockResolvedValue(DOLU)
    expect(await haritaXmlYukle()).toContain('<urlset')
  })

  it('okuma sonradan düşerse ELDEKİ SON İYİ harita sunulur', async () => {
    okuma.kumeler.mockResolvedValueOnce(DOLU)
    const iyi = await haritaXmlYukle()
    okuma.kumeler.mockRejectedValueOnce(new Error('57014'))
    expect(await haritaXmlYukle()).toBe(iyi)
  })

  it('yarım (boş model) okuma son iyi haritanın yerine GEÇMEZ ve saklanmaz', async () => {
    okuma.kumeler.mockResolvedValueOnce(DOLU)
    const iyi = await haritaXmlYukle()
    okuma.kumeler.mockResolvedValueOnce({ ...DOLU, urun: { tr: [], en: [] } })
    expect(await haritaXmlYukle()).toBe(iyi)
  })

  it('hiç iyi harita yokken okuma düşerse hata yükselir (boş 200 yok)', async () => {
    okuma.kumeler.mockRejectedValue(new Error('bağlantı yok'))
    await expect(haritaXmlYukle()).rejects.toThrow('bağlantı yok')
  })

  it('başka adres köküne ait son iyi harita sunulmaz', async () => {
    okuma.kumeler.mockResolvedValueOnce(DOLU)
    await haritaXmlYukle()
    vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', 'https://yeni.venthub.com.tr')
    okuma.kumeler.mockRejectedValueOnce(new Error('düştü'))
    await expect(haritaXmlYukle()).rejects.toThrow('düştü')
  })
})

describe('haritaXmlYukle önbellek etiketleri (SEO-68, ALT-385)', () => {
  it('tazeleme ucunun çektiği kiracı+dil `sitemap` etiketlerini taşır (ürün durumu değişince harita tazelenir)', async () => {
    const { etiket } = await import('@/lib/tazeleme/etiket')
    const { VITRIN_KIRACI_ID } = await import('@/lib/tazeleme/kiraci')
    okuma.secenekler.length = 0
    okuma.kumeler.mockResolvedValue(DOLU)
    await haritaXmlYukle()
    const tags = okuma.secenekler[0]?.tags ?? []
    expect(tags).toContain('vh-site-haritasi')
    expect(tags).toContain(etiket.sitemap(VITRIN_KIRACI_ID, 'tr'))
    expect(tags).toContain(etiket.sitemap(VITRIN_KIRACI_ID, 'en'))
    expect(okuma.secenekler[0]?.revalidate).toBe(21600)
  })
})

describe('llmsMetniYukle (ALT-466)', () => {
  it('haritayla aynı etiketleri taşır; yarım okumada fırlatır; düşünce son iyi metni sunar', async () => {
    const { llmsMetniYukle, sonIyiLlmsiSifirla } = await import('./onbellek')
    const { etiket } = await import('@/lib/tazeleme/etiket')
    const { VITRIN_KIRACI_ID } = await import('@/lib/tazeleme/kiraci')
    sonIyiLlmsiSifirla()
    okuma.secenekler.length = 0
    okuma.kumeler.mockResolvedValue(DOLU)
    const metin = await llmsMetniYukle()
    expect(metin.startsWith('# VentHub HVAC')).toBe(true)
    const tags = okuma.secenekler[0]?.tags ?? []
    expect(tags).toContain('vh-site-haritasi')
    expect(tags).toContain(etiket.sitemap(VITRIN_KIRACI_ID, 'en'))
    okuma.kumeler.mockRejectedValueOnce(new Error('düştü'))
    expect(await llmsMetniYukle()).toBe(metin)
    sonIyiLlmsiSifirla()
    okuma.kumeler.mockResolvedValue({ ...DOLU, yazi: [] })
    await expect(llmsMetniYukle()).rejects.toThrow('yarım')
  })
})
