import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import VitrinDuzeni from '@/app/[lang]/(vitrin)/layout'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import { secimYaz } from './cerez-kayit'
import { vitrinAyariParametreden } from './dilden-metin'

/**
 * TSR-144: `menuGruplariYukle(dil)` verisi vitrin kabuğunun `bant.urunGruplari` alanına bağlanır (gerçek düzen + gerçek
 * bant; yalnız veri yükleyicisi sahte, kendi testleri lib/katalog/menu altında).
 */
const yukle = vi.hoisted(() => vi.fn<(dil: Dil) => Promise<MegaMenuGrup[]>>())
vi.mock('@/lib/katalog/menu', () => ({ menuGruplariYukle: yukle }))
const yol = vi.hoisted(() => ({ deger: '/tr' }))
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<typeof import('next/navigation')>()),
  usePathname: () => yol.deger,
}))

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
  yol.deger = '/tr'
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

  it('KB-19: ikinci katta "Nasıl teklif alınır" yok (prototip kararı 5B)', async () => {
    render(await duzen())
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    expect(within(nav).queryByRole('link', { name: sozluk('tr')['f.nasil'] })).toBeNull()
  })

  it('KB-16: son baktığınız ürünler menüde (ilk 3), "Temizle" listeyi boşaltır; KB-18 (bulunulan grup seçimi DS MegaMenu içindedir, burada yalnız kimlik geçirilir)', async () => {
    const kayit = (sku: string) => ({ sku, adlar: { tr: `Model ${sku}`, en: null }, adresler: { tr: `/tr/urunler/m-${sku}`, en: null } })
    secimYaz({ islevsel: true }) // İşlevsel izin açık (ALT-488): izin yokken vh-son-gez okunmaz
    window.localStorage.setItem('vh-son-gez', JSON.stringify(['a', 'b', 'c', 'd'].map(kayit)))
    yol.deger = '/tr/urunler/jet-fanlar'
    render(await duzen())
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Ürünler' }))
    const panel = within(screen.getByRole('dialog', { name: 'Ürünler' }))
    const sonlar = () => panel.getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.startsWith('/tr/urunler/m-'))
    expect(sonlar()).toEqual(['/tr/urunler/m-a', '/tr/urunler/m-b', '/tr/urunler/m-c'])
    fireEvent.click(panel.getByRole('button', { name: sozluk('tr')['t.temizle'] }))
    expect(sonlar()).toEqual([])
    window.localStorage.clear()
  })

  it('KB-16: İşlevsel KAPALIYKEN (öntanım) kayıt dolu olsa da "son baktıklarınız" bölümü menüde yok', async () => {
    const kayit = (sku: string) => ({ sku, adlar: { tr: `Model ${sku}`, en: null }, adresler: { tr: `/tr/urunler/m-${sku}`, en: null } })
    window.localStorage.clear()
    window.localStorage.setItem('vh-son-gez', JSON.stringify(['a', 'b', 'c'].map(kayit)))
    yol.deger = '/tr/urunler/jet-fanlar'
    render(await duzen())
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Ürünler' }))
    const panel = within(screen.getByRole('dialog', { name: 'Ürünler' }))
    expect(panel.getAllByRole('link').filter((a) => (a.getAttribute('href') ?? '').startsWith('/tr/urunler/m-'))).toEqual([])
    expect(panel.queryByRole('button', { name: sozluk('tr')['t.temizle'] })).toBeNull()
    window.localStorage.clear()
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
  })
})

