import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa from '@/app/[lang]/(vitrin)/[bolum]/page'

/**
 * TSR-164: destek formunda "Destek iste" düğmesi. Gönderim ucu yok (Satış STS-46): basınca alanlar denetlenir; geçerliyse
 * dürüst "Gönderim henüz açık değil" iletisi çıkar, ağ çağrısı yapılmaz, talep numarası ve "alındı" ekranı yoktur.
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn() }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang, bolum: 'destek' }) })
const yaz = (etiket: RegExp, deger: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value: deger } })
const dugme = (ad: string) => screen.getByRole('button', { name: ad })
const durum = () => document.querySelector('[data-destek="kapali"]')?.textContent ?? ''
let agCagrisi: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
  agCagrisi = vi.fn()
  vi.stubGlobal('fetch', agCagrisi)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('destek: SSS çapası (DS-45, DS-46: TR #sss, EN #faq)', () => {
  it('"Sık sorulan sorular" bağlantısı dilin çapasına (TR #sss, EN #faq) gider ve sayfada bu kimlikli başlık bölümü vardır', async () => {
    for (const dil of ['tr', 'en'] as const) {
      render(await Sayfa(ozellik(dil)))
      const capa = dil === 'en' ? 'faq' : 'sss'
      const hedef = document.getElementById(capa)
      expect(hedef).not.toBeNull()
      expect(hedef?.querySelector('h1')).not.toBeNull()
      // Yapışkan başlığın altında kalmaz: kaydırma payı kabuk başlığının tam boyu (--capa-pay, olcu.css).
      expect(hedef?.style.scrollMarginTop).toBe('var(--capa-pay)')
      const baglanti = Array.from(document.querySelectorAll('a')).find((a) => (a.getAttribute('href') ?? '').endsWith('#' + capa))
      expect(baglanti).toBeTruthy()
      cleanup()
    }
  })
})

describe('destek formu: Destek iste düğmesi', () => {
  it('düğme çizilir (TR ve EN), form kartının altında tek dolu düğme', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(dugme('Destek iste')).toBeTruthy()
    cleanup()
    render(await Sayfa(ozellik('en')))
    expect(dugme('Request support')).toBeTruthy()
  })

  it('boş formda basınca tüm eksik alanlar işaretlenir ve özet çıkar; ileti çıkmaz', async () => {
    render(await Sayfa(ozellik('tr')))
    fireEvent.click(dugme('Destek iste'))
    expect(screen.getByText('Eksik bilgi')).toBeTruthy()
    expect(screen.getByText('Sorunuzu yazın.')).toBeTruthy()
    expect(screen.getByLabelText(/E-posta/).getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('checkbox').getAttribute('aria-invalid')).toBe('true')
    expect(durum()).toBe('')
    expect(agCagrisi).not.toHaveBeenCalled()
  })

  it('soru 3 karakterden kısa, e-posta bozuk, telefon bozuk: üçü de hata verir', async () => {
    render(await Sayfa(ozellik('tr')))
    yaz(/Sorunuz/, 'ab')
    yaz(/E-posta/, 'ad@firma')
    yaz(/Telefon/, '123')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Destek iste'))
    expect(screen.getByText('Sorunuzu yazın.')).toBeTruthy()
    expect(screen.getAllByText(/E-posta adresi eksik ya da hatalı/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Telefon numarası hatalı/).length).toBeGreaterThan(0)
    expect(durum()).toBe('')
  })

  it('geçerli alanlarda dürüst ileti çıkar; fetch çağrılmaz; alındı ve talep numarası yok', async () => {
    const { container } = render(await Sayfa(ozellik('tr')))
    yaz(/Sorunuz/, 'Hangi model uygun?')
    yaz(/E-posta/, 'ad@firma.com')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Destek iste'))
    expect(durum()).toBe('Gönderim henüz açık değil')
    expect(screen.queryByText('Eksik bilgi')).toBeNull()
    expect(agCagrisi).not.toHaveBeenCalled()
    expect(container.textContent).not.toMatch(/alındı|Talep no|VH-D-|Talebiniz/i)
  })

  it('telefon boş bırakılabilir (isteğe bağlı); doluysa geçerli olmalı', async () => {
    render(await Sayfa(ozellik('tr')))
    yaz(/Sorunuz/, 'Montaj sorusu')
    yaz(/E-posta/, 'ad@firma.com')
    yaz(/Telefon/, '0532 000 00 00')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Destek iste'))
    expect(durum()).toBe('Gönderim henüz açık değil')
  })

  it('EN: aynı davranış, İngilizce ileti', async () => {
    render(await Sayfa(ozellik('en')))
    yaz(/Your question/, 'Which model fits?')
    yaz(/E-mail/, 'ad@firma.com')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Request support'))
    expect(durum()).toBe('Sending is not open yet')
    expect(agCagrisi).not.toHaveBeenCalled()
  })

  it('eksik düzeltilip tekrar basılınca hata kalkar, ileti çıkar', async () => {
    render(await Sayfa(ozellik('tr')))
    fireEvent.click(dugme('Destek iste'))
    expect(screen.getByText('Eksik bilgi')).toBeTruthy()
    yaz(/Sorunuz/, 'Hangi model uygun?')
    yaz(/E-posta/, 'ad@firma.com')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Destek iste'))
    expect(screen.queryByText('Eksik bilgi')).toBeNull()
    expect(durum()).toBe('Gönderim henüz açık değil')
  })
})

describe('destek formu: prototip uyumu (kabul turu A, DS-13 ve DS-21)', () => {
  const etiketMetni = (alan: HTMLElement) => alan.closest('[data-vh-metin-girisi]')?.querySelector('label')?.textContent ?? ''

  it('DS-21: "Sorunuz" etiketinde görünür zorunlu işareti yok; e-posta işareti korunur', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(etiketMetni(screen.getByLabelText(/Sorunuz/))).not.toContain('*')
    expect(etiketMetni(screen.getByLabelText(/E-posta/))).toContain('*')
  })

  it('DS-21: doğrulama davranışı değişmez, soru 3 karakterden kısaysa hata verir', async () => {
    render(await Sayfa(ozellik('tr')))
    yaz(/Sorunuz/, 'ab')
    fireEvent.click(dugme('Destek iste'))
    expect(screen.getByText('Sorunuzu yazın.')).toBeTruthy()
  })

  it('DS-13: boş durum bildirimi akışa girmez (flex aralığına +14 px eklemez); doluyken akışta görünür', async () => {
    render(await Sayfa(ozellik('tr')))
    const bos = document.querySelector<HTMLElement>('[data-destek="kapali"]')
    expect(bos?.getAttribute('role')).toBe('status')
    expect(bos?.style.position).toBe('absolute')
    yaz(/Sorunuz/, 'Hangi model uygun?')
    yaz(/E-posta/, 'ad@firma.com')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(dugme('Destek iste'))
    const dolu = document.querySelector<HTMLElement>('[data-destek="kapali"]')
    expect(dolu?.textContent).toBe('Gönderim henüz açık değil')
    expect(dolu?.style.position).not.toBe('absolute')
  })
})
