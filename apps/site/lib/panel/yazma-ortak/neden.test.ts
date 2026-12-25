import { describe, expect, it } from 'vitest'

import { NEDEN_EN_AZ, NEDEN_EN_FAZLA, nedenDogrula, nedenTemizle } from './neden'

/** Test içinde kontrol karakteri aramak için (regex'te kontrol karakteri ESLint no-control-regex'e takılır). */
function kontrolVar(metin: string): boolean {
  return Array.from(metin).some((h) => {
    const k = h.codePointAt(0) ?? 0
    return k <= 0x1f || k === 0x7f
  })
}

describe('nedenDogrula', () => {
  it('sınır sabitleri', () => {
    expect(NEDEN_EN_AZ).toBe(3)
    expect(NEDEN_EN_FAZLA).toBe(500)
  })

  it('zorunlu: boş, yalnız boşluk ve yalnız kontrol karakteri "zorunlu"', () => {
    expect(nedenDogrula('', { zorunlu: true })).toEqual({ ok: false, hata: 'zorunlu' })
    expect(nedenDogrula('   ', { zorunlu: true })).toEqual({ ok: false, hata: 'zorunlu' })
    expect(nedenDogrula('\n\t\u0000\u007f', { zorunlu: true })).toEqual({ ok: false, hata: 'zorunlu' })
  })

  it('zorunlu değil: boş girdi null verir', () => {
    expect(nedenDogrula('', { zorunlu: false })).toEqual({ ok: true, neden: null })
    expect(nedenDogrula('  \n ', { zorunlu: false })).toEqual({ ok: true, neden: null })
  })

  it('zorunlu: 3 karakterden kısa "gecersiz", tam 3 geçer; zorunlu değilken kısa neden geçer', () => {
    expect(nedenDogrula('ab', { zorunlu: true })).toEqual({ ok: false, hata: 'gecersiz' })
    expect(nedenDogrula(' ab ', { zorunlu: true })).toEqual({ ok: false, hata: 'gecersiz' })
    expect(nedenDogrula('abc', { zorunlu: true })).toEqual({ ok: true, neden: 'abc' })
    expect(nedenDogrula('ab', { zorunlu: false })).toEqual({ ok: true, neden: 'ab' })
  })

  it('üst sınır: 500 geçer, 501 "gecersiz"; uçtaki boşluk sayılmaz', () => {
    expect(nedenDogrula('a'.repeat(500), { zorunlu: true })).toEqual({ ok: true, neden: 'a'.repeat(500) })
    expect(nedenDogrula('a'.repeat(501), { zorunlu: true })).toEqual({ ok: false, hata: 'gecersiz' })
    expect(nedenDogrula('a'.repeat(501), { zorunlu: false })).toEqual({ ok: false, hata: 'gecersiz' })
    expect(nedenDogrula(`  ${'a'.repeat(500)}  `, { zorunlu: false })).toEqual({ ok: true, neden: 'a'.repeat(500) })
  })

  it('uzunluk kod noktasıyla sayılır (çift kodlu simge tek karakter)', () => {
    expect(nedenDogrula('\u{1F600}'.repeat(500), { zorunlu: true }).ok).toBe(true)
    expect(nedenDogrula('\u{1F600}'.repeat(501), { zorunlu: true }).ok).toBe(false)
  })

  it('string olmayan girdi "gecersiz"', () => {
    for (const girdi of [undefined, null, 5, {}, ['abc'], true]) {
      expect(nedenDogrula(girdi, { zorunlu: true })).toEqual({ ok: false, hata: 'gecersiz' })
      expect(nedenDogrula(girdi, { zorunlu: false })).toEqual({ ok: false, hata: 'gecersiz' })
    }
  })

  it('denetim satırı tek satır: kontrol karakterleri ve satır sonları boşluğa çevrilir', () => {
    expect(nedenDogrula('musteri\r\nistedi\ttekrar\u0000gitti\u007f.', { zorunlu: true })).toEqual({ ok: true, neden: 'musteri istedi tekrar gitti .' })
    expect(nedenDogrula('a\u2028b\u2029c\u0085d', { zorunlu: true })).toEqual({ ok: true, neden: 'a b c d' })
    const sonuc = nedenDogrula('x\ny\rz\u001f!', { zorunlu: true })
    expect(sonuc.ok).toBe(true)
    expect(sonuc.ok && kontrolVar(sonuc.neden ?? '')).toBe(false)
  })

  it('nedenTemizle: boşluk öbekleri tek boşluk, uçlar kırpılır; Türkçe harfler korunur', () => {
    expect(nedenTemizle('  a   b \n\n c  ')).toBe('a b c')
    expect(nedenTemizle('Müşteri vazgeçti, İade çğış')).toBe('Müşteri vazgeçti, İade çğış')
  })
})
