import { describe, expect, it } from 'vitest'
import type { KatalogModel } from '@/lib/services/katalog/tipler'
import type { OzellikSozlugu } from '@/lib/services/katalog/ozellik'
import { gerilimAraligi } from './gerilim-araligi'
import { teknikTablosu, type ModelEtiketleri } from './model-sayfasi'

/** KS-14 (prototip Karsilastir.dc.html:85): min/max gerilim yedeği; Besleme satırı üç yüzeyde (model sayfası, seri tablosu, Karşılaştır) `teknikDegerleri`'nden beslenir. */
describe('gerilimAraligi', () => {
  it('ikisi de varsa "min–max V" (U+2013), sayı biçimi dile göre', () => {
    expect(gerilimAraligi({ min_voltage_v: 100, max_voltage_v: 240 }, 'tr')).toBe('100\u2013240 V')
    expect(gerilimAraligi({ min_voltage_v: '12,5', max_voltage_v: '24' }, 'tr')).toBe('12,5\u201324 V')
    expect(gerilimAraligi({ min_voltage_v: 12.5, max_voltage_v: 24 }, 'en')).toBe('12.5\u201324 V')
  })

  it('yalnız biri varsa o tek sayı; ikisi de yoksa null', () => {
    expect(gerilimAraligi({ max_voltage_v: 240 }, 'tr')).toBe('240 V')
    expect(gerilimAraligi({ min_voltage_v: 24 }, 'tr')).toBe('24 V')
    expect(gerilimAraligi({}, 'tr')).toBeNull()
    expect(gerilimAraligi(null, 'tr')).toBeNull()
  })

  it('sıfır, boş ve sayı olmayan değer "yok" sayılır (prototip a && b)', () => {
    expect(gerilimAraligi({ min_voltage_v: 0, max_voltage_v: 240 }, 'tr')).toBe('240 V')
    expect(gerilimAraligi({ min_voltage_v: '', max_voltage_v: 'abc' }, 'tr')).toBeNull()
  })
})

const ETIKET: ModelEtiketleri = { evet: 'Evet', hayir: 'Hayır', hiz: (n) => `${n}. hız` }
const SOZLUK: OzellikSozlugu = {
  gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
  ozellikler: [
    { id: 'o-1', anahtar: 'voltage_v', etiket_tr: 'Gerilim', etiket_en: 'Voltage', grup: 'elektrik', birim: 'V', bicim: null, sira: 1 },
    { id: 'o-2', anahtar: 'frequency_hz', etiket_tr: 'Frekans', etiket_en: 'Frequency', grup: 'elektrik', birim: 'Hz', bicim: null, sira: 2 },
  ],
  degerler: [],
}
const model = (teknik: Record<string, unknown>): KatalogModel =>
  ({ id: 'm', aile_id: 'a', sku: 'S', model_kodu: null, ad_tr: 'A', ad_en: 'A', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: 'a', slug_en: 'a', teknik, teklif_modu: false, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null }) as KatalogModel

const besleme = (teknik: Record<string, unknown>, dil: 'tr' | 'en' = 'tr') =>
  teknikTablosu(model(teknik), SOZLUK, dil, ETIKET, null, ['duct-fans'])
    .flatMap((g) => g.satirlar)
    .find((s) => s.ad === (dil === 'tr' ? 'Besleme' : 'Supply'))?.v

describe('Besleme satırı gerilim aralığı yedeği (OPS 23 Aralık)', () => {
  it('voltage_v varsa o; yoksa min/max aralığı; ikisi de yoksa satır yok', () => {
    expect(besleme({ voltage_v: 230 })).toBe('230 V')
    expect(besleme({ min_voltage_v: 220, max_voltage_v: 240 })).toBe('220\u2013240 V')
    expect(besleme({ max_voltage_v: 24 })).toBe('24 V')
    expect(besleme({})).toBeUndefined()
  })

  it('frekans varsa aralıkla birlikte: "220–240 V · 50 Hz"; EN satır adı Supply', () => {
    expect(besleme({ min_voltage_v: 220, max_voltage_v: 240, frequency_hz: 50 })).toBe('220\u2013240 V · 50 Hz')
    expect(besleme({ min_voltage_v: 220, max_voltage_v: 240 }, 'en')).toBe('220\u2013240 V')
  })

  it('karışık durum: bir modelde voltage_v, ötekinde yalnız min/max: ikisi de Besleme hücresini doldurur, aralık kaybolmaz', () => {
    const a = besleme({ voltage_v: 230 })
    const b = besleme({ min_voltage_v: 220, max_voltage_v: 240 })
    expect([a, b]).toEqual(['230 V', '220\u2013240 V'])
  })
})
