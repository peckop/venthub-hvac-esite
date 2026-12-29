import { describe, expect, it } from 'vitest'

import { degistiMi, eklemeHesabi, guncellemeHesabi, sayiOku, tabanDegeri, teknikAlanlari } from './kart-form'
import type { UrunKarti } from './kart-tipleri'

const SERI = '22222222-2222-4222-8222-222222222222'
const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: 'Fan EN', kisaAciklamaTr: 'Sessiz', kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: ['A', 'B'] }, durum: 'yayinda', teklifModu: true, kdvOrani: 20, kaynak: 'panel', guncelleme: '2026-12-24T22:15:03.123456+00:00',
  slugEn: 'fan-en', aileId: SERI, seriAd: 'Lineo', markaAd: null, gorselSayisi: 0, turAdTr: null, turAdEn: null, fiyat: null,
  teknik: [
    { anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] },
    { anahtar: 'ip', deger: { tur: 'metin', metin: 'IP44' }, ham: 'IP44' },
    { anahtar: 'kanatli', deger: { tur: 'evet' }, ham: true },
    { anahtar: 'egri', deger: { tur: 'metin', metin: '[1,2]' }, ham: [1, 2, 3] },
  ],
  ...ek,
})

describe('değişiklik izleme (UK-4)', () => {
  it('dokunulmamış form değişmedi; boşluk farkı değişiklik değildir', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(degistiMi(t, { ...t })).toBe(false)
    expect(degistiMi(t, { ...t, adTr: ' Fan 1 ' })).toBe(false)
    expect(degistiMi(t, { ...t, adTr: 'Fan 2' })).toBe(true)
  })

  it('hiçbir şey değişmediyse gönderilecek alan yok', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t })).toEqual({ alanlar: {}, hatalar: {} })
  })

  it('yalnız değişen alan gider (tek alan)', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, adTr: 'Fan 2' }).alanlar).toEqual({ ad_tr: 'Fan 2' })
  })
})

describe('beyaz liste (istemci katmanı)', () => {
  it('UnoPIM: bütün alanlar değişse bile yalnız durum, teklif_modu, kdv_orani gider', () => {
    const k = kart({ kaynak: 'unopim' })
    const t = tabanDegeri(k, 'tr')
    const oynak = { ...t, adTr: 'X', adEn: 'Y', kisaTr: 'Z', kisaEn: 'W', maddeler: 'yeni', kod: 'BASKA', aileId: 'baska', durum: 'arsiv' as const, teklifModu: false, kdv: '10', teknik: { debi: '5', ip: 'x', kanatli: 'false', egri: '9' } }
    const s = guncellemeHesabi(k, t, oynak)
    expect(Object.keys(s.alanlar).sort()).toEqual(['durum', 'kdv_orani', 'teklif_modu'])
    expect(s.alanlar).toEqual({ durum: 'arsiv', teklif_modu: false, kdv_orani: 10 })
  })

  it('panel: sku, aile_id, model_kodu, kaynak, tenant_id, id, updated_at, hiz_profili, isi_egrisi güncelleme gövdesinde HİÇBİR koşulda yok', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, adTr: 'A', adEn: 'B', kisaTr: 'C', kisaEn: 'D', maddeler: 'x\ny', kod: 'BASKA', aileId: 'baska', durum: 'taslak', teklifModu: false, kdv: '8', teknik: { ...t.teknik, ip: 'IP54' } })
    for (const yasak of ['sku', 'aile_id', 'model_kodu', 'kaynak', 'tenant_id', 'id', 'updated_at', 'created_at', 'hiz_profili', 'isi_egrisi', 'slug_tr', 'slug_en']) expect(Object.keys(s.alanlar)).not.toContain(yasak)
  })
})

describe('maddeler (ekstra): BÜTÜN değişir', () => {
  it('değişmediyse çağrıda YOK; değiştiyse tam dizi; hepsi silinirse null', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect('ekstra' in guncellemeHesabi(k, t, { ...t, adTr: 'Y' }).alanlar).toBe(false)
    expect(guncellemeHesabi(k, t, { ...t, maddeler: 'A\n\n B \nC' }).alanlar).toEqual({ ekstra: ['A', 'B', 'C'] })
    expect(guncellemeHesabi(k, t, { ...t, maddeler: '' }).alanlar).toEqual({ ekstra: null })
  })

  it('tanınmayan biçim (nesne) ASLA gönderilmez', () => {
    const k = kart({ maddeler: { bicim: 'taninmayan' } })
    const t = tabanDegeri(k, 'tr')
    expect('ekstra' in guncellemeHesabi(k, t, { ...t, maddeler: 'yeni' }).alanlar).toBe(false)
  })

  it('sınır aşımı alan hatası', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, maddeler: 'x'.repeat(501) }).hatalar).toEqual({ ekstra: 'gecersiz' })
  })
})

