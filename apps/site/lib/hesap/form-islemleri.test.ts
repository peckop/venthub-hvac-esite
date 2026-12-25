// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  adresFormuKaydet,
  adresKaldir,
  adresVarsayilanYap,
  faturaProfiliFormuKaydet,
  faturaProfiliKaldir,
  faturaProfiliVarsayilanYap,
} from './form-islemleri'
import { bosAdresAlanlari, bosFaturaProfiliAlanlari, type AdresAlanlari, type FaturaProfiliAlanlari } from './form-dogrulama'
import { TUR_AD_KISITI } from './ortak'
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  kisitYaniti,
  sahteVeritabani,
  SIZINTI_METNI,
  sirali,
  yukAnahtarlari,
  yukDegeri,
} from './test-destek'

/**
 * Form işlemleri (STS-27): sunucu eyleminin DI'lı çekirdeği. Sözleşme: (1) girdi `unknown` gelir ve biçim doğrulanır
 * (fazladan alan, yanlış tip = reddedilir); (2) alan doğrulaması geçmezse AĞA ÇIKILMAZ (oturum bile sorulmaz); (3) servise
 * yalnız kırpılmış, isteğe bağlı boşları null yapılmış değerler gider; (4) sonuç serileştirilebilir ve satır VERİSİ taşımaz;
 * (5) fatura profilinde DB CHECK ihlali (23514) alan hatasına eşlenir (veri_hatasi değil).
 * Beklenen değerler elle yazılmıştır.
 */

// Kimlikler gerçek UUID (v4 biçimi): eylem kimliği z.uuid() ile doğrular, 'a-1' gibi dizgi artık reddedilir (aşağıda sınanır).
const ADRES_ID = '3f2b8c1e-5d4a-4b6f-9a1c-7e8d9f0a1b2c'
const YOK_ADRES_ID = '7a1d2c3e-8f90-4a1b-b2c3-d4e5f6071829'
const PROFIL_ID = 'c9d8e7f6-a5b4-4c3d-8e2f-1a0b9c8d7e6f'
const YOK_PROFIL_ID = '0b1c2d3e-4f50-4617-a829-3a4b5c6d7e8f'

const ZORUNLU = 'hs.k-adr-zorunlu'
const TUR_AD = 'hesap.fatura.hata.tur_ad'

const adresAlanlari = (ek: Partial<AdresAlanlari> = {}): AdresAlanlari => ({
  ...bosAdresAlanlari(),
  label: ' Ev ',
  full_name: 'Ayşe Kaya',
  phone: ' 05320000000 ',
  address_line: '  Gül Sk. 1  ',
  city: 'İstanbul',
  district: 'Kadıköy',
  ...ek,
})

const faturaAlanlari = (ek: Partial<FaturaProfiliAlanlari> = {}): FaturaProfiliAlanlari => ({
  ...bosFaturaProfiliAlanlari(),
  first_name: ' Ayşe ',
  last_name: 'Kaya',
  tax_number: '11111111111',
  // Vergi dairesi kurumsalda zorunludur (HB-45); bireyselde alan gizlidir ve sunucuya gitmeden boşaltılır.
  tax_office: 'Bornova',
  ...ek,
})

/** Yeni kayıt: INSERT, sahiplik okuması, başka satırların bayrağını kaldırma, hedefe atama (yeni profil varsayılan olur). Çağrı başına yeni sıra. */
const olusturYaniti = () => sirali(basari(PROFIL_SATIRI), basari({ id: PROFIL_ID }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true }))

const ADRES_SATIRI = { id: ADRES_ID, label: 'Ev', full_name: 'Ayşe Kaya', phone: null, address_line: 'Gül Sk. 1', city: 'İstanbul', district: 'Kadıköy', postal_code: null, country: 'TR', is_default_shipping: false, is_default_billing: false }
const PROFIL_SATIRI = { id: PROFIL_ID, profile_type: 'individual', first_name: 'Ayşe', last_name: 'Kaya', company_name: null, tax_number: '11111111111', tax_office: null, city: 'İstanbul', district: 'Kadıköy', address_line: 'Gül Sk. 1', is_default: false }

