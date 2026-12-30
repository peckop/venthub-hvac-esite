import { describe, expect, it } from 'vitest'

import { degistiMi, eklemeHesabi, guncellemeHesabi, MARKA_ZORUNLU, sayiOku, tabanDegeri, teknikAlanlari } from './kart-form'
import type { UrunKarti } from './kart-tipleri'

const SERI = '22222222-2222-4222-8222-222222222222'
const kart = (ek: Partial<UrunKarti> = {}): UrunKarti => ({
  id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', modelKodu: 'MK-1', adTr: 'Fan 1', adEn: 'Fan EN', kisaAciklamaTr: 'Sessiz', kisaAciklamaEn: null,
  maddeler: { bicim: 'dizi', maddeler: ['A', 'B'] }, durum: 'yayinda', teklifModu: true, kdvOrani: 20, teslimGun: null, kaynak: 'panel', guncelleme: '2026-12-24T22:15:03.123456+00:00',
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

  it('panel: seri değişmedikçe aile_id gövdede YOK (d); değişince yalnız aile_id gider, teknik eklenmez (URN-430)', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, adTr: 'Fan 2' }).alanlar).toEqual({ ad_tr: 'Fan 2' })
    const YENI = '77777777-7777-4777-8777-777777777777'
    expect(guncellemeHesabi(k, t, { ...t, aileId: YENI })).toEqual({ alanlar: { aile_id: YENI }, hatalar: {} })
    expect(guncellemeHesabi(k, t, { ...t, aileId: '' }).hatalar).toEqual({ aile_id: 'zorunlu' })
  })

  it('UnoPIM: seri değişse bile aile_id gövdede HİÇBİR koşulda yok (katalog ürününde seri salt okunur)', () => {
    const k = kart({ kaynak: 'unopim' })
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, aileId: '77777777-7777-4777-8777-777777777777', yeniSeri: true, seriAd: 'X', turId: 'a', markaId: 'b' })
    expect(s.alanlar).toEqual({})
    expect(s.seri).toBeUndefined()
  })

  it('panel: "+ Yeni seri" açıkken seri girdisi döner (aile_id kimliği açıldıktan sonra kabukta eklenir); eksik alanlar hata', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const ok = guncellemeHesabi(k, t, { ...t, yeniSeri: true, aileId: '', seriAd: ' Yeni ', turId: 'tur-1', markaId: 'marka-1' })
    expect(ok.seri).toEqual({ ad_tr: 'Yeni', kategori_id: 'tur-1', marka_id: 'marka-1', marka_ad: null, aciklama_tr: null })
    expect(ok.alanlar).toEqual({})
    const eksik = guncellemeHesabi(k, t, { ...t, yeniSeri: true, aileId: '' })
    expect(eksik.seri).toBeUndefined()
    expect(eksik.hatalar).toEqual({ seri_ad: 'zorunlu', tur: 'zorunlu', marka: 'zorunlu' })
  })

  it('OPS-988: kiracının marka ayarı kapalıysa kayıtlı üründe de boş marka hata değildir (seri girdisi marka_id NULL); açıkken ya da verilmezse zorunlu', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const girdi = { ...t, yeniSeri: true, aileId: '', seriAd: 'Yeni', turId: 'tur-1', markaId: '' }
    const kapali = guncellemeHesabi(k, t, girdi, {}, false)
    expect(kapali.hatalar).toEqual({})
    expect(kapali.seri).toEqual({ ad_tr: 'Yeni', kategori_id: 'tur-1', marka_id: null, marka_ad: null, aciklama_tr: null })
    expect(guncellemeHesabi(k, t, girdi, {}, true).hatalar).toEqual({ marka: 'zorunlu' })
    expect(guncellemeHesabi(k, t, girdi).hatalar).toEqual({ marka: 'zorunlu' })
  })

  it('panel: sku, model_kodu, kaynak, tenant_id, id, updated_at, hiz_profili, isi_egrisi güncelleme gövdesinde HİÇBİR koşulda yok', () => {
    const k = kart()
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, adTr: 'A', adEn: 'B', kisaTr: 'C', kisaEn: 'D', maddeler: 'x\ny', kod: 'BASKA', durum: 'taslak', teklifModu: false, kdv: '8', teknik: { ...t.teknik, ip: 'IP54' } })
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

