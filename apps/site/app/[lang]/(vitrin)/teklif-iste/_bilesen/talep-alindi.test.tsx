import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import { TEKLIF_FORMU_ANAHTARLARI } from '@/lib/teklif/form/anahtarlar'
import { TalepAlindi, type TalepAlindiGirdisi } from './talep-alindi'

/**
 * "Talebiniz alındı" ekranı (STS-54, şartname TT-1..37). Bileşen gerçek DS `ResultView` ile çizilir; sözlük GERÇEKTİR, beklenen
 * metinler düz yazıdır (anahtar yanlış bağlanırsa kırmızı olur). Pano (`navigator.clipboard`) sahtedir.
 */
vi.setConfig({ testTimeout: 30_000 })

function metinKur(dil: 'tr' | 'en'): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TEKLIF_FORMU_ANAHTARLARI) metin[anahtar] = s[anahtar] ?? ''
  return metin
}

const ADRESLER = { urunler: '/tr/urunler', anasayfa: '/tr', hesapOlustur: '/tr/auth/register' }

function girdi(ek: Partial<TalepAlindiGirdisi> = {}): TalepAlindiGirdisi {
  return { dil: 'TR', mobil: false, metin: metinKur('tr'), talepNo: 'TLP-7421', eposta: '', adresler: ADRESLER, git: () => {}, ...ek }
}

const panoyaYaz: { fn: (metin: string) => Promise<void> } = { fn: () => Promise.resolve() }
const yaziSayaci = vi.fn<(metin: string) => void>()

beforeEach(() => {
  yaziSayaci.mockReset()
  panoyaYaz.fn = (metin) => {
    yaziSayaci(metin)
    return Promise.resolve()
  }
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (metin: string) => panoyaYaz.fn(metin) } })
})
afterEach(() => cleanup())

