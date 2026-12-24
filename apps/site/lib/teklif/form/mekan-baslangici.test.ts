import { describe, expect, it } from 'vitest'
import { BOS_FORM } from './form-durumu'
import { mekanBaslangici } from './mekan-baslangici'
import { SEKTORLER } from './veri'

const KIMLIKLER = SEKTORLER.map((s) => s.id)

describe('mekanBaslangici (URN-351, TeklifFormu.dc.html 78)', () => {
  it('iz sektörle örtüşüyorsa o çip seçili gelir', () => {
    expect(mekanBaslangici(BOS_FORM, { id: 'konut', ad: 'Konut' }, KIMLIKLER).sektor).toEqual(['konut'])
    expect(mekanBaslangici(BOS_FORM, { id: 'ofis', ad: 'Ofis' }, KIMLIKLER).sektor).toEqual(['ofis'])
  })

  it('iz yok ya da bozuk (null): hiçbiri seçili değil, form aynı nesne', () => {
    expect(mekanBaslangici(BOS_FORM, null, KIMLIKLER)).toBe(BOS_FORM)
  })

  it('iz sektör listesinde olmayan mekân: hiçbiri seçili değil', () => {
    expect(mekanBaslangici(BOS_FORM, { id: 'banyo-tuvalet', ad: 'Banyo ve tuvalet' }, KIMLIKLER)).toBe(BOS_FORM)
  })

  it('form zaten sektör taşıyorsa (taslak ya da kullanıcı seçimi) onun seçimi kalır', () => {
    const taslak = { ...BOS_FORM, sektor: ['otel'] }
    expect(mekanBaslangici(taslak, { id: 'konut', ad: 'Konut' }, KIMLIKLER)).toBe(taslak)
  })

  it('başka alanlara dokunmaz', () => {
    const f = { ...BOS_FORM, ad: 'Ayşe', sehir: 'Ankara' }
    const s = mekanBaslangici(f, { id: 'konut', ad: 'Konut' }, KIMLIKLER)
    expect(s).toEqual({ ...f, sektor: ['konut'] })
  })
})
