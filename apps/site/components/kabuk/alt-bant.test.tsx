import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import type { BantAyari } from './bant-menu'
import { bantAdresleriDilden, bantAyariDilden } from './dilden-metin'
import { SiteShell } from './site-shell'

/**
 * TSR-133: vitrin alt bilgisi (telefon ve masaüstü ayrı yerleşim) ve "Başa dön". jsdom Tailwind yüklemez; iki yerleşim
 * de DOM'dadır, bu yüzden her biri `data-alt` işaretiyle sınanır.
 */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const TEMEL = bantAyariDilden('tr')
const ILETISIMLI: BantAyari = { ...TEMEL, iletisim: { tel: '+90 111 111 11 11', eposta: 'ornek@example.com', whatsapp: '901111111111' } }

function kabuk(bant: BantAyari = TEMEL) {
  const { container } = render(
    <SiteShell bant={bant}>
      <main id="icerik">Sayfa</main>
    </SiteShell>,
  )
  const alt = (hangi: 'telefon' | 'masaustu') => container.querySelector<HTMLElement>(`[data-alt="${hangi}"]`) as HTMLElement
  return { container, telefon: () => within(alt('telefon')), masaustu: () => within(alt('masaustu')), alt }
}
const adlar = (kok: HTMLElement) => [...kok.querySelectorAll('a,button')].map((e) => e.textContent)

describe('alt bilgi: tek contentinfo', () => {
  it('iki yerleşim tek footer içindedir; telefon yerleşimi md altında, masaüstü md üstünde görünür', () => {
    const { container, alt } = kabuk()
    expect(container.querySelectorAll('footer')).toHaveLength(1)
    // Dolguyu iç bloklar verir; footer'ın kendi dolgusu kalırsa iki kez uygulanır.
    expect(container.querySelector('footer')?.style.padding).toBe('0px')
    expect(alt('telefon').className).toContain('md:hidden')
    // Sabit alt sekme çubuğu telefonda son satırları örtmesin: pay footer'ın altındadır.
    expect(container.querySelector('footer')?.className).toContain('mb-bosluk-96')
    expect(alt('masaustu').className).toContain('hidden md:block')
  })
})

