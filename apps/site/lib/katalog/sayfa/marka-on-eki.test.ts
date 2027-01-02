import { describe, expect, it } from 'vitest'
import { markaOnEkli, modelListeAdlari, sekmeBasligiMarkali } from './marka-on-eki'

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

describe('sekmeBasligiMarkali (URN-252)', () => {
  it('ad markayla başlamıyorsa marka başa eklenir (TR ve EN aynı kural); başlıyorsa tekrar edilmez; marka yoksa ad aynen', () => {
    expect(sekmeBasligiMarkali('Vort Quadro Evo QE 60 LL', 'Vortice')).toBe('Vortice Vort Quadro Evo QE 60 LL')
    expect(sekmeBasligiMarkali('DD 7/7 147W 1F 4P 3V - 6M0678', 'Nicotra Gebhardt')).toBe('Nicotra Gebhardt DD 7/7 147W 1F 4P 3V - 6M0678')
    expect(sekmeBasligiMarkali('Vortice Lineo 100 Quiet', 'Vortice')).toBe('Vortice Lineo 100 Quiet')
    expect(sekmeBasligiMarkali('Quadro Evo', undefined)).toBe('Quadro Evo')
    expect(sekmeBasligiMarkali('Quadro Evo', '  ')).toBe('Quadro Evo')
  })
})
