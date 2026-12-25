import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import { kayitAdresi, ROTA_TABLOSU, rotaAdresi } from '@/lib/rota'

import { type AgacDugumu, type SeriSatiri, seoEnvanteri, type YaziSatiri } from './envanter'
import { ACIKLAMA_SINIRI, BASLIK_SINIRI } from './tipler'

/**
 * URN-390: sayfa envanteri (SS-8). Fikstür adresleri GERÇEK rota tablosundandır (tohum): beklenen değer koddan hesaplanmaz, tablodaki yazıdır.
 */

const MARKA = sozluk('tr')['ds.genel-kapak-ust']

function dugum(kod: string, ust: string | null, ad: [string | null, string | null], slug: [string | null, string | null], cocuklar: readonly AgacDugumu[] = [], baslik = false): AgacDugumu {
  return { kod, ust_id: ust, baslik, ad_tr: ad[0], ad_en: ad[1], slug_tr: slug[0], slug_en: slug[1], cocuklar }
}

const KONUT = dugum('konut', null, ['Konut Havalandırma Ürünleri', 'Residential Ventilation Products'], ['konut-havalandirma-urunleri', 'residential-ventilation-products'], [
  dugum('bathroom-toilet-fans', 'konut', ['Banyo Fanları', 'Bathroom Fans'], ['banyo-fanlari', 'bathroom-fans']),
])

