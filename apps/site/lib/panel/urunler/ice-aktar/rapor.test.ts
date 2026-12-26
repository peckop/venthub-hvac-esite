// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ICE_AKTAR_METIN, metinYaz } from './metin'
import { dosyaRedMetni, hataIndirMetni, hataListesi, ozetMetni, uyariMetni } from './rapor'
import type { DosyaRedSebebi, HataKaydi } from './tipler'

const kayit = (satirNo: number, kod = `K${satirNo}`): HataKaydi => ({ satirNo, kod, sebep: 'fiyat okunamadı' })

describe('metin tablosu', () => {
  it('TR ve EN anahtar kümeleri eşit, hiçbir değer boş değil', () => {
    expect(Object.keys(ICE_AKTAR_METIN.en).sort()).toEqual(Object.keys(ICE_AKTAR_METIN.tr).sort())
    for (const dil of ['tr', 'en'] as const) for (const v of Object.values(ICE_AKTAR_METIN[dil])) expect(v.trim()).not.toBe('')
  })

  it('yer tutucular iki dilde aynı kümedir', () => {
    const yer = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const a of Object.keys(ICE_AKTAR_METIN.tr) as (keyof typeof ICE_AKTAR_METIN.tr)[]) {
      expect(yer(ICE_AKTAR_METIN.en[a])).toEqual(yer(ICE_AKTAR_METIN.tr[a]))
    }
  })

  it('çözülmemiş yer tutucu kalmaz', () => {
    expect(metinYaz('tr', 'hataSatir', { s: 5, k: 'A', n: 'x' })).toBe('5. satır (A): x')
    expect(metinYaz('en', 'hataSatir', { s: 5, k: 'A', n: 'x' })).toBe('Row 5 (A): x')
  })
})

describe('özet ve liste (IA-8, IA-9)', () => {
  it('özet cümlesi', () => {
    const ozet = { toplam: 9, yeni: 5, guncel: 2, sinirliGuncel: 0, yeniSeri: 1, hatali: 2, uyari: 0 }
    expect(ozetMetni(ozet, 'tr')).toBe('5 yeni · 2 güncellenecek · 1 yeni seri · 2 hatalı satır')
    expect(ozetMetni(ozet, 'en')).toBe('5 new · 2 to update · 1 new series · 2 rows with errors')
  })

  it('en çok 8 satır, fazlası "… ve n hatalı satır daha"; satır sırasına göre', () => {
    const l = hataListesi([kayit(30), kayit(2), kayit(5), kayit(6), kayit(7), kayit(8), kayit(9), kayit(10), kayit(11), kayit(12)], 'tr')
    expect(l.satirlar).toHaveLength(8)
    expect(l.satirlar[0]).toBe('2. satır (K2): fiyat okunamadı')
    expect(l.daha).toBe('… ve 2 hatalı satır daha')
    expect(hataListesi([kayit(2)], 'tr').daha).toBeNull()
    expect(hataListesi([{ satirNo: 2, kod: '', sebep: 'x' }], 'en').satirlar[0]).toBe('Row 2 (–): x')
  })

  it('indir düğmesi benzersiz satır sayar', () => {
    expect(hataIndirMetni([kayit(2), kayit(3), kayit(3)], 'tr')).toBe('Hatalı 2 satırı indir (düzeltip yeniden yükleyin)')
  })
})

describe('ret ve uyarı metinleri', () => {
  it('her dosya red sebebinin metni vardır', () => {
    const sebepler: DosyaRedSebebi[] = ['uzanti', 'bos', 'boyut', 'cokSatir', 'kapanmamisTirnak', 'tekrarBaslik', 'kodSutunuYok']
    for (const dil of ['tr', 'en'] as const) for (const s of sebepler) expect(dosyaRedMetni(s, dil, 'x')).not.toMatch(/\{\w+\}/)
    expect(dosyaRedMetni('boyut', 'tr')).toContain('5 MB')
    expect(dosyaRedMetni('cokSatir', 'en')).toContain('5000')
  })

  it('yazılmayan sütun uyarısı', () => {
    expect(uyariMetni({ tur: 'yazilmayan-sutun', ad: 'fiyat' }, 'tr')).toContain('"fiyat" sütunu henüz yazılmıyor')
    expect(uyariMetni({ tur: 'yazilmayan-sutun', ad: 'stok' }, 'en')).toContain('"stok" column is not written yet')
  })
})
