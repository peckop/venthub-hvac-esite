import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import VitrinDuzeni from '@/app/[lang]/(vitrin)/layout'
import { sozluk } from '@/i18n'
import { BANT_ANAHTARLARI } from './bant-menu'
import {
  CEREZ_ANAHTARLARI,
  CEREZ_DEPO_ANAHTARI,
  CEREZ_ON_GIZLE_BETIGI,
  CEREZ_ON_GIZLE_STILI,
  CEREZ_SERIT_ANAHTARI,
  CEREZ_SERIT_SURESI,
  CEREZ_SURUMU,
  ISLEVSEL_ANAHTARLARI,
  islevselYaz,
  kayitCoz,
  secimYaz,
  seritKapali,
} from './cerez-kayit'
import { bantAdresleriDilden, bantAyariDilden, cerezMetniDilden } from './dilden-metin'
import { CerezBandi } from './index'
import { cerezBandiniAc } from './cerez-olayi'
import { useSatinAl } from './satin-al-kaydi'

/**
 * TSR-105 Dalga 1: vitrin bandı (gerçek düzen + gerçek sözlük + gerçek rota tablosu) ve çerez bandı. Boyutlar (276×44 /
 * 166×44) jsdom'da ölçülmez; gerçek tarayıcı ölçümü ayrı iştir.
 */
const DILLER = ['tr', 'en'] as const
const SAYFA = <main id="icerik">Sayfa gövdesi</main>
const duzen = (lang: string) => VitrinDuzeni({ children: SAYFA, params: Promise.resolve({ lang }) })

/**
 * jsdom Tailwind yüklemez: kırılımın (`md`, 768px) görünürlük sınıfları sayfaya stil olarak yazılır. Rol sorguları ve axe
 * gizli varyantı gerçek tarayıcıdaki gibi (display:none) dışlar.
 */
function kirilim(mobil: boolean) {
  document.getElementById('kirilim')?.remove()
  const stil = document.createElement('style')
  stil.id = 'kirilim'
  stil.textContent = mobil ? '.hidden{display:none}' : '.md\\:hidden{display:none}.hidden{display:none}.hidden.md\\:block{display:block}'
  document.head.appendChild(stil)
}