const LINEO: SeriSatiri = { kod: 'vortice-lineo', ad_tr: 'Vortice Lineo Kanal Fanları', ad_en: 'Vortice Lineo Inline Duct Fans', slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-inline-duct-fans' }
const KASA: SeriSatiri = { kod: 'avens-qe-b-kasa', ad_tr: 'Avens Kasa', ad_en: 'Avens Housing', slug_tr: 'avens-qe-b-kasa', slug_en: 'avens-qe-b-kasa' }
const YAZI: YaziSatiri = { kod: 'kanal-tipi-fan-nedir', slug_tr: 'kanal-tipi-fan-nedir-nerede-kullanilir', baslik_tr: 'Kanal Tipi Fan Nedir?', ozet_tr: 'Kanal tipi fanın ne olduğunu anlatır.' }

describe('seoEnvanteri', () => {
  it('ürün grubu ve türü: ad, adres (rota tablosundan, iki dil), sekme başlığı marka ekiyle, açıklama yok', () => {
    const sayfalar = seoEnvanteri({ agac: [KONUT], seriler: [], yazilar: [] })
    const grup = sayfalar.find((s) => s.id === 'g:konut')
    const tur = sayfalar.find((s) => s.id === 't:bathroom-toilet-fans')
    expect(grup).toMatchObject({
      tur: 'grup',
      ad: { tr: 'Konut Havalandırma Ürünleri', en: 'Residential Ventilation Products' },
      adres: { tr: '/tr/urunler/konut-havalandirma-urunleri', en: '/en/products/residential-ventilation-products' },
      baslik: { tr: `Konut Havalandırma Ürünleri | ${MARKA}`, en: `Residential Ventilation Products | ${MARKA}` },
      aciklama: { tr: null, en: null },
      durum: 'varsayilan',
    })
    expect(tur).toMatchObject({ tur: 'tur', adres: { tr: '/tr/urunler/banyo-fanlari', en: '/en/products/bathroom-fans' } })
  })

  it('seri: adres ve ad; kasa serisi (ayrı sayfası yok) listeye girmez', () => {
    const sayfalar = seoEnvanteri({ agac: [], seriler: [LINEO, KASA], yazilar: [] })
    expect(sayfalar.find((s) => s.id === 's:vortice-lineo')).toMatchObject({
      tur: 'seri',
      adres: { tr: '/tr/urunler/vortice-lineo-kanal-fanlari', en: '/en/products/vortice-lineo-inline-duct-fans' },
    })
    expect(sayfalar.some((s) => s.id === 's:avens-qe-b-kasa')).toBe(false)
  })

  it('bir dilin adı boşsa o dilde sayfa yoktur: adres ve başlık null, başka dilden ad ödünç alınmaz', () => {
    const tekDil = dugum('konut', null, ['Konut Havalandırma Ürünleri', null], ['konut-havalandirma-urunleri', 'residential-ventilation-products'])
    const s = seoEnvanteri({ agac: [tekDil], seriler: [], yazilar: [] }).find((x) => x.id === 'g:konut')
    expect(s?.adres).toEqual({ tr: '/tr/urunler/konut-havalandirma-urunleri', en: null })
    expect(s?.baslik.en).toBeNull()
    expect(s?.ad.en).toBeNull()
  })

  it('rota tablosunda olmayan slug ya da iki dilde de adresi olmayan satır girmez; sayfasız başlık düğümü girmez ama altları gezilir', () => {
    const yok = dugum('yok', null, ['Yok', 'None'], ['tabloda-yok', 'not-in-table'])
    const baslikDugumu = dugum('baslik-kok', null, ['Başlık', 'Heading'], ['x', 'y'], [KONUT.cocuklar[0] as AgacDugumu], true)
    const sayfalar = seoEnvanteri({ agac: [yok, baslikDugumu], seriler: [], yazilar: [] })
    expect(sayfalar.some((s) => s.id === 'g:yok')).toBe(false)
    expect(sayfalar.some((s) => s.id === 'g:baslik-kok')).toBe(false)
    // Başlık düğümünün altındaki tür sayfası kendi başına vardır (ust_id doludur: tür).
    expect(sayfalar.some((s) => s.id === 't:bathroom-toilet-fans')).toBe(true)
  })

  it('rehber yazısı: yalnız TR adres, EN yok; başlık yazı başlığı, açıklama özet; özeti boş yazı açıklama üretmez', () => {
    const bos: YaziSatiri = { ...YAZI, kod: 'sessiz-fan-secimi', slug_tr: 'sessiz-fan-nasil-secilir', baslik_tr: 'Sessiz Fan', ozet_tr: '   ' }
    const sayfalar = seoEnvanteri({ agac: [], seriler: [], yazilar: [YAZI, bos] })
    expect(sayfalar.find((s) => s.id === 'r:kanal-tipi-fan-nedir')).toMatchObject({
      tur: 'rehber',
      adres: { tr: '/tr/bilgi-merkezi/kanal-tipi-fan-nedir-nerede-kullanilir', en: null },
      baslik: { tr: `Kanal Tipi Fan Nedir? | ${MARKA}`, en: null },
      aciklama: { tr: 'Kanal tipi fanın ne olduğunu anlatır.', en: null },
    })
    expect(sayfalar.find((s) => s.id === 'r:sessiz-fan-secimi')?.aciklama).toEqual({ tr: null, en: null })
  })

  it('başlığı boş ya da adresi kuruluamayan yazı girmez', () => {
    const sayfalar = seoEnvanteri({ agac: [], seriler: [], yazilar: [{ ...YAZI, baslik_tr: '  ' }, { ...YAZI, kod: 'x', slug_tr: '' }] })
    expect(sayfalar.filter((s) => s.id.startsWith('r:') && s.id !== 'r:kok')).toEqual([])
  })

  it('sabit sayfalar: ana sayfa, kökler, yasal ve Bilgi Merkezi kökü; her adres rota tablosundaki yazıdır; EN adresi olmayan sayfada EN boş', () => {
    const sayfalar = seoEnvanteri({ agac: [], seriler: [], yazilar: [] })
    const kimlikler = sayfalar.map((s) => s.id)
    expect(kimlikler).toEqual(expect.arrayContaining(['sb:anasayfa', 'sb:urunler', 'sb:markalar', 'sb:uygulama-alanlari', 'sb:hakkimizda', 'sb:yasal-kvkk', 'sb:yasal-garanti', 'r:kok']))
    expect(sayfalar.find((s) => s.id === 'sb:anasayfa')?.adres).toEqual({ tr: '/tr', en: '/en' })
    expect(sayfalar.find((s) => s.id === 'sb:site-haritasi')?.adres).toEqual({ tr: '/tr/site-haritasi', en: '/en/sitemap' })
    expect(sayfalar.find((s) => s.id === 'sb:yasal-kvkk')?.adres).toEqual({ tr: '/tr/yasal/kvkk', en: '/en/legal/privacy-notice' })
    expect(sayfalar.find((s) => s.id === 'r:kok')?.adres).toEqual({ tr: rotaAdresi('kok', 'bilgi-merkezi', 'tr'), en: rotaAdresi('kok', 'bilgi-merkezi', 'en') })
    // Açıklaması olan sabit sayfa (markalar: tx.markalarA).
    expect(sayfalar.find((s) => s.id === 'sb:markalar')?.aciklama.tr).toBe(sozluk('tr')['tx.markalarA'])
    expect(sayfalar.find((s) => s.id === 'sb:hakkimizda')?.aciklama).toEqual({ tr: null, en: null })
  })

  it('"Uzun": yalnız üretilen başlık 60 ya da açıklama 160 karakteri aşınca (sınırın kendisi uzun sayılmaz); SS-7 TR ya da EN', () => {
    const tam = 'a'.repeat(BASLIK_SINIRI - ` | ${MARKA}`.length)
    const sinirda = dugum('konut', null, [tam, 'Residential Ventilation Products'], ['konut-havalandirma-urunleri', 'residential-ventilation-products'])
    const asan = dugum('konut', null, ['Konut Havalandırma Ürünleri', `${tam}b`], ['konut-havalandirma-urunleri', 'residential-ventilation-products'])
    expect(seoEnvanteri({ agac: [sinirda], seriler: [], yazilar: [] }).find((s) => s.id === 'g:konut')?.durum).toBe('varsayilan')
    expect(seoEnvanteri({ agac: [asan], seriler: [], yazilar: [] }).find((s) => s.id === 'g:konut')?.durum).toBe('uzun')
    const uzunOzet: YaziSatiri = { ...YAZI, ozet_tr: 'b'.repeat(ACIKLAMA_SINIRI) }
    const asanOzet: YaziSatiri = { ...YAZI, ozet_tr: 'b'.repeat(ACIKLAMA_SINIRI + 1) }
    expect(seoEnvanteri({ agac: [], seriler: [], yazilar: [uzunOzet] }).find((s) => s.id === 'r:kanal-tipi-fan-nedir')?.durum).toBe('varsayilan')
    expect(seoEnvanteri({ agac: [], seriler: [], yazilar: [asanOzet] }).find((s) => s.id === 'r:kanal-tipi-fan-nedir')?.durum).toBe('uzun')
  })

  it('kimlikler benzersizdir (aynı kod iki kez gelirse ilki kalır) ve hiçbir sayfa Özel değildir', () => {
    const sayfalar = seoEnvanteri({ agac: [KONUT, KONUT], seriler: [LINEO, LINEO], yazilar: [YAZI, YAZI] })
    const kimlikler = sayfalar.map((s) => s.id)
    expect(new Set(kimlikler).size).toBe(kimlikler.length)
    expect(sayfalar.every((s) => s.durum === 'varsayilan' || s.durum === 'uzun')).toBe(true)
  })

  it('bağımsız ölçüm: sabit sayfa adresleri kayıt başına rota tablosuyla örtüşür (tabloda olmayan adres üretilmez)', () => {
    const adresler = new Set(ROTA_TABLOSU.flatMap((k) => [kayitAdresi(k, 'tr'), kayitAdresi(k, 'en')]).filter((a): a is string => a !== null))
    const sabitler = seoEnvanteri({ agac: [], seriler: [], yazilar: [] }).filter((s) => s.id !== 'sb:anasayfa')
    for (const s of sabitler) for (const a of [s.adres.tr, s.adres.en]) if (a !== null) expect(adresler.has(a), `${s.id}: ${a}`).toBe(true)
  })
})
