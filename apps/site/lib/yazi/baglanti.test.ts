// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ArticleBlok } from '../../components/ds/content/ArticleBody'
import type { RotaKaydi } from '../rota'
import { satirBaglariCoz, vhAdresleriCoz, vhHedefleri } from './baglanti'
import { yaziGovdesiCoz } from './govde'
import yazilar from './fikstur/yazilar.json'

const kayit = (tur: RotaKaydi['tur'], kimlik: string, tr: string, en = ''): RotaKaydi => ({ tur, kimlik, adres: { tr, en } })

const TABLO: RotaKaydi[] = [
  kayit('kategori', 'centrifugal-fans', '/tr/urunler/radyal-fanlar', '/en/products/centrifugal-fans'),
  kayit('kategori', 'axial-industrial-fans', '/tr/urunler/aksiyel-fanlar', '/en/products/axial-fans'),
  kayit('kategori', 'air-curtains', '/tr/urunler/hava-perdeleri', '/en/products/air-curtains'),
  kayit('aile', 'vortice-lineo', '/tr/urunler/vortice-lineo-kanal-fanlari', '/en/products/vortice-lineo-inline-duct-fans'),
  kayit('aileSayfa', 'lineo', '/tr/urunler/vortice-lineo-serisi', '/en/products/vortice-lineo-range'),
  kayit('rehber', 'sessiz-fan-secimi', '/tr/bilgi-merkezi/sessiz-fan-secimi-nasil-yapilir', ''),
]
const YAZILAR = [
  { kod: 'sessiz-fan-secimi', slug_tr: 'sessiz-fan-secimi-nasil-yapilir' },
  { kod: 'yeni-yazi', slug_tr: 'yeni-yazi-slugi' },
]

const p = (x: string): ArticleBlok => ({ t: 'p', x })

describe('vhHedefleri', () => {
  it('p, liste, tablo ve iç içe bloklardaki vh: bağlantılarını tekil toplar; https bağlantıyı almaz', () => {
    const bloklar: ArticleBlok[] = [
      p('Bkz. [Radyal](vh:kategori/centrifugal-fans) ve [yazı](vh:yazi/yeni-yazi) ile [dış](https://ornek.com).'),
      { t: 'ul', li: ['[Lineo](vh:aile/vortice-lineo)', ['**baş**', '[Radyal](vh:kategori/centrifugal-fans)'], { x: '[Perde](vh:kategori/air-curtains)', bolum: '' }] },
      { t: 'tablo', b: ['A'], s: [['[Lineo](vh:aile/lineo)', 'x']] },
    ]
    expect(vhHedefleri(bloklar).sort()).toEqual([
      'vh:aile/lineo', 'vh:aile/vortice-lineo', 'vh:kategori/air-curtains', 'vh:kategori/centrifugal-fans', 'vh:yazi/yeni-yazi',
    ])
  })
})

describe('vhAdresleriCoz', () => {
  const hedefler = [
    'vh:kategori/centrifugal-fans', 'vh:kategori/axial-fans', 'vh:kategori/radyal-fanlar', 'vh:aile/vortice-lineo', 'vh:aile/lineo',
    'vh:yazi/sessiz-fan-secimi', 'vh:yazi/yeni-yazi', 'vh:yazi/yok-yazi', 'vh:kategori/yok-kategori', 'vh:marka/vortice',
  ]
  const harita = vhAdresleriCoz(hedefler, { yazilar: YAZILAR, tablo: TABLO }, 'tr')

  it('kategori ve aile: kanonik kimlik, EN ya da TR adres sonu ile rota tablosundan adrese çözülür', () => {
    expect(harita['vh:kategori/centrifugal-fans']).toBe('/tr/urunler/radyal-fanlar')
    expect(harita['vh:kategori/axial-fans']).toBe('/tr/urunler/aksiyel-fanlar')
    expect(harita['vh:kategori/radyal-fanlar']).toBe('/tr/urunler/radyal-fanlar')
    expect(harita['vh:aile/vortice-lineo']).toBe('/tr/urunler/vortice-lineo-kanal-fanlari')
    expect(harita['vh:aile/lineo']).toBe('/tr/urunler/vortice-lineo-serisi')
  })

  it('yazı: yayındaki yazı kodu yazı adresine çözülür (tabloda olmayan yeni yazı da, slug kuralıyla)', () => {
    expect(harita['vh:yazi/sessiz-fan-secimi']).toBe('/tr/bilgi-merkezi/sessiz-fan-secimi-nasil-yapilir')
    expect(harita['vh:yazi/yeni-yazi']).toBe('/tr/bilgi-merkezi/yeni-yazi-slugi')
  })

  it('bulunamayan ve desteklenmeyen hedef haritada YOKTUR (düz metin kalır, kırık bağlantı üretilmez)', () => {
    expect(harita).not.toHaveProperty('vh:yazi/yok-yazi')
    expect(harita).not.toHaveProperty('vh:kategori/yok-kategori')
    expect(harita).not.toHaveProperty('vh:marka/vortice')
  })

  it('yayında olmayan yazı (listede yok) tabloda kayıtlı olsa da çözülmez', () => {
    const h = vhAdresleriCoz(['vh:yazi/sessiz-fan-secimi'], { yazilar: [], tablo: TABLO }, 'tr')
    expect(h).toEqual({})
  })

  it('boş ve kirli anahtar çözülmez (__proto__, boş)', () => {
    const h = vhAdresleriCoz(['vh:kategori/', 'vh:kategori/__proto__', 'vh:'], { yazilar: YAZILAR, tablo: TABLO }, 'tr')
    expect(h).toEqual({})
  })
})