/** Öğe ve atalarından hiçbiri display:none değil. */
function gorunur(oge: Element): boolean {
  for (let e: Element | null = oge; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') return false
  return true
}
const gorunenler = (kok: ParentNode, secici: string) => [...kok.querySelectorAll(secici)].filter(gorunur)

/** `matchMedia` sahtesi: telefon sorgusu (max-width) `mobil`, geniş sorgu (min-width 1180) `genis`. */
function ekran(mobil: boolean, genis = !mobil) {
  kirilim(mobil)
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : sorgu.includes('min-width') ? genis : false,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  window.localStorage.clear()
  kirilim(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('bant: sözlük', () => {
  it.each(DILLER)('%s: bandın ve çerez bandının her anahtarı dolu ve anahtarın kendisi değil', (dil) => {
    const kaynak: Readonly<Record<string, string>> = sozluk(dil)
    const eksik = [...BANT_ANAHTARLARI, ...CEREZ_ANAHTARLARI].filter((a) => !kaynak[a]?.trim() || kaynak[a] === a)
    expect(eksik).toEqual([])
  })
})

/**
 * URN-288 kalıcı kapı: telefon satın alma çubuğunu KABUK çizer ve metnini `bant.metin`den alır (sayfa alt kümesinden değil). Çubuğun ve
 * içindeki bileşenlerin `M('...')` anahtarı `BANT_ANAHTARLARI`nda yoksa çubuk "⟦t.adet⟧" gibi ham anahtar gösterir (t.ara-2 ve t.adet olayları).
 */
const CUBUK_KAYNAKLARI = [
  '../ds/product/MobileBuyBar.tsx',
  '../ds/button/QuoteRequestButton.tsx',
  '../ds/data/QuantityStepper.tsx',
  '../ds/product/VariantPicker.tsx',
  '../ds/product/FiyatNot.tsx',
  '../ds/surface/Panel.tsx',
]

describe('bant: telefon satın alma çubuğu sözlüğü (URN-288)', () => {
  it('çubuğun bileşenlerinin her M() anahtarı bant anahtarlarında', () => {
    const bant = new Set<string>(BANT_ANAHTARLARI)
    const eksik: string[] = []
    for (const dosya of CUBUK_KAYNAKLARI) {
      const kaynak = readFileSync(fileURLToPath(new URL(dosya, import.meta.url)), 'utf8')
      for (const e of kaynak.matchAll(/\bM\('([^']+)'\)/g)) {
        const anahtar = e[1]
        if (anahtar !== undefined && !bant.has(anahtar)) eksik.push(`${dosya}: ${anahtar}`)
      }
    }
    expect(eksik).toEqual([])
  })

  function CubukKaydi() {
    useSatinAl({
      kip: 'teklif',
      secimEtiketi: 'Ø100',
      eksenler: [{ id: 'cap', ad: 'Çap (mm)', secenekler: [{ deger: 'a', ad: 'Ø100' }, { deger: 'b', ad: 'Ø125' }] }],
      secim: { cap: 'a' },
      onSecim: () => {},
      degerler: [{ e: 'Debi', v: '300 m³/h' }],
      onAdet: () => {},
      adet: 1,
      onEkle: () => {},
    })
    return <p>sayfa</p>
  }

  it.each(DILLER)('%s: gerçek düzende çubuk ve "Model seçin" paneli ham anahtar (⟦) göstermez', async (dil) => {
    ekran(true)
    const { container } = render(
      await VitrinDuzeni({
        children: (
          <main id="icerik">
            <CubukKaydi />
          </main>
        ),
        params: Promise.resolve({ lang: dil }),
      }),
    )
    expect(container.innerHTML).not.toContain('⟦')
    fireEvent.click(screen.getByRole('button', { name: /Ø100/ }))
    expect(document.body.innerHTML).not.toContain('⟦')
  })
})

describe('bant: telefon başlığındaki Teklif simgesi (TL-2)', () => {
  function Kayit() {
    useSatinAl({ kip: 'teklif', secimEtiketi: 'Ø100', eksenler: [], secim: {}, onSecim: () => {}, degerler: [], onAdet: () => {}, adet: 1, onEkle: () => {} })
    return <p>sayfa</p>
  }

  it('basınca teklif listesi panelini açar (prototip)', async () => {
    ekran(true)
    render(await VitrinDuzeni({ children: <main id="icerik"><Kayit /></main>, params: Promise.resolve({ lang: 'tr' }) }))
    const dugme = document.querySelector<HTMLButtonElement>('[data-kabuk-baslik] button[data-vh-ucus-hedef="teklif"]')
    if (dugme === null) throw new Error('telefon başlığında Teklif simgesi yok')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(dugme)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('bant: gerçek vitrin düzeni (masaüstü)', () => {
  it.each(DILLER)('%s: axe 0, tek header ve footer, kabuk main üretmez, gezinme adlı', async (dil) => {
    const { container } = render(await duzen(dil))
    expect(gorunenler(container, 'header')).toHaveLength(1)
    expect(container.querySelectorAll('footer')).toHaveLength(1)
    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('contentinfo')).toBeTruthy()
    for (const nav of container.querySelectorAll('nav')) expect(nav.getAttribute('aria-label')?.trim()).toBeTruthy()
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it.each(DILLER)('%s: ölü "#" bağlantısı yok; her adres dil önekli ya da atla bağlantısı', async (dil) => {
    const { container } = render(await duzen(dil))
    const hrefler = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '')
    expect(hrefler.length).toBeGreaterThan(10)
    // Alt bilgideki TR/EN, öteki dilin ana sayfasına gider (FullMenu ile aynı davranış).
    const oteki = dil === 'tr' ? '/en' : '/tr'
    expect(hrefler.filter((h) => h !== '#icerik' && h !== `/${dil}` && h !== oteki && !h.startsWith(`/${dil}/`))).toEqual([])
    expect(container.textContent).not.toContain(sozluk(dil)['f.nasil'])
  })

  it('TR adresleri rota tablosundan gelir', () => {
    const a = bantAdresleriDilden('tr')
    expect(a.urunler).toBe('/tr/urunler')
    expect(a.cerez).toBe('/tr/yasal/cerez')
    expect(a.sss).toBe('/tr/destek#sss')
    expect(a['nasil-teklif']).toBeUndefined()
  })

  it('DS-46: altbilgi SSS çapası dile göre (TR #sss, EN #faq; destek sayfasındaki bölüm kimliğiyle aynı)', () => {
    expect(bantAdresleriDilden('tr').sss).toBe('/tr/destek#sss')
    expect(bantAdresleriDilden('en').sss).toBe('/en/support#faq')
  })

  it('grup verisi yokken "Ürünler" açılmayan düğme değil düz bağlantıdır', async () => {
    render(await duzen('tr'))
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    expect(within(nav).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(within(nav).queryByRole('button')).toBeNull()
  })

  it('K-1 (kabul turu D): ikinci kat bandı içerik kutusu modelinde: min 46 px + alt çizgi 1 px = 47 px (prototip), Tailwind preflight daraltmaz', async () => {
    render(await duzen('tr'))
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    expect(nav.style.boxSizing).toBe('content-box')
    expect(nav.style.minHeight).toBe('46px')
  })

  it('alt bilgide "Çerez politikası" yasal sayfaya gider', async () => {
    render(await duzen('tr'))
    const alt = screen.getByRole('contentinfo')
    expect(within(alt).getByRole('link', { name: 'Çerez politikası' }).getAttribute('href')).toBe('/tr/yasal/cerez')
    expect(within(alt).getByRole('button', { name: 'Çerez tercihleri' })).toBeTruthy()
  })
})

describe('bant: telefon', () => {
  it('alt sekme çubuğu çizilir; ☰ tam ekran menüyü açar; axe 0', async () => {
    ekran(true)
    const { container } = render(await duzen('tr'))
    expect(screen.getByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.menu-2'] }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] })).toBeTruthy())
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  const menuyuAc = async () => {
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.menu-2'] }))
    const pencere = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] }))
    return within(pencere)
  }

  /** Tıklamada tarayıcı gezinmesi engellendi mi: kabarcıklanmanın sonunda (React işleyicisinden sonra) ölçülür. */
  const engellendiMi = (oge: Element) => {
    let engellendi: boolean | undefined
    const dinle = (olay: Event) => {
      engellendi = olay.defaultPrevented
      olay.preventDefault() // jsdom gezinmeyi uygulamaz
    }
    window.addEventListener('click', dinle)
    fireEvent.click(oge)
    window.removeEventListener('click', dinle)
    return engellendi
  }

  it('menüdeki her bağlantı gerçek adrese gider: tıklama engellenmez, menü kapanır; "Ürünler" kök satırı yok (KB-38)', async () => {
    ekran(true)
    render(await duzen('tr'))
    const menu = await menuyuAc()
    expect(menu.queryByRole('link', { name: new RegExp(`^${sozluk('tr')['tx.e_urunler']}`) })).toBeNull()
    // "Çerez tercihleri" adres değil eylemdir (FullMenu onu "#" ile çizer): tıklaması engellenir, ayrı sınanır.
    const eylem = menu.getByRole('link', { name: sozluk('tr')['f.cerezTercih'] })
    // "Teklif listesi" de panel açan eylemdir.
    const panelSatiri = menu.getByRole('link', { name: new RegExp(`^${sozluk('tr')['js.Teklif listesi']}`) })
    // "Bize ulaşın" kutusu da panel açan eylemdir (kanal verisi olmasa da görünür, Recep 21 Aralık).
    const ulasKutusu = menu.getByRole('link', { name: new RegExp(`^${sozluk('tr')['ds.ulas-baslik']}`) })
    const baglantilar = menu.getAllByRole('link').filter((a) => a !== eylem && a !== panelSatiri && a !== ulasKutusu)
    const hrefler = baglantilar.map((a) => a.getAttribute('href') ?? '')
    expect(hrefler.length).toBeGreaterThan(10)
    expect(hrefler.filter((h) => !h.startsWith('/tr/'))).toEqual([])
    expect(baglantilar.filter((a) => engellendiMi(a) !== false).map((a) => a.textContent)).toEqual([])
    expect(engellendiMi(eylem)).toBe(true)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: sozluk('tr')['js.MENÜ'] })).toBeNull())
  })

  it('duyuru şeridi başlığın üstünde durur, Nasıl çalışır Destek sayfasına gider; kapatılınca oturum boyunca kalkar', async () => {
    window.sessionStorage.clear()
    ekran(true)
    const metin = sozluk('tr')['ds.duyuru-teklif']
    const ilk = render(await duzen('tr'))
    // Telefon ve masaüstü varyantı sunucu çıktısında hazırdır; görünürlüğü `md` sınıfı seçer (erişilebilirlik ağacı
    // yalnız görüneni sayar), bu yüzden belge üzerinden okunur.
    const seritler = [...document.querySelectorAll<HTMLElement>(`[role="region"][aria-label="${sozluk('tr')['ds.duyuru']}"]`)]
    expect(seritler).toHaveLength(2)
    const bag = sozluk('tr')['ds.duyuru-teklif-bag']
    for (const s of seritler) {
      expect(s.textContent).toContain(metin)
      const a = s.querySelector('a')
      expect(a?.textContent).toContain(bag)
      expect(a?.getAttribute('href')).toBe('/tr/destek')
      expect(s.closest('[data-kabuk-baslik]')).toBeTruthy()
    }
    fireEvent.click(within(seritler[0]!).getByRole('button', { name: sozluk('tr')['t.duyuruyu-kapat'] }))
    expect(screen.queryByRole('region', { name: sozluk('tr')['ds.duyuru'] })).toBeNull()
    ilk.unmount()
    render(await duzen('tr'))
    expect(screen.queryByRole('region', { name: sozluk('tr')['ds.duyuru'] })).toBeNull()
    window.sessionStorage.clear()
  })

  it('"Bize ulaşın" sekmesi paneli açar; numara yoksa WhatsApp satırı İletişim sayfasına gider', async () => {
    ekran(true)
    render(await duzen('tr'))
    fireEvent.click(screen.getByRole('link', { name: sozluk('tr')['ds.tab-iletisim'] }))
    const panel = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['ds.ulas-baslik'] }))
    expect(within(panel).getByText(sozluk('tr')['ds.ulas-teklif'])).toBeTruthy()
    const wa = within(panel).getByText('WhatsApp').closest('a')
    expect(wa?.getAttribute('href')).toMatch(/iletisim$/)
    expect(wa?.getAttribute('target')).toBeNull()
    expect(panel.textContent).not.toContain('⟦')
    fireEvent.click(within(panel).getByText(sozluk('tr')['ds.ulas-teklif']))
    const liste = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['t.teklif-listeniz'] }))
    expect(liste.textContent).not.toContain('⟦')
  })

  it('numara tanımlıyken menü kartı paneli açar (ölü düğme yok)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '905000000000')
    ekran(true)
    render(await duzen('tr'))
    const menu = await menuyuAc()
    fireEvent.click(menu.getByText(sozluk('tr')['ds.ulas-baslik']))
    const panel = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['ds.ulas-baslik'] }))
    expect(within(panel).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toBe('https://wa.me/905000000000')
    vi.unstubAllEnvs()
  })

  it('vh-ulas-ac olayı konu taşırsa panel WhatsApp bağlantısına konuyu ekler (MD-23)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '905000000000')
    ekran(true)
    render(await duzen('tr'))
    act(() => {
      window.dispatchEvent(new CustomEvent('vh-ulas-ac', { detail: { konu: 'Model X' } }))
    })
    const panel = await waitFor(() => screen.getByRole('dialog', { name: sozluk('tr')['ds.ulas-baslik'] }))
    expect(within(panel).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toBe('https://wa.me/905000000000?text=Model%20X')
    vi.unstubAllEnvs()
  })

  it('masaüstü ikinci kat: Ara ve WhatsApp numara yoksa da çizilir ve İletişim sayfasına gider (Recep 21 Aralık); yer tutucu numara taşınmaz', async () => {
    ekran(false)
    const bant = () => screen.getByRole('navigation', { name: sozluk('tr')['f.urunler'] })
    render(await duzen('tr'))
    const wa = within(bant()).getByRole('link', { name: 'WhatsApp' })
    const ara = within(bant()).getByRole('link', { name: sozluk('tr')['ds.telefonla-ara'] })
    for (const a of [wa, ara]) {
      expect(a.getAttribute('href')).toMatch(/iletisim$/)
      expect(a.getAttribute('href')).not.toMatch(/^(tel:|https:\/\/wa\.me)/)
    }
    cleanup()
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '905000000000')
    render(await duzen('tr'))
    expect(within(bant()).getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/905000000000')
    vi.unstubAllEnvs()
  })

  it('menüden "Çerez tercihleri" tercih penceresini açar; şerit geri gelmez', async () => {
    ekran(true)
    window.localStorage.setItem(CEREZ_SERIT_ANAHTARI, JSON.stringify({ t: '2026-12-29T10:00:00.000Z', kaynak: 'kapat' }))
    render(await duzen('tr'))
    expect(screen.queryByRole('region', { name: sozluk('tr')['cz2.baslik'] })).toBeNull()
    const menu = await menuyuAc()
    fireEvent.click(menu.getByText(sozluk('tr')['f.cerezTercih']))
    expect(screen.getByRole('dialog', { name: sozluk('tr')['t.cerez-tercihleri'] })).toBeTruthy()
    expect(screen.queryByRole('region', { name: sozluk('tr')['cz2.baslik'] })).toBeNull()
  })

  it('başlıkta açık zemin logosu, alt bilgide koyu zemin logosu ana sayfaya bağlanır; arama masaüstünde kutudur', async () => {
    const { logoAcik, logoKoyu } = bantAyariDilden('en')
    expect(logoAcik).toBeTruthy()
    expect(logoKoyu).toBeTruthy()
    expect(logoKoyu).not.toBe(logoAcik)
    for (const mobil of [true, false]) {
      ekran(mobil)
      render(await duzen('en'))
      const baslik = screen.getByRole('banner')
      const logo = within(baslik).getByRole('img', { name: 'VentHub' })
      expect(logo.getAttribute('src')).toBe(logoAcik)
      expect(logo.closest('a')?.getAttribute('href')).toBe('/en')
      // Prototip ölçüsü: dosya 146x40; başlıkta masaüstü 32 (117x32), telefon 24 (88x24) yükseklik, en orantılı.
      expect(logo.style.height).toBe(mobil ? '24px' : '32px')
      expect(logo.style.width).toBe('auto')
      expect(document.querySelector(`footer img[src="${logoKoyu}"]`)).toBeTruthy()
      // Arama kutusu: telefonda düğme (ana sayfa dışı), masaüstünde kutu.
      expect(!!baslik.querySelector('input')).toBe(!mobil)
      cleanup()
    }
  })

  it('masaüstünde alt sekme çubuğu yok', async () => {
    ekran(false)
    render(await duzen('tr'))
    expect(screen.queryByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] })).toBeNull()
  })
})