describe('teslim günü (URN-409): tam sayı 0-365, boş = null', () => {
  it('kartta okunan değer forma gelir (0 dahil); belirtilmemiş ve yeni ürün boştur', () => {
    expect(tabanDegeri(kart({ teslimGun: 14 }), 'tr').teslim).toBe('14')
    expect(tabanDegeri(kart({ teslimGun: 0 }), 'tr').teslim).toBe('0')
    expect(tabanDegeri(kart({ teslimGun: null }), 'tr').teslim).toBe('')
    expect(tabanDegeri(null, 'tr').teslim).toBe('')
  })

  it('değişmediyse gönderilmez; değiştiyse tam sayı olarak gider (panel ve UnoPIM)', () => {
    for (const kaynak of ['panel', 'unopim'] as const) {
      const k = kart({ kaynak, teslimGun: 14 })
      const t = tabanDegeri(k, 'tr')
      expect(guncellemeHesabi(k, t, { ...t }).alanlar, kaynak).toEqual({})
      expect(guncellemeHesabi(k, t, { ...t, teslim: ' 14 ' }).alanlar, kaynak).toEqual({})
      expect(guncellemeHesabi(k, t, { ...t, teslim: '21' }), kaynak).toEqual({ alanlar: { teslim_gun: 21 }, hatalar: {} })
    }
  })

  it('sınırlar: 0 ve 365 geçer (0 = stoktan hemen, boş değil); boşaltılınca null gider', () => {
    const k = kart({ teslimGun: 14 })
    const t = tabanDegeri(k, 'tr')
    expect(guncellemeHesabi(k, t, { ...t, teslim: '0' }).alanlar).toEqual({ teslim_gun: 0 })
    expect(guncellemeHesabi(k, t, { ...t, teslim: '365' }).alanlar).toEqual({ teslim_gun: 365 })
    expect(guncellemeHesabi(k, t, { ...t, teslim: '' }).alanlar).toEqual({ teslim_gun: null })
    expect(guncellemeHesabi(k, t, { ...t, teslim: '  ' }).alanlar).toEqual({ teslim_gun: null })
  })

  it('-1, 366, ondalık, harf ve birimli yazım alan hatasıdır; hiçbir şey sessizce boş yazılmaz', () => {
    const k = kart({ teslimGun: 14 })
    const t = tabanDegeri(k, 'tr')
    for (const kotu of ['-1', '366', '2,5', '2.5', 'abc', '14 gün', '1e2']) {
      const s = guncellemeHesabi(k, t, { ...t, teslim: kotu })
      expect(s, kotu).toEqual({ alanlar: {}, hatalar: { teslim_gun: 'gecersiz' } })
    }
  })

  it('UnoPIM üründe yalnız durum, teklif_modu, kdv_orani ve teslim_gun karşılaştırılır', () => {
    const k = kart({ kaynak: 'unopim', teslimGun: null })
    const t = tabanDegeri(k, 'tr')
    const s = guncellemeHesabi(k, t, { ...t, adTr: 'X', teslim: '7', kdv: '10' })
    expect(Object.keys(s.alanlar).sort()).toEqual(['kdv_orani', 'teslim_gun'])
  })

  it('değişiklik izleme teslimi sayar (boşluk farkı sayılmaz)', () => {
    const t = tabanDegeri(kart({ teslimGun: 14 }), 'tr')
    expect(degistiMi(t, { ...t, teslim: ' 14 ' })).toBe(false)
    expect(degistiMi(t, { ...t, teslim: '15' })).toBe(true)
  })

  it('yeni ürün: boş teslim gönderilmez; dolu gider; 366 alan hatasıdır', () => {
    const t = { ...tabanDegeri(null, 'tr'), kod: 'FAN-9', aileId: SERI, adTr: 'Fan' }
    expect('teslim_gun' in eklemeHesabi(t).alanlar).toBe(false)
    expect(eklemeHesabi({ ...t, teslim: '0' }).alanlar.teslim_gun).toBe(0)
    expect(eklemeHesabi({ ...t, teslim: '30' }).alanlar.teslim_gun).toBe(30)
    expect(eklemeHesabi({ ...t, teslim: '366' }).hatalar).toEqual({ teslim_gun: 'gecersiz' })
  })
})

