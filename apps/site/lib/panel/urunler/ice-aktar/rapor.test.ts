// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { SINIRLAR } from '../yazma-tipleri'
import { dosyaRedMetni, hataIndirMetni, hataKaydiYap, hataListesi, ozetMetni, uyariMetni, yazimArsivUyarisi, yazimBittiMetni, yazimHataKaydiYap, yazimRaporlariniTopla, yazimTeknikUyarisi, yazimYayinUyarisi } from './rapor'
import { SATIR_HATA_SIRASI } from './satir-dogrula'
import { enMetin, trMetin } from './test-destek'
import type { DosyaRedSebebi, HataKaydi, SatirHatasi, Uyari } from './tipler'
import type { YazimHataKaydi, YazimHatasi, YazimRaporu } from './yaz-tipleri'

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
      { tur: 'yazilmayan-sutun', ad: 'stok' },
      { tur: 'teslim-gun', satirNo: 4, kod: 'B', deger: '2,5' },
    ]
    for (const m of [trMetin, enMetin]) for (const u of uyarilar) expect(uyariMetni(u, m)).not.toMatch(/\{\w+\}|^ia\./)
    expect(uyariMetni(uyarilar[2] as Uyari, trMetin)).toBe('3. satır (–): motor için "XX" izin verilen değerlerden biri değil, bu değer atlandı')
    expect(uyariMetni(uyarilar[3] as Uyari, enMetin)).toContain('"stok"')
    expect(uyariMetni(uyarilar[4] as Uyari, trMetin)).toBe('4. satır (B): teslim günü "2,5" 0 ile 365 arasında tam sayı değil, teslim günü yazılmadı')
  })
})

describe('yazma sonucu metinleri (URN-409)', () => {
  const rapor = (ek: Partial<YazimRaporu> = {}): YazimRaporu => ({ eklenen: 3, guncellenen: 2, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [], ...ek })

  it('hata yoksa bitti mesajı atlanan sayısını İÇERMEZ (F7); hata varsa kısmi mesaj', () => {
    expect(yazimBittiMetni(rapor(), trMetin)).toBe('3 yeni eklendi, 2 güncellendi.')
    expect(yazimBittiMetni(rapor(), enMetin)).toBe('3 added, 2 updated.')
    const h: YazimHataKaydi[] = [{ satirNo: 4, kod: 'A', hata: 'var' }]
    expect(yazimBittiMetni(rapor({ hatalar: h }), trMetin)).toBe('3 yeni eklendi, 2 güncellendi; 1 satır yazılamadı.')
  })

  it('sunucu red satırı ortak hata biçimine iner: her sebep iki dilde dolu görünür metin', () => {
    const sebepler: YazimHatasi[] = ['var', 'dogrulama', 'eski', 'yok', 'yetkisiz', 'kayit', 'ag', 'yeni-seri', 'yazilmadi', 'arsiv']
    for (const hata of sebepler) {
      const tr = yazimHataKaydiYap({ satirNo: 7, kod: 'K', hata }, trMetin)
      const en = yazimHataKaydiYap({ satirNo: 7, kod: 'K', hata }, enMetin)
      expect(tr.satirNo).toBe(7)
      expect(tr.sebep.startsWith('ia.'), hata).toBe(false)
      expect(en.sebep.startsWith('ia.'), hata).toBe(false)
      expect(tr.sebep).not.toBe(en.sebep)
    }
  })

  it('teknik uyarısı yalnız atlanan varsa; parça raporları toplanır', () => {
    expect(yazimTeknikUyarisi(rapor(), trMetin)).toBeNull()
    expect(yazimTeknikUyarisi(rapor({ atlananTeknik: 4 }), trMetin)).toContain('4 teknik değer')
    const t = yazimRaporlariniTopla([rapor({ yazilanSatirlar: [2, 3], atlananTeknik: 1, yayinaAlinmayan: 2, arsivDurumuKorunan: 1 }), rapor({ eklenen: 1, guncellenen: 1, degismeyen: 2, atlananTeknik: 2, yayinaAlinmayan: 1, hatalar: [{ satirNo: 9, kod: 'Z', hata: 'ag' }], yazilanSatirlar: [9] })])
    expect(t).toMatchObject({ eklenen: 4, guncellenen: 3, degismeyen: 2, atlananTeknik: 3, yayinaAlinmayan: 3, arsivDurumuKorunan: 1, yazilanSatirlar: [2, 3, 9] })
    expect(t.hatalar).toHaveLength(1)
  })

  it('yayına alınmayan yeni satır ve arşivde kalan durum için AYRI görünür uyarı; sayı yoksa uyarı yok', () => {
    expect(yazimYayinUyarisi(rapor(), trMetin)).toBeNull()
    expect(yazimArsivUyarisi(rapor(), trMetin)).toBeNull()
    expect(yazimYayinUyarisi(rapor({ yayinaAlinmayan: 3 }), trMetin)).toBe('3 yeni ürün taslak olarak eklendi; yayına almak için ürün kartından yayınlayın.')
    expect(yazimYayinUyarisi(rapor({ yayinaAlinmayan: 3 }), enMetin)).toBe('3 new products were added as drafts; publish them from the product card.')
    expect(yazimArsivUyarisi(rapor({ arsivDurumuKorunan: 2 }), trMetin)).toContain('2 ürün arşivde')
    expect(yazimArsivUyarisi(rapor({ arsivDurumuKorunan: 2 }), enMetin)).toContain('2 archived products')
  })

  it('ağ hatası metni "satır yazılmadı" DEMEZ (sonuç doğrulanamadı); "yazılmadı" ayrı sebep olarak kalır', () => {
    const ag = yazimHataKaydiYap({ satirNo: 2, kod: 'K', hata: 'ag' }, trMetin).sebep
    expect(ag).toContain('satır yazılmış olabilir')
    expect(ag).not.toContain('satır yazılmadı')
    expect(yazimHataKaydiYap({ satirNo: 2, kod: 'K', hata: 'ag' }, enMetin).sebep).toContain('may have been written')
    expect(yazimHataKaydiYap({ satirNo: 2, kod: 'K', hata: 'yazilmadi' }, trMetin).sebep).toContain('yazılmadı')
    expect(yazimHataKaydiYap({ satirNo: 2, kod: 'K', hata: 'arsiv' }, trMetin).sebep).toBe('Ürün arşivde; durumu değiştirilmedi.')
  })

  it('"uzun" satır hatasının metni iki dilde vardır ve sınır sayıları SINIRLAR ile aynıdır (sınır değişirse metin de değişmeli)', () => {
    expect(SATIR_HATA_SIRASI).toContain<SatirHatasi>('uzun')
    for (const m of [trMetin, enMetin]) {
      const sebep = hataKaydiYap({ satirNo: 2, kod: 'K', hata: 'uzun' }, m).sebep
      expect(sebep.startsWith('pu.')).toBe(false)
      for (const n of [SINIRLAR.sku, SINIRLAR.ad, SINIRLAR.teknikMetin]) expect(sebep).toContain(String(n))
    }
  })
})
