import { describe, expect, it, vi } from 'vitest'

import YeniTeklifSayfasi from './page'

/** Kapı sınaması (INV-YENI-SITE-PANEL-KAPI-1): kapı reddederse sözlük, eylem ve ekran hiç çalışmaz; dil geçersizse 404. Sayfa veri okumaz. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const metinGozcusu = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/panel/teklifler/yeni-metin', () => ({ yeniTeklifMetniDilden: metinGozcusu }))
vi.mock('../eylemler', () => ({ teklifTaslakAc: vi.fn(), teklifUrunAra: vi.fn() }))
vi.mock('@/components/panel/plan-sayfa-kabi', () => ({ PlanSayfaKabi: () => null }))
vi.mock('@/components/panel/teklifler/yeni-teklif', () => ({ YeniTeklif: () => null }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

describe('YeniTeklifSayfasi', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockReset()
    metinGozcusu.mockReset()
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(metinGozcusu).not.toHaveBeenCalled()
  })

  it('geçersiz dilde 404, geçerli dilde ekranı çizer', async () => {
    kapi.mockReset()
    metinGozcusu.mockReset()
    kapi.mockResolvedValue(undefined)
    metinGozcusu.mockReturnValue({ 'tk.yeni': 'Yeni teklif', 'yen.alt': 'x' })
    await expect(YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    const el = await YeniTeklifSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(el).toBeTruthy()
    expect(metinGozcusu).toHaveBeenCalledWith('tr')
  })
})
