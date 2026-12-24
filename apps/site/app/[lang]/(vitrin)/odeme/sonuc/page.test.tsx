import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { icYazimKarari } from '@/lib/rota/ic-yazim'
import OdemeSonucRotasi, { generateMetadata } from './page'

/**
 * URN-353 (şartname OB-0..OB-8): ödeme sonucu adresi gerçek sayfa olarak çağrılır; yalnız `next/navigation` sahtedir (`redirect` ve `notFound` atış olur).
 * Yalnız `durum=basarisiz` ekran çizer; başarılı, eksik ya da tanınmayan durum ödeme sayfasına yönlenir (sipariş alınmış gibi hiçbir şey gösterilmez).
 * Sözlük, rota tablosu ve çizim GERÇEKTİR; hiçbir test ağ çağrısı yapmaz.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

type Sorgu = Record<string, string | string[] | undefined>
const ozellik = (lang: string, sorgu: Sorgu = {}) => ({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })

let ag: ReturnType<typeof vi.fn>
beforeEach(() => {
  ag = vi.fn()
  vi.stubGlobal('fetch', ag)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ödeme sonucu sayfası (URN-353, OB)', () => {
  it('geçersiz dil 404 atar', async () => {
    await expect(OdemeSonucRotasi(ozellik('de', { durum: 'basarisiz' }))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst veri: arama motoruna girmez, canonical sorgusuz, hreflang rota tablosundan', async () => {
    const tr = await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })
    expect(tr.robots).toEqual({ index: false, follow: false })
    expect(tr.alternates?.canonical).toBe('/tr/odeme/sonuc')
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/odeme/sonuc', en: '/en/checkout/result' })
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).alternates?.canonical).toBe('/en/checkout/result')
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('EN adres `/en/checkout/result` içeride `/en/odeme/sonuc`a yazılır (alt yol, ödeme kaydından önce); iç yol dışarıdan kapalıdır', () => {
    expect(icYazimKarari('/en/checkout/result')).toEqual({ tur: 'ic', yol: '/en/odeme/sonuc' })
    expect(icYazimKarari('/en/odeme/sonuc')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/tr/odeme/sonuc')).toEqual({ tur: 'gec' })
  })

  it('durum=basarisiz TR: "Ödeme tamamlanamadı", yeniden dene ve başka yöntem ödeme sayfasına, destek bağlantısı rota tablosundan', async () => {
    const { container } = render(await OdemeSonucRotasi(ozellik('tr', { durum: 'basarisiz' })))
    expect(container.querySelector('[data-tur="odeme-basarisiz"]')).not.toBeNull()
    expect(screen.getByText('Ödeme tamamlanamadı')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Yeniden dene' }).getAttribute('href')).toBe('/tr/odeme')
    expect(screen.getByRole('link', { name: 'Başka yöntem seç' }).getAttribute('href')).toBe('/tr/odeme')
    expect(container.querySelector('[data-odeme-red-destek] a')?.getAttribute('href')).toBe('/tr/destek')
    expect(ag).not.toHaveBeenCalled()
  })

  it('durum=basarisiz EN: adresler EN tablodan', async () => {
    const { container } = render(await OdemeSonucRotasi(ozellik('en', { durum: 'basarisiz' })))
    expect(screen.getByText('Payment could not be completed')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Try again' }).getAttribute('href')).toBe('/en/checkout')
    expect(container.querySelector('[data-odeme-red-destek] a')?.getAttribute('href')).toBe('/en/support')
  })

  it('sorgudaki sipariş numarası ekrana BASILMAZ (kişiye özel veri yok)', async () => {
    const { container } = render(await OdemeSonucRotasi(ozellik('tr', { durum: 'basarisiz', siparis: 'SP-2026-0042' })))
    expect(container.textContent).not.toContain('SP-2026-0042')
  })

  const YONLENENLER: [string, Sorgu][] = [
    ['basarili', { durum: 'basarili', siparis: 'SP-2026-0042' }],
    ['durum yok', {}],
    ['tanınmayan değer', { durum: 'iptal' }],
    ['dizi değer', { durum: ['basarisiz', 'basarili'] }],
    ['büyük harf', { durum: 'BASARISIZ' }],
  ]
  it.each(YONLENENLER)('%s:ödeme sayfasına yönlenir, ekran çizilmez (fail-closed)', async (_ad, sorgu) => {
    await expect(OdemeSonucRotasi(ozellik('tr', sorgu))).rejects.toThrow('NEXT_REDIRECT:/tr/odeme')
    await expect(OdemeSonucRotasi(ozellik('en', sorgu))).rejects.toThrow('NEXT_REDIRECT:/en/checkout')
  })
})
