import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { iletisimGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/iletisim'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { dogrudanKanallar, firmaSatirlari, ILETISIM_KONULARI, kiraciIletisimi, SATICI_EPOSTA } from './veri'

/**
 * URN-240: `/tr/iletisim` (`/en/contact` iç yazımla aynı segment) gerçek sayfa olarak çağrılır; sahte olan `next/navigation` ve
 * katalog okumaları. Beklenen metinler prototipten (`Iletisim.dc.html`) düz yazıdır.
 */
const sahte = vi.hoisted(() => ({
  katalogHazirMi: vi.fn(),
  push: vi.fn(),
}))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
}))

const ozellik = (lang: string, bolum = 'iletisim') => ({ params: Promise.resolve({ lang, bolum }) })

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('iletişim sayfası', () => {
  it('Türkçe: başlık, açıklama, konum ve prototipteki dört konu satırı; veri yokken kanal kartları "—" ile çizilir (IL-9), firma kartı çizilmez', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'İletişim' })).toBeTruthy()
    expect(screen.getByText('Hemen ulaşın ya da ne yapmak istediğinizi seçin; ilgili sayfa açılır.', { selector: 'p' })).toBeTruthy()
    const liste = screen.getByRole('list', { name: 'Ne yapmak istiyorsunuz?' })
    expect(within(liste).getAllByRole('listitem')).toHaveLength(4)
    expect(within(liste).getByText('Talebimi ya da siparişimi soracağım')).toBeTruthy()
    expect(within(liste).getByText('Teknik sorum var')).toBeTruthy()
    expect(within(liste).getByText('02')).toBeTruthy()
    // OPS kuralı (21 Aralık): prototipte görünen satır hedef sayfası yokken de görünür (önizlemede 404 kabul).
    expect(within(liste).getByText('Teklif almak istiyorum')).toBeTruthy()
    expect(within(liste).getByText('Belge arıyorum')).toBeTruthy()
    // IL-9: veri yokken de üç kanal kartı ve firma kartı prototipteki yerinde; değer "—", numara uydurulmaz.
    const kanal = document.querySelector('[data-il="kanal"]') as HTMLElement
    expect(within(kanal).getByText('Konu seçmeden doğrudan yazın ya da arayın.')).toBeTruthy()
    const kartlar = within(kanal).getAllByRole('link')
    expect(kartlar.map((k) => k.getAttribute('href'))).toEqual(['#il-konu', '#il-konu', 'mailto:info@venthub.com.tr'])
    expect(within(kanal).getByText('WhatsApp')).toBeTruthy()
    expect(within(kanal).getByText('Beni arayın')).toBeTruthy()
    expect(within(kanal).getByText('E-posta')).toBeTruthy()
    // OPS 26 Aralık: numara yokken WhatsApp kartının alt satırı "—" değil yerleşik "Henüz açık değil" cümlesi.
    expect(within(kanal).queryAllByText('—')).toHaveLength(0)
    expect(within(kanal).getByText('Henüz açık değil')).toBeTruthy()
    expect(kartlar[0]?.getAttribute('target')).toBeNull()
    expect(kartlar.every((k) => k.querySelector('img')?.getAttribute('width') === '24')).toBe(true)
    expect(document.querySelector('section#il-konu')).toBeTruthy()
    // OPS 24 Aralık (prototip Iletisim.dc.html:31, :122): firma kartı yalnız ünvan ya da adres doluysa çizilir; veri yokken "—" satırlı kart YOK.
    expect(document.querySelector('[data-il="firma"]')).toBeNull()
  })

  it('İngilizce: sözlük İngilizce, satırlar kendi dilinin adresine gider', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /I want to ask about my request or order/ }))
    expect(sahte.push).toHaveBeenCalledWith('/en/account')
  })

  it('konu satırı Türkçe adresine gider', async () => {
    render(await Sayfa(ozellik('tr')))
    fireEvent.click(screen.getByRole('button', { name: /Talebimi ya da siparişimi soracağım/ }))
    expect(sahte.push).toHaveBeenCalledWith('/tr/hesap')
  })

  it('telefonda da aynı satırlar çizilir', async () => {
    const govde = await Sayfa(ozellik('tr'))
    render(<OlcuBaglam.Provider value>{govde}</OlcuBaglam.Provider>)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
  })

  it('"Beni arayın" kartı geri arama panelini açan olayı yollar (IL-8); öteki kart olay yollamaz', () => {
    render(iletisimGovdesi('tr', { whatsapp: '+90 555 000 00 00' }))
    const olay = vi.fn()
    window.addEventListener('vh-geri-arama-ac', olay)
    const kanal = document.querySelector('[data-il="kanal"]') as HTMLElement
    fireEvent.click(within(kanal).getByText('WhatsApp'))
    expect(olay).not.toHaveBeenCalled()
    fireEvent.click(within(kanal).getByText('Beni arayın'))
    expect(olay).toHaveBeenCalledTimes(1)
    window.removeEventListener('vh-geri-arama-ac', olay)
  })

  it('bölüm boşluğu prototipteki: masaüstü 40, telefon 26 (IL-2)', () => {
    render(iletisimGovdesi('tr', {}))
    const kap = document.querySelector('main#icerik > div') as HTMLElement
    expect(kap.className).toContain('md:gap-bosluk-40')
    expect(kap.className).toContain('gap-bosluk-26')
  })

  it('kiracı bilgisi verilince kanallar ve firma kartı çizilir', () => {
    render(
      iletisimGovdesi('tr', { whatsapp: '+90 555 000 00 00', eposta: 'bilgi@ornek.test', unvan: 'Örnek AŞ', saat: '09-18' }),
    )
    const kanal = document.querySelector('[data-il="kanal"]') as HTMLElement
    const wa = within(kanal).getByRole('link', { name: /WhatsApp/ })
    expect(wa.getAttribute('href')).toBe('https://wa.me/905550000000')
    expect(wa.getAttribute('target')).toBe('_blank')
    expect(wa.getAttribute('rel')).toContain('noopener')
    // Yanıt süresi beyanı yok: WhatsApp kartının alt satırı numaranın kendisi (e-posta kartındaki gibi).
    expect(within(wa).queryByText(/dakika|minutes/)).toBeNull()
    expect(within(wa).getByText('+905550000000')).toBeTruthy()
    // "Beni arayın" prototipte geri arama panelini açar (IL-8); panel gelene kadar konu bölümüne iner.
    expect(within(kanal).getByText('Beni arayın').closest('a')?.getAttribute('href')).toBe('#il-konu')
    expect(screen.getByText('Hemen ulaşın ya da ne yapmak istediğinizi seçin; ilgili sayfa açılır.', { selector: 'p' })).toBeTruthy()
    expect(within(kanal).getByRole('link', { name: /bilgi@ornek.test/ }).getAttribute('href')).toBe('mailto:bilgi@ornek.test')
    const firma = document.querySelector('[data-il="firma"]') as HTMLElement
    expect(within(firma).getByText('Ticari unvan')).toBeTruthy()
    expect(within(firma).getByText('Örnek AŞ')).toBeTruthy()
    expect(within(firma).getByText('Çalışma saatleri')).toBeTruthy()
    expect(within(firma).queryByText('Adres')).toBeNull()
  })

  it('üst veri: canonical ve hreflang karşılıklı', async () => {
    const tr = await generateMetadata(ozellik('tr'))
    expect(tr.title).toBe('İletişim')
    expect(tr.alternates?.canonical).toBe('/tr/iletisim')
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/iletisim', en: '/en/contact', 'x-default': '/tr/iletisim' })
    const en = await generateMetadata(ozellik('en'))
    expect(en.alternates?.canonical).toBe('/en/contact')
  })

  it('katalog hazır olmasa da iki dilde üretilir', async () => {
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'iletisim' })
    expect(await generateStaticParams({ params: { lang: 'en' } })).toContainEqual({ bolum: 'iletisim' })
  })
})

