import { describe, expect, it } from 'vitest'

import { BOS_MUSTERI, type EkranKalemi, type EkranMusterisi, ekranHatalari, ekranHesabi, hataVar, paraBicimle, sayiOku, taslakIstegi } from './belge-taslagi'
import { manuelTaslakAc, TASLAK_EN_COK_KALEM, taslakIsteginiDogrula } from './taslak-yazma'

const URUN = '22222222-2222-4222-8222-222222222222'
const M: EkranMusterisi = { ad: 'Ayşe Yılmaz', eposta: 'ayse@ornek.com', telefon: '0532 000 00 00', para: 'TRY' }
const K = (o: Partial<EkranKalemi> = {}): EkranKalemi => ({ id: 'k1', urunId: URUN, kod: 'LN-60', ad: 'Lineo 60', miktar: '2', fiyat: '100,50', kdv: '20', ...o })

describe('sayiOku', () => {
  it('nokta ve virgülü ondalık sayar; belirsiz yazıyı reddeder', () => {
    expect(sayiOku('1234,5')).toBe(1234.5)
    expect(sayiOku(' 7.25 ')).toBe(7.25)
    expect(sayiOku('')).toBeNull()
    expect(sayiOku('1.234,5')).toBeNull()
    expect(sayiOku('-3')).toBeNull()
    expect(sayiOku('abc')).toBeNull()
    expect(sayiOku('1e3')).toBeNull()
  })
})

describe('ekranHesabi (EK-3: hesap lib/alan/belge.ts’ten)', () => {
  it('satır net, KDV oranına göre kırılım ve genel toplam kuruş doğrulukla çıkar', () => {
    const h = ekranHesabi([K(), K({ id: 'k2', miktar: '1', fiyat: '10', kdv: '10' })])
    expect(h.satirlar).toEqual({ k1: 20100, k2: 1000 })
    expect(h.toplam.net).toBe(21100)
    expect(h.toplam.kdv).toBe(4020 + 100)
    expect(h.toplam.kdvOran).toEqual({ '20': 4020, '10': 100 })
    expect(h.toplam.genel).toBe(21100 + 4120)
    expect(h.toplam.iskonto).toBe(0)
  })
  it('geçersiz sayı 0 sayılır, çökmez', () => {
    expect(ekranHesabi([K({ miktar: 'x', fiyat: '' })]).toplam.genel).toBe(0)
    expect(ekranHesabi([]).toplam.genel).toBe(0)
  })
})

describe('paraBicimle', () => {
  it('kuruşu TL biçimine çevirir; bilinmeyen para kodunda düşer', () => {
    expect(paraBicimle(123450, 'TRY').replace(/\s/g, ' ')).toMatch(/1\.234,50/)
    expect(paraBicimle(100, 'ZZ')).toContain('1,00')
  })
})

describe('ekranHatalari', () => {
  it('geçerli ekranda hata yoktur', () => {
    expect(hataVar(ekranHatalari(M, [K()]))).toBe(false)
  })
  it('boş müşteri alanları zorunlu, biçimsiz e-posta geçersiz', () => {
    const h = ekranHatalari({ ...BOS_MUSTERI, eposta: 'x' }, [K()])
    expect(h.musteri).toEqual({ ad: 'zorunlu', eposta: 'gecersiz', telefon: 'zorunlu' })
  })
  it('kalem sınırları işlevle aynı: adet tamsayı 1..9999, fiyat ≤2 ondalık, KDV 0..100', () => {
    expect(ekranHatalari(M, [K({ miktar: '0' })]).kalemler.k1).toEqual({ miktar: 'gecersiz' })
    expect(ekranHatalari(M, [K({ miktar: '1,5' })]).kalemler.k1).toEqual({ miktar: 'gecersiz' })
    expect(ekranHatalari(M, [K({ miktar: '10000' })]).kalemler.k1).toEqual({ miktar: 'gecersiz' })
    expect(ekranHatalari(M, [K({ fiyat: '1,005' })]).kalemler.k1).toEqual({ fiyat: 'gecersiz' })
    expect(ekranHatalari(M, [K({ fiyat: '' })]).kalemler.k1).toEqual({ fiyat: 'zorunlu' })
    expect(ekranHatalari(M, [K({ kdv: '101' })]).kalemler.k1).toEqual({ kdv: 'gecersiz' })
  })
  it('kalemsiz ve çok kalemli ekran ayrı işaretlenir', () => {
    expect(ekranHatalari(M, []).kalemSayisi).toBe('bos')
    const cok = Array.from({ length: TASLAK_EN_COK_KALEM + 1 }, (_, i) => K({ id: `k${i}` }))
    expect(ekranHatalari(M, cok).kalemSayisi).toBe('cok')
  })
})

describe('taslakIstegi', () => {
  it('hatalı ekranda null verir; geçerli ekranda çekirdeğin doğruladığı istek çıkar', () => {
    expect(taslakIstegi(BOS_MUSTERI, [K()])).toBeNull()
    const istek = taslakIstegi(M, [K()])
    expect(istek).toEqual({ contact_name: 'Ayşe Yılmaz', contact_email: 'ayse@ornek.com', contact_phone: '0532 000 00 00', currency: 'TRY', kalemler: [{ product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20 }] })
    expect(taslakIsteginiDogrula(istek)).not.toBeNull()
  })
  it('ekranın kabul ettiği her girdiyi çekirdek de kabul eder (iki taraf sınırda ayrışmaz)', () => {
    for (const k of [K({ miktar: '9999' }), K({ fiyat: '0' }), K({ fiyat: '9999999999,99' }), K({ kdv: '0' }), K({ kdv: '100' })]) {
      const istek = taslakIstegi(M, [k])
      expect(istek).not.toBeNull()
      expect(taslakIsteginiDogrula(istek)).not.toBeNull()
    }
  })
  it('çekirdek RPC’yi çağırır ve kimliği döner', async () => {
    const istek = taslakIstegi(M, [K()])
    const rpc = async () => ({ data: '33333333-3333-4333-8333-333333333333', error: null })
    expect(await manuelTaslakAc({ rpc }, istek)).toEqual({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
  })
})