describe('teknik değerler', () => {
  it('türler: sayı çifti birimini korur, metin, evet; karmaşık değer SALT', () => {
    const t = teknikAlanlari(kart())
    expect(t).toEqual([
      { anahtar: 'debi', tur: 'sayi-birim', birim: 'm3/h' },
      { anahtar: 'ip', tur: 'metin', birim: null },
      { anahtar: 'kanatli', tur: 'evet', birim: null },
      { anahtar: 'egri', tur: 'salt', birim: null },
    ])
  })

  it('yalnız değişen anahtar gider; sayı [sayı, birim] kalır; boşaltılan null; evet kapatılınca null; salt anahtar hiç gitmez', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, teknik: { ...t.teknik, debi: '1500,5', ip: '', kanatli: 'false', egri: '7' } })
    expect(s.alanlar).toEqual({ teknik: { debi: [1500.5, 'm3/h'], ip: null, kanatli: null } })
  })

  it('geçersiz sayı alan hatası; sunucuya gitmez', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, teknik: { ...t.teknik, debi: 'abc' } })
    expect(s.hatalar).toEqual({ 'teknik.debi': 'gecersiz' })
    expect(s.alanlar).toEqual({})
  })

  it('sayıOku: virgül ve nokta, binlik/harf yok', () => {
    expect(sayiOku('12,5')).toBe(12.5)
    expect(sayiOku('12.5')).toBe(12.5)
    expect(sayiOku('1.250,5')).toBeNull()
    expect(sayiOku('12 m')).toBeNull()
    expect(sayiOku('')).toBeNull()
  })
})

describe('doğrulama', () => {
  it('ad boşaltılamaz (zorunlu); KDV aralık dışı geçersiz', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, adTr: '  ' }).hatalar).toEqual({ ad_tr: 'zorunlu' })
    expect(guncellemeHesabi(k, t, { ...t, kdv: '120' }).hatalar).toEqual({ kdv_orani: 'gecersiz' })
    expect(guncellemeHesabi(k, t, { ...t, kdv: '' }).hatalar).toEqual({ kdv_orani: 'zorunlu' })
  })
})

describe('yeni ürün', () => {
  it('boş form: seri, model adı, model kodu zorunlu', () => {
    const t = tabanDegeri(null, 'tr')
    expect(eklemeHesabi(t).hatalar).toEqual({ sku: 'zorunlu', aile_id: 'zorunlu', ad_tr: 'zorunlu' })
  })

  it('dolu form: sku büyük harf, varsayılan durum taslak, değişmeyen boş alanlar gönderilmez', () => {
    const t = tabanDegeri(null, 'tr')
    const s = eklemeHesabi({ ...t, kod: ' fan-9 ', aileId: SERI, adTr: 'Fan' })
    expect(s.hatalar).toEqual({})
    expect(s.alanlar).toEqual({ sku: 'FAN-9', aile_id: SERI, ad_tr: 'Fan', durum: 'taslak', teklif_modu: false, kdv_orani: 20 })
  })

  it('geçersiz kod', () => {
    const t = tabanDegeri(null, 'tr')
    expect(eklemeHesabi({ ...t, kod: 'a b', aileId: SERI, adTr: 'F' }).hatalar).toEqual({ sku: 'gecersiz' })
  })
})

describe('türün boş teknik alanları (URN-425)', () => {
  const yeni = { guc_w: { tur: 'sayi-birim', birim: 'W' }, sinif: { tur: 'metin', birim: null }, adet: { tur: 'sayi', birim: null } } as const

  it('boş girdi hiçbir şey göndermez (veri yazılmaz)', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, teknik: { ...t.teknik, guc_w: '', sinif: '  ' } }, yeni)).toEqual({ alanlar: {}, hatalar: {} })
  })

  it('doldurulan alan tipine göre yazılır: sayı+birim, metin, çıplak sayı', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, teknik: { ...t.teknik, guc_w: '120,5', sinif: ' F ', adet: '3' } }, yeni)
    expect(s.hatalar).toEqual({})
    expect(s.alanlar.teknik).toEqual({ guc_w: [120.5, 'W'], sinif: 'F', adet: 3 })
  })

  it('sayı alanına sayı olmayan değer hata verir ve gönderilmez', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, teknik: { ...t.teknik, guc_w: 'yüz' } }, yeni)
    expect(s.hatalar).toEqual({ 'teknik.guc_w': 'gecersiz' })
    expect(s.alanlar.teknik).toBeUndefined()
  })

  it('kartta zaten olan anahtar yeni alan sayılmaz (mevcut yol işler); tabanda olmayan anahtarın yazılması form değişikliği sayılır', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t }, { debi: { tur: 'sayi', birim: null } }).alanlar).toEqual({})
    expect(degistiMi(t, { ...t, teknik: { ...t.teknik, guc_w: '5' } })).toBe(true)
    expect(degistiMi(t, { ...t, teknik: { ...t.teknik, guc_w: '' } })).toBe(false)
  })
})