describe('iletişim verisi', () => {
  it('kiracı kaynağı: ortamdaki WhatsApp numarası en az 10 rakamsa, yoksa boş', () => {
    // E-posta tek sabitten (OPS-906, 24 Aralık): İletişim kanalı ve yasal metin aynı adresi okur; telefon, ünvan, adres, saat boş kalır.
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '')
    expect(kiraciIletisimi()).toEqual({ eposta: SATICI_EPOSTA })
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '12345')
    expect(kiraciIletisimi()).toEqual({ eposta: SATICI_EPOSTA })
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 500 000 00 00')
    expect(kiraciIletisimi()).toEqual({ whatsapp: '905000000000', eposta: SATICI_EPOSTA })
  })

  it('OPS-906: satıcı e-postası info@venthub.com.tr; iletişim kanalı mailto olarak gösterir', () => {
    expect(SATICI_EPOSTA).toBe('info@venthub.com.tr')
    const kanal = dogrudanKanallar({ eposta: SATICI_EPOSTA }).find((k) => k.id === 'eposta')
    expect(kanal?.href).toBe('mailto:info@venthub.com.tr')
  })

  it('konu sırası prototipteki; prototipte görünen dört satırın bayrağı açık', () => {
    expect(ILETISIM_KONULARI.map((k) => [k.hedef, k.hazir])).toEqual([
      ['teklif-iste', true],
      ['destek', true],
      ['belgeler', true],
      ['hesap', true],
    ])
  })

  it('kanal yalnız veri varsa; yalnız rakamlar wa.me adresine girer; boşluklu e-posta kırpılır', () => {
    expect(dogrudanKanallar({})).toEqual([])
    expect(dogrudanKanallar({ whatsapp: ' ', eposta: '  ' })).toEqual([])
    expect(dogrudanKanallar({ eposta: ' a@b.test ' }).map((k) => k.href)).toEqual(['mailto:a@b.test'])
    expect(dogrudanKanallar({ whatsapp: '+90 (555) 1' }).map((k) => k.href)).toEqual(['https://wa.me/905551'])
  })

  it('firma satırı yalnız dolu alanlar, sırası prototipteki', () => {
    expect(firmaSatirlari({})).toEqual([])
    // Kart prototipte ünvan ya da adres varken çizilir; yalnız saat ya da telefon kartı çizmez.
    expect(firmaSatirlari({ saat: '09-18', telefon: '1' })).toEqual([])
    expect(firmaSatirlari({ saat: '09-18', unvan: ' X ', adres: ' ' }).map((f) => [f.etiket, f.deger])).toEqual([
      ['ds.il-unvan', 'X'],
      ['ds.il-saat', '09-18'],
    ])
  })
})