describe('Talebiniz alındı ekranı (STS-54)', () => {
  it('tek h1, başlık, süreç cümlesi ve gerçek talep numarası çizilir; "1 iş günü" sözü yoktur (TT-8, TT-9, TT-12, TT-33)', () => {
    const { container } = render(<TalepAlindi {...girdi()} />)
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBe(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Talebiniz alındı.' })).toBeTruthy()
    expect(screen.getByText('Teklif projenize göre hazırlanır.')).toBeTruthy()
    expect(screen.getByText('TALEP NO')).toBeTruthy()
    expect(screen.getByText('TLP-7421')).toBeTruthy()
    expect(container.textContent ?? '').not.toMatch(/iş günü|business day/i)
  })

  it('numara dışarıdan gelir: uydurma VH-2610 biçimi çizilmez; numara yoksa kapsül ve Kopyala hiç çizilmez (TT-10)', () => {
    const { container } = render(<TalepAlindi {...girdi({ talepNo: null })} />)
    expect(container.textContent ?? '').not.toMatch(/VH-2610|TALEP NO/)
    expect(screen.queryByRole('button', { name: 'Kopyala' })).toBeNull()
    cleanup()
    const bos = render(<TalepAlindi {...girdi({ talepNo: '   ' })} />)
    expect(bos.container.textContent ?? '').not.toContain('TALEP NO')
    expect(screen.queryByRole('button', { name: 'Kopyala' })).toBeNull()
  })

  it('Kopyala numarayı panoya yazar ve başarıda etiket "Kopyalandı" olur (TT-13)', async () => {
    render(<TalepAlindi {...girdi()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kopyala' }))
    await act(async () => {})
    expect(yaziSayaci).toHaveBeenCalledWith('TLP-7421')
    expect(screen.getByRole('button', { name: 'Kopyalandı' })).toBeTruthy()
  })

  it('pano reddedilirse etiket "Kopyalandı" OLMAZ (TT-13)', async () => {
    panoyaYaz.fn = (metin) => {
      yaziSayaci(metin)
      return Promise.reject(new Error('NotAllowedError'))
    }
    render(<TalepAlindi {...girdi()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kopyala' }))
    await act(async () => {})
    expect(yaziSayaci).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Kopyalandı' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Kopyala' })).toBeTruthy()
  })

  it('pano arayüzü hiç yoksa ya da eşzamanlı atarsa etiket değişmez, hata sızmaz (TT-13)', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    render(<TalepAlindi {...girdi()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kopyala' }))
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Kopyala' })).toBeTruthy()
    cleanup()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => {
          throw new Error('SecurityError')
        },
      },
    })
    render(<TalepAlindi {...girdi()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kopyala' }))
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Kopyala' })).toBeTruthy()
  })

  it('e-posta bilgi satırı yalnız geçerli e-postada çizilir (TT-14)', () => {
    render(<TalepAlindi {...girdi({ eposta: '  ayse@firma.com.tr ' })} />)
    expect(screen.getByText('Teklif ayse@firma.com.tr adresine gönderilir.')).toBeTruthy()
    for (const gecersiz of ['', '   ', 'ayse', 'ayse@firma', 'a b@c.de']) {
      cleanup()
      const { container } = render(<TalepAlindi {...girdi({ eposta: gecersiz })} />)
      expect(container.textContent ?? '', JSON.stringify(gecersiz)).not.toContain('adresine gönderilir')
    }
  })

  it('"Sırada ne var?" dört adımlı sıralı listedir: bitti, şimdi, sonra, sonra (TT-15..20)', () => {
    const { container } = render(<TalepAlindi {...girdi()} />)
    expect(screen.getByText('Sırada ne var?')).toBeTruthy()
    const adimlar = Array.from(container.querySelectorAll('ol > li'))
    expect(adimlar.length).toBe(4)
    expect(adimlar.map((li) => li.textContent)).toEqual([
      '✓Talebiniz alındıTalep numaranızla her an bize ulaşabilirsiniz.',
      '2Talebiniz incelenirTalebiniz, listeniz ve girdiğiniz değerlerle birlikte incelenir.',
      '3Teklif e-postanıza gelirFiyat ve gerekiyorsa alternatif model aynı belgede.',
      '4TakipHesap oluşturursanız talebinizi “Gönderdiğim talepler”den izlersiniz; oluşturmazsanız e-posta yeterli.',
    ])
  })

  it('başarı işareti ekran okuyucudan gizlidir (TT-7, TT-37)', () => {
    const { container } = render(<TalepAlindi {...girdi()} />)
    const isaret = container.querySelector('svg')?.parentElement
    expect(isaret?.getAttribute('aria-hidden')).toBe('true')
  })

  it('eylemler: "Ürünlere dön" çerçeveli bağlantı, "Ana sayfaya dön" bağlantı; adresler dışarıdan gelir (TT-27, TT-28)', () => {
    render(<TalepAlindi {...girdi()} />)
    const urunler = screen.getByRole('link', { name: 'Ürünlere dön' })
    const ana = screen.getByRole('link', { name: 'Ana sayfaya dön' })
    expect(urunler.getAttribute('href')).toBe('/tr/urunler')
    expect(ana.getAttribute('href')).toBe('/tr')
    expect(urunler.compareDocumentPosition(ana) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    render(<TalepAlindi {...girdi({ adresler: { urunler: null, anasayfa: null, hesapOlustur: null } })} />)
    expect(screen.queryByText('Ürünlere dön')).toBeNull()
    expect(screen.queryByText('Ana sayfaya dön')).toBeNull()
  })

  it('hesap önerisi YALNIZ oturumsuzken çizilir; oturum bilinmiyorsa ya da adres yoksa çizilmez (TT-29)', () => {
    const git = vi.fn()
    render(<TalepAlindi {...girdi({ oturumsuz: true, git })} />)
    expect(screen.getByText('Talebinizi izleyin')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hesap oluşturun' }))
    expect(git).toHaveBeenCalledWith('/tr/auth/register')
    for (const ek of [{}, { oturumsuz: false }, { oturumsuz: true, adresler: { ...ADRESLER, hesapOlustur: null } }]) {
      cleanup()
      render(<TalepAlindi {...girdi(ek)} />)
      expect(screen.queryByText('Talebinizi izleyin'), JSON.stringify(ek)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Hesap oluşturun' })).toBeNull()
    }
  })

  it('özet kartı yalnız özet verilince çizilir; B yolu önerisi hiç çizilmez (TT-21, TT-34)', () => {
    const { container } = render(<TalepAlindi {...girdi()} />)
    expect(screen.queryByText('Talebinizdeki ürünler')).toBeNull()
    cleanup()
    render(
      <TalepAlindi
        {...girdi({ ozet: { baslik: 'Talebinizdeki ürünler', satirlar: [{ ad: 'Kanal Fanı', alt: 'VRT-1', deger: '× 2' }], toplam: '1 ürün · 2 adet' } })}
      />,
    )
    expect(screen.getByText('Talebinizdeki ürünler')).toBeTruthy()
    expect(screen.getByText('Kanal Fanı')).toBeTruthy()
    expect(screen.getByText('× 2')).toBeTruthy()
    expect(screen.getByText('1 ürün · 2 adet')).toBeTruthy()
    expect(container.textContent ?? '').not.toMatch(/Önerilen|Recommended/)
  })

  it('İngilizce: tüm metinler İngilizce, eksik anahtar yok (TT-36)', () => {
    const { container } = render(<TalepAlindi {...girdi({ dil: 'EN', metin: metinKur('en'), eposta: 'a@b.co', oturumsuz: true })} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Your request has been received.' })).toBeTruthy()
    expect(screen.getByText('The quote is prepared for your project.')).toBeTruthy()
    expect(screen.getByText('REQUEST NO')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(screen.getByText('The quote will be sent to a@b.co.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to products' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to the home page' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create an account' })).toBeTruthy()
    expect(container.textContent ?? '').not.toMatch(/⟦|\{[a-z]+\}/)
  })

  it('TR ve EN: ekranın bütün sözlük anahtarları iki dilde dolu ve farklıdır (TT-36)', () => {
    const anahtarlar = [
      'tx.e_alindi', 't.teklif-projenize-gore-hazirlanir', 'tx.e_talepNoUN', 'ds.teklif-kopyala', 'ds.teklif-kopyalandi', 'ds.teklif-alindi-eposta',
      'ds.teklif-alindi-sirada', 't.talebiniz-alindi', 'ds.teklif-alindi-0-ne', 'ds.teklif-alindi-1-ad', 'ds.teklif-alindi-1-ne', 'ds.teklif-alindi-2-ad',
      'ds.teklif-alindi-2-ne', 'ds.teklif-alindi-3-ad', 'ds.teklif-alindi-3-ne', 'ds.teklif-alindi-urunler', 'ds.urunlere-don', 'tx.e_anaDon',
      'ds.teklif-hesap-b', 'ds.teklif-hesap-olustur', 'ds.teklif-hesap-olustur-not',
    ]
    const tr = metinKur('tr')
    const en = metinKur('en')
    for (const a of anahtarlar) {
      expect(tr[a], `${a} TR`).toBeTruthy()
      expect(en[a], `${a} EN`).toBeTruthy()
      expect(tr[a], `${a} TR≠EN`).not.toBe(en[a])
    }
  })

  it('axe: tam ekran (özet, öneri, e-posta ile) 0 ihlal', async () => {
    const { container } = render(
      <TalepAlindi
        {...girdi({ eposta: 'ayse@firma.com.tr', oturumsuz: true, ozet: { baslik: 'Talebinizdeki ürünler', satirlar: [{ ad: 'Kanal Fanı', alt: 'VRT-1', deger: '× 2' }], toplam: '1 ürün · 2 adet' } })}
      />,
    )
    expect((await axe(container)).violations).toEqual([])
  })
})
