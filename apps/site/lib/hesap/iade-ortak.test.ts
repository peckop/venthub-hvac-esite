import { describe, expect, it } from 'vitest'
import {
  IADE_ADIM_SAYISI,
  IADE_URUN_AD_UST_SINIRI,
  iadeAciklamasi,
  iadeAciklamasiniCoz,
  iadeAdimi,
  iadeDurumAnahtari,
  iadeGrubu,
  iadeTalepNo,
  iadeUrunSatiri,
} from './iade-ortak'

/**
 * İade saf kuralları (TSR-255 IM-2, IM-3, IM-4; karar E0, 24 Aralık). Beklenen değerler OPS kararından ELLE yazılmıştır, koddaki tablodan türetilmez.
 */

describe('durum → adım (karar E0)', () => {
  it.each([
    ['requested', 1],
    ['approved', 2],
    ['in_transit', 2],
    ['received', 2],
    ['refunded', 3],
    ['rejected', 3],
    ['cancelled', 3],
  ])('%s → adım %i', (durum, adim) => {
    expect(iadeAdimi(durum)).toBe(adim)
  })

  it('bilinmeyen kod ve nesne-özellik adları adım vermez (null)', () => {
    for (const d of ['', 'yeni_durum', 'constructor', '__proto__', 'toString', 'REQUESTED']) expect(iadeAdimi(d), d).toBeNull()
    expect(IADE_ADIM_SAYISI).toBe(3)
  })
})

describe('durum → grup (karar E0)', () => {
  it.each([
    ['requested', 'acik'],
    ['approved', 'acik'],
    ['in_transit', 'acik'],
    ['received', 'acik'],
    ['refunded', 'cozuldu'],
    ['rejected', 'kapandi'],
    ['cancelled', 'kapandi'],
  ])('%s → %s', (durum, grup) => {
    expect(iadeGrubu(durum)).toBe(grup)
  })

  it('kalanı Açık: bilinmeyen kod kapanış sayılmaz', () => {
    for (const d of ['', 'yeni_durum', 'constructor']) expect(iadeGrubu(d), d).toBe('acik')
  })
})

describe('durum metni anahtarı', () => {
  it('bilinen yedi kod sözlük anahtarına eşlenir; bilinmeyen null (ham DB değeri yazılmaz)', () => {
    expect(['requested', 'approved', 'in_transit', 'received', 'refunded', 'rejected', 'cancelled'].map(iadeDurumAnahtari)).toEqual([
      'isv.a-alindi',
      'isv.a-inceleniyor',
      'isv.a-inceleniyor',
      'isv.a-inceleniyor',
      'isv.g-cozuldu',
      'tl.d-reddedildi',
      'bl.d-iptal',
    ])
    expect(iadeDurumAnahtari('yeni_durum')).toBeNull()
  })
})

describe('talep numarası: "TL" + açılış yılı + kimliğin son 6 hanesi büyük harf', () => {
  it('elle çözülmüş örnek', () => {
    expect(iadeTalepNo('0b8f3c2a-4d1e-4f6a-9c3b-7e5a1d2c9f0a', '2026-12-24T09:30:00Z')).toBe('TL20262C9F0A')
  })

  it('yıl İstanbul saatiyle: 31 Aralık 22:30 UTC İstanbul\'da 1 Ocak', () => {
    expect(iadeTalepNo('aaaaaaaa-aaaa-4aaa-8aaa-123456abcdef', '2026-12-31T22:30:00Z')).toBe('TL2027ABCDEF')
    expect(iadeTalepNo('aaaaaaaa-aaaa-4aaa-8aaa-123456abcdef', '2026-12-31T20:30:00Z')).toBe('TL2026ABCDEF')
  })

  it('tarih okunamazsa yıl atılır', () => {
    expect(iadeTalepNo('aaaaaaaa-aaaa-4aaa-8aaa-123456abcdef', 'bozuk')).toBe('TLABCDEF')
  })
})

describe('ürün satırı', () => {
  it('biçim sabit: "Ürün: <ad> × <miktar>"', () => {
    expect(iadeUrunSatiri('Fan 200', 2)).toBe('Ürün: Fan 200 × 2')
  })

  it('ad tek satır olur: satır sonu ve ardışık boşluk tek boşluk, uzun ad kırpılır', () => {
    expect(iadeUrunSatiri('Fan\r\n  200\n', 1)).toBe('Ürün: Fan 200 × 1')
    const satir = iadeUrunSatiri('a'.repeat(500), 1)
    expect(satir).toBe(`Ürün: ${'a'.repeat(IADE_URUN_AD_UST_SINIRI)} × 1`)
    expect(satir.includes('\n')).toBe(false)
  })

  it('açıklama: ürün satırı, boş satır, kullanıcı metni; kullanıcı metni boşsa yalnız ürün satırı', () => {
    expect(iadeAciklamasi('Ürün: Fan × 1', ' Kanat kırık ')).toBe('Ürün: Fan × 1\n\nKanat kırık')
    for (const bos of [null, undefined, '', '  \n ']) expect(iadeAciklamasi('Ürün: Fan × 1', bos)).toBe('Ürün: Fan × 1')
  })

  it('ters yön: ürün, miktar ve kullanıcı notu geri okunur; ad içindeki " × " son ayraçla ayrılır', () => {
    expect(iadeAciklamasiniCoz('Ürün: Fan × 2\n\nKanat kırık')).toEqual({ urun: 'Fan', miktar: 2, not: 'Kanat kırık' })
    expect(iadeAciklamasiniCoz('Ürün: Fan × 2')).toEqual({ urun: 'Fan', miktar: 2, not: null })
    expect(iadeAciklamasiniCoz('Ürün: 2 × 3 Fan × 4')).toEqual({ urun: '2 × 3 Fan', miktar: 4, not: null })
    expect(iadeAciklamasiniCoz(iadeAciklamasi(iadeUrunSatiri('Kanal', 5), 'Not'))).toEqual({ urun: 'Kanal', miktar: 5, not: 'Not' })
  })

  it('eski ya da elle yazılmış açıklama: biçim tutmazsa bütün metin not olur; boş/null hiçbir şey vermez', () => {
    expect(iadeAciklamasiniCoz('Fan kanadı kırık')).toEqual({ urun: null, miktar: null, not: 'Fan kanadı kırık' })
    expect(iadeAciklamasiniCoz('Ürün: Fan × 0')).toEqual({ urun: null, miktar: null, not: 'Ürün: Fan × 0' })
    expect(iadeAciklamasiniCoz('Ürün: Fan × iki')).toMatchObject({ urun: null })
    expect(iadeAciklamasiniCoz(null)).toEqual({ urun: null, miktar: null, not: null })
    expect(iadeAciklamasiniCoz('  ')).toEqual({ urun: null, miktar: null, not: null })
  })
})
