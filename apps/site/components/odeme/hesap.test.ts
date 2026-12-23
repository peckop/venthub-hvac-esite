import { describe, expect, it } from 'vitest'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import {
  BOS_DURUM,
  VARSAYILAN_AYAR,
  eksikler,
  epostaGecerli,
  etkinYontem,
  ilkEksikAdim,
  ozetHesapla,
  tcknGecerli,
  vknGecerli,
  type OdemeAyari,
  type SiparisDurumu,
} from './hesap'

/**
 * URN-353 (OD-8..OD-31): ödeme kuralları SAF fonksiyonlardır. Beklenen değerler düz sayı ve yazıdır (elle hesaplı), kodun kendi
 * formülü yeniden hesaplanmaz: KDV %20 ve kuruş yuvarlaması bağımsız örnekle sınanır.
 */
const DOLU: SiparisDurumu = {
  ...BOS_DURUM,
  eposta: 'ayse@firma.com',
  yontem: 'kargo',
  teslimat: { ad: 'Ayşe Yılmaz', tel: '05320000000', il: 'Ankara', ilce: '', adres: 'Atatürk Bulvarı 1' },
}

describe('kimlik kuralları (OD-13)', () => {
  it('e-posta: tek @, boşluksuz, iki harfli uzantı', () => {
    expect(epostaGecerli('ayse@firma.com')).toBe(true)
    expect(epostaGecerli('  ayse@firma.com ')).toBe(true)
    for (const kotu of ['', 'ayse', 'ayse@', 'ayse@firma', 'ayse@firma.c', 'a yse@firma.com', 'a@@firma.com']) expect(epostaGecerli(kotu), kotu).toBe(false)
  })

  it('T.C. kimlik no: 11 hane ve 1-9 ile başlar', () => {
    expect(tcknGecerli('12345678901')).toBe(true)
    for (const kotu of ['02345678901', '1234567890', '123456789012', '1234567890a', '']) expect(tcknGecerli(kotu), kotu).toBe(false)
  })

  it('vergi no: 10 hane', () => {
    expect(vknGecerli('1234567890')).toBe(true)
    for (const kotu of ['123456789', '12345678901', '12345678a0', '']) expect(vknGecerli(kotu), kotu).toBe(false)
  })
})

describe('teslim şekli', () => {
  it('tek seçenek sunuluyorsa kendiliğinden seçilir, birden çoksa seçim beklenir', () => {
    expect(etkinYontem(BOS_DURUM, VARSAYILAN_AYAR)).toBe('kargo')
    const cok: OdemeAyari = { ...VARSAYILAN_AYAR, teslimatlar: ['kargo', 'magaza'] }
    expect(etkinYontem(BOS_DURUM, cok)).toBeNull()
    expect(etkinYontem({ ...BOS_DURUM, yontem: 'magaza' }, cok)).toBe('magaza')
  })

  it('teslimat listesi boşsa kargo sayılır (veri boş yolu)', () => {
    expect(etkinYontem(BOS_DURUM, { ...VARSAYILAN_AYAR, teslimatlar: [] })).toBe('kargo')
  })
})