describe('adresFormuKaydet · doğrulama geçmezse ağa ÇIKILMAZ', () => {
  it('boş zorunlu alanlar: alan hataları döner, tablo çağrısı ve oturum sorusu YOK', async () => {
    const db = sahteVeritabani()
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: bosAdresAlanlari() })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { full_name: ZORUNLU, phone: ZORUNLU, address_line: ZORUNLU, city: ZORUNLU, district: ZORUNLU } })
    expect(db.cagrilar).toEqual([])
    expect(db.oturum.cagri).toBe(0)
  })

  it.each(['full_name', 'phone'] as const)('HB-30/31: %s boşsa sunucu da reddeder (istemciye güvenilmez), ağa çıkılmaz', async (alan) => {
    const db = sahteVeritabani()
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari({ [alan]: '  ' }) })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { [alan]: ZORUNLU } })
    expect(db.cagrilar).toEqual([])
  })

  it('güncellemede de aynı: id verilse bile boş zorunlu alan ağa çıkarmaz', async () => {
    const db = sahteVeritabani()
    const sonuc = await adresFormuKaydet(db.istemci, { id: ADRES_ID, alanlar: adresAlanlari({ city: ' ' }) })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { city: ZORUNLU } })
    expect(db.cagrilar).toEqual([])
  })
})

describe('adresFormuKaydet · girdi biçimi sunucuda doğrulanır (istemciye güvenilmez)', () => {
  it.each([
    ['girdi nesne değil', 'merhaba'],
    ['alanlar yok', {}],
    ['alan tipi yanlış (sayı)', { alanlar: { ...adresAlanlari(), city: 34 } }],
    ['bayrak tipi yanlış (dizge)', { alanlar: { ...adresAlanlari(), is_default_billing: 'true' } }],
    ['eksik alan', { alanlar: { label: '', city: 'x' } }],
    ['fazladan alan: user_id sızdırma denemesi', { alanlar: { ...adresAlanlari(), user_id: 'baskasi' } }],
    ['fazladan üst alan', { alanlar: adresAlanlari(), tenant_id: 'x' }],
    ['id tipi yanlış', { id: 5, alanlar: adresAlanlari() }],
    ['id boş dizge', { id: '', alanlar: adresAlanlari() }],
  ])('%s → gecersiz_girdi, ağa çıkılmaz', async (_ad, girdi) => {
    const db = sahteVeritabani()
    expect(await adresFormuKaydet(db.istemci, girdi)).toEqual({ tur: 'hata', kod: 'gecersiz_girdi', sozlukAnahtari: 'hesap.hata.gecersiz_girdi' })
    expect(db.cagrilar).toEqual([])
    expect(db.oturum.cagri).toBe(0)
  })
})

