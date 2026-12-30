import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { BantArama } from './bant-arama'
import type { BantAyari } from './bant-menu'
import { secimYaz } from './cerez-kayit'
import { bantAyariDilden } from './dilden-metin'
import { SiteShell } from './site-shell'

/**
 * TSR-133: başlık araması ve "Ürünler" açılır menüsü. Menü grupları BURADA örnek veridir (kabuğa veri konmaz; gerçek
 * gruplar `lib/katalog/menu` ile gelecek). Adres gerçek rota tablosunun `arama` kaydıdır; sayfası henüz yok.
 */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const TEMEL = bantAyariDilden('tr')
const ARAMASIZ: BantAyari = { ...TEMEL, adresler: { ...TEMEL.adresler, arama: undefined } }
const ARAMALI: BantAyari ={ ...TEMEL, adresler: { ...TEMEL.adresler, arama: '/tr/arama' } }
const GRUPLAR: BantAyari['urunGruplari'] = [
  { id: 'ornek-grup', ad: 'Örnek grup', model: 3, href: '/tr/urunler/ornek-grup', turler: [{ id: 'ornek-tur', ad: 'Örnek tür', model: 3, href: '/tr/urunler/ornek-grup/ornek-tur' }] },
]
const kabuk = (bant: BantAyari) => (
  <SiteShell bant={bant}>
    <main id="icerik">Sayfa</main>
  </SiteShell>
)
const basliklar = () => screen.getAllByRole('banner') as [HTMLElement, HTMLElement]

