import { describe, expect, it } from 'vitest'
import { GECICI_YENILEME_BASLIGI, YENIDEN_DENEME_PARAMETRESI, yenidenDenemeAdresi } from './gecici-yenileme'

describe('yenidenDenemeAdresi (ALT-292)', () => {
  it('işaret yoksa yeniden deneme yok', () => {
    expect(yenidenDenemeAdresi(null)).toBeNull()
    expect(yenidenDenemeAdresi(undefined)).toBeNull()
    expect(yenidenDenemeAdresi('')).toBeNull()
  })

  it('yola yd=1 ekler, mevcut sorguyu korur', () => {
    expect(yenidenDenemeAdresi('/tr/hesap')).toBe('/tr/hesap?yd=1')
    expect(yenidenDenemeAdresi('/tr/hesap?sekme=siparisler')).toBe('/tr/hesap?sekme=siparisler&yd=1')
  })

  it('ikinci tur: yd zaten varsa null (döngü yok)', () => {
    expect(yenidenDenemeAdresi('/tr/hesap?yd=1')).toBeNull()
    expect(yenidenDenemeAdresi('/tr/hesap?sekme=a&yd=1')).toBeNull()
    expect(YENIDEN_DENEME_PARAMETRESI).toBe('yd')
  })

  it('site dışı ya da bozuk değer yönlendirme üretmez (açık yönlendirme yok)', () => {
    for (const kotu of ['https://kotu.example/x', '//kotu.example/x', '/\\kotu.example', 'tr/hesap', 'javascript:alert(1)', '/%0d%0a//kotu']) {
      const sonuc = yenidenDenemeAdresi(kotu)
      if (sonuc !== null) expect(sonuc.startsWith('/') && !sonuc.startsWith('//')).toBe(true)
    }
    expect(yenidenDenemeAdresi('https://kotu.example/x')).toBeNull()
    expect(yenidenDenemeAdresi('//kotu.example/x')).toBeNull()
    expect(yenidenDenemeAdresi('/\\kotu.example')).toBeNull()
    expect(yenidenDenemeAdresi('tr/hesap')).toBeNull()
    // Nokta parçası sadeleşince `//` oluşan girdiler (güvenlik incelemesi).
    expect(yenidenDenemeAdresi('/.//kotu.example/x')).toBeNull()
    expect(yenidenDenemeAdresi('/a/..//kotu.example/x')).toBeNull()
  })

  it('başlık adı sabit', () => {
    expect(GECICI_YENILEME_BASLIGI).toBe('x-oturum-yenileme-gecici')
  })
})