describe('adresFormuKaydet · servise giden değerler', () => {
  it('yeni adres: alanlar kırpılır, boş isteğe bağlılar null olur, yük yalnız sözleşmedeki anahtarları taşır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })
    expect(sonuc).toEqual({ tur: 'tamam' })
    const ekleme = bul(db.cagrilar, 'user_addresses', 'insert')
    expect(yukDegeri(ekleme, 'user_id')).toBe('u-1')
    expect(yukDegeri(ekleme, 'label')).toBe('Ev')
    expect(yukDegeri(ekleme, 'full_name')).toBe('Ayşe Kaya')
    expect(yukDegeri(ekleme, 'phone')).toBe('05320000000')
    expect(yukDegeri(ekleme, 'address_line')).toBe('Gül Sk. 1')
    expect(yukDegeri(ekleme, 'city')).toBe('İstanbul')
    expect(yukDegeri(ekleme, 'district')).toBe('Kadıköy')
    expect(yukDegeri(ekleme, 'is_default_shipping')).toBe(false)
    expect(yukDegeri(ekleme, 'is_default_billing')).toBe(false)
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update')).toEqual([])
  })

  it('sonuç satır verisi taşımaz (yalnız tur): kişisel veri eylem yanıtına girmez', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })
    expect(Object.keys(sonuc)).toEqual(['tur'])
    expect(JSON.stringify(sonuc)).not.toContain('Ayşe')
  })

  it('varsayılan teslimat işaretliyse satır önce bayraksız yazılır, sonra servis bayrağı atar (INSERT yükünde true yok)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI), basari({ id: ADRES_ID }), basari([]), basari({ ...ADRES_SATIRI, is_default_shipping: true })) })
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari({ is_default_shipping: true }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    expect(yukDegeri(bul(db.cagrilar, 'user_addresses', 'insert'), 'is_default_shipping')).toBe(false)
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update').map((k) => k.yuk)).toEqual([{ is_default_shipping: false }, { is_default_shipping: true }])
  })

  it('düzenleme: id ile güncellenir, süzgeç id ve oturum kullanıcısıdır, yama sözleşme anahtarlarıyla sınırlıdır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    const sonuc = await adresFormuKaydet(db.istemci, { id: ADRES_ID, alanlar: adresAlanlari({ phone: ' 0532 ' }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    const guncelleme = bul(db.cagrilar, 'user_addresses', 'update')
    expect(guncelleme?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: ADRES_ID },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(yukDegeri(guncelleme, 'phone')).toBe('0532')
    expect(yukAnahtarlari(guncelleme)).not.toContain('user_id')
    expect(yukAnahtarlari(guncelleme)).not.toContain('tenant_id')
    expect(bul(db.cagrilar, 'user_addresses', 'insert')).toBeUndefined()
  })

  it('düzenlemede varsayılan işareti kaldırılırsa yamada false gider', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    await adresFormuKaydet(db.istemci, { id: ADRES_ID, alanlar: adresAlanlari({ is_default_shipping: false, is_default_billing: false }) })
    const guncelleme = bul(db.cagrilar, 'user_addresses', 'update')
    expect(yukDegeri(guncelleme, 'is_default_shipping')).toBe(false)
    expect(yukDegeri(guncelleme, 'is_default_billing')).toBe(false)
  })
})

