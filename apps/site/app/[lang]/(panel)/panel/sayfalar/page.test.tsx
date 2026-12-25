import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SABIT_SAYFALAR } from '@/lib/harita/girdiler'
import SayfalarSayfasi from './page'

/** TSR-261: panel › Sayfalar (salt okunur). Ağ yok, veri tabanı yok: kapı sahte; sayfa Supabase'e hiç istek atmaz. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

async function ac(lang = 'tr') {
  render(await SayfalarSayfasi({ params: Promise.resolve({ lang }) }))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(cleanup)

describe('Panel › Sayfalar', () => {
  it('kapı ilk ifadedir: kapı fırlatırsa hiçbir şey çizilmez ve veri tabanı kurulmaz', async () => {
    kapi.mockRejectedValueOnce(new Error('404'))
    await expect(SayfalarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('404')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(SayfalarSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('13 sabit sayfa satırı, ad ve etkin dilin adresiyle; veri tabanına istek yok', async () => {
    await ac('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sayfalar')
    const satirlar = [...document.querySelectorAll('li[data-sayfa]')]
    expect(satirlar).toHaveLength(SABIT_SAYFALAR.length)
    expect(satirlar.map((s) => s.getAttribute('data-sayfa')).sort()).toEqual([...SABIT_SAYFALAR].sort())
    const hak = document.querySelector('li[data-sayfa="hakkimizda"]')
    expect(hak?.textContent).toContain('Hakkımızda')
    expect(hak?.querySelector('a')?.getAttribute('href')).toMatch(/^\/tr\//)
    expect(hak?.textContent).toContain('Yayında')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('İngilizce: ad ve adres /en altında', async () => {
    await ac('en')
    const hak = document.querySelector('li[data-sayfa="hakkimizda"]')
    expect(hak?.textContent).toContain('About')
    expect(hak?.querySelector('a')?.getAttribute('href')).toMatch(/^\/en\//)
  })

  it('kayıtlı içerik varmış gibi gösterilmez: not görünür; Yeni sayfa, Kaydet, Vazgeç devre dışı ve "Henüz açık değil"', async () => {
    await ac('tr')
    expect(document.querySelector('[data-kodda-not]')?.textContent).toContain('kayıtlı içerik değildir')
    for (const ad of ['Yeni sayfa', 'Kaydet', 'Değişiklikleri geri al']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
      expect(d.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
    expect(screen.getByRole('status').textContent).toBe('Kayıtlı')
  })

  it('arama kod, ad ve adreste süzer; eşleşme yoksa "Henüz sayfa yok."', async () => {
    await ac('tr')
    const kutu = screen.getByLabelText('Ad, adres ya da kod')
    fireEvent.change(kutu, { target: { value: 'kvkk' } })
    expect([...document.querySelectorAll('li[data-sayfa]')].map((s) => s.getAttribute('data-sayfa'))).toEqual(['yasal-kvkk'])
    fireEvent.change(kutu, { target: { value: 'hiç-böyle-sayfa-yok' } })
    expect(document.querySelectorAll('li[data-sayfa]')).toHaveLength(0)
    expect(screen.getByText('Henüz sayfa yok.')).toBeTruthy()
  })
})
