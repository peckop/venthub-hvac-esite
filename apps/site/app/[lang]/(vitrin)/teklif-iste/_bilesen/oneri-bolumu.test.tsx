import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adaylariOku, OneriBolumu } from './oneri-bolumu'

const M: Record<string, string> = {
  'ds.teklif-oneri-baslik': 'Değerlerinize uygun modeller',
  'ds.teklif-oneri-not': 'Debisi istediğinize %15 yakın, basıncı yeten modeller; en sessizi önde.',
  'ds.teklif-oneri-yok': 'Bu değerlere uyan model bulunamadı; uygun model teklifte belirtilir.',
  'ds.teklif-ekle': 'Ekle',
  'ds.teklif-listede': 'Listede',
  'ds.veri-yok': '—',
}
const m = (k: string): string => M[k] ?? `⟦${k}⟧`

const URUN = (sku: string, ek: Record<string, unknown>) => ({
  sku,
  ad: `Model ${sku}`,
  seri: 'Seri',
  adlar: { tr: `Model ${sku}`, en: `Model ${sku}` },
  adresler: { tr: `/tr/urunler/${sku}`, en: null },
  ...ek,
})
const YANIT = {
  durum: 'ok',
  veri: {
    urunler: [URUN('P1', { debi: 1000, basinc: 300, ses: 45 }), URUN('P2', { debi: 1050, basinc: 400, ses: 38 }), URUN('P3', { debi: 4000, basinc: 400, ses: 30 })],
  },
}

interface Yanit {
  ok: boolean
  json: () => Promise<unknown>
}
let fetchMock = vi.fn<(adres: string) => Promise<Yanit>>(async () => ({ ok: true, json: async () => YANIT }))

const ciz = (debi: string, ekle = vi.fn()) =>
  render(<OneriBolumu dil="TR" debi={debi} basinc="" listedekiler={new Set()} ekle={ekle} m={m} metin={M} mobil={false} />)

beforeEach(() => {
  fetchMock = vi.fn<(adres: string) => Promise<Yanit>>(async () => ({ ok: true, json: async () => YANIT }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('OneriBolumu (TK-14)', () => {
  it('debi yokken uç çağrılmaz ve hiçbir şey çizilmez', async () => {
    const { container } = ciz('')
    await new Promise((r) => setTimeout(r, 600))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(container.textContent).toBe('')
  })

  it('debi girilince uç bir kez çağrılır; en sessiz uyan model önde; "Ekle" listeye modeli yazar', async () => {
    const ekle = vi.fn()
    const { container, rerender } = ciz('1000', ekle)
    await waitFor(() => expect(container.querySelector('[data-teklif-oneri]')).not.toBeNull(), { timeout: 3000 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/urun-bulucu?lang=tr')
    const metin = (container.textContent ?? '').replace(/\u00a0/g, ' ') /* URN-422: ad sonu bölünmez boşlukla bağlı */
    expect(metin).toContain('Değerlerinize uygun modeller')
    expect(metin.indexOf('Model P2')).toBeGreaterThan(-1)
    expect(metin.indexOf('Model P2')).toBeLessThan(metin.indexOf('Model P1'))
    expect(metin).not.toContain('Model P3')
    rerender(<OneriBolumu dil="TR" debi="1010" basinc="" listedekiler={new Set()} ekle={ekle} m={m} metin={M} mobil={false} />)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getAllByRole('button', { name: /Ekle/ })[0] as Element)
    expect(ekle).toHaveBeenCalledWith(expect.objectContaining({ sku: 'P2', adlar: { tr: 'Model P2', en: 'Model P2' } }))
  })

  it('uyan model yoksa bilgi kutusu; okuma düşerse hiçbir şey çizilmez', async () => {
    const yok = ciz('200')
    await waitFor(() => expect(yok.container.textContent).toContain('Bu değerlere uyan model bulunamadı'), { timeout: 3000 })
    cleanup()
    fetchMock = vi.fn<(adres: string) => Promise<Yanit>>(async () => ({ ok: false, json: async () => ({}) }))
    vi.stubGlobal('fetch', fetchMock)
    const hata = ciz('1000')
    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 })
    await new Promise((r) => setTimeout(r, 100))
    expect(hata.container.textContent).toBe('')
  })
})

describe('adaylariOku', () => {
  it('biçimi bozuk kayıt atılır; durum ok değilse null', () => {
    expect(adaylariOku({ durum: 'hata' })).toBeNull()
    expect(adaylariOku(null)).toBeNull()
    const r = adaylariOku({ durum: 'ok', veri: { urunler: [{ sku: 'A' }, 5, URUN('B', { debi: 'x', ses: 40 })] } })
    expect(r?.map((a) => [a.sku, a.debi, a.ses])).toEqual([['B', undefined, 40]])
  })
})