describe('adresFormuKaydet · hata yolları servisten aynen (ham mesaj sızmaz)', () => {
  it.each([
    ['oturum yok', { kullanici: null }, 'oturum_yok'],
    ['oturum sunucusuna ulaşılamadı', { oturumFirlat: true }, 'ag_hatasi'],
    ['RLS reddi', { yanit: () => dbHatasi('42501', 403) }, 'yetki_yok'],
    ['ağ koptu (durum 0)', { yanit: () => agYaniti() }, 'ag_hatasi'],
    ['beklenmeyen veri hatası', { yanit: () => dbHatasi('XX000', 500) }, 'veri_hatasi'],
  ] as const)('yeni adres: %s → %s', async (_ad, secenek, kod) => {
    const db = sahteVeritabani(secenek)
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })
    expect(sonuc).toMatchObject({ tur: 'hata', kod })
    expect(JSON.stringify(sonuc)).not.toContain('ayse@example.com')
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('düzenlemede satır yok ya da RLS gizledi: bulunamadi', async () => {
    const db = sahteVeritabani({ yanit: () => basari(null) })
    expect(await adresFormuKaydet(db.istemci, { id: YOK_ADRES_ID, alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
  })

  it('CHECK kısıtı (23514) adreste de alan hatası değil, girdi hatasıdır (gecersiz_girdi)', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    expect(await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
  })
})

describe('adresKaldir ve adresVarsayilanYap', () => {
  it('kaldır: satır id ve oturum kullanıcısı süzgeciyle silinir; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: ADRES_ID }])) })
    expect(await adresKaldir(db.istemci, ADRES_ID)).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_addresses', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: ADRES_ID },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
  })

  it('kaldır: hiç satır silinmediyse bulunamadi; boş ya da dizge olmayan id ağa çıkarmaz', async () => {
    const yok = sahteVeritabani({ yanit: sirali(basari([])) })
    expect(await adresKaldir(yok.istemci, YOK_ADRES_ID)).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
    for (const kotu of ['', '  ', 5, null, undefined, {}]) {
      const db = sahteVeritabani()
      expect(await adresKaldir(db.istemci, kotu)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
      expect(db.cagrilar).toEqual([])
    }
  })

  it('varsayılan yap: sahiplik doğrulanır, başka satırın bayrağı kaldırılır, hedefe atanır; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: ADRES_ID }), basari([]), basari(ADRES_SATIRI)) })
    expect(await adresVarsayilanYap(db.istemci, 'billing', ADRES_ID)).toEqual({ tur: 'tamam' })
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update').map((k) => k.yuk)).toEqual([{ is_default_billing: false }, { is_default_billing: true }])
  })

  it('varsayılan yap: tür shipping ya da billing dışında ise ağa çıkılmaz', async () => {
    for (const kotu of ['x', '', 1, null, undefined]) {
      const db = sahteVeritabani()
      expect(await adresVarsayilanYap(db.istemci, kotu, ADRES_ID)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
      expect(db.cagrilar).toEqual([])
    }
  })
})

describe('faturaProfiliFormuKaydet · doğrulama geçmezse ağa ÇIKILMAZ (tür-ad tutarlılığı dahil)', () => {
  it.each([
    ['bireysel: soyad boş', { last_name: '  ' }, { last_name: ZORUNLU }],
    ['kurumsal: unvan boş (ad soyad dolu olsa da)', { profile_type: 'corporate', company_name: '' }, { company_name: ZORUNLU }],
    ['HB-45 kurumsal: vergi dairesi boş (sunucu da reddeder)', { profile_type: 'corporate', company_name: 'A.Ş.', tax_number: '1111111111', tax_office: ' ' }, { tax_office: ZORUNLU }],
  ] as const)('%s', async (_ad, ek, beklenen) => {
    const db = sahteVeritabani()
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari(ek) })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: beklenen })
    expect(db.cagrilar).toEqual([])
    expect(db.oturum.cagri).toBe(0)
  })

  it('fazladan alan, yanlış tip ve geçersiz tür reddedilir (gecersiz_girdi)', async () => {
    for (const girdi of [
      { alanlar: { ...faturaAlanlari(), user_id: 'baskasi' } },
      { alanlar: { ...faturaAlanlari(), tax_number: 111 } },
      { alanlar: { ...faturaAlanlari(), profile_type: 'ticari' } },
      // Adres, ülke ve varsayılan alanı formda YOK (STS-82): ham istekle gelirse katı şema reddeder, istemci bunları yazamaz.
      { alanlar: { ...faturaAlanlari(), is_default: true } },
      { alanlar: { ...faturaAlanlari(), country: 'DE' } },
      { alanlar: { ...faturaAlanlari(), city: 'İstanbul' } },
      { alanlar: { ...faturaAlanlari(), address_line: 'Gül Sk. 1' } },
      { alanlar: faturaAlanlari(), id: '' },
      null,
    ]) {
      const db = sahteVeritabani()
      expect(await faturaProfiliFormuKaydet(db.istemci, girdi)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
      expect(db.cagrilar).toEqual([])
    }
  })
})

