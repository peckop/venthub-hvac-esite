// KTL-266: Lineo katalog modu sayfa çifti düzeltmesi (vortice-lineo [28,32] → [28,30], vortice-lineo-es [34,36] eklenir): kilit, özet, geri alma, son denetim.
import { describe, expect, it } from 'vitest'
import { HEDEF, ONCEKI, argumanlar, duzeltmeKarari, geriAlmaKarari, paketOzeti, sonDenetim, yazimOnayi, yedekDenetle } from '../ktl266-lineo-sayfa-yaz.mjs'

type Kayit = Record<string, unknown>
const icerik = (sayfa: Kayit, ekstra: Kayit = {}): Kayit => ({ tur: 'x', katalogModu: { toplam: 40, sayfa, katalog: 'lineo' }, ...ekstra })

describe('düzeltme kararı', () => {
  it('canlı [28,32] ve lineo-es yoksa yazar; yalnız sayfa anahtarları değişir, öteki her şey korunur', () => {
    const c = icerik({ 'vortice-lineo': [28, 32], 'vortice-lineo-quiet': [18, 21] }, { baska: [1, 2] })
    const k = duzeltmeKarari(c)
    expect(k.karar).toBe('yaz')
    const y = k.yeni as { katalogModu: { sayfa: Kayit; toplam: number; katalog: string }; baska: number[]; tur: string }
    expect(y.katalogModu.sayfa).toEqual({ 'vortice-lineo': [28, 30], 'vortice-lineo-quiet': [18, 21], 'vortice-lineo-es': [34, 36] })
    expect(y.katalogModu.toplam).toBe(40)
    expect(y.baska).toEqual([1, 2])
  })
  it('hedefteyse zaten; kısmen hedefteyse kalanı yazar', () => {
    expect(duzeltmeKarari(icerik({ 'vortice-lineo': [28, 30], 'vortice-lineo-es': [34, 36] })).karar).toBe('zaten')
    expect(duzeltmeKarari(icerik({ 'vortice-lineo': [28, 30] })).karar).toBe('yaz')
  })
  it('önceki değer kilidi: beklenmeyen değer, var olan başka lineo-es ve eksik yapı DUR', () => {
    expect(duzeltmeKarari(icerik({ 'vortice-lineo': [28, 31] })).karar).toBe('dur')
    expect(duzeltmeKarari(icerik({ 'vortice-lineo': [28, 32], 'vortice-lineo-es': [34, 37] })).karar).toBe('dur')
    expect(duzeltmeKarari(icerik({})).karar).toBe('dur') // vortice-lineo anahtarı yok: beklenen [28,32] değil
    expect(duzeltmeKarari({}).karar).toBe('dur')
    expect(duzeltmeKarari(null).karar).toBe('dur')
  })
  it('hedef toplam sayfayı aşarsa DUR', () => {
    const c = { katalogModu: { toplam: 35, sayfa: { 'vortice-lineo': [28, 32] } } }
    expect(duzeltmeKarari(c).karar).toBe('dur')
  })
})

describe('özet ve onay', () => {
  it('özet sabit ve yalnız beklenen/hedef değerlere bağlı', () => {
    expect(paketOzeti()).toBe(paketOzeti())
    expect(paketOzeti()).toMatch(/^[0-9a-f]{64}$/)
    expect(ONCEKI['vortice-lineo']).toEqual([28, 32])
    expect(HEDEF['vortice-lineo']).toEqual([28, 30])
    expect(HEDEF['vortice-lineo-es']).toEqual([34, 36])
  })
  it('kuru koşu onay istemez; yazım özetsiz ya da yanlış özetle reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--kiraci', 'T']), paketOzeti(), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--yaz']), paketOzeti(), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--yaz', '--beklenen-ozet', 'yanlis']), paketOzeti(), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--yaz', '--beklenen-ozet', paketOzeti()]), paketOzeti(), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
  })
})

describe('geri alma ve son denetim', () => {
  const onceki = icerik({ 'vortice-lineo': [28, 32] })
  const yazilan = duzeltmeKarari(onceki).yeni as Kayit
  it('canlı yazılan değerse geri alınır (anahtar sırasından bağımsız), yedekteyse iş yok, üçüncü değerde DUR', () => {
    expect(geriAlmaKarari(yazilan, yazilan, onceki)).toBe('geri-al')
    expect(geriAlmaKarari(JSON.parse(JSON.stringify(yazilan)), yazilan, onceki)).toBe('geri-al')
    expect(geriAlmaKarari(onceki, yazilan, onceki)).toBe('is-yok')
    expect(geriAlmaKarari(icerik({ 'vortice-lineo': [1, 2] }), yazilan, onceki)).toBe('dur')
  })
  it('yedek yalnız bu paketin tek lineo satırı ve özeti ile geçerli', () => {
    const y = { is: 'ktl266-lineo-sayfa', kiraci: 'T', ozet: paketOzeti(), satirlar: [{ tablo: 'katalog_ust_aile', kod: 'lineo', kolon: 'icerik', onceki, yazilan }] }
    expect(yedekDenetle(y, 'T')).toEqual([])
    expect(yedekDenetle({ ...y, kiraci: 'X' }, 'T').length).toBeGreaterThan(0)
    expect(yedekDenetle({ ...y, ozet: 'a' }, 'T').length).toBeGreaterThan(0)
    expect(yedekDenetle({ ...y, satirlar: [] }, 'T').length).toBeGreaterThan(0)
  })
  it('son denetim: hedef dışı satır/kolon değişimini ve beklenmeyen lineo değerini yakalar', () => {
    const once = [{ id: 1, kod: 'lineo', icerik: onceki, ad: 'a', updated_at: 'x' }, { id: 2, kod: 'punto', icerik: { z: 1 }, ad: 'b', updated_at: 'x' }]
    const iyi = [{ id: 1, kod: 'lineo', icerik: yazilan, ad: 'a', updated_at: 'y' }, { id: 2, kod: 'punto', icerik: { z: 1 }, ad: 'b', updated_at: 'x' }]
    expect(sonDenetim(once, iyi, yazilan)).toEqual([])
    expect(sonDenetim(once, [iyi[0]!, { ...iyi[1]!, icerik: { z: 2 } }], yazilan).join()).toMatch(/punto: beklenmeyen değişiklik \(icerik\)/)
    expect(sonDenetim(once, [{ ...iyi[0]!, ad: 'c' }, iyi[1]!], yazilan).join()).toMatch(/lineo: beklenmeyen değişiklik \(ad\)/)
    expect(sonDenetim(once, [{ ...iyi[0]!, icerik: onceki }, iyi[1]!], yazilan).join()).toMatch(/icerik beklenen değerde değil/)
    expect(sonDenetim(once, [iyi[0]!], yazilan).join()).toMatch(/satır sayısı/)
  })
})
