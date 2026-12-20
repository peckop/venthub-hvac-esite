import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Cerez from '@/app/[lang]/(vitrin)/[bolum]/cerez/page'
import * as Gizlilik from '@/app/[lang]/(vitrin)/[bolum]/gizlilik/page'
import * as Iade from '@/app/[lang]/(vitrin)/[bolum]/iade/page'
import * as Kullanim from '@/app/[lang]/(vitrin)/[bolum]/kullanim-kosullari/page'
import * as Kvkk from '@/app/[lang]/(vitrin)/[bolum]/kvkk/page'
import { statikParametreler } from '@/lib/katalog/sayfa/statik-parametreler'
import { rotaAdresi } from '@/lib/rota'

/**
 * URN-208: yasal sayfalar gerçek sayfa modülü olarak çağrılır (iç yazım sonrası iki dilde bölüm `yasal`). Sahte olan yalnız
 * `next/navigation`. Beklenen metinler prototipten (`templates/metin/Metin.dc.html`, ölçüm 20 Aralık) düz yazıdır.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

interface Modul {
  default: (p: { params: Promise<{ lang: string; bolum: string }> }) => Promise<ReactNode>
  generateMetadata: (p: { params: Promise<{ lang: string; bolum: string }> }) => Promise<object>
  generateStaticParams: () => { bolum: string }[]
  revalidate: number
}

const ozellik = (lang: string, bolum = 'yasal') => ({ params: Promise.resolve({ lang, bolum }) })
const ciz = async (modul: Modul, lang: string) => render(await modul.default(ozellik(lang)))
const h2ler = () => [...document.querySelectorAll('main h2')].map((h) => h.textContent)
const sekmeler = () => [...document.querySelectorAll('nav[data-yasal-sekme] a')]

afterEach(cleanup)

describe('yasal sayfalar', () => {
  it('kullanım koşulları (TR): sekmeler, konum, tek h1, 11 numaralı bölüm, boş şirket alanları etiketli', async () => {
    await ciz(Kullanim, 'tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kullanım koşulları')
    expect(sekmeler().map((a) => a.getAttribute('href'))).toEqual([
      '/tr/yasal/kvkk',
      '/tr/yasal/gizlilik',
      '/tr/yasal/cerez',
      '/tr/yasal/kullanim-kosullari',
      '/tr/yasal/iade',
    ])
    expect(sekmeler().filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent)).toEqual(['✓Kullanım koşulları'])
    const konum = screen.getByRole('navigation', { name: 'Konum' })
    expect(konum.textContent).toContain('Yasal')
    expect(konum.querySelector('a')?.getAttribute('href')).toBe('/tr')
    expect(h2ler()).toHaveLength(11)
    expect(h2ler()[0]).toBe('1) Hizmet Sağlayıcı ve Kabul')
    expect(h2ler()[10]).toBe('11) Değişiklikler')
    const bosluklar = [...document.querySelectorAll('[data-bos-alan]')].map((e) => e.textContent)
    expect(bosluklar.slice(0, 7)).toEqual(['Ticari unvan', 'Adres', 'E-posta', 'Telefon', 'MERSİS no', 'Ticaret sicil no', 'ETBİS no'])
    // Ham işaret kalmaz (konum satırının `›` ayracı ayrı karakterdir).
    expect(document.body.textContent).not.toMatch(/‹|\*\*/)
    expect([...document.querySelectorAll('main strong')].map((e) => e.textContent)).toEqual(
      expect.arrayContaining(['venthub.com.tr', 'ön boyutlandırma', '2026-08-15']),
    )
    expect(document.querySelectorAll('main ul li')).toHaveLength(4)
  })

  it('kullanım koşulları (EN): yalnız 11 başlık, gövde yok (prototipte İngilizce metin yazılmamış)', async () => {
    await ciz(Kullanim, 'en')
    expect(h2ler()).toHaveLength(11)
    expect(h2ler()[0]).toBe('1) Service Provider and Acceptance')
    expect(document.querySelectorAll('main p')).toHaveLength(0)
  })

  it('KVKK: "Metin yayımlanmadı" kutusu, tek bölüm "İşlenen veriler", destek düğmesi', async () => {
    await ciz(Kvkk, 'tr')
    expect(screen.getByRole('status').textContent).toContain('Metin yayımlanmadı')
    expect(h2ler()).toEqual(['İşlenen veriler'])
    expect(document.body.textContent).toContain('Teklif ve destek formlarına yazdığınız ad, e-posta, telefon')
    expect(screen.getByRole('link', { name: /Destek iste/ }).getAttribute('href')).toBe('/tr/destek')
  })

  it('gizlilik ve çerez: metni yok, bölüm çizilmez, kutu ve düğme kalır', async () => {
    for (const modul of [Gizlilik, Cerez]) {
      await ciz(modul, 'en')
      expect(screen.getByRole('status').textContent).toContain('Text not yet published')
      expect(h2ler()).toEqual([])
      expect(screen.getByRole('link', { name: /Request support/ }).getAttribute('href')).toBe('/en/support')
      cleanup()
    }
  })

  it('iade: "Online satış şu an kapalıdır" notu, başlıksız iki paragraf, destek düğmesi', async () => {
    await ciz(Iade, 'tr')
    expect(screen.getByRole('status').textContent).toContain('Online satış şu an kapalıdır')
    expect(h2ler()).toEqual([])
    expect(document.querySelectorAll('main p')).toHaveLength(2)
    expect(screen.getByRole('link', { name: /Destek iste/ })).toBeTruthy()
  })

  it('satış kipine özgü belgeler sekmelerde yok', async () => {
    await ciz(Iade, 'tr')
    expect(document.body.textContent).not.toContain('Mesafeli satış sözleşmesi')
    expect(document.body.textContent).not.toContain('Ön bilgilendirme formu')
  })

  it('üst veri: başlık sözlükten, canonical ve hreflang rota tablosundan', async () => {
    expect(await Kvkk.generateMetadata(ozellik('en'))).toEqual({
      title: 'Privacy notice (KVKK)',
      alternates: { canonical: '/en/legal/privacy-notice', languages: { tr: '/tr/yasal/kvkk', en: '/en/legal/privacy-notice' } },
    })
  })

  it('yalnız "yasal" bölümünde açılır; başka bölüm ve dil 404', async () => {
    await expect(Kvkk.default(ozellik('tr', 'urunler'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(Kvkk.default(ozellik('de'))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(await Kvkk.generateMetadata(ozellik('tr', 'urunler'))).toEqual({})
  })

  it('önceden üretim: her klasör tablodaki TR adresiyle aynı, ürün adresiyle çakışmaz', () => {
    const klasorler = ['kvkk', 'gizlilik', 'cerez', 'kullanim-kosullari', 'iade']
    expect(['kvkk', 'gizlilik', 'cerez', 'kullanim', 'iade'].map((k) => rotaAdresi('sabit', `yasal-${k}`, 'tr'))).toEqual(
      klasorler.map((k) => `/tr/yasal/${k}`),
    )
    for (const modul of [Kvkk, Gizlilik, Cerez, Kullanim, Iade]) {
      expect(modul.generateStaticParams()).toEqual([{ bolum: 'yasal' }])
      expect(modul.revalidate).toBe(86400)
    }
    for (const dil of ['tr', 'en'] as const) {
      expect(statikParametreler(dil).filter((p) => klasorler.includes(p.slug))).toEqual([])
    }
  })
})
