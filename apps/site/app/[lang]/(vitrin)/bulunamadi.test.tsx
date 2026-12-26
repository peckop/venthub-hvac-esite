import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import VitrinBulunamadi from './not-found'

const durum = vi.hoisted(() => ({
  lang: 'tr' as string | undefined,
  yol: '/tr/urunler/yok',
  itilen: [] as string[],
  menu: null as null | (() => Promise<unknown>),
}))
vi.mock('next/navigation', () => ({
  useParams: () => ({ lang: durum.lang }),
  usePathname: () => durum.yol,
  useRouter: () => ({ push: (adres: string) => durum.itilen.push(adres) }),
}))
vi.mock('@/lib/katalog/menu', () => ({
  menuGruplariYukle: (dil: string) =>
    durum.menu !== null
      ? durum.menu()
      : Promise.resolve([
          { id: 'fanlar', ad: dil === 'en' ? 'Fans' : 'Fanlar', model: 12, href: dil === 'en' ? '/en/products/fans' : '/tr/urunler/fanlar', turler: [] },
          { id: 'bos', ad: 'Boş grup', model: 0, href: '/tr/urunler/bos', turler: [] },
        ]),
}))

async function ciz() {
  return render(await VitrinBulunamadi())
}

/* Kabul ölçümü EK-1d (bilinmeyen grup/tür adresi başlıksız, çıkışsız İngilizce varsayılan 404 veriyordu) ve şartname ALT-370 DR-4..DR-10 (prototip Durum.dc.html 404). */
describe('vitrin 404 sayfası', () => {
  afterEach(cleanup)

  beforeEach(() => {
    durum.lang = 'tr'
    durum.yol = '/tr/urunler/yok'
    durum.itilen = []
    durum.menu = null
  })

  it('sekme başlığı prototipteki gibi: TR "Bu adreste bir sayfa yok. | VentHub", EN "There is no page at this address. | VentHub"', async () => {
    await ciz()
    expect(document.title).toBe('Bu adreste bir sayfa yok. | VentHub')
    cleanup()
    durum.lang = 'en'
    durum.yol = '/en/products/none'
    await ciz()
    expect(document.title).toBe('There is no page at this address. | VentHub')
  })

  it('Türkçe: "404 · {adres}" satırı, tx.e_nf1 başlığı, tx.e_nf2 açıklaması; ham anahtar yok', async () => {
    const { container } = await ciz()
    expect(container.querySelector('[data-adres]')?.textContent).toBe('404 · /tr/urunler/yok')
    expect(screen.getByRole('heading', { level: 1, name: 'Bu adreste bir sayfa yok.' })).toBeTruthy()
    expect(container.textContent).toContain('Taşınan sayfalar yeni adreslerine kendiliğinden yönlenir')
    expect(container.textContent).not.toContain('⟦')
    expect(container.querySelector('[lang="tr"]')).not.toBeNull()
    expect(container.querySelector('main#icerik[data-tur="bulunamadi"]')).not.toBeNull()
    // Adres satırı başlığın ÜSTÜNDE (prototip sırası: adres, başlık, çıkış kartı).
    const adres = container.querySelector('[data-adres]') as Element
    const baslik = screen.getByRole('heading', { level: 1 })
    const kart = container.querySelector('[data-cikislar]') as Element
    expect(adres.compareDocumentPosition(baslik) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(baslik.compareDocumentPosition(kart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('telefonda boş şerit kabı çizilmez ("404 ·" satırı kapak boşluğunun hemen altında); masaüstünde şerit kabı kalır', async () => {
    const telefon = render(<OlcuBaglam.Provider value>{await VitrinBulunamadi()}</OlcuBaglam.Provider>)
    expect(telefon.container.querySelector('[data-sayfa="bulunamadi"]')?.firstElementChild?.hasAttribute('data-sayfa-yok-genel')).toBe(true)
    cleanup()
    const masaustu = await ciz()
    expect(masaustu.container.querySelector('[data-sayfa="bulunamadi"]')?.firstElementChild?.hasAttribute('data-sayfa-yok-genel')).toBe(false)
  })

  it('prototipte olmayan dolu "Ana sayfaya dön" ve "Ürünlere dön" düğmeleri çizilmez (OPS kararı)', async () => {
    await ciz()
    expect(screen.queryByRole('link', { name: 'Ana sayfaya dön' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Ürünlere dön' })).toBeNull()
  })

  it('üç çıkış kartı sırayla: Aramayı kullanın, Ürün gruplarından gidin, Teklif iste; adsız düğme yok', async () => {
    const { container } = await ciz()
    const dugmeler = [...container.querySelectorAll('[data-cikislar] button')]
    expect(dugmeler.map((d) => d.textContent)).toEqual([
      expect.stringContaining('Aramayı kullanın'),
      expect.stringContaining('Ürün gruplarından gidin'),
      expect.stringContaining('Teklif iste'),
    ])
    expect(dugmeler.map((d) => d.textContent?.slice(0, 2))).toEqual(['01', '02', '03'])
    for (const d of container.querySelectorAll('a,button')) expect((d.textContent ?? '').trim() !== '' || d.getAttribute('aria-label')).toBeTruthy()
  })

  it('"Aramayı kullanın" üst çubuğun vh-arama-ac olayını tetikler', async () => {
    await ciz()
    const dinleyici = vi.fn()
    window.addEventListener('vh-arama-ac', dinleyici)
    fireEvent.click(screen.getByRole('button', { name: /Aramayı kullanın/ }))
    window.removeEventListener('vh-arama-ac', dinleyici)
    expect(dinleyici).toHaveBeenCalledTimes(1)
  })

  it('"Ürün gruplarından gidin" ürünler sayfasına, "Teklif iste" teklif formuna gider (adresler rota tablosundan)', async () => {
    await ciz()
    fireEvent.click(screen.getByRole('button', { name: /Ürün gruplarından gidin/ }))
    fireEvent.click(screen.getByRole('button', { name: /Teklif iste/ }))
    expect(durum.itilen).toEqual(['/tr/urunler', '/tr/teklif-iste'])
  })

  it('grup çipleri yalnız modeli olan grupları grup sayfasına bağlar', async () => {
    await ciz()
    const cip = screen.getByRole('link', { name: 'Fanlar' })
    expect(cip.getAttribute('href')).toBe('/tr/urunler/fanlar')
    expect(screen.queryByRole('link', { name: 'Boş grup' })).toBeNull()
  })

  it('katalog okuması düşerse 404 sayfası yine çizilir, çipsiz', async () => {
    durum.menu = () => Promise.reject(new Error('katalog yok'))
    await ciz()
    expect(screen.getByRole('heading', { level: 1, name: 'Bu adreste bir sayfa yok.' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Teklif iste/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Fanlar' })).toBeNull()
  })

  it('İngilizce: EN başlık, 404 adres satırı ve /en çıkışları, Türkçe kalıntı yok', async () => {
    durum.lang = 'en'
    durum.yol = '/en/products/nothing'
    const { container } = await ciz()
    expect(container.querySelector('[data-adres]')?.textContent).toBe('404 · /en/products/nothing')
    expect(screen.getByRole('heading', { level: 1, name: 'There is no page at this address.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Fans' }).getAttribute('href')).toBe('/en/products/fans')
    fireEvent.click(screen.getByRole('button', { name: /Go by product group/ }))
    fireEvent.click(screen.getByRole('button', { name: /Request a quote/ }))
    expect(durum.itilen).toEqual(['/en/products', '/en/request-quote'])
    expect(container.textContent).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
    expect(container.querySelector('[lang="en"]')).not.toBeNull()
  })

  it('adres okunamazsa yer tutucu "/tr/…" yazılır', async () => {
    durum.yol = ''
    const { container } = await ciz()
    expect(container.querySelector('[data-adres]')?.textContent).toBe('404 · /tr/…')
  })

  // URN-303 (prototip Urun.dc.html sayfaYokM): adres model biçimindeyse modele özel gövde; durum kodu 404 kalır (notFound() sayfa katmanında).
  it('model biçimli adres (-p-<sku>): "Model bulunamadı" başlığı, Bulunamadı rozeti, tek "Ürünler" düğmesi; çıkış kartı yok', async () => {
    durum.yol = '/tr/urunler/lineo-quiet-p-vrt-99999'
    const { container } = await ciz()
    expect(screen.getByRole('heading', { level: 1, name: 'Model bulunamadı' })).toBeTruthy()
    // Sekme başlığı modele özel (prototip Urun.dc.html, Tasarım ölçümü 23 Aralık): "Model bulunamadı | VentHub".
    expect(document.title).toBe('Model bulunamadı | VentHub')
    expect(container.textContent).toContain('Bulunamadı')
    expect(container.textContent).toContain('Bu adresteki model bulunamadı')
    expect(screen.getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.queryByRole('link', { name: 'Ürünlere dön' })).toBeNull()
    expect(container.querySelectorAll('[data-sayfa-yok] a')).toHaveLength(1)
    expect(container.querySelector('[data-cikislar]')).toBeNull()
    expect(container.textContent).not.toContain('⟦')
    // URN-352 A26 (prototip Urun.dc.html sayfaYok): kırıntı şeridi yok, başlık doğrudan PageTitle; "Anasayfa" bağlantısı çizilmez.
    expect(screen.queryByRole('link', { name: 'Anasayfa' })).toBeNull()
  })

  it('ALT-461: ana alanın alt boşluğu telefonda yok (altbilgi üstü +18 px), masaüstünde var', async () => {
    const { container } = await ciz()
    const sinif = container.querySelector('main#icerik')?.className.split(/\s+/) ?? []
    expect(sinif).toContain('pb-0')
    expect(sinif).toContain('md:pb-block')
    expect(sinif).not.toContain('pb-block')
  })

  it('model biçimli adres İngilizce: EN başlık ve /en/products çıkışı', async () => {
    durum.lang = 'en'
    durum.yol = '/en/products/lineo-quiet-p-vrt-99999'
    const { container } = await ciz()
    expect(screen.getByRole('heading', { level: 1, name: 'Model not found' })).toBeTruthy()
    expect(document.title).toBe('Model not found | VentHub')
    expect(screen.getByRole('link', { name: 'Products' }).getAttribute('href')).toBe('/en/products')
    expect(container.textContent).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
  })
})
