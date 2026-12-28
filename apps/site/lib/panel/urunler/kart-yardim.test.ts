import { describe, expect, it } from 'vitest'

import { eksikBilgiler, kdvDahilFiyat, seriListesiAdresi } from './kart-yardim'

/** URN-404: kart yardımcıları (UK-1 seri adresi, UK-3 KDV dahil, UK-22 eksik bilgiler). Beklenen değerler şartnameden, koddan türetilmez. */
describe('seriListesiAdresi (UK-1)', () => {
  it('seri listesi, seri adıyla süzgeçli; dil öneki panel adresinden gelir; adres kodlanır', () => {
    expect(seriListesiAdresi('tr', 'Lineo')).toBe('/tr/panel/urunler?seviye=seri&lk-q=Lineo')
    expect(seriListesiAdresi('en', 'Vort Commercial & Co')).toBe('/en/panel/urunler?seviye=seri&lk-q=Vort+Commercial+%26+Co')
  })

  it('boş ad listenin kendisine gider; uzun ad adres sınırında (100) kırpılır', () => {
    expect(seriListesiAdresi('tr', '   ')).toBe('/tr/panel/urunler?seviye=seri')
    expect(new URLSearchParams(seriListesiAdresi('tr', 'a'.repeat(150)).split('?')[1]).get('lk-q')).toBe('a'.repeat(100))
  })
})

describe('eksikBilgiler (UK-22)', () => {
  const tam = { gorselSayisi: 2, teknik: [{ anahtar: 'debi', deger: { tur: 'evet' as const }, ham: true }], fiyat: { min: 10, max: 10, paraBirimi: 'TRY' } }

  it('hiçbiri eksik değilse boş', () => {
    expect(eksikBilgiler(tam)).toEqual([])
  })

  it('görsel yok → Görseller; teknik değer yok → Teknik; fiyat yok → Satış ve fiyat (Düzelt hedef sekmesi)', () => {
    expect(eksikBilgiler({ ...tam, gorselSayisi: 0 })).toEqual([{ id: 'gorsel', sekme: 'gorsel' }])
    expect(eksikBilgiler({ ...tam, teknik: [] })).toEqual([{ id: 'teknik', sekme: 'teknik' }])
    expect(eksikBilgiler({ ...tam, fiyat: null })).toEqual([{ id: 'fiyat', sekme: 'satis' }])
    expect(eksikBilgiler({ ...tam, fiyat: { min: null, max: null, paraBirimi: null } })).toEqual([{ id: 'fiyat', sekme: 'satis' }])
  })

  it('teknik ölçütü (UK-22 ek): türün ilk üç alanından hiçbiri dolu değilse eksik, dördüncü alanı dolu olsa da; biri doluysa eksik değil', () => {
    const dolu = (...a: string[]) => a.map((anahtar) => ({ anahtar, deger: { tur: 'evet' as const }, ham: true }))
    expect(eksikBilgiler({ ...tam, teknik: dolu('dorduncu') }, ['bir', 'iki', 'uc'])).toEqual([{ id: 'teknik', sekme: 'teknik' }])
    expect(eksikBilgiler({ ...tam, teknik: dolu('iki', 'dorduncu') }, ['bir', 'iki', 'uc'])).toEqual([])
    expect(eksikBilgiler({ ...tam, teknik: [] }, ['bir', 'iki', 'uc'])).toEqual([{ id: 'teknik', sekme: 'teknik' }])
  })

  it('tür çözülemediyse (null ya da boş liste) ölçüt "hiç teknik değer yok"a düşer: dolu ürün eksik sayılmaz, boş ürün sayılır', () => {
    for (const ilkUc of [null, []] as const) {
      expect(eksikBilgiler(tam, ilkUc)).toEqual([])
      expect(eksikBilgiler({ ...tam, teknik: [] }, ilkUc)).toEqual([{ id: 'teknik', sekme: 'teknik' }])
    }
  })

  it('üçü birden eksikse şartname sırası: görsel, teknik, fiyat', () => {
    expect(eksikBilgiler({ gorselSayisi: 0, teknik: [], fiyat: null }).map((e) => e.id)).toEqual(['gorsel', 'teknik', 'fiyat'])
  })
})

describe('kdvDahilFiyat (UK-3)', () => {
  it('tek tutar KDV hariçtir; dahil = hariç × (1 + oran/100), iki ondalığa yuvarlanır', () => {
    expect(kdvDahilFiyat({ min: 1250, max: 1250, paraBirimi: 'TRY' }, 20)).toEqual({ min: 1500, max: 1500, paraBirimi: 'TRY' })
    expect(kdvDahilFiyat({ min: 99.99, max: 99.99, paraBirimi: 'EUR' }, 10)).toEqual({ min: 109.99, max: 109.99, paraBirimi: 'EUR' })
    expect(kdvDahilFiyat({ min: 100, max: 100, paraBirimi: 'TRY' }, 0)).toEqual({ min: 100, max: 100, paraBirimi: 'TRY' })
  })

  it('aralık, karışık para birimi, boş fiyat ya da bilinmeyen oran: tek "dahil" tutar yok (null)', () => {
    expect(kdvDahilFiyat({ min: 10, max: 20, paraBirimi: 'TRY' }, 20)).toBeNull()
    expect(kdvDahilFiyat({ min: 10, max: 10, paraBirimi: null }, 20)).toBeNull()
    expect(kdvDahilFiyat({ min: null, max: null, paraBirimi: 'TRY' }, 20)).toBeNull()
    expect(kdvDahilFiyat(null, 20)).toBeNull()
    expect(kdvDahilFiyat({ min: 10, max: 10, paraBirimi: 'TRY' }, null)).toBeNull()
  })
})
