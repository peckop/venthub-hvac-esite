// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { karsilastirEtiketleri } from './karsilastir-etiket'

/** KS-21 (22 Aralık kabul ölçümü): karşılaştır tablosu evet/hayır değerini prototipteki gibi Var / Yok (EN Yes / No) yazar, "Hayır" yazmaz. */
describe('karsilastirEtiketleri', () => {
  it('TR: Var / Yok; model sayfasının Evet / Hayır etiketleri kullanılmaz', () => {
    const e = karsilastirEtiketleri(sozluk('tr'))
    expect(e.evet).toBe('Var')
    expect(e.hayir).toBe('Yok')
    expect(e.hayir).not.toBe(sozluk('tr')['t.hayir'])
  })

  it('EN: Yes / No', () => {
    const e = karsilastirEtiketleri(sozluk('en'))
    expect(e.evet).toBe('Yes')
    expect(e.hayir).toBe('No')
  })

  it('TR-67: 3 m ses basıncı satırı model sayfasıyla aynı anahtarla adlanır', () => {
    expect(karsilastirEtiketleri(sozluk('tr')).sesAdi).toBe(sozluk('tr')['ds.ses-basinci-lp'])
    expect(karsilastirEtiketleri(sozluk('en')).sesAdi).toBe('Sound pressure Lp')
  })

  it('KS-14: faz ve çap biçimi prototipteki gibi (Trifaze/Monofaze, Ø)', () => {
    const tr = karsilastirEtiketleri(sozluk('tr'))
    expect(tr.fazAdlari).toEqual({ mono: 'Monofaze', tri: 'Trifaze' })
    expect(tr.capOnEki).toBe('\u00D8')
    expect(karsilastirEtiketleri(sozluk('en')).fazAdlari).toEqual({ mono: 'Single-phase', tri: 'Three-phase' })
  })

  it('hız etiketi {n} yer tutucusunu doldurur', () => {
    expect(karsilastirEtiketleri(sozluk('tr')).hiz(3)).toContain('3')
  })
})
