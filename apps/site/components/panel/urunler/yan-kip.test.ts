import { describe, expect, it, vi } from 'vitest'

import { adresAdiniOku, kayitBildir, yanKipiMi } from './yan-kip'

/** URN-404 (UK-19): `?ad=` ve `?yan=1` kipi. */
describe('yanKipiMi', () => {
  it('yalnız yan=1 yan kipidir', () => {
    expect(yanKipiMi('1')).toBe(true)
    expect(yanKipiMi(['1', '0'])).toBe(true)
    for (const d of ['0', 'true', '', undefined, ['0', '1']]) expect(yanKipiMi(d), String(d)).toBe(false)
  })
})

describe('adresAdiniOku', () => {
  it('ad tek satıra indirilir, kırpılır, 200 karakterle sınırlanır; boş ya da yok null', () => {
    expect(adresAdiniOku('  lineo   fan \n 2 ')).toBe('lineo fan 2')
    expect(adresAdiniOku(['Fan', 'başka'])).toBe('Fan')
    expect(adresAdiniOku('x'.repeat(300))).toBe('x'.repeat(200))
    for (const d of ['', '   ', undefined, []]) expect(adresAdiniOku(d), String(d)).toBeNull()
  })
})

describe('kayitBildir', () => {
  it('açan pencereye aynı kaynak için "ürün kaydedildi" iletisi gider', () => {
    const hedef = { postMessage: vi.fn() }
    expect(kayitBildir('FAN-9', hedef, 'https://panel.test')).toBe(true)
    expect(hedef.postMessage).toHaveBeenCalledWith({ tur: 'vh-kayit-oldu', alan: 'urun', kod: 'FAN-9' }, 'https://panel.test')
  })

  it('açan yoksa (tam sayfa) ileti gitmez; kaynak bilinmiyorsa ("*" ile yayın yok) gitmez', () => {
    const hedef = { postMessage: vi.fn() }
    expect(kayitBildir('FAN-9', null, 'https://panel.test')).toBe(false)
    expect(kayitBildir('FAN-9', hedef, '')).toBe(false)
    expect(hedef.postMessage).not.toHaveBeenCalled()
  })
})