/** TSR-136: telefonda alt çubuğun "Ürünler" sekmesi prototipteki iki sütunlu "Kategoriler" alt tabakasını açar (DS `MobileTree`). */
describe('vitrin düzeni: telefonda "Kategoriler" alt tabakası', () => {
  const sekme = () => within(screen.getByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] })).getByRole('link', { name: 'Ürünler' })
  const tabakaAc = async () => {
    ekran(true)
    render(await duzen())
    const dugme = sekme()
    dugme.focus()
    fireEvent.click(dugme)
    return within(screen.getByRole('dialog', { name: 'Kategoriler' }))
  }
  const solSutun = (tabaka: ReturnType<typeof within>) => within(tabaka.getByRole('navigation', { name: 'Kategoriler' }))

  it('solda ürün kökü ve gruplar, sağda seçili grubun türleri; tam ekran menü açılmaz', async () => {
    const tabaka = await tabakaAc()
    expect(screen.queryByRole('dialog', { name: sozluk('tr')['js.MENÜ'] })).toBeNull()
    expect(solSutun(tabaka).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(solSutun(tabaka).getAllByRole('button').map((b) => b.textContent)).toEqual(['Konut Havalandırma Ürünleri', 'Jet Fanlar'])
    expect(tabaka.getByRole('link', { name: /^Tüm Konut Havalandırma Ürünleri/ }).getAttribute('href')).toBe('/tr/urunler/konut-havalandirma-urunleri')
    expect(tabaka.getByRole('link', { name: /^Banyo Fanları\s*203 model/ }).getAttribute('href')).toBe('/tr/urunler/banyo-fanlari')
    expect(tabaka.getByRole('link', { name: /^Şömine ve Baca Fanları\s*1 model/ }).getAttribute('href')).toBe('/tr/urunler/somine-ve-baca-fanlari')
    expect(tabaka.queryByText('Buradasınız')).toBeNull()
  })

  it('soldaki gruba basınca sağ sütun o grubun türlerine geçer', async () => {
    const tabaka = await tabakaAc()
    fireEvent.click(solSutun(tabaka).getByRole('button', { name: 'Jet Fanlar' }))
    expect(tabaka.getByRole('link', { name: /^Tüm Jet Fanlar/ }).getAttribute('href')).toBe('/tr/urunler/jet-fanlar')
    expect(tabaka.queryByRole('link', { name: /^Banyo Fanları/ })).toBeNull()
  })

  it('bulunulan tür sayfasında o grup seçili gelir ve "Buradasınız" yazar', async () => {
    yol.deger = '/tr/urunler/jet-fanlar'
    const tabaka = await tabakaAc()
    expect(solSutun(tabaka).getByRole('button', { name: /^Jet Fanlar/ }).getAttribute('aria-current')).toBe('true')
    expect(tabaka.getAllByText('Buradasınız').length).toBeGreaterThan(0)
  })

  it.each([
    ['/tr/markalar', 'page'],
    ['/tr/markalar/vortice', 'page'],
    ['/tr/urunler/jet-fanlar', 'page'],
    ['/tr/arama', 'page'],
    // Kabul turu D · K-3: prototipte Karşılaştır ve Uygulama alanları sayfalarında da "Ürünler" vurgulu.
    ['/tr/karsilastir', 'page'],
    ['/tr/uygulama-alanlari', 'page'],
    ['/tr/uygulama-alanlari/magaza-ve-avm-havalandirmasi', 'page'],
    ['/tr/belgeler', null],
  ])('alt çubukta "Ürünler" sekmesi %s sayfasında işaretli: %s', async (adres, beklenen) => {
    yol.deger = adres
    ekran(true)
    render(await duzen())
    expect(sekme().getAttribute('aria-current')).toBe(beklenen)
  })

  it('alt çubukta "Bize ulaşın" sekmesi iletişim sayfasında işaretli, Ürünler değil (BL-5, DS-4)', async () => {
    yol.deger = '/tr/iletisim'
    ekran(true)
    render(await duzen())
    const cubuk = within(screen.getByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] }))
    expect(cubuk.getByRole('link', { name: sozluk('tr')['ds.tab-iletisim'] }).getAttribute('aria-current')).toBe('page')
    expect(sekme().getAttribute('aria-current')).toBeNull()
  })

  it('destek sayfasında alt çubukta hiçbir sekme işaretli değil: prototipte destekte seçili sekme yok (kabul turu D · DS-4)', async () => {
    yol.deger = '/tr/destek'
    ekran(true)
    render(await duzen())
    const cubuk = within(screen.getByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] }))
    expect(cubuk.getByRole('link', { name: sozluk('tr')['ds.tab-iletisim'] }).getAttribute('aria-current')).toBeNull()
    expect(sekme().getAttribute('aria-current')).toBeNull()
    expect(cubuk.queryAllByRole('link').filter((a) => a.getAttribute('aria-current') !== null)).toEqual([])
  })

  it('modeli olmayan grup ve tür çizilmez', async () => {
    yukle.mockResolvedValue([
      { ...GRUPLAR[0]!, turler: [...GRUPLAR[0]!.turler, { id: 'bos-tur', ad: 'Boş tür', model: 0 }] },
      { id: 'bos', ad: 'Boş grup', model: 0, href: '/tr/urunler/bos', turler: [] },
    ])
    const tabaka = await tabakaAc()
    expect(tabaka.queryByText('Boş grup')).toBeNull()
    expect(tabaka.queryByText('Boş tür')).toBeNull()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    ['Kapat düğmesi', () => fireEvent.click(within(screen.getByRole('dialog', { name: 'Kategoriler' })).getByRole('button', { name: 'Kapat' }))],
  ])('%s kapatır, odak sekmeye döner', async (_ad, kapat) => {
    await tabakaAc()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Kategoriler' })))
    kapat()
    expect(screen.queryByRole('dialog', { name: 'Kategoriler' })).toBeNull()
    expect(document.activeElement).toBe(sekme())
  })

  it('bağlantıya basınca gezinme engellenmez, tabaka kapanır', async () => {
    const tabaka = await tabakaAc()
    let engellendi: boolean | undefined
    const dinle = (olay: Event) => {
      engellendi = olay.defaultPrevented
      olay.preventDefault()
    }
    window.addEventListener('click', dinle)
    fireEvent.click(tabaka.getByRole('link', { name: /^Banyo Fanları/ }))
    window.removeEventListener('click', dinle)
    expect(engellendi).toBe(false)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Kategoriler' })).toBeNull())
  })

  it('axe: açık tabakada ihlal yok', async () => {
    await tabakaAc()
    expect((await axe(document.body)).violations).toEqual([])
  })

  it('grup verisi yokken sekme bugünkü gibi tam ekran menüyü açar ve menüde "Ürünler" kök satırı EKLENMEZ (KB-38)', async () => {
    yukle.mockResolvedValue([])
    ekran(true)
    render(await duzen())
    fireEvent.click(sekme())
    const pencere = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] }))
    expect(screen.queryByRole('dialog', { name: 'Kategoriler' })).toBeNull()
    expect(within(pencere).queryByRole('link', { name: /^Ürünler/ })).toBeNull()
  })
})

/** TSR-136: tam ekran menünün site gezintisi prototiple aynı sıradadır (SiteShell `baglantilar`; teklif listesi hariç). */
describe('vitrin düzeni: tam ekran menü site gezintisi', () => {
  const SATIRLAR = [
    ['Uygulama alanları', 'İhtiyacınıza göre seçin; her alanda bölümler ve uygun ürünler.'],
    ['Markalar', 'Marka sayfaları ve ürünleri'],
    ['Bilgi Merkezi', 'Seçim, montaj ve verimlilik yazıları'],
    ['Hesapla', 'Debi, basınç kaybı, hava perdesi, jet fan'],
    ['İndirme Merkezi', 'Katalog, teknik föy, CAD'],
    // KB-37: Teklif listesi İndirme Merkezi'nden sonra.
    ['Teklif listesi', 'Seçtiğiniz modeller tek listede'],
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

  it('telefon: aynı sıra, açıklama ve numara yok; grup varken "Ürünler" satırı yok (kök alt tabakada)', async () => {
    const satirlar = await menuyuAc(true)
    expect(satirlar.map((a) => a.textContent)).toEqual(SATIRLAR.map(([ad]) => `${ad}→`))
  })
})