describe('alt bilgi: telefon', () => {
  it('marka adı, 4 yasal bağlantı + Çerez tercihleri ve ©; sütun yok', () => {
    const { telefon, alt } = kabuk()
    expect(telefon().getByText('VentHub')).toBeTruthy()
    // Telefon ve e-posta değer yoksa da görünür kalır, değer yerine "—" yazılır (S8); WhatsApp görünen yazısı adıdır; üçü de İletişim sayfasına gider.
    expect(adlar(alt('telefon'))).toEqual(['—', '—', 'WhatsApp', 'KVKK aydınlatma metni', 'Gizlilik politikası', 'Çerez politikası', 'Kullanım koşulları', 'Çerez tercihleri'])
    expect(telefon().getByText('© 2026 VentHub')).toBeTruthy()
    expect(telefon().queryByText('Kaynaklar')).toBeNull()
  })

  it('satır yükseklikleri prototipteki gibi: marka 1,3 (16 px → 20,8) ve telif 1,45 (15 px → 21,8); devralınan normal satır değil (kabul turu D2, 375)', () => {
    const { telefon } = kabuk()
    expect((telefon().getByText('VentHub') as HTMLElement).style.lineHeight).toBe('1.3')
    expect((telefon().getByText('© 2026 VentHub') as HTMLElement).style.lineHeight).toBe('1.45')
  })

  it('iletişim verisi yoksa üç satır da adıyla çizilir ama tel:, mailto: ve wa.me adresi uydurulmaz; hepsi İletişim sayfasına gider', () => {
    const { alt, telefon } = kabuk()
    expect(alt('telefon').querySelector('a[href^="tel:"],a[href^="mailto:"],a[href*="wa.me"]')).toBeNull()
    for (const ad of ['Telefon', 'E-posta', 'WhatsApp']) expect(telefon().getByRole('link', { name: ad }).getAttribute('href')).toBe('/tr/iletisim')
  })

  it('S8: değer yokken Telefon ve E-posta görünen yazısı "—", erişilebilir adı etiket; numara ve e-posta uydurulmaz', () => {
    const { alt, telefon } = kabuk()
    const nav = alt('telefon').querySelector('[data-alt-iletisim="telefon"]') as HTMLElement
    const tel = telefon().getByRole('link', { name: 'Telefon' })
    const posta = telefon().getByRole('link', { name: 'E-posta' })
    expect(tel.textContent).toBe('—')
    expect(posta.textContent).toBe('—')
    expect(nav.textContent).not.toMatch(/\d{3}|@/)
  })

  it('İletişim sayfası da yoksa değersiz satır çizilmez', () => {
    const adresler = { ...TEMEL.adresler }
    delete adresler.iletisim
    const { alt } = kabuk({ ...TEMEL, adresler })
    expect(adlar(alt('telefon'))).not.toContain('Telefon')
    expect(adlar(alt('telefon'))).not.toContain('WhatsApp')
  })

  it('iletişim verisi varsa üçü de gerçek adrese gider', () => {
    const { telefon } = kabuk(ILETISIMLI)
    expect(telefon().getByRole('link', { name: '+90 111 111 11 11' }).getAttribute('href')).toBe('tel:+901111111111')
    expect(telefon().getByRole('link', { name: 'ornek@example.com' }).getAttribute('href')).toBe('mailto:ornek@example.com')
    expect(telefon().getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/901111111111')
  })
})

describe('alt bilgi: masaüstü', () => {
  it('iletişim satırları yalnız telefon yerleşimindedir: masaüstü marka sütununda Telefon / E-posta / WhatsApp yok (prototip 1366, kabul turu A)', () => {
    for (const bant of [TEMEL, ILETISIMLI]) {
      const { alt } = kabuk(bant)
      expect(alt('masaustu').querySelector('[data-alt-iletisim]')).toBeNull()
      expect(alt('masaustu').querySelector('a[href^="tel:"],a[href^="mailto:"],a[href*="wa.me"]')).toBeNull()
      expect(adlar(alt('masaustu'))).not.toContain('Telefon')
      expect(adlar(alt('masaustu'))).not.toContain('WhatsApp')
      cleanup()
    }
  })

  it('marka sütunu (logo yeri, tanıtım cümlesi, TR/EN) ve ardından dört sütun', () => {
    const { masaustu } = kabuk()
    expect(masaustu().getByText(sozluk('tr')['f.aciklamaT'])).toBeTruthy()
    const dil = within(masaustu().getByRole('group', { name: 'Dil' }))
    expect(dil.getByRole('link', { name: 'TR' }).getAttribute('href')).toBe('/tr')
    expect(dil.getByRole('link', { name: 'TR' }).getAttribute('aria-current')).toBe('true')
    expect(dil.getByRole('link', { name: 'EN' }).getAttribute('href')).toBe('/en')
    for (const baslik of ['Ürünler', 'Kaynaklar', 'Destek', 'Şirket']) expect(masaustu().getByText(baslik)).toBeTruthy()
  })

  it('prototip ölçüsü: koyu ayraç, etkin dilde alt çizgi, bağlantı ve başlık satır yüksekliği', () => {
    const { masaustu, alt } = kabuk()
    const kok = alt('masaustu')
    const yasal = kok.querySelector('.border-t') as HTMLElement
    expect(yasal.className).toContain('border-surface-dark-inset')
    expect(yasal.className).not.toContain('border-border-hairline')
    const dil = within(masaustu().getByRole('group', { name: 'Dil' }))
    expect(dil.getByRole('link', { name: 'TR' }).className).toContain('border-b-text-on-dark')
    expect(dil.getByRole('link', { name: 'EN' }).className).toContain('border-b-transparent')
    expect(masaustu().getByRole('link', { name: 'Site haritası' }).style.lineHeight).toBe('1.35')
    const baslik = masaustu().getByText('Kaynaklar')
    expect(baslik.style.lineHeight).toBe('1.3')
    expect(baslik.className).toContain('pb-bosluk-6')
  })

  it('"Site haritası" rota tablosundaki adrese gider; adres yoksa çizilmez', () => {
    expect(bantAdresleriDilden('tr')['site-haritasi']).toBe('/tr/site-haritasi')
    const { masaustu } = kabuk()
    expect(masaustu().getByRole('link', { name: 'Site haritası' }).getAttribute('href')).toBe('/tr/site-haritasi')
    cleanup()
    const adresler = { ...TEMEL.adresler }
    delete adresler['site-haritasi']
    expect(kabuk({ ...TEMEL, adresler }).masaustu().queryByRole('link', { name: 'Site haritası' })).toBeNull()
  })

  it('axe 0 (telefon yerleşimi gizliyken)', async () => {
    const stil = document.head.appendChild(document.createElement('style'))
    stil.textContent = '.md\\:hidden{display:none}'
    const { container } = kabuk(ILETISIMLI)
    expect((await axe(container)).violations).toEqual([])
    stil.remove()
  })
})

describe('alt bilgi konumu (STS-132)', () => {
  it('sayfa gövdesi sarmalayıcısı telefonda büyümez (alt bilgi içeriği izler), md ve üstünde büyür (alt bilgi pencere dibinde)', () => {
    const { container } = kabuk()
    const sarmalayici = container.querySelector('main#icerik')?.parentElement
    expect(sarmalayici?.className).toContain('flex-1')
    expect(sarmalayici?.className).toContain('max-md:flex-none')
  })
})

describe('başa dön', () => {
  it('iki ekran inince ve sayfa dört ekrandan uzunsa belirir; basınca başa kayar', () => {
    const kaydir = vi.fn()
    vi.stubGlobal('scrollTo', kaydir)
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: window.innerHeight * 5 })
    const { container } = kabuk()
    const dugme = container.querySelector<HTMLButtonElement>('[data-vh-basa-don]') as HTMLButtonElement
    expect(dugme.getAttribute('aria-label')).toBe('Başa dön')
    expect(dugme.getAttribute('aria-hidden')).toBe('true')
    Object.defineProperty(window, 'scrollY', { configurable: true, value: window.innerHeight * 3 })
    fireEvent.scroll(window)
    expect(dugme.getAttribute('aria-hidden')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Başa dön' }))
    expect(kaydir).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })
})

describe('alt bilgi: sosyal bağlantılar (URN-200)', () => {
  it('kayıt yokken (alan yok ya da boş dizi) hiçbir şey çizilmez', () => {
    expect(kabuk().container.querySelector('[data-ds-sosyal]')).toBeNull()
    cleanup()
    expect(kabuk({ ...TEMEL, sosyal: [] }).container.querySelector('[data-ds-sosyal]')).toBeNull()
  })

  it('kayıt varsa yasal satırın altında yeni sekmede açılan bağlantılar çizilir', () => {
    const { container } = kabuk({ ...TEMEL, sosyal: [{ k: 'linkedin', ad: 'LinkedIn', href: 'https://www.linkedin.com/company/ornek' }] })
    const nav = container.querySelector<HTMLElement>('[data-ds-sosyal]') as HTMLElement
    expect(nav.getAttribute('aria-label')).toBe(sozluk('tr')['ds.sosyal'])
    const a = nav.querySelector<HTMLAnchorElement>('a[data-sosyal="linkedin"]') as HTMLAnchorElement
    expect(a.getAttribute('href')).toBe('https://www.linkedin.com/company/ornek')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
  })
})
