// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { dosyaRedMetni, hataIndirMetni, hataListesi, ozetMetni, uyariMetni } from './rapor'
import { enMetin, trMetin } from './test-destek'
import type { DosyaRedSebebi, HataKaydi, Uyari } from './tipler'

const kayit = (satirNo: number, kod = `K${satirNo}`): HataKaydi => ({ satirNo, kod, sebep: 'fiyat okunamadı' })

describe('özet ve liste (IA-8, IA-9)', () => {
  it('özet cümlesi sözlükten', () => {
    const ozet = { toplam: 9, yeni: 5, guncel: 2, sinirliGuncel: 0, yeniSeri: 1, hatali: 2, uyari: 0 }
    expect(ozetMetni(ozet, trMetin)).toBe('5 yeni · 2 güncellenecek · 1 yeni seri · 2 hatalı satır')
    expect(ozetMetni(ozet, enMetin)).toBe('5 new · 2 to update · 1 new series · 2 rows with errors')
  })

  it('en çok 8 satır, fazlası "… ve n hatalı satır daha"; satır sırasına göre', () => {
    const l = hataListesi([kayit(30), kayit(2), kayit(5), kayit(6), kayit(7), kayit(8), kayit(9), kayit(10), kayit(11), kayit(12)], trMetin)
    expect(l.satirlar).toHaveLength(8)
    expect(l.satirlar[0]).toBe('2. satır (K2): fiyat okunamadı')
    expect(l.daha).toBe('… ve 2 hatalı satır daha')
    expect(hataListesi([kayit(2)], trMetin).daha).toBeNull()
    expect(hataListesi([{ satirNo: 2, kod: '', sebep: 'x' }], enMetin).satirlar[0]).toBe('Row 2 (–): x')
  })

  it('indir düğmesi benzersiz satır sayar', () => {
    expect(hataIndirMetni([kayit(2), kayit(3), kayit(3)], trMetin)).toBe('Hatalı 2 satırı indir (düzeltip yeniden yükleyin)')
  })
})

describe('ret ve uyarı metinleri', () => {
  it('her dosya red sebebinin metni vardır ve çözülmemiş yer tutucu kalmaz', () => {
    const sebepler: DosyaRedSebebi[] = ['uzanti', 'bos', 'boyut', 'cokSatir', 'kapanmamisTirnak', 'tekrarBaslik', 'kodSutunuYok', 'okunamadi']
    for (const m of [trMetin, enMetin]) for (const s of sebepler) expect(dosyaRedMetni(s, m, 'x')).not.toMatch(/\{\w+\}|^ia\./)
    expect(dosyaRedMetni('boyut', trMetin)).toContain('5 MB')
    expect(dosyaRedMetni('cokSatir', enMetin)).toContain('5000')
    expect(dosyaRedMetni('tekrarBaslik', trMetin, 'fiyat')).toBe('Aynı sütun başlığı iki kez geçiyor: fiyat')
  })

  it('her uyarı türünün iki dilde metni var', () => {
    const uyarilar: Uyari[] = [
      { tur: 'taninmayan-sutun', ad: 'Renk' },
      { tur: 'teknik-sayi', satirNo: 3, kod: 'A', alan: 'debi' },
      { tur: 'teknik-secim', satirNo: 3, kod: '', alan: 'motor', deger: 'XX' },
      { tur: 'yazilmayan-sutun', ad: 'teslim_gun' },
    ]
    for (const m of [trMetin, enMetin]) for (const u of uyarilar) expect(uyariMetni(u, m)).not.toMatch(/\{\w+\}|^ia\./)
    expect(uyariMetni(uyarilar[2] as Uyari, trMetin)).toBe('3. satır (–): motor için "XX" izin verilen değerlerden biri değil, bu değer atlandı')
    expect(uyariMetni(uyarilar[3] as Uyari, enMetin)).toContain('"teslim_gun"')
  })
})
