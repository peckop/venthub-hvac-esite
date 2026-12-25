import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SepetVazgecRotasi, { generateMetadata } from './page'

/**
 * STS-78: sepetten vazgeç sayfası rotaya bağlandı. Rıza geri çekme ucu BAĞLI DEĞİL: sayfa belirteçli istekte "Henüz açık değil" (durum henuz) çizer, "çıkarıldınız" yazmaz.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useSearchParams: () => new URLSearchParams('t=gecerli-gibi-belirtec'),
}))
vi.setConfig({ testTimeout: 30_000 })
afterEach(() => cleanup())

describe('sepetten vazgeç sayfası (STS-78)', () => {
  it('geçersiz dil 404 atar', async () => {
    await expect(SepetVazgecRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst veri: noindex, başlık sözlükten (TR)', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })
    expect(meta.robots).toEqual({ index: false, follow: false })
    expect(typeof meta.title).toBe('string')
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('belirteç adreste olsa bile uç bağlı değilken "henuz" durumu çizilir ("geçersiz" demez); geri çekildi beyanı yok; ağ çağrısı yok', async () => {
    const ag = vi.fn()
    vi.stubGlobal('fetch', ag)
    try {
      for (const lang of ['tr', 'en'] as const) {
        const sonuc = render(await SepetVazgecRotasi({ params: Promise.resolve({ lang }) }))
        const durum = sonuc.container.querySelector('[data-vazgec-durum]')
        expect(durum?.getAttribute('data-vazgec-durum')).toBe('henuz')
        expect(sonuc.container.textContent).toContain(lang === 'tr' ? 'Henüz açık değil' : 'Not available yet')
        expect(sonuc.container.textContent).not.toContain(lang === 'tr' ? 'Bağlantı geçersiz' : 'Invalid link')
        sonuc.unmount()
      }
      expect(ag).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
