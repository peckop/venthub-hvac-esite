import { describe, expect, it } from 'vitest'

import {
  gorselSatirlari, kategoriSatirlari, modelSatirlari, teknikDonustur, uygulamaSatirlari,
} from '../katalog-m2-paket-kurallar.mjs'

const medya = (ad: string) => `https://medya.venthub.com.tr/urun/${ad}.webp`

describe('katalog M2 paket kuralları (KTL-141)', () => {
  it('ölçü nesnesini sayıya, metin mantıksalı boolean\'a çevirir; ticari ve adres alanları tekniğe girmez', () => {
    const { teknik } = teknikDonustur(
      { weight_kg: { amount: '3.8000', unit: 'KILOGRAM' }, has_timer: 'false', motor_poles: '2', list_price_eur: '162', adres_tr: '/tr/x', image: 'a.png' },
      { motor_poles: { bicim: 'say' } },
    )
    expect(teknik).toEqual({ weight_kg: 3.8, has_timer: false, motor_poles: 2 })
  })

  it('kaynak etiketi olmayan ve güvenilmez listedeki eğri kademeye girmez', () => {
    const urun = (sku: string, kaynak?: string) => ({
      sku,
      values: { common: { pq_curve: '[[0,10],[5,1]]', ...(kaynak ? { pq_curve_kaynak: kaynak } : {}) }, channel_locale_specific: { default: {} } },
    })
    const katalog = { urun: { A: { f: 's', a: 'A' }, B: { f: 's', a: 'B' }, C: { f: 's', a: 'C' } } }
    const r = modelSatirlari(
      [urun('A', 'kitapcik_grafik'), urun('B'), urun('C', 'kitapcik_tablo')], katalog, { model: {} }, {}, new Set(['C']),
    )
    expect(r.kademeler.map((k: { model_id: { anahtar: string[] } }) => k.model_id.anahtar[0])).toEqual(['A'])
    expect(r.satirlar[1].teknik).toEqual({})
    expect(r.satirlar[2].teknik).toEqual({})
  })

  it('tek metin gelen seri görseli harflerine ayrılmaz; tekrar eden yol bir kez yazılır', () => {
    const katalog = { urun: { A: { f: 's', g: [medya('1')], gs: medya('2') }, B: { f: 's', g: [medya('3')] } }, aile: { s: { g: medya('3') } } }
    const r = gorselSatirlari(['A', 'B'], katalog)
    expect(r.satirlar.map((x) => [x.foto_turu, x.sira])).toEqual([['model', 0], ['seri', 1], ['model', 0]])
    expect(r.atlanan).toEqual([])
  })

  it('1. kademe gruba verilen kategori bağını kurmaz, raporlar', () => {
    const grup = { grup: [{ id: 'konut', sira: 1, tur: [] }, { id: 'nem', sira: 2, tur: [] }] }
    const adres = { kategori: { konut: { tr: '/tr/a', en: '/en/a', baglanti: ['nem'] }, nem: { tr: '/tr/b', en: '/en/b' } } }
    const r = kategoriSatirlari(grup, adres, { dal: {} })
    expect(r.baglanti).toEqual([])
    expect(r.aileBaglanti).toEqual([])
    expect(r.atlanan).toHaveLength(1)
  })

  it('sığınak mekân EN adresi yalnız çakışan eski değerdeyse düzeltilir', () => {
    const mahalAdresi = (en: string) => uygulamaSatirlari(
      { kumeler: {}, alanlar: [], mahaller: [{ id: 'siginak', tip: 't', ad: { tr: 'Sığınak' }, adres: { en } }] },
      {}, new Set(),
    ).mahal[0].adres_en
    expect(mahalAdresi('/en/application/shelter-ventilation')).toBe('/en/application/shelter-room-ventilation')
    expect(mahalAdresi('/en/application/bunker')).toBe('/en/application/bunker')
  })
})