describe('adım denetimi (eksikler)', () => {
  it('adım 1: boş durumda e-posta ve adres eksiktir; kargo tek seçenek olduğundan yöntem eksik sayılmaz', () => {
    expect(eksikler(1, BOS_DURUM, VARSAYILAN_AYAR)).toEqual(['ck.h-eposta', 'ck.h-adres'])
  })

  it('adım 1: birden çok yöntemde seçim yoksa ck.h-yontem eklenir; mağazadan teslimde adres istenmez', () => {
    const cok: OdemeAyari = { ...VARSAYILAN_AYAR, teslimatlar: ['kargo', 'magaza'] }
    expect(eksikler(1, { ...BOS_DURUM, eposta: 'a@b.co' }, cok)).toEqual(['ck.h-yontem', 'ck.h-adres'])
    expect(eksikler(1, { ...BOS_DURUM, eposta: 'a@b.co', yontem: 'magaza' }, cok)).toEqual([])
  })

  it('adım 1: ilçe isteğe bağlıdır, ad/telefon/il/adres zorunludur', () => {
    expect(eksikler(1, DOLU, VARSAYILAN_AYAR)).toEqual([])
    for (const alan of ['ad', 'tel', 'il', 'adres'] as const) {
      expect(eksikler(1, { ...DOLU, teslimat: { ...DOLU.teslimat, [alan]: '  ' } }, VARSAYILAN_AYAR), alan).toEqual(['ck.h-adres'])
    }
  })

  it('adım 2 bireysel: ad teslimat adından düşer; yanlış TCKN uyarır, boş TCKN geçer', () => {
    expect(eksikler(2, DOLU, VARSAYILAN_AYAR)).toEqual([])
    expect(eksikler(2, { ...DOLU, fatura: { ...DOLU.fatura, tckn: '123' } }, VARSAYILAN_AYAR)).toEqual(['hf.h-tckn'])
    expect(eksikler(2, { ...DOLU, teslimat: { ...DOLU.teslimat, ad: '' } }, VARSAYILAN_AYAR)).toEqual(['hf.h-ad'])
  })

  it('adım 2 firma: unvan, 10 haneli vergi no ve vergi dairesi birlikte aranır', () => {
    const firma = (p: Partial<SiparisDurumu['fatura']>): SiparisDurumu => ({ ...DOLU, fatura: { ...DOLU.fatura, tur: 'firma', ...p } })
    expect(eksikler(2, firma({}), VARSAYILAN_AYAR)).toEqual(['hf.h-firma'])
    expect(eksikler(2, firma({ unvan: 'Acme', vkn: '1234567890', vd: 'Çankaya' }), VARSAYILAN_AYAR)).toEqual([])
    expect(eksikler(2, firma({ unvan: 'Acme', vkn: '123', vd: 'Çankaya' }), VARSAYILAN_AYAR)).toEqual(['hf.h-firma'])
  })

  it('adım 2: fatura adresi teslimattan farklıysa ya da teslimat adresi yoksa yazılmalıdır', () => {
    expect(eksikler(2, { ...DOLU, fatura: { ...DOLU.fatura, adresAyni: false } }, VARSAYILAN_AYAR)).toEqual(['ck.h-fadres'])
    expect(eksikler(2, { ...DOLU, fatura: { ...DOLU.fatura, adresAyni: false, adres: 'Fatura Sk. 2' } }, VARSAYILAN_AYAR)).toEqual([])
    const magaza: OdemeAyari = { ...VARSAYILAN_AYAR, teslimatlar: ['magaza'] }
    expect(eksikler(2, { ...DOLU, yontem: 'magaza' }, magaza)).toEqual(['ck.h-fadres'])
  })

  it('adım 3: ödeme yolu seçilmeden geçilmez; adım 4: iki onay da şarttır', () => {
    expect(eksikler(3, DOLU, VARSAYILAN_AYAR)).toEqual(['ck.h-odeme'])
    expect(eksikler(3, { ...DOLU, odeme: 'havale' }, VARSAYILAN_AYAR)).toEqual([])
    expect(eksikler(4, DOLU, VARSAYILAN_AYAR)).toEqual(['ck.h-onay'])
    expect(eksikler(4, { ...DOLU, onBilgi: true }, VARSAYILAN_AYAR)).toEqual(['ck.h-onay'])
    expect(eksikler(4, { ...DOLU, onBilgi: true, mesafeli: true }, VARSAYILAN_AYAR)).toEqual([])
  })
})