describe('faturaProfiliFormuKaydet · servise giden değerler', () => {
  it('bireysel profilde dolu vergi dairesi (doğrudan çağrı, gizli alan) sunucuda null yazılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI), basari({ id: PROFIL_ID }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari({ tax_office: 'Bornova VD' }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    expect(yukDegeri(bul(db.cagrilar, 'user_invoice_profiles', 'insert'), 'tax_office')).toBeNull()
  })

  it('yeni bireysel profil: kırpılır, firma unvanı null, vergi dairesi boşsa null; adres null, ülke TR (servis varsayılanı); ilk kayıt varsayılan olur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI), basari({ id: PROFIL_ID }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari({ company_name: 'Eski Unvan', tax_office: '' }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    const ekleme = bul(db.cagrilar, 'user_invoice_profiles', 'insert')
    expect(yukDegeri(ekleme, 'user_id')).toBe('u-1')
    expect(yukDegeri(ekleme, 'profile_type')).toBe('individual')
    expect(yukDegeri(ekleme, 'first_name')).toBe('Ayşe')
    expect(yukDegeri(ekleme, 'last_name')).toBe('Kaya')
    expect(yukDegeri(ekleme, 'company_name')).toBeNull()
    expect(yukDegeri(ekleme, 'tax_number')).toBe('11111111111')
    expect(yukDegeri(ekleme, 'tax_office')).toBeNull()
    expect(yukDegeri(ekleme, 'country')).toBe('TR')
    expect(yukDegeri(ekleme, 'city')).toBeNull()
    expect(yukDegeri(ekleme, 'district')).toBeNull()
    expect(yukDegeri(ekleme, 'address_line')).toBeNull()
    // Servis INSERT'te bayrağı hiç true yazmaz; önce başka satırların bayrağı kaldırılır, sonra yeni kayıt varsayılan atanır.
    expect(yukDegeri(ekleme, 'is_default')).toBe(false)
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update').map((k) => k.yuk)).toEqual([{ is_default: false }, { is_default: true }])
  })

  it('yeni kurumsal profil: ad soyad null, unvan ve vergi dairesi yazılır', async () => {
    const db = sahteVeritabani({ yanit: olusturYaniti() })
    await faturaProfiliFormuKaydet(db.istemci, {
      alanlar: faturaAlanlari({ profile_type: 'corporate', company_name: ' Örnek A.Ş. ', tax_number: '1111111111', tax_office: ' Bornova ' }),
    })
    const ekleme = bul(db.cagrilar, 'user_invoice_profiles', 'insert')
    expect(yukDegeri(ekleme, 'profile_type')).toBe('corporate')
    expect(yukDegeri(ekleme, 'company_name')).toBe('Örnek A.Ş.')
    expect(yukDegeri(ekleme, 'first_name')).toBeNull()
    expect(yukDegeri(ekleme, 'last_name')).toBeNull()
    expect(yukDegeri(ekleme, 'tax_office')).toBe('Bornova')
  })

  it('yeni kayıt varsayılan atanır; sonuç yalnız tur (kişisel veri yanıta girmez)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI), basari({ id: PROFIL_ID }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })
    expect(sonuc).toEqual({ tur: 'tamam' })
    expect(Object.keys(sonuc)).toEqual(['tur'])
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['insert', 'select', 'update', 'update'])
  })

  it('düzenlemede yama yalnız ad, vergi ve tür alanlarını taşır: adres, ülke ve varsayılan bayrağı yamada YOK (kayıtlı adres korunur)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI)) })
    await faturaProfiliFormuKaydet(db.istemci, { id: PROFIL_ID, alanlar: faturaAlanlari() })
    const guncelleme = bul(db.cagrilar, 'user_invoice_profiles', 'update')
    expect(Object.keys(guncelleme?.yuk ?? {}).sort()).toEqual(['company_name', 'first_name', 'last_name', 'profile_type', 'tax_number', 'tax_office'])
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(1)
  })

  it('düzenleme: id ve oturum kullanıcısı süzgeci; tür yamada olduğu için satırın türü ayrıca okunmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI)) })
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: PROFIL_ID, alanlar: faturaAlanlari() })).toEqual({ tur: 'tamam' })
    const guncelleme = bul(db.cagrilar, 'user_invoice_profiles', 'update')
    expect(guncelleme?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: PROFIL_ID },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(yukDegeri(guncelleme, 'profile_type')).toBe('individual')
    expect(yukDegeri(guncelleme, 'company_name')).toBeNull()
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'select')).toEqual([])
  })
})

