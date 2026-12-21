import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { iletisimGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/iletisim'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { dogrudanKanallar, firmaSatirlari, ILETISIM_KONULARI, kiraciIletisimi } from './veri'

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
  it('Türkçe: başlık, açıklama, konum ve dört konu satırı; veri yoksa kanal ve firma çizilmez', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'İletişim' })).toBeTruthy()
    expect(screen.getByText('Hemen ulaşın ya da ne yapmak istediğinizi seçin; ilgili sayfa açılır.')).toBeTruthy()
    const liste = screen.getByRole('list', { name: 'Ne yapmak istiyorsunuz?' })
    expect(within(liste).getAllByRole('listitem')).toHaveLength(4)
    expect(within(liste).getByText('Teklif almak istiyorum')).toBeTruthy()
    expect(within(liste).getByText('Teknik sorum var')).toBeTruthy()
    expect(within(liste).getByText('Belge arıyorum')).toBeTruthy()
    expect(within(liste).getByText('Talebimi ya da siparişimi soracağım')).toBeTruthy()
    expect(document.querySelector('[data-il="kanal"]')).toBeNull()
    expect(document.querySelector('[data-il="firma"]')).toBeNull()
  })

  it('İngilizce: sözlük İngilizce, satırlar kendi dilinin adresine gider', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Contact' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /I want a quote/ }))
    expect(sahte.push).toHaveBeenCalledWith('/en/request-quote')
    fireEvent.click(screen.getByRole('button', { name: /I have a technical question/ }))
    expect(sahte.push).toHaveBeenCalledWith('/en/support')
  })

  it('her konu satırı Türkçe adresine gider (belgeler, destek, hesap dahil)', async () => {
    render(await Sayfa(ozellik('tr')))
    const sirayla = ['/tr/teklif-iste', '/tr/destek', '/tr/belgeler', '/tr/hesap']
    screen.getAllByRole('button').filter((d) => /^0\d/.test(d.textContent ?? '')).forEach((d) => fireEvent.click(d))
    expect(sahte.push.mock.calls.map((c) => c[0])).toEqual(sirayla)
  })

  it('telefonda da aynı satırlar çizilir', async () => {
    const govde = await Sayfa(ozellik('tr'))
    render(<OlcuBaglam.Provider value>{govde}</OlcuBaglam.Provider>)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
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
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/iletisim', en: '/en/contact' })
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
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '')
    expect(kiraciIletisimi()).toEqual({})
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '12345')
    expect(kiraciIletisimi()).toEqual({})
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 500 000 00 00')
    expect(kiraciIletisimi()).toEqual({ whatsapp: '905000000000' })
  })

  it('konu sırası ve hedefleri prototiple aynı', () => {
    expect(ILETISIM_KONULARI.map((k) => [k.no, k.hedef])).toEqual([
      ['01', 'teklif-iste'],
      ['02', 'destek'],
      ['03', 'belgeler'],
      ['04', 'hesap'],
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
    expect(firmaSatirlari({ saat: '09-18', unvan: ' X ', adres: ' ' }).map((f) => [f.etiket, f.deger])).toEqual([
      ['ds.il-unvan', 'X'],
      ['ds.il-saat', '09-18'],
    ])
  })
})
