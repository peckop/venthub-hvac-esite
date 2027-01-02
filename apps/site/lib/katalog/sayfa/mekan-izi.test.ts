import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MEKAN_IZI_ANAHTARI, mekanIziOku, mekanIziYaz } from './mekan-izi'

/** URN-262 AN-35: mekân izi (`sessionStorage['vh-mekan']`, prototip `KT.mekanKoy`). */
beforeEach(() => {
  window.sessionStorage.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('mekanIziYaz / mekanIziOku', () => {
  it('seçimde {id, ad} oturum deposuna yazılır; okuyan sayfa aynı değeri alır', () => {
    mekanIziYaz('banyo-tuvalet', 'Banyo ve tuvalet')
    expect(JSON.parse(window.sessionStorage.getItem(MEKAN_IZI_ANAHTARI) ?? 'null')).toEqual({ id: 'banyo-tuvalet', ad: 'Banyo ve tuvalet' })
    expect(mekanIziOku()).toEqual({ id: 'banyo-tuvalet', ad: 'Banyo ve tuvalet' })
  })

  it('Genel (boş kod) izi siler; yerel depoya (kalıcı) hiçbir şey yazılmaz', () => {
    mekanIziYaz('konut', 'Konut')
    mekanIziYaz('', '')
    expect(window.sessionStorage.getItem(MEKAN_IZI_ANAHTARI)).toBeNull()
    expect(mekanIziOku()).toBeNull()
    expect(window.localStorage.getItem(MEKAN_IZI_ANAHTARI)).toBeNull()
  })

  it('bozuk ya da yabancı kayıt iz sayılmaz', () => {
    for (const ham of ['{bozuk', '"x"', '[]', '{"id":"","ad":"a"}', '{"id":5,"ad":"a"}', '{"id":"a"}']) {
      window.sessionStorage.setItem(MEKAN_IZI_ANAHTARI, ham)
      expect(mekanIziOku()).toBeNull()
    }
  })

  it('depo dolu ya da kapalıysa seçim bozulmaz (özel durum fırlatmaz)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('kota')
    })
    expect(() => mekanIziYaz('konut', 'Konut')).not.toThrow()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('erişim yok')
    })
    expect(mekanIziOku()).toBeNull()
  })

  it('dil verilirse iz o dilde yazılmışsa okunur; başka dilde yazılmışsa null (ad sayfanın dilinde yazılır); dilsiz eski iz her dilde okunur', () => {
    mekanIziYaz('konut', 'Konut', 'tr')
    expect(mekanIziOku('tr')).toEqual({ id: 'konut', ad: 'Konut' })
    expect(mekanIziOku('en')).toBeNull()
    mekanIziYaz('konut', 'Residential')
    expect(mekanIziOku('en')).toEqual({ id: 'konut', ad: 'Residential' })
  })
})
