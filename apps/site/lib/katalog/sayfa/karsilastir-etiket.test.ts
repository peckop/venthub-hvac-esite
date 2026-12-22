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

  it('hız etiketi {n} yer tutucusunu doldurur', () => {
    expect(karsilastirEtiketleri(sozluk('tr')).hiz(3)).toContain('3')
  })
})
