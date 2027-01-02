import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, kilit, ozet, paketDenetle, raporDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi } from '../katalog-ozellik-sozluk-832.mjs'

const p = veriOku().satirlar
type Satir = Record<string, unknown>
const canliKur = (): Satir[] => [{ id: 'a', anahtar: 'frequency_hz', etiket_tr: 'Frekans' }]
const yazilmis = (): Satir[] => [...canliKur(), ...p.map((s: Satir, i: number) => ({ id: `n${i}`, ...s }))]

describe('katalog-ozellik-sozluk-832 (OPS-832, KTL-233 sözlük satırları)', () => {
  it('paket tutarlı; özet ve onay numarası başlıktaki ile aynı; birim ve etiketler dolu', () => {
    expect(paketDenetle()).toEqual([])
    expect(p.map((s: Satir) => s.anahtar).sort()).toEqual(['frequency_alt_hz', 'motor_life_h', 'mounting_height_text', 'sec_kwh_m2_yil'])
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-ozellik-sozluk-832.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('832')
    const by = Object.fromEntries(p.map((s: Satir) => [s.anahtar, s]))
    expect(by.motor_life_h).toMatchObject({ birim: 'saat', etiket_en: 'Motor life' })
    expect(by.mounting_height_text).toMatchObject({ birim: 'm', bicim: 'metin' })
    expect(by.frequency_alt_hz).toMatchObject({ birim: 'Hz', grup: 'elektrik' })
  })

  it('paket denetimi: eksik birim, bilinmeyen grup ve tekrar yakalanır', () => {
    const veri = veriOku()
    const bozuk = (d: Satir) => ({ ...veri, satirlar: [{ ...veri.satirlar[0], ...d }, ...veri.satirlar.slice(1)] })
    expect(paketDenetle(bozuk({ birim: '' })).join()).toMatch(/birim dolu olmalı/)
    expect(paketDenetle(bozuk({ grup: 'yok' })).join()).toMatch(/grup yok canlı gruplarda yok/)
    expect(paketDenetle(bozuk({ etiket_en: '' })).join()).toMatch(/etiket TR ve EN/)
    expect(paketDenetle({ ...veri, satirlar: [...veri.satirlar, veri.satirlar[0]] }).join()).toMatch(/tekrar/)
  })

  it('kilit: canlıda yoksa ya da aynıysa temiz; farklı değerle varsa durur', () => {
    expect(kilit(canliKur())).toEqual([])
    expect(kilit(yazilmis())).toEqual([])
    const farkli = yazilmis().map((s) => (s.anahtar === 'motor_life_h' ? { ...s, birim: 'h' } : s))
    expect(kilit(farkli).join()).toMatch(/motor_life_h: canlıda birim "h"/)
    expect(yazilacaklar(canliKur())).toHaveLength(4)
    expect(yazilacaklar(yazilmis())).toHaveLength(0)
  })

  it('kuru koşu raporu: yalnız beklenen sayıda EKLEME kabul edilir', () => {
    expect(raporDenetle({ ok: true, ozet: { toplam: 4, ekle: 4, sil: 0, guncelle: 0, hata: 0 } }, 4)).toEqual([])
    expect(raporDenetle({ ok: true, ozet: { toplam: 4, ekle: 3, sil: 0, guncelle: 1, hata: 0 } }, 4).join()).toMatch(/ekle 3/)
    expect(raporDenetle({ ok: true, ozet: { toplam: 4, ekle: 4, sil: 1, guncelle: 0, hata: 0 } }, 4).join()).toMatch(/siliniyor/)
    expect(raporDenetle({ ok: false, ozet: { toplam: 4, ekle: 0, hata: 4 } }, 4).join()).toMatch(/rapor başarısız|ekle 0/)
  })

  it('son denetim: satırlar birebir yazıldı, mevcut satır değişmedi', () => {
    expect(sonDenetim(canliKur(), yazilmis())).toEqual([])
    expect(sonDenetim(canliKur(), canliKur()).join()).toMatch(/yazılmamış/)
    expect(sonDenetim(canliKur(), yazilmis().map((s) => (s.id === 'a' ? { ...s, etiket_tr: 'X' } : s))).join()).toMatch(/beklenmeyen değişiklik \(etiket_tr\)/)
  })

  it('yazım onayı ve argümanlar', () => {
    expect(() => yazimOnayi({ yaz: false })).not.toThrow()
    expect(() => yazimOnayi({ yaz: true })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'yanlis' })).toThrow(/eşleşmiyor/)
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
    expect(() => argumanlar(['--kiraci=x'])).toThrow(/bilinmeyen argüman/)
  })
})