describe('bant: hidrasyon (ilk istemci çıktısı sunucuyla aynı)', () => {
  it.each([
    ['telefon', true, false],
    ['dar masaüstü (1180 altı)', false, false],
    ['geniş masaüstü', false, true],
  ])('%s: hidrasyon uyarısı yok', async (_ad, mobil, genis) => {
    const agac = await duzen('tr')
    const sunucu = renderToString(agac)
    const kap = document.createElement('div')
    kap.innerHTML = sunucu
    document.body.appendChild(kap)
    ekran(mobil, genis)
    const hatalar: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void hatalar.push(a[0]))
    const kok = await act(async () => hydrateRoot(kap, agac, { onRecoverableError: (e) => void hatalar.push(e) }))
    expect(hatalar).toEqual([])
    await act(async () => kok.unmount())
  })
})

describe('bant: ilk çizim ekran genişliğine CSS ile uyar (TSR-106, başlık sıçraması)', () => {
  const sunucuda = async () => {
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(await duzen('tr'))
    return kap
  }
  const telefonBasligi = (kap: Element) => kap.querySelector('.md\\:hidden > header')
  const masaustuBasligi = (kap: Element) => kap.querySelector('.hidden.md\\:block > header')
  const altCubuk = (kap: Element) => kap.querySelector(`.md\\:hidden > nav[aria-label="${sozluk('tr')['ds.tab-menu']}"]`)

  it('sunucu çıktısında telefon başlığı (48px, ikinci katsız) ve alt sekme çubuğu zaten var', async () => {
    const kap = await sunucuda()
    const telefon = telefonBasligi(kap)
    expect(telefon?.getAttribute('style')).toContain('min-height:48px')
    expect(telefon?.parentElement?.querySelector('nav')).toBeNull()
    expect(masaustuBasligi(kap)?.getAttribute('style')).toContain('min-height:74px')
    expect(altCubuk(kap)).toBeTruthy()
    expect(kap.querySelectorAll('header')).toHaveLength(2)
  })

  it('alt sekme bağlantıları hidrasyondan önce de gerçek adrese gider', async () => {
    const hrefler = [...(altCubuk(await sunucuda())?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href') ?? '')
    expect(hrefler.length).toBe(4)
    expect(hrefler.filter((h) => h !== '/tr' && !h.startsWith('/tr/'))).toEqual([])
  })

  it.each([
    ['390', true, false],
    ['1280', false, true],
  ])('%spx: hidrasyon görünen başlığı ve alt çubuğu değiştirmez; tek başlık görünür', async (_ad, mobil, genis) => {
    const agac = await duzen('tr')
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(agac)
    document.body.appendChild(kap)
    ekran(mobil, genis)
    const gorunenCikti = () =>
      gorunenler(kap, 'header, nav[aria-label]')
        .map((e) => e.outerHTML)
        .join('')
    const once = gorunenCikti()
    const hatalar: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void hatalar.push(a[0]))
    const kok = await act(async () => hydrateRoot(kap, agac, { onRecoverableError: (e) => void hatalar.push(e) }))
    expect(hatalar).toEqual([])
    expect(gorunenCikti()).toBe(once)
    expect(gorunenler(kap, 'header')).toHaveLength(1)
    await act(async () => kok.unmount())
  })

  it('☰ tek bir tam ekran menü kurar', async () => {
    ekran(true)
    const { container } = render(await duzen('tr'))
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.menu-2'] }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] })).toBeTruthy())
    expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1)
  })
})