describe('başlık araması', () => {
  it('arama adresi yoksa ne kutu ne düğme çizilir (ölü denetim yok)', () => {
    render(kabuk(ARAMASIZ))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ara' })).toBeNull()
  })

  it('arama adresi varsa: masaüstünde kutu + Tara, telefonda Ara düğmesi', async () => {
    const { container } = render(kabuk(ARAMALI))
    const [telefon, masaustu] = basliklar()
    expect(within(masaustu).getByRole('searchbox', { name: 'Ara' }).getAttribute('placeholder')).toBe(TEMEL.metin['tx.aramaIpucu'])
    expect(within(masaustu).getByRole('button', { name: 'Tara' })).toBeTruthy()
    expect(within(telefon).getByRole('button', { name: 'Ara' })).toBeTruthy()
    // jsdom Tailwind yüklemez: telefon varyantı gizlenmezse axe iki "banner" görür (tarayıcıda biri display:none).
    const stil = document.head.appendChild(document.createElement('style'))
    stil.textContent = '.md\\:hidden{display:none}'
    expect((await axe(container)).violations).toEqual([])
    stil.remove()
  })

  it('telefonda görünen geniş kutunun erişilebilir adı ekranda yazan metindir (axe label-content-name-mismatch)', () => {
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" mobil genisKutu />)
    /* URN-422 (6): telefonda kısa yer tutucu (`ds.arama-ph-kisa`); yoksa uzun metin */
    const kutu = screen.getByRole('button', { name: TEMEL.metin['ds.arama-ph-kisa'] ?? TEMEL.metin['tx.aramaIpucu'] })
    expect(kutu.getAttribute('aria-label')).toBeNull()
  })

  it('URN-422 (6): ana sayfada telefon arama kutusunun kısa yer tutucusu iki dilde en çok 18 karakter (375 px kutuda ~140 px yazı alanı; 20 karakter 150 px, üç nokta ile kesiliyordu)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const kisa = bantAyariDilden(dil).metin['ds.arama-ph-kisa'] ?? ''
      expect(kisa.length, `${dil}: "${kisa}"`).toBeGreaterThan(0)
      expect(kisa.length, `${dil}: "${kisa}"`).toBeLessThanOrEqual(18)
    }
  })

  it('URN-422: telefon arama kutusunda dönen kısa örnekler iki dilde en çok 18 karakter; masaüstü uzun "Örn. …" hâli korur', () => {
    for (const dil of ['tr', 'en'] as const) {
      const metin = bantAyariDilden(dil).metin
      for (const n of [1, 2, 3]) {
        const kisa = metin[`ds.arama-ornek-kisa-${n}`] ?? ''
        expect(kisa.length, `${dil} kısa-${n}: "${kisa}"`).toBeGreaterThan(0)
        expect(kisa.length, `${dil} kısa-${n}: "${kisa}"`).toBeLessThanOrEqual(18)
        expect(metin[`ds.arama-ornek-${n}`], `${dil} uzun-${n}`).not.toBe(kisa)
      }
    }
    expect(bantAyariDilden('tr').metin['ds.arama-ornek-1']).toMatch(/^Örn\./)
  })

  it('Enter sorguyla arama sayfasına gider; boş sorgu gitmez', () => {
    const git = vi.fn()
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" git={git} />)
    const kutu = screen.getByRole('searchbox')
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(git).not.toHaveBeenCalled()
    fireEvent.change(kutu, { target: { value: ' 125 kanal ' } })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(git).toHaveBeenCalledWith('/tr/arama?q=125%20kanal')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('"tüm sonuçlar" satırının yazısı dolu ve bağlantısı arama sayfasıdır (boş "→" ve "#" kusuru, TSR-150 AR-P5)', async () => {
    const yanit = { durum: 'ok', q: 'jet', tur: null, urunler: [{ ad: 'Jet Fan', modelSayisi: 3, foto: null, adres: '/tr/urunler/jet' }], modeller: [], belgeler: [], markalar: [], gruplar: [], turler: [], sayfalar: [], bunuMu: null, gevsek: null }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => yanit })))
    const git = vi.fn()
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" git={git} />)
    const kutu = screen.getByRole('searchbox')
    fireEvent.focus(kutu)
    fireEvent.change(kutu, { target: { value: 'jet' } })
    const tum = await screen.findByText(/jet.*bütün sonuçlar/u, undefined, { timeout: 3000 })
    const baglanti = tum.closest('a')
    expect(baglanti?.textContent?.replace(/[→\s]/gu, '')).not.toBe('')
    expect(baglanti?.getAttribute('href')).toBe('/tr/arama?q=jet')
    fireEvent.click(baglanti as HTMLElement)
    expect(git).toHaveBeenCalledWith('/tr/arama?q=jet')
  })

  describe('öneri kutusu düzeltmeleri (OPS 22 Aralık: Temizle, son arama kaydı, Ctrl+tık)', () => {
    const yanit = { durum: 'ok', q: 'jet', tur: null, urunler: [{ ad: 'Jet Fan', modelSayisi: 3, foto: null, adres: '/tr/urunler/jet' }], modeller: [], belgeler: [], markalar: [], gruplar: [], turler: [], sayfalar: [], sss: [], bunuMu: null, gevsek: null }
    const kur = () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => yanit })))
      const git = vi.fn()
      render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" git={git} />)
      return { git, kutu: screen.getByRole('searchbox') }
    }
    // ALT-488: son aramalar İşlevsel çerez grubundandır; bu testler İşlevsel açıkken koşar.
    beforeEach(() => {
      window.localStorage.clear()
      secimYaz({ islevsel: true })
    })
    afterEach(() => window.localStorage.clear())

    it('İşlevsel KAPALIYKEN sorgu son aramalara yazılmaz', async () => {
      secimYaz({ islevsel: false })
      const { kutu } = kur()
      fireEvent.focus(kutu)
      fireEvent.change(kutu, { target: { value: 'jet' } })
      const satir = await screen.findByText('Jet Fan', undefined, { timeout: 3000 })
      fireEvent.click(satir.closest('a') as HTMLElement)
      expect(window.localStorage.getItem('vh-son-arama')).toBeNull()
    })

    it('Temizle: kutu zaten boşken de son arama çipleri ekrandan kalkar (durum değişmese de yeniden çizilir)', () => {
      window.localStorage.setItem('vh-son-arama', JSON.stringify(['jet fan', 'lineo']))
      const { kutu } = kur()
      fireEvent.focus(kutu)
      expect(within(screen.getByRole('group', { name: 'Son aramalar' })).getByRole('button', { name: 'jet fan' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
      expect(screen.queryByRole('group', { name: 'Son aramalar' })).toBeNull()
      expect(JSON.parse(window.localStorage.getItem('vh-son-arama') ?? '[]')).toEqual([])
    })

    it('sonuca tıklayınca sorgu son aramalara yazılır (kutu doluyken de kaydedici verilir)', async () => {
      const { kutu } = kur()
      fireEvent.focus(kutu)
      fireEvent.change(kutu, { target: { value: 'jet' } })
      const satir = await screen.findByText('Jet Fan', undefined, { timeout: 3000 })
      fireEvent.click(satir.closest('a') as HTMLElement)
      expect(JSON.parse(window.localStorage.getItem('vh-son-arama') ?? '[]')).toEqual(['jet'])
    })

    it('"tüm sonuçlar": Ctrl/Cmd/orta tıkta bağlantıyı tarayıcıya bırakır (git çağrılmaz, varsayılan eylem iptal edilmez); düz tık gider', async () => {
      const { git, kutu } = kur()
      fireEvent.focus(kutu)
      fireEvent.change(kutu, { target: { value: 'jet' } })
      const baglanti = (await screen.findByText(/jet.*bütün sonuçlar/u, undefined, { timeout: 3000 })).closest('a') as HTMLElement
      expect(fireEvent.click(baglanti, { ctrlKey: true })).toBe(true)
      expect(fireEvent.click(baglanti, { metaKey: true })).toBe(true)
      expect(fireEvent.click(baglanti, { button: 1 })).toBe(true)
      expect(git).not.toHaveBeenCalled()
      // Ctrl/Cmd tık paneli kapatır: bağlantıyı yeniden aç, düz tık gider.
      fireEvent.focus(kutu)
      fireEvent.change(kutu, { target: { value: 'jete' } })
      fireEvent.change(kutu, { target: { value: 'jet' } })
      const yeniBaglanti = (await screen.findByText(/jet.*bütün sonuçlar/u, undefined, { timeout: 3000 })).closest('a') as HTMLElement
      fireEvent.click(yeniBaglanti)
      expect(git).toHaveBeenCalledWith('/tr/arama?q=jet')
    })
  })

  it('telefonda düğme tam ekran pencere açar: grup çipleri, "sonuç yok" yok, Enter arama sayfasına, geri kapatır', () => {
    const git = vi.fn()
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" mobil gruplar={GRUPLAR} git={git} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ara' }))
    const pencere = screen.getByRole('dialog', { name: 'Ara' })
    fireEvent.click(within(pencere).getByText('Örnek grup'))
    expect(git).toHaveBeenCalledWith('/tr/urunler/ornek-grup')
    fireEvent.click(screen.getByRole('button', { name: 'Ara' }))
    const kutu = screen.getByRole('searchbox')
    fireEvent.change(kutu, { target: { value: '125 kanal' } })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('dialog').textContent).not.toContain(TEMEL.metin['ds.arama-ornek-1'])
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(git).toHaveBeenLastCalledWith('/tr/arama?q=125%20kanal')
    fireEvent.click(screen.getByRole('button', { name: TEMEL.metin['t.geri-2'] }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('telefon penceresi başlık sarmalının dışında (köke taşınır) ve açıkken gövde kaydırması kilitli', () => {
    render(kabuk(ARAMALI))
    const [telefon] = basliklar()
    fireEvent.click(within(telefon).getByRole('button', { name: 'Ara' }))
    const pencere = screen.getByRole('dialog', { name: 'Ara' })
    expect(pencere.closest('[data-kabuk-baslik]')).toBeNull()
    expect(pencere.closest('[data-kabuk]')).toBeTruthy()
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.click(within(pencere).getByRole('button', { name: TEMEL.metin['t.geri-2'] }))
    expect(document.body.style.overflow).toBe('')
  })

  it('sesle arama yalnız tarayıcı destekliyorsa çizilir ve duyulanı arar', () => {
    const git = vi.fn()
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" git={git} />)
    expect(screen.queryByRole('button', { name: 'Sesle ara' })).toBeNull()
    cleanup()
    const tanima: { onresult?: (e: unknown) => void }[] = []
    vi.stubGlobal(
      'SpeechRecognition',
      class {
        onresult?: (e: unknown) => void
        constructor() {
          tanima.push(this)
        }
        start() {}
      },
    )
    render(<BantArama adres="/tr/arama" metin={TEMEL.metin} dil="TR" git={git} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sesle ara' }))
    act(() => tanima[0]?.onresult?.({ results: [[{ transcript: 'kanal fanı' }]] }))
    expect(git).toHaveBeenCalledWith('/tr/arama?q=kanal%20fan%C4%B1')
  })
})

describe('"Ürünler" açılır menüsü', () => {
  it('grup verilince tam panel: grup, tür, kısa yollar ve "Tüm ürün ağacı"', () => {
    render(kabuk({ ...ARAMALI, urunGruplari: GRUPLAR }))
    const [, masaustu] = basliklar()
    fireEvent.click(screen.getByRole('button', { name: 'Ürünler' }))
    const panel = within(screen.getByRole('dialog', { name: 'Ürünler' }))
    expect(panel.getByRole('link', { name: /Örnek tür/ }).getAttribute('href')).toBe('/tr/urunler/ornek-grup/ornek-tur')
    expect(panel.getByRole('link', { name: /Uygun ürünü bul/ }).getAttribute('href')).toBe('/tr/hesapla/oda-icin-fan') // HS3-23: debi ve basınçtan hesap = Oda için fan aracı
    expect(panel.getByRole('link', { name: /İşime uygun ürünler/ }).getAttribute('href')).toBe(TEMEL.adresler?.['uygulama-alanlari'])
    expect(panel.getByRole('link', { name: 'Tüm ürün ağacı →' }).getAttribute('href')).toBe(TEMEL.adresler?.urunler)
    fireEvent.click(panel.getByRole('link', { name: /Model koduyla ara/ }))
    expect(document.activeElement).toBe(within(masaustu).getByRole('searchbox'))
    expect(screen.queryByRole('dialog', { name: 'Ürünler' })).toBeNull()
  })

  it('arama adresi yoksa "Model koduyla ara" kısa yolu çizilmez', () => {
    render(kabuk({ ...ARAMASIZ, urunGruplari: GRUPLAR }))
    fireEvent.click(screen.getByRole('button', { name: 'Ürünler' }))
    expect(screen.queryByRole('link', { name: /Model koduyla ara/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Uygun ürünü bul/ })).toBeTruthy()
  })
})