describe('sipariş özeti (OD-26)', () => {
  const NIC: QuotePanelUrun = { sku: 'NIC-11901', ad: 'Nicotra', kod: 'NIC-11901', adet: 2, fiyat: 6306.63 }
  const VRT: QuotePanelUrun = { sku: 'VRT-30134', ad: 'Vortice', adet: 1 }

  it('prototip örneği: 2 × 6.306,63 = 12.613,26; KDV %20 = 2.522,65; toplam 15.135,91', () => {
    const o = ozetHesapla([NIC], VARSAYILAN_AYAR, 'kargo')
    expect(o.ara).toBe(12613.26)
    expect(o.kdv).toBe(2522.65)
    expect(o.genel).toBe(15135.91)
    expect(o.kargo).toBeNull()
    expect(o.fiyatsizSayi).toBe(0)
  })

  it('fiyatsız kalem toplam dışıdır ve sayılır; satırı "tutar yok" taşır (kod yoksa SKU)', () => {
    const o = ozetHesapla([NIC, VRT], VARSAYILAN_AYAR, 'kargo')
    expect(o.ara).toBe(12613.26)
    expect(o.fiyatsizSayi).toBe(1)
    expect(o.satirlar[1]).toMatchObject({ kod: 'VRT-30134', net: null, tutar: null, adet: 1 })
  })

  it('yalnız fiyatsız kalem: tüm tutarlar 0 (uyarı ekranın işi)', () => {
    const o = ozetHesapla([VRT], VARSAYILAN_AYAR, 'kargo')
    expect([o.ara, o.kdv, o.genel, o.fiyatsizSayi]).toEqual([0, 0, 0, 1])
  })

  it('boş liste ve geçersiz adet: sıfır toplam, adet 1 sayılır', () => {
    expect(ozetHesapla([], VARSAYILAN_AYAR, 'kargo').genel).toBe(0)
    expect(ozetHesapla([{ ...NIC, adet: 0 }], VARSAYILAN_AYAR, 'kargo').ara).toBe(6306.63)
  })

  it('kargo: ücret eşik altında, eşik ve üstünde ücretsiz (0), mağazadan tesliminde yok', () => {
    const ayar: OdemeAyari = { ...VARSAYILAN_AYAR, kargoUcret: 150, kargoUcretsizEsik: 20000 }
    const az = ozetHesapla([{ sku: 'A', ad: 'A', adet: 1, fiyat: 1000 }], ayar, 'kargo')
    expect(az.kargo).toBe(150)
    expect(az.genel).toBe(1350) // 1000 + 200 KDV + 150
    expect(ozetHesapla([NIC], ayar, 'kargo').kargo).toBe(150) // 15.135,91 < 20.000: ücretli
    const yuksek = ozetHesapla([{ sku: 'B', ad: 'B', adet: 1, fiyat: 20000 }], ayar, 'kargo')
    expect(yuksek.kargo).toBe(0)
    expect(ozetHesapla([{ sku: 'A', ad: 'A', adet: 1, fiyat: 1000 }], ayar, 'magaza').kargo).toBeNull()
  })

  it('KDV oranı ayardan gelir (%10 → 12.613,26 için 1.261,33)', () => {
    expect(ozetHesapla([NIC], { ...VARSAYILAN_AYAR, kdv: 10 }, 'kargo').kdv).toBe(1261.33)
  })

  it('fiyat ölçütü sonlu ve 0\'dan büyük: 0, negatif, sonsuz ve NaN fiyatsızdır (toplama girmez)', () => {
    for (const fiyat of [0, -1, Number.POSITIVE_INFINITY, Number.NaN]) {
      const o = ozetHesapla([{ ...NIC, fiyat }], VARSAYILAN_AYAR, 'kargo')
      expect(o.fiyatsizSayi).toBe(1)
      expect(o.ara).toBe(0)
      expect(o.satirlar[0]?.tutar).toBeNull()
    }
  })
})

describe('ilkEksikAdim: gönderimden önce dört adımın tümü denetlenir', () => {
  it('boş durumda 1. adım, 1. adım tamamsa fatura (2) ... en sonda onaylar (4)', () => {
    expect(ilkEksikAdim(BOS_DURUM, VARSAYILAN_AYAR)?.adim).toBe(1)
    expect(ilkEksikAdim({ ...DOLU, fatura: { ...DOLU.fatura, tur: 'firma' } }, VARSAYILAN_AYAR)?.adim).toBe(2)
    expect(ilkEksikAdim(DOLU, VARSAYILAN_AYAR)?.adim).toBe(3)
    expect(ilkEksikAdim({ ...DOLU, odeme: 'havale' }, VARSAYILAN_AYAR)).toEqual({ adim: 4, eksik: ['ck.h-onay'] })
  })

  it('her şey tamamsa null', () => {
    expect(ilkEksikAdim({ ...DOLU, odeme: 'kart', onBilgi: true, mesafeli: true }, VARSAYILAN_AYAR)).toBeNull()
  })
})