describe('çerez bilgi şeridi (ALT-488)', () => {
  const bandi = (dil: 'tr' | 'en' = 'tr') => <CerezBandi metin={cerezMetniDilden(dil)} politikaHref={`/${dil}/yasal/cerez`} />
  const T = (dil: 'tr' | 'en', anahtar: string) => (sozluk(dil) as Readonly<Record<string, string>>)[anahtar] ?? ''
  const kayit = () => kayitCoz(window.localStorage.getItem(CEREZ_DEPO_ANAHTARI))
  const bayrak = (): { t: string; kaynak: string } | null => JSON.parse(window.localStorage.getItem(CEREZ_SERIT_ANAHTARI) ?? 'null')
  const bant = (dil: 'tr' | 'en' = 'tr') => screen.queryByRole('region', { name: T(dil, 'cz2.baslik') })
  const bas = (ad: string) => fireEvent.click(screen.getByRole('button', { name: ad }))
  const kapatDugmesi = (dil: 'tr' | 'en' = 'tr') => screen.getByRole('button', { name: T(dil, 'cz2.kapat') })
  const izinVar = () => kayit()?.islevsel === true

  it('prototip ölçüsü: köşe 16 px, iç boşluk 8 / 8 / 8 / 16, yazı satır yüksekliği 1,4; × düğmesi 44 px hedef', () => {
    render(bandi())
    const kart = bant() as HTMLElement
    expect(kart.style.borderRadius).toBe('var(--bosluk-16)')
    expect(kart.className).not.toContain('rounded-kart')
    expect(kart.style.paddingLeft).toBe('var(--bosluk-16)')
    expect(kart.style.paddingTop).toBe('var(--bosluk-8)')
    expect(kart.style.maxWidth).toBe('820px')
    expect(screen.getByText(T('tr', 'cz2.band'), { exact: false }).style.lineHeight).toBe('1.4')
    expect(kapatDugmesi().style.minHeight).toBe('var(--hedef-min)')
  })

  it('masaüstünde sol 24 / alt 24 px; telefonda iki yandan 8 px ve alt gezinmenin (--alt-yigin, içinde 10 px nefes) üstünde', () => {
    ekran(false)
    const masaustu = render(bandi())
    expect((bant() as HTMLElement).style.left).toBe('var(--bosluk-24)')
    expect((bant() as HTMLElement).style.bottom).toBe('var(--bosluk-24)')
    masaustu.unmount()
    ekran(true)
    render(bandi())
    const kart = bant() as HTMLElement
    expect(kart.style.left).toBe('var(--bosluk-8)')
    expect(kart.style.right).toBe('var(--bosluk-8)')
    expect(kart.style.bottom).toBe('var(--alt-yigin, 86px)')
  })

  it('sunucu çıktısında şerit VARDIR (ALT-375: statik HTML\'de gelir, LCP hidrasyonu beklemez); betik ve stil şeridin önündedir; kabul/reddet düğmesi yoktur', () => {
    const html = renderToString(bandi())
    expect(html).toContain('data-kabuk-cerez')
    expect(html).toContain(T('tr', 'cz2.band'))
    expect(html).toContain(T('tr', 'cz2.politika'))
    expect(html).toContain('href="/tr/yasal/cerez"')
    expect(html).toContain(`aria-label="${T('tr', 'cz2.kapat')}"`)
    expect(html).not.toContain(T('tr', 'cz2.reddet'))
    expect(html).not.toContain(T('tr', 'cz2.kabul'))
    const sira = [html.indexOf('<style>'), html.indexOf('<script>'), html.indexOf('<section')]
    expect(sira.every((i) => i >= 0)).toBe(true)
    expect(sira).toEqual([...sira].sort((a, b) => a - b))
  })

  describe('ilk boyamadan önce gizleme betiği (ALT-375)', () => {
    /** Betiği gerçek `currentScript` olmadan çalıştırır: depo ve ana öğe elle verilir. */
    function betigiKos(depo: string | null | 'hata'): boolean {
      const ana = document.createElement('div')
      const depoNesnesi = {
        getItem: () => {
          if (depo === 'hata') throw new Error('depo kapalı')
          return depo
        },
      }
      new Function('localStorage', 'document', CEREZ_ON_GIZLE_BETIGI)(depoNesnesi, { currentScript: { parentElement: ana } })
      return ana.hasAttribute('data-cerez-kayitli')
    }

    it('şerit bayrağı yokken ya da depo kapalıyken şerit gizlenmez; yalnız tercih kaydı (vh-cerez) varken de gizlenmez', () => {
      expect(betigiKos(null)).toBe(false)
      expect(betigiKos('hata')).toBe(false)
      // Bu çağrıda depo tek değer döner; tercih kaydı bayrak anahtarında okunmaz. Anahtar adı betikte sabittir:
      expect(CEREZ_ON_GIZLE_BETIGI).toContain(`"${CEREZ_SERIT_ANAHTARI}"`)
      expect(CEREZ_ON_GIZLE_BETIGI).not.toContain(CEREZ_DEPO_ANAHTARI + '"')
    })

    it('şerit bayrağı varken (her neden) gizler; kural bileşenin seritKapali\'siyle aynı sonucu verir', () => {
      for (const kaynak of ['sure', 'kapat', 'tercih', 'politika']) {
        const ham = JSON.stringify({ t: '2026-12-29T10:00:00.000Z', kaynak })
        expect(betigiKos(ham)).toBe(true)
        window.localStorage.setItem(CEREZ_SERIT_ANAHTARI, ham)
        expect(seritKapali()).toBe(true)
        window.localStorage.clear()
        expect(seritKapali()).toBe(false)
      }
    })

    it('stil yalnız şeridi görmüş ziyaretçide şeridi gizler', () => {
      expect(CEREZ_ON_GIZLE_STILI).toBe('[data-cerez-kayitli] [data-kabuk-cerez]{display:none}')
    })

    it('şeridi görmüş ziyaretçide hidrasyon uyarısı yok, şerit kalkar; "Çerez tercihleri" şeridi GERİ GETİRMEZ, tercih penceresini açar', async () => {
      const agac = bandi()
      const kap = document.createElement('div')
      kap.innerHTML = renderToString(agac)
      document.body.appendChild(kap)
      window.localStorage.setItem(CEREZ_SERIT_ANAHTARI, JSON.stringify({ t: '2026-12-29T10:00:00.000Z', kaynak: 'kapat' }))
      const hatalar: unknown[] = []
      vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void hatalar.push(a[0]))
      const kok = await act(async () => hydrateRoot(kap, agac, { onRecoverableError: (e) => void hatalar.push(e) }))
      expect(hatalar).toEqual([])
      expect(kap.querySelector('[data-kabuk-cerez]')).toBeNull()
      await act(async () => cerezBandiniAc())
      expect(kap.querySelector('[data-kabuk-cerez]')).toBeNull()
      expect(screen.getByRole('dialog', { name: 'Çerez tercihleri' })).toBeTruthy()
      await act(async () => kok.unmount())
      kap.remove()
    })

    it('kayıt yokken sunucu HTML\'i ile ilk istemci çıktısı aynıdır (uyarı yok) ve bant yerinde kalır', async () => {
      const agac = bandi()
      const kap = document.createElement('div')
      kap.innerHTML = renderToString(agac)
      document.body.appendChild(kap)
      const hatalar: unknown[] = []
      vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void hatalar.push(a[0]))
      const kok = await act(async () => hydrateRoot(kap, agac, { onRecoverableError: (e) => void hatalar.push(e) }))
      expect(hatalar).toEqual([])
      expect(kap.querySelector('[data-kabuk-cerez]')).not.toBeNull()
      expect(document.activeElement).toBe(document.body)
      await act(async () => kok.unmount())
      kap.remove()
    })
  })

  it.each(DILLER)('%s: şerit görünür, axe 0, yalnız cümle + politika bağlantısı + ×; kabul/reddet/tamam düğmesi yok; odak çalınmaz', async (dil) => {
    const { container } = render(bandi(dil))
    const kart = bant(dil) as HTMLElement
    expect(kart).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
    expect(within(kart).getByText(T(dil, 'cz2.band'), { exact: false })).toBeTruthy()
    expect(within(kart).getByRole('link', { name: T(dil, 'cz2.politika') }).getAttribute('href')).toBe(`/${dil}/yasal/cerez`)
    expect(within(kart).getAllByRole('button').map((d) => d.getAttribute('aria-label'))).toEqual([T(dil, 'cz2.kapat')])
    expect(screen.queryByRole('button', { name: T(dil, 'cz2.reddet') })).toBeNull()
    expect(screen.queryByRole('button', { name: T(dil, 'cz2.kabul') })).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('× şeridi kapatır: bayrak {t, kaynak:"kapat"} yazılır, tercih kaydı YAZILMAZ (sessizlik İşlevsel\'i açmaz); yeniden bağlanınca çıkmaz', () => {
    render(bandi())
    fireEvent.click(kapatDugmesi())
    expect(bant()).toBeNull()
    expect(bayrak()?.kaynak).toBe('kapat')
    expect(Number.isNaN(Date.parse(bayrak()?.t ?? ''))).toBe(false)
    expect(window.localStorage.getItem(CEREZ_DEPO_ANAHTARI)).toBeNull()
    expect(izinVar()).toBe(false)
    cleanup()
    render(bandi())
    expect(bant()).toBeNull()
  })

  it('politika bağlantısı şeridi "politika" nedeniyle tamamlar ve gezinmeyi engellemez', () => {
    render(bandi())
    const baglanti = screen.getByRole('link', { name: T('tr', 'cz2.politika') })
    const engelle = (olay: Event) => olay.preventDefault() // jsdom gezinme uyarısı vermesin
    baglanti.addEventListener('click', engelle)
    const olay = new MouseEvent('click', { bubbles: true, cancelable: true })
    act(() => void baglanti.dispatchEvent(olay))
    expect(bayrak()?.kaynak).toBe('politika')
    expect(bant()).toBeNull()
  })

  describe('15 sn sayacı', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
      vi.useRealTimers()
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    })
    const olay = (oge: Element, tur: string) => act(() => void oge.dispatchEvent(new Event(tur, { bubbles: tur === 'focusin' || tur === 'focusout' })))

    it('15 sn dolunca kendiliğinden kapanır ve bayrağa "sure" yazılır; 14,999 sn\'de açıktır', () => {
      render(bandi())
      act(() => void vi.advanceTimersByTime(CEREZ_SERIT_SURESI - 1))
      expect(bant()).toBeTruthy()
      expect(bayrak()).toBeNull()
      act(() => void vi.advanceTimersByTime(1))
      expect(bant()).toBeNull()
      expect(bayrak()?.kaynak).toBe('sure')
      expect(izinVar()).toBe(false)
    })

    it('üstüne gelince durur, ayrılınca KALAN süreyle sürer', () => {
      render(bandi())
      const kart = bant() as HTMLElement
      act(() => void vi.advanceTimersByTime(5000))
      olay(kart, 'mouseenter')
      act(() => void vi.advanceTimersByTime(120000))
      expect(bant()).toBeTruthy()
      olay(kart, 'mouseleave')
      act(() => void vi.advanceTimersByTime(9999))
      expect(bant()).toBeTruthy()
      act(() => void vi.advanceTimersByTime(1))
      expect(bant()).toBeNull()
    })

    it('odaktayken durur; odak şeridin dışına çıkınca sürer', () => {
      render(bandi())
      const kart = bant() as HTMLElement
      olay(kart, 'focusin')
      act(() => void vi.advanceTimersByTime(60000))
      expect(bant()).toBeTruthy()
      olay(kart, 'focusout')
      act(() => void vi.advanceTimersByTime(CEREZ_SERIT_SURESI))
      expect(bant()).toBeNull()
    })

    it('sekme gizliyken durur; görününce sürer; kalan süre en az 1 sn', () => {
      render(bandi())
      act(() => void vi.advanceTimersByTime(14800))
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      act(() => void vi.advanceTimersByTime(60000))
      expect(bant()).toBeTruthy()
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      act(() => void vi.advanceTimersByTime(999))
      expect(bant()).toBeTruthy()
      act(() => void vi.advanceTimersByTime(1))
      expect(bant()).toBeNull()
    })
  })

  it('şerit açıkken gövde alt dolgusu şerit yüksekliği + 16 px artar; kapanınca özgün değere döner', () => {
    document.body.style.paddingBottom = '10px'
    render(bandi())
    expect(document.body.style.paddingBottom).toBe('26px') // jsdom'da şerit yüksekliği 0 ölçülür: 10 + 0 + 16
    fireEvent.click(kapatDugmesi())
    expect(document.body.style.paddingBottom).toBe('10px')
  })

  it('şerit içerik akışına girmez: fixed (sayfa yüksekliğini ve kaydırmayı değiştirmez)', () => {
    render(bandi())
    expect((bant() as HTMLElement).className.split(' ')).toContain('fixed')
  })

  it('"Çerez tercihleri" şeridi tamamlanmış sayar ("tercih"), tercih penceresini açar; şerit geri gelmez', () => {
    render(bandi())
    act(() => cerezBandiniAc())
    expect(bant()).toBeNull()
    expect(bayrak()?.kaynak).toBe('tercih')
    expect(screen.getByRole('dialog', { name: 'Çerez tercihleri' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bant()).toBeNull()
    expect(window.localStorage.getItem(CEREZ_DEPO_ANAHTARI)).toBeNull()
  })

  it('Tercihler: yalnız Zorunlu (kilitli, açık) ve İşlevsel (varsayılan KAPALI); Analitik ve Pazarlama yok; Reddet ve Kabul eşit ağırlıkta; axe 0', async () => {
    render(bandi())
    act(() => cerezBandiniAc())
    const pencere = screen.getByRole('dialog', { name: 'Çerez tercihleri' })
    const kutular = within(pencere).getAllByRole<HTMLInputElement>('checkbox')
    expect(kutular).toHaveLength(2)
    const [zorunlu, islevsel] = kutular
    expect(zorunlu?.checked).toBe(true)
    expect(zorunlu?.disabled).toBe(true)
    expect(islevsel?.checked).toBe(false)
    expect(islevsel?.disabled).toBe(false)
    expect(within(pencere).getByText(T('tr', 'cz2.g-islevsel'))).toBeTruthy()
    expect(within(pencere).queryByText(/Analitik|Pazarlama/)).toBeNull()
    const reddet = within(pencere).getByRole('button', { name: T('tr', 'cz2.reddet') })
    const kabul = within(pencere).getByRole('button', { name: T('tr', 'cz2.kabul') })
    expect(reddet.getAttribute('style')).toBe(kabul.getAttribute('style'))
    expect((await axe(pencere)).violations).toEqual([])
  })

  it('"Kaydet": İşlevsel işaretliyse {surum, zorunlu:true, islevsel:true} yazılır, pencere kapanır, şerit gelmez', () => {
    render(bandi())
    act(() => cerezBandiniAc())
    const pencere = screen.getByRole('dialog', { name: 'Çerez tercihleri' })
    fireEvent.click(within(pencere).getAllByRole<HTMLInputElement>('checkbox')[1] as HTMLInputElement)
    fireEvent.click(within(pencere).getByRole('button', { name: 'Kaydet' }))
    expect(JSON.parse(window.localStorage.getItem(CEREZ_DEPO_ANAHTARI) ?? 'null')).toEqual({ surum: CEREZ_SURUMU, zorunlu: true, islevsel: true })
    expect(izinVar()).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bant()).toBeNull()
  })

  it('"Reddet": {islevsel:false} yazar ve önceki işlevsel kayıtları (son gezilen, son arama, kaydırma ipucu) siler', () => {
    secimYaz({ islevsel: true })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(islevselYaz(anahtar, '["x"]')).toBe(true)
    render(bandi())
    act(() => cerezBandiniAc())
    bas(T('tr', 'cz2.reddet'))
    expect(kayit()).toEqual({ islevsel: false })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(window.localStorage.getItem(anahtar), anahtar).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('"Kabul": {islevsel:true} yazar; hiçbir istek ya da betik eklenmez', () => {
    const istek = vi.fn()
    vi.stubGlobal('fetch', istek)
    render(bandi())
    act(() => cerezBandiniAc())
    // ALT-375: sayfada şeridin kendi gizleme betiği (satır içi, yalnız okur) vardır; SEÇİM bir betik EKLEMEZ.
    const betik = document.scripts.length
    bas(T('tr', 'cz2.kabul'))
    expect(kayit()).toEqual({ islevsel: true })
    expect(istek).not.toHaveBeenCalled()
    expect(document.scripts.length).toBe(betik)
  })

  it('pencere kayıtlı seçimle gelir: önce "Kabul" sonra "Çerez tercihleri" İşlevsel işaretli açılır', () => {
    render(bandi())
    act(() => cerezBandiniAc())
    bas(T('tr', 'cz2.kabul'))
    act(() => cerezBandiniAc())
    const kutular = within(screen.getByRole('dialog')).getAllByRole<HTMLInputElement>('checkbox')
    expect(kutular.map((k) => k.checked)).toEqual([true, true])
  })

  /* TSR-346: çerez penceresi `sorma` ile açılır; aşağı çekerek kapatma da Esc ve ✕ gibi sormaz (prototip Panel: kapat() sorma'ya bakar, bundle.js:31693; sürükleme kolu bakmıyordu, :31795: bilinçli tutarlılık düzeltmesi). */
  it.each(DILLER)('%s: telefonda kutu işaretleyip pencereyi aşağı çekince soru çıkmaz, pencere kapanır', async (dil) => {
    ekran(true)
    render(bandi(dil))
    act(() => cerezBandiniAc())
    const pencere = screen.getByRole('dialog')
    const [, islevsel] = within(pencere).getAllByRole('checkbox')
    if (islevsel) fireEvent.input(islevsel)
    if (islevsel) fireEvent.click(islevsel)
    const baslik = within(pencere).getByText(T(dil, 't.cerez-tercihleri'))
    fireEvent.touchStart(baslik, { touches: [{ clientY: 0 }] })
    fireEvent.touchMove(baslik, { touches: [{ clientY: 200 }] })
    fireEvent.touchEnd(baslik)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it.each([
    ['eski sürüm (v1 "kabul")', JSON.stringify({ surum: CEREZ_SURUMU - 1, analitik: true, pazarlama: true })],
    ['eski sürümde islevsel alanı bile olsa', JSON.stringify({ surum: CEREZ_SURUMU - 1, islevsel: true })],
    ['bozuk metin', '{'],
    ['eksik alan', JSON.stringify({ surum: CEREZ_SURUMU })],
  ])('%s kayıt geçersizdir: İşlevsel izni VERMEZ ve işlevsel kayıt yazılmaz', (_ad, ham) => {
    window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, ham)
    expect(kayitCoz(ham)).toBeNull()
    expect(islevselYaz('vh-son-gez', '[]')).toBe(false)
    expect(window.localStorage.getItem('vh-son-gez')).toBeNull()
  })

  it('eski tercih kaydı şeridi gizlemez (şerit yalnız kendi bayrağına bakar)', () => {
    window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, JSON.stringify({ surum: CEREZ_SURUMU - 1, analitik: true, pazarlama: true }))
    render(bandi())
    expect(bant()).toBeTruthy()
  })

  it('depo okunamaz ve yazılamazsa şerit görünür; × sonrası bu sayfa ömrü boyunca kapanır', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('engelli')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('engelli')
    })
    render(bandi())
    expect(bant()).toBeTruthy()
    fireEvent.click(kapatDugmesi())
    expect(bant()).toBeNull()
  })
})

describe('alt sekme marka işareti (TSR-106)', () => {
  it('iki dilde de bant ayarı işaret dosyasının adresini verir', () => {
    for (const dil of ['tr', 'en'] as const) expect(bantAyariDilden(dil).logoIsaret).toBeTruthy()
  })
})
