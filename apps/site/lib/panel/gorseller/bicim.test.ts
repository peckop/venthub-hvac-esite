import { describe, expect, it } from 'vitest'

import { altMetniEksikMi, altMetniVarMi, dosyaAdiOku, gorselAdresi, tarihYaz } from './bicim'

describe('gorselAdresi: sitenin çözücüsü (kırp + guvenliAdres + https)', () => {
  it('medya adresini aynen verir (yol.trim())', () => {
    expect(gorselAdresi('  https://medya.venthub.com.tr/katalog/a.jpg ')).toBe('https://medya.venthub.com.tr/katalog/a.jpg')
  })

  it('boş, boşluk, null ve tanımsız çözülmez (uydurma adres yok)', () => {
    expect(gorselAdresi('')).toBeNull()
    expect(gorselAdresi('   ')).toBeNull()
    expect(gorselAdresi(null)).toBeNull()
    expect(gorselAdresi(undefined)).toBeNull()
  })

  it('şema dışı, protokol-göreli, göreli ve http adresler çözülmez', () => {
    for (const yol of ['javascript:alert(1)', 'data:image/png;base64,AAAA', '//medya.venthub.com.tr/a.jpg', '\\\\medya.venthub.com.tr/a.jpg', '/katalog/a.jpg', 'katalog/a.jpg', 'http://medya.venthub.com.tr/a.jpg', 'mailto:a@b.c']) {
      expect(gorselAdresi(yol), yol).toBeNull()
    }
  })
})

describe('dosyaAdiOku', () => {
  it('son yol parçasını verir; sorgu, parça ve yüzde kodu işlenir', () => {
    expect(dosyaAdiOku('https://medya.venthub.com.tr/katalog/seri/foto-1.jpg')).toBe('foto-1.jpg')
    expect(dosyaAdiOku('https://medya.venthub.com.tr/k/a%20b.jpg?v=2#x')).toBe('a b.jpg')
  })

  it('bozuk yüzde kodu parçayı olduğu gibi bırakır; boş yol boş döner', () => {
    expect(dosyaAdiOku('https://medya.venthub.com.tr/k/%E0%A4%A.jpg')).toBe('%E0%A4%A.jpg')
    expect(dosyaAdiOku('')).toBe('')
  })
})

describe('tarihYaz ve alt metin yardımcıları', () => {
  it('tarih iki dilde gün.ay.yıl yazılır (İstanbul saat dilimi); geçersiz null', () => {
    expect(tarihYaz('2026-12-05T10:00:00Z', 'tr')).toBe('05.12.2026')
    expect(tarihYaz('2026-12-05T10:00:00Z', 'en')).toBe('05/12/2026')
    expect(tarihYaz('dün', 'tr')).toBeNull()
  })

  it('alt metin eksik: TR ya da EN boş (boşluk dolu sayılmaz)', () => {
    expect(altMetniVarMi(null)).toBe(false)
    expect(altMetniVarMi('  ')).toBe(false)
    expect(altMetniVarMi('x')).toBe(true)
    expect(altMetniEksikMi('a', 'b')).toBe(false)
    expect(altMetniEksikMi('a', null)).toBe(true)
    expect(altMetniEksikMi('', 'b')).toBe(true)
    expect(altMetniEksikMi(null, null)).toBe(true)
  })
})
