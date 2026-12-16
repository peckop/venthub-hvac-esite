import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VitrinDuzeni from '@/app/[lang]/(vitrin)/layout'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import { vitrinAyariParametreden } from './dilden-metin'

/**
 * TSR-144: `menuGruplariYukle(dil)` verisi vitrin kabuğunun `bant.urunGruplari` alanına bağlanır (gerçek düzen + gerçek
 * bant; yalnız veri yükleyicisi sahte, kendi testleri lib/katalog/menu altında).
 */
const yukle = vi.hoisted(() => vi.fn<(dil: Dil) => Promise<MegaMenuGrup[]>>())
vi.mock('@/lib/katalog/menu', () => ({ menuGruplariYukle: yukle }))

const GRUPLAR: MegaMenuGrup[] = [
  {
    id: 'konut',
    ad: 'Konut Havalandırma Ürünleri',
    model: 204,
    href: '/tr/urunler/konut-havalandirma-urunleri',
    turler: [
      { id: 'chimney-fans', ad: 'Şömine ve Baca Fanları', model: 1, href: '/tr/urunler/somine-ve-baca-fanlari' },
      { id: 'bathroom-toilet-fans', ad: 'Banyo Fanları', model: 203, href: '/tr/urunler/banyo-fanlari', foto: 'https://medya.venthub.com.tr/urun/a.webp' },
    ],
  },
  { id: 'jet-fans', ad: 'Jet Fanlar', model: 37, href: '/tr/urunler/jet-fanlar', turler: [{ id: 'jet-fans', ad: 'Jet Fanlar', model: 37 }] },
]

const duzen = () => VitrinDuzeni({ children: <main id="icerik">Gövde</main>, params: Promise.resolve({ lang: 'tr' }) })

/** jsdom Tailwind yüklemez: `md` kırılımının görünürlük sınıfları stil olarak yazılır (bant.test.tsx ile aynı). */
function ekran(mobil: boolean) {
  document.getElementById('kirilim')?.remove()
  const stil = document.createElement('style')
  stil.id = 'kirilim'
  stil.textContent = mobil ? '.hidden{display:none}' : '.md\\:hidden{display:none}.hidden{display:none}.hidden.md\\:block{display:block}'
  document.head.appendChild(stil)
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : sorgu.includes('min-width') ? !mobil : false,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  yukle.mockReset()
  yukle.mockResolvedValue(GRUPLAR)
  ekran(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('vitrin ayarı: menü grupları', () => {
  it.each(['tr', 'en'] as const)('%s: gruplar o dil için okunur ve banda yazılır', async (lang) => {
    const { bant } = await vitrinAyariParametreden(Promise.resolve({ lang }))
    expect(yukle).toHaveBeenCalledWith(lang)
    expect(bant.urunGruplari).toEqual(GRUPLAR.map((g) => ({ ...g, ikon: expect.stringContaining('venthub-kat-fan-24-lacivert') })))
  })

  it('geçersiz dilde yükleyici çağrılmadan 404 olur', async () => {
    await expect(vitrinAyariParametreden(Promise.resolve({ lang: 'de' }))).rejects.toThrow()
    expect(yukle).not.toHaveBeenCalled()
  })
})

describe('vitrin düzeni: ürün menüsü', () => {
  it('dolu liste: "Ürünler" düğmesi grupları, türleri ve tüm ağaç bağlantısını açar', async () => {
    render(await duzen())
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Ürünler' }))
    const panel = within(screen.getByRole('dialog', { name: 'Ürünler' }))
    expect(panel.getByRole('link', { name: /^Konut Havalandırma Ürünleri/ }).getAttribute('href')).toBe('/tr/urunler/konut-havalandirma-urunleri')
    expect(panel.getByRole('link', { name: /^Jet Fanlar/ }).getAttribute('href')).toBe('/tr/urunler/jet-fanlar')
    // Grup satırı simgeyi dekoratif görsel olarak çizer (ikonKok verilmeden, hazır adresle).
    const simge = panel.getByRole('link', { name: /^Jet Fanlar/ }).querySelector('img')
    expect(simge?.getAttribute('src')).toContain('venthub-kat-fan-24-lacivert')
    expect(simge?.getAttribute('alt')).toBe('')
    expect(panel.getByRole('link', { name: /^Banyo Fanları/ }).getAttribute('href')).toBe('/tr/urunler/banyo-fanlari')
    expect(panel.getByRole('link', { name: sozluk('tr')['tx.e_agac'] }).getAttribute('href')).toBe('/tr/urunler')
  })

  it('boş liste (okuma hatası): açılmayan düğme yok, "Ürünler" düz bağlantıdır', async () => {
    yukle.mockResolvedValue([])
    render(await duzen())
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    expect(within(nav).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(within(nav).queryByRole('button')).toBeNull()
  })

  it('telefon tam ekran menüsü grupları ilk türün fotoğrafıyla listeler', async () => {
    ekran(true)
    render(await duzen())
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.menu-2'] }))
    const pencere = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] }))
    const gruplar = within(within(pencere).getByRole('navigation', { name: sozluk('tr')['js.ÜRÜN GRUPLARI'] }))
    const konut = gruplar.getByRole('link', { name: /^Konut Havalandırma Ürünleri/ })
    expect(konut.getAttribute('href')).toBe('/tr/urunler/konut-havalandirma-urunleri')
    expect(konut.querySelector('[aria-hidden="true"]')?.getAttribute('style')).toContain('https://medya.venthub.com.tr/urun/a.webp')
    // Hiçbir türünde fotoğraf olmayan grup foto kutusu çizmez.
    expect(gruplar.getByRole('link', { name: /^Jet Fanlar/ }).innerHTML).not.toContain('url(')
    // Ürün köküne giden yol telefonda kaybolmaz.
    expect(within(pencere).getByRole('link', { name: /^Ürünler/ }).getAttribute('href')).toBe('/tr/urunler')
  })
})