describe('faturaProfiliFormuKaydet · tür-ad CHECK ihlali (23514 + bilinen KISIT ADI, ALT-289) alan hatasına eşlenir', () => {
  it('bireysel profilde: ad ve soyad alanları tür-ad hatası alır (veri_hatasi DEĞİL)', async () => {
    const db = sahteVeritabani({ yanit: () => kisitYaniti(TUR_AD_KISITI) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { first_name: TUR_AD, last_name: TUR_AD } })
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
    expect(JSON.stringify(sonuc)).not.toContain('ayse@example.com')
  })

  it('kurumsal profilde: firma unvanı alanı tür-ad hatası alır', async () => {
    const db = sahteVeritabani({ yanit: () => kisitYaniti(TUR_AD_KISITI) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, {
      alanlar: faturaAlanlari({ profile_type: 'corporate', company_name: 'Örnek A.Ş.' }),
    })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { company_name: TUR_AD } })
  })

  it('güncellemede de aynı eşleme', async () => {
    const db = sahteVeritabani({ yanit: () => kisitYaniti(TUR_AD_KISITI) })
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: PROFIL_ID, alanlar: faturaAlanlari() })).toMatchObject({
      tur: 'alan_hatasi',
      alanlar: { first_name: TUR_AD },
    })
  })

  it.each([
    ['bilinmeyen başka CHECK kısıtı', kisitYaniti('user_invoice_profiles_baska_check')],
    ['kısıt adı iletide yok (yalnız kod 23514)', dbHatasi('23514')],
    [
      'kısıt adı yalnız ayrıntıda (satır verisi içinde, kullanıcı taklit edebilir)',
      { data: null, error: { message: SIZINTI_METNI, code: '23514', details: `Failing row contains (violates check constraint "${TUR_AD_KISITI}")` }, status: 400 },
    ],
  ])('%s: gecersiz_girdi döner ama HİÇBİR alana bağlanmaz (alan_hatasi değil)', async (_ad, yanit) => {
    const db = sahteVeritabani({ yanit: () => yanit })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })
    expect(sonuc).toEqual({ tur: 'hata', kod: 'gecersiz_girdi', sozlukAnahtari: 'hesap.hata.gecersiz_girdi' })
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('aynı kısıt başka tablodan (adres) gelse de adres formunda alana bağlanmaz', async () => {
    const db = sahteVeritabani({ yanit: () => kisitYaniti(TUR_AD_KISITI) })
    expect(await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
  })

  it('başka veritabanı hataları eşlenmez: tekillik 23505 ve NOT NULL 23502 veri_hatasi kalır', async () => {
    for (const kod of ['23505', '23502']) {
      const db = sahteVeritabani({ yanit: () => dbHatasi(kod) })
      expect(await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })).toEqual({ tur: 'hata', kod: 'veri_hatasi', sozlukAnahtari: 'hesap.hata.genel' })
    }
  })
})

describe('faturaProfiliFormuKaydet · hata yolları servisten aynen', () => {
  it.each([
    ['oturum yok', { kullanici: null }, 'oturum_yok'],
    ['RLS reddi', { yanit: () => dbHatasi('42501', 403) }, 'yetki_yok'],
    ['ağ koptu', { yanit: () => agYaniti() }, 'ag_hatasi'],
  ] as const)('%s → %s', async (_ad, secenek, kod) => {
    const db = sahteVeritabani(secenek)
    expect(await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })).toMatchObject({ tur: 'hata', kod })
  })

  it('düzenlemede satır yok: bulunamadi', async () => {
    const db = sahteVeritabani({ yanit: () => basari(null) })
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: YOK_PROFIL_ID, alanlar: faturaAlanlari() })).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
  })
})

