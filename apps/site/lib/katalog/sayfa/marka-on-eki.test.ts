import { describe, expect, it } from 'vitest'
import { markaOnEkli, modelListeAdlari } from './marka-on-eki'

/** TL-23: teklif listesine giden model adı her sayfada ana sayfa kartıyla aynı markalı adı taşır (URN-245 aile kuralı). */
describe('markaOnEkli', () => {
  it('Vortice ailesinde ön ek yazılır, iki istisna ailede yazılmaz, ad markayla başlıyorsa ikinci kez yazılmaz', () => {
    expect(markaOnEkli('CA 150 MD', 'Vortice', 'vortice-ca-md')).toBe('Vortice CA 150 MD')
    expect(markaOnEkli('QBK 150', 'Vortice', 'vortice-vort-qbk-sal-kc-evo')).toBe('QBK 150')
    expect(markaOnEkli('Vortice CA 150 MD', 'Vortice', 'vortice-ca-md')).toBe('Vortice CA 150 MD')
    expect(markaOnEkli('CA 150 MD', undefined, 'vortice-ca-md')).toBe('CA 150 MD')
  })

  it('diğer markalarda yalnız dört ailede ön ek var', () => {
    expect(markaOnEkli('S 100', 'SEAT', 'seat-serisi')).toBe('SEAT S 100')
    expect(markaOnEkli('X 100', 'Nicotra', 'nicotra-x')).toBe('X 100')
  })
})

describe('modelListeAdlari', () => {
  it('iki dilin markalı adı; o dilde adı boş model null', () => {
    expect(modelListeAdlari({ ad_tr: 'Lineo 100 Quiet', ad_en: 'Lineo 100 Quiet EN' }, 'Vortice', 'vortice-lineo')).toEqual({
      tr: 'Vortice Lineo 100 Quiet',
      en: 'Vortice Lineo 100 Quiet EN',
    })
    expect(modelListeAdlari({ ad_tr: 'Lineo 100', ad_en: '  ' }, 'Vortice', 'vortice-lineo')).toEqual({ tr: 'Vortice Lineo 100', en: null })
  })
})