describe('satirBaglariCoz', () => {
  const tablo = (...ilkHucreler: string[]): ArticleBlok => ({ t: 'tablo', b: ['Tür', 'Not'], s: ilkHucreler.map((h) => [h, 'x']) })

  it('ilk hücre (atıfıyla birebir anahtar) tür adresine bağlanır; "-fanlar" eki ve parantez açıklaması yok sayılır', () => {
    const h = satirBaglariCoz([tablo('Radyal [1]', 'Aksiyel (pervane tipi)', 'Hava perdeleri', 'Bilinmeyen')], TABLO, 'tr')
    expect(h).toEqual({
      'Radyal [1]': '/tr/urunler/radyal-fanlar',
      'Aksiyel (pervane tipi)': '/tr/urunler/aksiyel-fanlar',
      'Hava perdeleri': '/tr/urunler/hava-perdeleri',
    })
  })

  it('başlık satırı ve ilk dışındaki hücreler bağlanmaz', () => {
    const blok: ArticleBlok = { t: 'tablo', b: ['Radyal', 'Aksiyel'], s: [['Başka', 'Aksiyel']] }
    expect(satirBaglariCoz([blok], TABLO, 'tr')).toEqual({})
  })

  it('tablo olmayan blok ve boş girdi boş harita verir', () => {
    expect(satirBaglariCoz([p('Radyal')], TABLO, 'tr')).toEqual({})
    expect(satirBaglariCoz([], TABLO, 'tr')).toEqual({})
  })

  it('girdi blokları değiştirilmez', () => {
    const bloklar = [tablo('Radyal [1]')]
    const once = JSON.stringify(bloklar)
    satirBaglariCoz(bloklar, TABLO, 'tr')
    expect(JSON.stringify(bloklar)).toBe(once)
  })
})

describe('gerçek fikstür gövdeleri (18 yazı) ve gerçek rota tablosu', () => {
  it('her vh: bağlantısı ya çözülür ya da bilinçli olarak haritada yoktur; çözülenler tr adrestir', async () => {
    const { ROTA_TABLOSU } = await import('../rota')
    const yazi = yazilar.map((y) => ({ kod: y.kod, slug_tr: y.slug_tr }))
    let toplam = 0
    let cozulen = 0
    for (const y of yazilar) {
      const bloklar = yaziGovdesiCoz(y.govde).parcalar.flatMap((x) => [...x.bloklar, ...(x.tur === 'sss' ? x.sorular.flatMap((s) => s.bloklar) : [])])
      const hedefler = vhHedefleri(bloklar)
      const harita = vhAdresleriCoz(hedefler, { yazilar: yazi, tablo: ROTA_TABLOSU }, 'tr')
      toplam += hedefler.length
      cozulen += Object.keys(harita).length
      for (const adres of Object.values(harita)) expect(adres).toMatch(/^\/tr\/[a-z0-9-]+\/[a-z0-9-]+$/)
    }
    // Yazı bağlantılarının tamamı (14 tekil kod) yayındaki 18 yazıya çözülür; kategori ve aile çoğunlukla çözülür.
    expect(toplam).toBeGreaterThan(0)
    expect(cozulen / toplam).toBeGreaterThan(0.8)
  })

  // KTL-182: 18 yazıda çözülmeyen vh: bağlantısı SIFIRdır; yazıya yeni bir eski kimlik girerse ve eşleme yoksa bu test kırmızı olur.
  it('18 yazıda çözülmeyen vh: bağlantısı yok (iki dilde)', async () => {
    const { ROTA_TABLOSU } = await import('../rota')
    const yazi = yazilar.map((y) => ({ kod: y.kod, slug_tr: y.slug_tr }))
    for (const dil of ['tr', 'en'] as const) {
      const cozulmeyen: string[] = []
      for (const y of yazilar) {
        const bloklar = yaziGovdesiCoz(y.govde).parcalar.flatMap((x) => [...x.bloklar, ...(x.tur === 'sss' ? x.sorular.flatMap((q) => q.bloklar) : [])])
        const hedefler = vhHedefleri(bloklar)
        const harita = vhAdresleriCoz(hedefler, { yazilar: yazi, tablo: ROTA_TABLOSU }, dil)
        for (const h of hedefler) if (harita[h] === undefined) cozulmeyen.push(`${y.kod}: ${h}`)
      }
      expect(cozulmeyen, dil).toEqual([])
    }
  })
})