describe('faturaProfiliKaldir ve faturaProfiliVarsayilanYap', () => {
  it('kaldır: id ve oturum kullanıcısı süzgeciyle silinir; yok ise bulunamadi; kötü id ağa çıkarmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: PROFIL_ID }])) })
    expect(await faturaProfiliKaldir(db.istemci, PROFIL_ID)).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: PROFIL_ID },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(await faturaProfiliKaldir(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, YOK_PROFIL_ID)).toMatchObject({ kod: 'bulunamadi' })
    const kotu = sahteVeritabani()
    expect(await faturaProfiliKaldir(kotu.istemci, 7)).toMatchObject({ kod: 'gecersiz_girdi' })
    expect(kotu.cagrilar).toEqual([])
  })

  it('varsayılan yap: sahiplik, bayrak kaldır, ata; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: PROFIL_ID }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    expect(await faturaProfiliVarsayilanYap(db.istemci, PROFIL_ID)).toEqual({ tur: 'tamam' })
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update').map((k) => k.yuk)).toEqual([{ is_default: false }, { is_default: true }])
  })
})

describe('girdi sınırları (güvenlik incelemesi #2970 a): sınırda geçer, bir fazlası ağa çıkmadan reddedilir', () => {
  const adresSiniri = [
    ['label', 50],
    ['full_name', 300],
    ['phone', 32],
    ['address_line', 300],
    ['city', 100],
    ['district', 100],
  ] as const

  it.each(adresSiniri)('adres %s: %i karakter kabul, bir fazlası gecersiz_girdi', async (alan, sinir) => {
    const kabul = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    expect(await adresFormuKaydet(kabul.istemci, { alanlar: adresAlanlari({ [alan]: 'a'.repeat(sinir) }) })).toEqual({ tur: 'tamam' })
    const red = sahteVeritabani()
    expect(await adresFormuKaydet(red.istemci, { alanlar: adresAlanlari({ [alan]: 'a'.repeat(sinir + 1) }) })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(red.cagrilar).toEqual([])
    expect(red.oturum.cagri).toBe(0)
  })

  const faturaSiniri = [
    ['first_name', 300],
    ['last_name', 300],
    ['tax_office', 100],
  ] as const

  it.each(faturaSiniri)('fatura %s: %i karakter kabul, bir fazlası gecersiz_girdi', async (alan, sinir) => {
    // tax_office bireyselde gizlidir ve servise gitmez; sınır yine de uygulanır (ham istek gizli alana uzun metin yazamaz).
    const kabul = sahteVeritabani({ yanit: olusturYaniti() })
    expect(await faturaProfiliFormuKaydet(kabul.istemci, { alanlar: faturaAlanlari({ [alan]: 'a'.repeat(sinir) }) })).toEqual({ tur: 'tamam' })
    const red = sahteVeritabani()
    expect(await faturaProfiliFormuKaydet(red.istemci, { alanlar: faturaAlanlari({ [alan]: 'a'.repeat(sinir + 1) }) })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(red.cagrilar).toEqual([])
  })

  it('firma unvanı 300 kabul, 301 red', async () => {
    const kabul = sahteVeritabani({ yanit: olusturYaniti() })
    expect(await faturaProfiliFormuKaydet(kabul.istemci, { alanlar: faturaAlanlari({ profile_type: 'corporate', company_name: 'a'.repeat(300), tax_number: '1111111111' }) })).toEqual({ tur: 'tamam' })
    const red = sahteVeritabani()
    expect(await faturaProfiliFormuKaydet(red.istemci, { alanlar: faturaAlanlari({ profile_type: 'corporate', company_name: 'a'.repeat(301), tax_number: '1111111111' }) })).toMatchObject({ kod: 'gecersiz_girdi' })
    expect(red.cagrilar).toEqual([])
  })

  it('sınır KIRPILMIŞ değere uygulanır: kenar boşluğu sınırı aşırtmaz (istemci doğrulamasıyla aynı ölçüt)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    expect(await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari({ city: `  ${'a'.repeat(100)}  ` }) })).toEqual({ tur: 'tamam' })
    expect(yukDegeri(bul(db.cagrilar, 'user_addresses', 'insert'), 'city')).toBe('a'.repeat(100))
  })

  it('sonuç sınır aşımında yalnız hata birleşimidir: gönderilen uzun metin sonuca yansımaz', async () => {
    const sonuc = await adresFormuKaydet(sahteVeritabani().istemci, { alanlar: adresAlanlari({ address_line: 'x'.repeat(5000) }) })
    expect(JSON.stringify(sonuc).length).toBeLessThan(200)
  })
})

describe('kimlik UUID olmalı (güvenlik incelemesi #2970 c): dizge kimlik ağa çıkmadan reddedilir', () => {
  const KOTU = ['a-1', '123', 'DROP TABLE', '3f2b8c1e-5d4a-4b6f-9a1c-7e8d9f0a1b2', '3f2b8c1e5d4a4b6f9a1c7e8d9f0a1b2c', `${ADRES_ID}x`, ' ']

  it.each(KOTU)('adres kaydet id=%j', async (id) => {
    const db = sahteVeritabani()
    expect(await adresFormuKaydet(db.istemci, { id, alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(db.cagrilar).toEqual([])
  })

  it.each(KOTU)('fatura kaydet id=%j', async (id) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliFormuKaydet(db.istemci, { id, alanlar: faturaAlanlari() })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(db.cagrilar).toEqual([])
  })

  it.each(KOTU)('kaldır ve varsayılan yap id=%j (dört işlev)', async (id) => {
    const db = sahteVeritabani()
    for (const sonuc of [
      await adresKaldir(db.istemci, id),
      await adresVarsayilanYap(db.istemci, 'shipping', id),
      await faturaProfiliKaldir(db.istemci, id),
      await faturaProfiliVarsayilanYap(db.istemci, id),
    ]) {
      expect(sonuc).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    }
    expect(db.cagrilar).toEqual([])
  })

  it('büyük harfli UUID de geçerlidir (biçim sınaması, hex harf boyutu ayırmaz)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: ADRES_ID }])) })
    expect(await adresKaldir(db.istemci, ADRES_ID.toUpperCase())).toEqual({ tur: 'tamam' })
  })
})

describe('vergi no yalnız rakam, sunucuda da (güvenlik incelemesi #2970 c): biçim alan hatasıdır, ağa çıkılmaz', () => {
  it.each([
    ['bireysel 10 hane', { tax_number: '1111111111' }, 'hf.h-tckn'],
    ['bireysel harfli', { tax_number: '1111111111a' }, 'hf.h-tckn'],
    ['kurumsal 9 hane', { profile_type: 'corporate', company_name: 'A.Ş.', tax_number: '111111111' }, 'hesap.fatura.hata.vkn'],
    ['kurumsal harfli', { profile_type: 'corporate', company_name: 'A.Ş.', tax_number: 'abcdefghij' }, 'hesap.fatura.hata.vkn'],
  ] as const)('%s', async (_ad, ek, anahtar) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari(ek) })).toEqual({ tur: 'alan_hatasi', alanlar: { tax_number: anahtar } })
    expect(db.cagrilar).toEqual([])
  })

  it('12 hane ham istekte zod sınırına (11) takılır: genel gecersiz_girdi, ağa çıkılmaz (arayüz bunu istemcide alan hatası olarak gösterir)', async () => {
    const db = sahteVeritabani()
    expect(await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari({ tax_number: '111111111111' }) })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
    expect(db.cagrilar).toEqual([])
  })

  it('kurumsal 10 ve 11 hane (şahıs firması) geçer; bireysel 11 hane geçer', async () => {
    for (const ek of [
      { profile_type: 'corporate', company_name: 'A.Ş.', tax_number: '1111111111' },
      { profile_type: 'corporate', company_name: 'A.Ş.', tax_number: '11111111111' },
      { tax_number: '11111111111' },
    ] as const) {
      const db = sahteVeritabani({ yanit: olusturYaniti() })
      expect(await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari(ek) })).toEqual({ tur: 'tamam' })
    }
  })
})
