import { describe, expect, it } from 'vitest'
import { altYigin } from './alt-yigin'

const TABAN = { mobil: true, gizli: false, satinAlVar: false, satinAlYukseklik: 0, kiyasAdet: 0 }

describe('altYigin', () => {
  it('masaüstünde yığın yoktur', () => {
    expect(altYigin({ ...TABAN, mobil: false, kiyasAdet: 3 })).toBe(0)
  })
  it('telefonda yalnız alt sekme çubuğu: 86; başlık gizlenince çubuk iner: 0', () => {
    expect(altYigin(TABAN)).toBe(86)
    expect(altYigin({ ...TABAN, gizli: true })).toBe(0)
  })
  it('kıyas tepsisi yığına eklenir (56 + 12), tepsi çubuğun üstünde durur', () => {
    expect(altYigin({ ...TABAN, kiyasAdet: 1 })).toBe(86 + 68)
  })
  it('URN-189: telefonda 2+ modelde tepsi iki satıra sarılır (112): yığın bunu taşır, Filtrele düğmesi tepsinin üstüne binmez', () => {
    expect(altYigin({ ...TABAN, kiyasAdet: 2 })).toBe(86 + 112 + 12)
    expect(altYigin({ ...TABAN, kiyasAdet: 3 })).toBe(86 + 112 + 12)
    expect(altYigin({ ...TABAN, gizli: true, kiyasAdet: 3 })).toBe(0 + 112 + 12)
    expect(altYigin({ ...TABAN, kiyasAdet: 1 })).toBe(86 + 56 + 12)
  })
  it('satın alma çubuğu varsa taban onun ölçülen yüksekliğidir, alt sekme sayılmaz', () => {
    expect(altYigin({ ...TABAN, satinAlVar: true, satinAlYukseklik: 104 })).toBe(104)
    expect(altYigin({ ...TABAN, satinAlVar: true, satinAlYukseklik: 104, kiyasAdet: 2 })).toBe(104 + 112 + 12)
    expect(altYigin({ ...TABAN, satinAlVar: true, satinAlYukseklik: 104, kiyasAdet: 1 })).toBe(104 + 68)
  })
})
