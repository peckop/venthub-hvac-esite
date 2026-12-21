import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { YASAL_SAYFALARI } from '@/lib/yasal/metin'
import { DESTEK_KISA_YOLLARI, DESTEK_KONULARI } from './veri'

/**
 * URN-241: `/tr/destek` (`/en/support` iç yazımla aynı segment) gerçek sayfa olarak çağrılır. Beklenen metinler prototipten
 * (`Destek.dc.html`) düz yazıdır. Gönderim ucu yok: sayfada gönderme düğmesi çizilmemelidir.
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn() }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
}))

const ozellik = (lang: string, bolum = 'destek') => ({ params: Promise.resolve({ lang, bolum }) })

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('destek sayfası', () => {
  it('Türkçe: başlık, dört konu, alanlar ve KVKK; gönderme düğmesi yok', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'Teknik destek' })).toBeTruthy()
    const konu = screen.getByRole('radiogroup', { name: 'Konu' })
    expect(within(konu).getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByLabelText(/Sorunuz/)).toBeTruthy()
    expect(screen.getByLabelText(/E-posta/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'KVKK aydınlatma metnini' }).getAttribute('href')).toBe('/tr/yasal/kvkk')
    expect(screen.queryByRole('button', { name: /Destek iste|Gönder/ })).toBeNull()
    // Kaynaksız ve henüz doğru olmayan cümleler yazılmaz.
    expect(screen.queryByText(/kendiliğinden eklenir/)).toBeNull()
    expect(screen.queryByText(/Aynı gün dönüyoruz/)).toBeNull()
    expect(document.querySelector('button[type="submit"]')).toBeNull()
  })

  it('konu değişince ek alanlar ve soru yer tutucusu değişir', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByLabelText(/Gereken debi/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Arıza/ }))
    expect(screen.queryByLabelText(/Gereken debi/)).toBeNull()
    expect(screen.getByLabelText(/Seri no/)).toBeTruthy()
    expect(screen.getByLabelText(/Kurulum tarihi/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Belge talebi/ }))
    expect(screen.queryByLabelText(/Seri no/)).toBeNull()
  })

  it('sağ kolon: hedef sayfası yayında olmayan kısa yol çizilmez (404 yok); numara yoksa acil kart çizilmez', async () => {
    render(await Sayfa(ozellik('tr')))
    /* Üç hedef de henüz yayında değil (hazir:false): bölüm hiç çizilmez. Sayfalar çıkınca bayrak açılır, bu test o satırları bekler. */
    expect(DESTEK_KISA_YOLLARI.every((y) => !y.hazir)).toBe(true)
    expect(document.querySelector('[data-destek="kisa"]')).toBeNull()
    expect(document.querySelector('[data-destek="acil"]')).toBeNull()
  })

  it('numara tanımlıysa acil kartta WhatsApp bağlantısı (yeni sekme, noopener)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 500 000 00 00')
    render(await Sayfa(ozellik('tr')))
    const acil = document.querySelector('[data-destek="acil"]') as HTMLElement
    const wa = within(acil).getByRole('link', { name: 'WhatsApp' })
    expect(wa.getAttribute('href')).toBe('https://wa.me/905000000000')
    expect(wa.getAttribute('target')).toBe('_blank')
    expect(wa.getAttribute('rel')).toContain('noopener')
  })

  it('İngilizce: sözlük ve adresler İngilizce', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Technical support' })).toBeTruthy()
    expect(document.querySelector('[data-destek="kisa"]')).toBeNull()
    expect(screen.getByRole('link', { name: /KVKK|privacy|Privacy/i }).getAttribute('href')).toBe('/en/legal/privacy-notice')
  })

  it('üst veri ve statik üretim', async () => {
    const tr = await generateMetadata(ozellik('tr'))
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/destek', en: '/en/support' })
    expect((await generateMetadata(ozellik('en'))).alternates?.canonical).toBe('/en/support')
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'destek' })
  })
})

describe('destek verisi', () => {
  it('konu sırası prototipteki: seçim, montaj, arıza, belge', () => {
    expect(DESTEK_KONULARI.map((k) => k.id)).toEqual(['secim', 'montaj', 'ariza', 'belge'])
    expect(DESTEK_KONULARI.find((k) => k.id === 'belge')?.ek).toEqual([])
  })

  it('kısa yollar yalnız rota tablosundaki sabit sayfalar', () => {
    expect(DESTEK_KISA_YOLLARI.map((y) => y.hedef)).toEqual(['belgeler', 'yasal-garanti', 'yasal-teslimat'])
    /* hazir:true satırın hedef sayfası gerçekten var olmalı: yasal sayfa listesi ve belgeler sayfası kaynaktan sınanır. */
    const yasalSayfalar: readonly string[] = YASAL_SAYFALARI
    for (const y of DESTEK_KISA_YOLLARI.filter((k) => k.hazir)) {
      /* Belgeler sayfası (URN-205) yayına girince bu kolu o sayfanın varlık denetimiyle değiştirin. */
      const var_ = y.hedef.startsWith('yasal-') ? yasalSayfalar.includes(y.hedef.slice(6)) : false
      expect(var_).toBe(true)
    }
    expect(DESTEK_KISA_YOLLARI.filter((k) => k.hazir && k.hedef.startsWith('yasal-')).every((k) => yasalSayfalar.includes(k.hedef.slice(6)))).toBe(true)
  })
})