describe('yeni seri (URN-409): "+ Yeni seri" bloğu form değeri', () => {
  const TUR = '44444444-4444-4444-8444-444444444444'
  const MARKA = '55555555-5555-4555-8555-555555555555'
  const bos = tabanDegeri(null, 'tr')
  const dolu = { ...bos, kod: 'FAN-9', adTr: 'Fan', yeniSeri: true, seriAd: ' Yeni Seri ', turId: TUR, markaId: MARKA }

  it('boş yeni ürün: yeni seri kapalı, alanlar boş', () => {
    expect(bos).toMatchObject({ yeniSeri: false, seriAd: '', turId: '', markaId: '', yeniMarka: false, yeniMarkaAd: '', seriAciklama: '' })
  })

  it('yeni seri kapalıyken bu alanlar yok sayılır: seri seçimi zorunlu kalır, seri girdisi çıkmaz', () => {
    const s = eklemeHesabi({ ...bos, kod: 'FAN-9', adTr: 'Fan', seriAd: 'Artık', turId: TUR, markaId: MARKA })
    expect(s.hatalar).toEqual({ aile_id: 'zorunlu' })
    expect(s.seri).toBeUndefined()
  })

  it('her şey boşken: seri adı, tür, marka, model kodu ve model adı zorunlu; seri seçimi (aile_id) istenmez', () => {
    const s = eklemeHesabi({ ...bos, yeniSeri: true })
    expect(s.hatalar).toEqual({ sku: 'zorunlu', ad_tr: 'zorunlu', seri_ad: 'zorunlu', tur: 'zorunlu', marka: 'zorunlu' })
  })

  it('dolu form: seri girdisi ad, tür, marka (ve varsa açıklama) taşır (ad kırpılır); model satırında aile_id yok (sunucu seri açınca koyar)', () => {
    const s = eklemeHesabi(dolu)
    expect(s.hatalar).toEqual({})
    expect(s.seri).toEqual({ ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: MARKA, marka_ad: null, aciklama_tr: null })
    expect(s.alanlar).toEqual({ sku: 'FAN-9', ad_tr: 'Fan', durum: 'taslak', teklif_modu: false, kdv_orani: 20 })
    const hepsi = JSON.stringify(s)
    for (const yasak of ['tenant', 'kiraci', 'aile_id', 'p_']) expect(hepsi, yasak).not.toContain(yasak)
  })

  it('seri adı 200 karakteri aşarsa geçersiz; yalnız boşluktan oluşan ad zorunlu hatasıdır', () => {
    expect(eklemeHesabi({ ...dolu, seriAd: 'a'.repeat(201) }).hatalar).toEqual({ seri_ad: 'gecersiz' })
    expect(eklemeHesabi({ ...dolu, seriAd: '   ' }).hatalar).toEqual({ seri_ad: 'zorunlu' })
    expect(eklemeHesabi({ ...dolu, seriAd: 'a'.repeat(200) }).hatalar).toEqual({})
  })

  it('tür ve marka tek tek zorunludur (marka şimdilik zorunlu, boşsa kaydetme anında alan hatası)', () => {
    expect(eklemeHesabi({ ...dolu, markaId: '' }).hatalar).toEqual({ marka: 'zorunlu' })
    expect(eklemeHesabi({ ...dolu, turId: '' }).hatalar).toEqual({ tur: 'zorunlu' })
  })

  it('MARKA_ZORUNLU tek değişkendir (OPS-988): varsayılan true; true iken boş marka hata, false iken hata yok ve seri girdisi yine kurulur', () => {
    expect(MARKA_ZORUNLU).toBe(true)
    expect(eklemeHesabi({ ...dolu, markaId: '' }, true).hatalar).toEqual({ marka: 'zorunlu' })
    expect(eklemeHesabi({ ...dolu, markaId: '' }, true).seri).toBeUndefined()
    const gevsek = eklemeHesabi({ ...dolu, markaId: '' }, false)
    expect(gevsek.hatalar).toEqual({})
    expect(gevsek.seri).toEqual({ ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: null, marka_ad: null, aciklama_tr: null })
    expect(eklemeHesabi({ ...dolu, markaId: MARKA }, false).hatalar).toEqual({})
  })

  it('değişiklik izleme: yeni seri seçimi, ad, tür ve marka değişikliktir', () => {
    expect(degistiMi(bos, { ...bos, yeniSeri: true })).toBe(true)
    expect(degistiMi(bos, { ...bos, seriAd: 'x' })).toBe(true)
    expect(degistiMi(bos, { ...bos, turId: TUR })).toBe(true)
    expect(degistiMi(bos, { ...bos, markaId: MARKA })).toBe(true)
    expect(degistiMi(bos, { ...bos, yeniMarka: true })).toBe(true)
    expect(degistiMi(bos, { ...bos, yeniMarkaAd: 'x' })).toBe(true)
    expect(degistiMi(bos, { ...bos, seriAciklama: 'x' })).toBe(true)
    expect(degistiMi(bos, { ...bos })).toBe(false)
  })

  describe('yeni marka ve seri açıklaması (URN-409 eki)', () => {
    const yeniMarkali = { ...dolu, markaId: '', yeniMarka: true, yeniMarkaAd: ' Yeni   Marka ' }

    it('yeni marka seçiliyse seri girdisi marka_id NULL + marka_ad taşır (ikisi birlikte gitmez); seçili markaId yok sayılır', () => {
      const s = eklemeHesabi(yeniMarkali)
      expect(s.hatalar).toEqual({})
      expect(s.seri).toEqual({ ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: null, marka_ad: 'Yeni   Marka', aciklama_tr: null })
      expect(eklemeHesabi({ ...yeniMarkali, markaId: MARKA }).seri).toMatchObject({ marka_id: null, marka_ad: 'Yeni   Marka' })
    })

    it('yeni marka seçiliyken marka adı zorunludur (MARKA_ZORUNLU false olsa da); boşluk zorunlu, 121 karakter geçersiz, 120 geçer', () => {
      for (const zorunlu of [true, false]) {
        expect(eklemeHesabi({ ...yeniMarkali, yeniMarkaAd: '   ' }, zorunlu).hatalar, String(zorunlu)).toEqual({ marka_ad: 'zorunlu' })
      }
      expect(eklemeHesabi({ ...yeniMarkali, yeniMarkaAd: 'm'.repeat(121) }).hatalar).toEqual({ marka_ad: 'gecersiz' })
      expect(eklemeHesabi({ ...yeniMarkali, yeniMarkaAd: 'm'.repeat(120) }).hatalar).toEqual({})
    })

    it('yeni marka kapalıyken marka adı yok sayılır (mevcut marka kazanır)', () => {
      expect(eklemeHesabi({ ...dolu, yeniMarkaAd: 'Artık' }).seri).toMatchObject({ marka_id: MARKA, marka_ad: null })
    })

    it('seri açıklaması kırpılıp gider; boş null; 4000 geçer, 4001 seri_aciklama gecersiz', () => {
      expect(eklemeHesabi({ ...dolu, seriAciklama: '  Sessiz seri.  ' }).seri).toMatchObject({ aciklama_tr: 'Sessiz seri.' })
      expect(eklemeHesabi({ ...dolu, seriAciklama: '   ' }).seri).toMatchObject({ aciklama_tr: null })
      expect(eklemeHesabi({ ...dolu, seriAciklama: 'a'.repeat(4000) }).hatalar).toEqual({})
      expect(eklemeHesabi({ ...dolu, seriAciklama: 'a'.repeat(4001) }).hatalar).toEqual({ seri_aciklama: 'gecersiz' })
    })

    it('yeni seri kapalıyken açıklama ve yeni marka yok sayılır (seri girdisi çıkmaz)', () => {
      const s = eklemeHesabi({ ...bos, kod: 'FAN-9', adTr: 'Fan', aileId: SERI, seriAciklama: 'x', yeniMarka: true, yeniMarkaAd: 'y' })
      expect(s.hatalar).toEqual({})
      expect(s.seri).toBeUndefined()
    })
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
