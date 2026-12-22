import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Cerez from '@/app/[lang]/(vitrin)/yasal/cerez/page'
import * as Gizlilik from '@/app/[lang]/(vitrin)/yasal/gizlilik/page'
import * as Iade from '@/app/[lang]/(vitrin)/yasal/iade/page'
import * as Kullanim from '@/app/[lang]/(vitrin)/yasal/kullanim-kosullari/page'
import * as Kvkk from '@/app/[lang]/(vitrin)/yasal/kvkk/page'
import { statikParametreler } from '@/lib/katalog/sayfa/statik-parametreler'
import { rotaAdresi } from '@/lib/rota'
import { icYazimKarari } from '@/lib/rota/ic-yazim'

/**
 * URN-208: yasal sayfalar gerçek sayfa modülü olarak çağrılır (klasör TR adıyla `yasal/<ad>`; EN adresi iç yazımla gelir). Sahte olan yalnız
 * `next/navigation`. Beklenen metinler prototipten (`templates/metin/Metin.dc.html`, ölçüm 20 Aralık) düz yazıdır.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

interface Modul {
  default: (p: { params: Promise<{ lang: string }> }) => Promise<ReactNode>
  generateMetadata: (p: { params: Promise<{ lang: string }> }) => Promise<object>
  revalidate: number
}

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang }) })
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

  it('gizlilik ve çerez: bölüm olmasa da boş 66ch sarmalayıcı çizilir, CTA ondan sonra gelir (YS-15/16, prototip flex aralığı)', async () => {
    for (const modul of [Gizlilik, Cerez]) {
      await ciz(modul, 'tr')
      const govde = document.querySelector('[data-yasal-govde]')
      if (govde === null) throw new Error('boş sarmalayıcı yok')
      expect(govde.children).toHaveLength(0)
      const cta = screen.getByRole('link', { name: /Destek iste/ })
      expect(govde.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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

  it("bilinmeyen dil 404", async () => {
    await expect(Kvkk.default(ozellik("de"))).rejects.toThrow("NEXT_NOT_FOUND")
    expect(await Kvkk.generateMetadata(ozellik("de"))).toEqual({})
  })

  it("klasör adı tablodaki TR adresiyle aynı; EN adresi iç yazımla aynı klasöre gelir; ürün adresiyle çakışmaz", () => {
    const klasorler = ["kvkk", "gizlilik", "cerez", "kullanim-kosullari", "iade"]
    const kodlar = ["kvkk", "gizlilik", "cerez", "kullanim", "iade"]
    expect(kodlar.map((k) => rotaAdresi("sabit", `yasal-${k}`, "tr"))).toEqual(klasorler.map((k) => `/tr/yasal/${k}`))
    kodlar.forEach((k, i) => {
      const en = rotaAdresi("sabit", `yasal-${k}`, "en") ?? ""
      expect(icYazimKarari(en)).toEqual({ tur: "ic", yol: `/en/yasal/${klasorler[i]}` })
    })
    for (const modul of [Kvkk, Gizlilik, Cerez, Kullanim, Iade]) expect(modul.revalidate).toBe(86400)
    for (const dil of ["tr", "en"] as const) {
      expect(statikParametreler(dil).filter((p) => klasorler.includes(p.slug))).toEqual([])
    }
  })
})
