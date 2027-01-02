import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import PlanSayfasi from './page'

/** TSR-257: planlanan sayfa iskeleti (PI-1..8). Kapı ve gezinme sahte; veri yok (Supabase kullanılmaz). */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const ac = async (kimlik: string, lang = 'tr') => render(await PlanSayfasi({ params: Promise.resolve({ lang, kimlik }) }))

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('plan iskelet sayfası', () => {
  it('kapı geçmezse sayfa çizilmez ve params okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr', kimlik: 's-rapor' })
    const izle = vi.spyOn(params, 'then')
    await expect(PlanSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac('s-rapor', 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(['olmayan', 'constructor', '__proto__'])('PI-7: bilinmeyen kimlik (%s) panel girişine yönlenir', async (kimlik) => {
    await expect(ac(kimlik)).rejects.toThrow('NEXT_REDIRECT:/tr/panel')
    await expect(ac(kimlik, 'en')).rejects.toThrow('NEXT_REDIRECT:/en/panel')
  })

  it('PM-3: gerçek sayfası kurulmuş kimlik (talepler) gerçek sayfaya yönlenir', async () => {
    await expect(ac('talepler')).rejects.toThrow('NEXT_REDIRECT:/tr/panel/talepler')
  })

  it('PM-3 (URN-413 B): ay-ortak Ortak listeler sayfasına, k-birim aynı sayfanın ölçü birimleri kartına yönlenir; iskelet çizilmez', async () => {
    await expect(ac('ay-ortak')).rejects.toThrow('NEXT_REDIRECT:/tr/panel/ayarlar/ortak-listeler')
    await expect(ac('k-birim', 'en')).rejects.toThrow('NEXT_REDIRECT:/en/panel/ayarlar/ortak-listeler?bolum=birim')
  })

  it('bilinen kimlik (s-rapor, TR): başlık, "henüz kurulmadı" alt yazısı, kırıntı, adım ve yalnız ilgili kart', async () => {
    const { container } = await ac('s-rapor')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Satış özeti')
    expect(screen.getByText('Satış modülü · bu sayfa planda, henüz kurulmadı.')).toBeTruthy()
    const kirinti = screen.getByRole('navigation', { name: 'Konum' })
    expect(within(kirinti).getByText('Satış')).toBeTruthy()
    expect(within(kirinti).getByText('Satış özeti').getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('Kurulacağı adım: 1 · İlk gerçek teklif (Takip derinliği 2. adım)')).toBeTruthy()
    expect(screen.getByText('Talepten siparişe. Proje, teklif, revizyon, onay, sipariş.')).toBeTruthy()
    // PI-5: ilgili kart "Satış özeti" planda yok → modülün bütün kartları (8), alt yazı modül biçiminde.
    expect(screen.getByRole('heading', { name: 'Bu sayfada neler olacak' })).toBeTruthy()
    expect(screen.getByText('Satış modülünün planlanan kapsamı.')).toBeTruthy()
    expect(container.querySelectorAll('section[aria-labelledby="plan-kapsam"] ul')).toHaveLength(8)
    expect(screen.getByRole('heading', { name: 'Bağlı modüller' })).toBeTruthy()
    expect(screen.getByText(/Cari \(zorunlu\)/)).toBeTruthy()
    expect(container.querySelector('main')?.id).toBe('icerik')
  })

  it('PI-5: sayfanın ilgili kartı planda varsa yalnız o kart ve "Planlanan kapsam" alt yazısı', async () => {
    const { container } = await ac('st-sayim')
    expect(container.querySelectorAll('section[aria-labelledby="plan-kapsam"] ul')).toHaveLength(1)
    expect(screen.getByText('Barkod / kod ile sayım (mobil)')).toBeTruthy()
    expect(screen.getByText('Planlanan kapsam (modül derinlik planı).')).toBeTruthy()
    expect(screen.queryByText('Kritik seviye, sipariş miktarı (ürün ya da depo bazında)')).toBeNull()
  })

  it('EN: sözlükten İngilizce başlık ve kalıplar; kapsam metni ürün planıdır, Türkçe kalır', async () => {
    await ac('mu-kasa', 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe('Kasa')
    expect(screen.getByText(/module · this page is planned, not built yet\.$/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'What this page will hold' })).toBeTruthy()
    expect(screen.getByText('Kasa hesapları (TL, USD, EUR)')).toBeTruthy()
  })

  it('Mağaza sayfası Site siparişleri kurulduğu için gerçek sayfaya yönlenir (STS-107)', async () => {
    await expect(ac('site-siparisler')).rejects.toThrow('NEXT_REDIRECT:/tr/panel/site-siparisleri')
  })

  it('erişilebilirlik: axe 0', async () => {
    const { container } = await ac('mu-kasa')
    expect((await axe(container)).violations).toEqual([])
  })
})