/** TSR-136: tam ekran menünün site gezintisi prototiple aynı sıradadır (SiteShell `baglantilar`; teklif listesi hariç). */
describe('vitrin düzeni: tam ekran menü site gezintisi', () => {
  const SATIRLAR = [
    ['Uygulama alanları', 'İhtiyacınıza göre seçin; her alanda bölümler ve uygun ürünler.'],
    ['Markalar', 'Marka sayfaları ve ürünleri'],
    ['Bilgi Merkezi', 'Seçim, montaj ve verimlilik yazıları'],
    ['Hesapla', 'Ürün seçici ve hava debisi'],
    ['İndirme Merkezi', 'Katalog, teknik föy, CAD'],
    ['İletişim', 'Teknik soru ve teklif talebi'],
    ['Hakkımızda', 'VentHub ve bu site hakkında'],
  ] as const

  const menuyuAc = async (mobil: boolean) => {
    const tr = sozluk('tr')
    ekran(mobil)
    render(await duzen())
    fireEvent.click(screen.getByRole('button', { name: tr['t.menu-2'] }))
    const ad = tr[mobil ? 'js.MENÜ' : 'js.SİTE GEZİNTİSİ']
    const pencere = await waitFor(() => screen.getByRole('dialog', { name: ad }))
    return within(within(pencere).getByRole('navigation', { name: ad })).getAllByRole('link')
  }

  it('masaüstü: numaralı satırlar prototip sırasında ve açıklamalı; "Ürünler" satırı yok', async () => {
    const satirlar = await menuyuAc(false)
    expect(satirlar.map((a) => a.textContent)).toEqual(SATIRLAR.map(([ad, alt], i) => `0${i + 1}${ad}${alt}→`))
  })

  it('telefon: başta ürün köküne giden "Ürünler" (tek yol), sonra aynı sıra; açıklama ve numara yok', async () => {
    const satirlar = await menuyuAc(true)
    expect(satirlar.map((a) => a.textContent)).toEqual(['Ürünler', ...SATIRLAR.map(([ad]) => ad)].map((ad) => `${ad}→`))
  })
})
