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
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  sahteVeritabani,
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

const ZORUNLU = 'hs.k-adr-zorunlu'
const TUR_AD = 'hesap.fatura.hata.tur_ad'
const ULKE = 'hesap.fatura.hata.ulke'

const adresAlanlari = (ek: Partial<AdresAlanlari> = {}): AdresAlanlari => ({
  ...bosAdresAlanlari(),
  label: ' Ev ',
  full_name: 'Ayşe Kaya',
  phone: '',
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
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
  ...ek,
})

const ADRES_SATIRI = { id: 'a-1', label: 'Ev', full_name: 'Ayşe Kaya', phone: null, address_line: 'Gül Sk. 1', city: 'İstanbul', district: 'Kadıköy', postal_code: null, country: 'TR', is_default_shipping: false, is_default_billing: false }
const PROFIL_SATIRI = { id: 'p-1', profile_type: 'individual', first_name: 'Ayşe', last_name: 'Kaya', company_name: null, tax_number: '11111111111', tax_office: null, city: 'İstanbul', district: 'Kadıköy', address_line: 'Gül Sk. 1', is_default: false }

describe('adresFormuKaydet · doğrulama geçmezse ağa ÇIKILMAZ', () => {
  it('boş zorunlu alanlar: alan hataları döner, tablo çağrısı ve oturum sorusu YOK', async () => {
    const db = sahteVeritabani()
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: bosAdresAlanlari() })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { address_line: ZORUNLU, city: ZORUNLU, district: ZORUNLU } })
    expect(db.cagrilar).toEqual([])
    expect(db.oturum.cagri).toBe(0)
  })

  it('güncellemede de aynı: id verilse bile boş zorunlu alan ağa çıkarmaz', async () => {
    const db = sahteVeritabani()
    const sonuc = await adresFormuKaydet(db.istemci, { id: 'a-1', alanlar: adresAlanlari({ city: ' ' }) })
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
    expect(yukDegeri(ekleme, 'phone')).toBeNull()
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
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI), basari({ id: 'a-1' }), basari([]), basari({ ...ADRES_SATIRI, is_default_shipping: true })) })
    const sonuc = await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari({ is_default_shipping: true }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    expect(yukDegeri(bul(db.cagrilar, 'user_addresses', 'insert'), 'is_default_shipping')).toBe(false)
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update').map((k) => k.yuk)).toEqual([{ is_default_shipping: false }, { is_default_shipping: true }])
  })

  it('düzenleme: id ile güncellenir, süzgeç id ve oturum kullanıcısıdır, yama sözleşme anahtarlarıyla sınırlıdır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    const sonuc = await adresFormuKaydet(db.istemci, { id: 'a-1', alanlar: adresAlanlari({ phone: ' 0532 ' }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    const guncelleme = bul(db.cagrilar, 'user_addresses', 'update')
    expect(guncelleme?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-1' },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(yukDegeri(guncelleme, 'phone')).toBe('0532')
    expect(yukAnahtarlari(guncelleme)).not.toContain('user_id')
    expect(yukAnahtarlari(guncelleme)).not.toContain('tenant_id')
    expect(bul(db.cagrilar, 'user_addresses', 'insert')).toBeUndefined()
  })

  it('düzenlemede varsayılan işareti kaldırılırsa yamada false gider', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(ADRES_SATIRI)) })
    await adresFormuKaydet(db.istemci, { id: 'a-1', alanlar: adresAlanlari({ is_default_shipping: false, is_default_billing: false }) })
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
    expect(await adresFormuKaydet(db.istemci, { id: 'a-9', alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
  })

  it('CHECK kısıtı (23514) adreste de alan hatası değil, girdi hatasıdır (gecersiz_girdi)', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    expect(await adresFormuKaydet(db.istemci, { alanlar: adresAlanlari() })).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
  })
})

describe('adresKaldir ve adresVarsayilanYap', () => {
  it('kaldır: satır id ve oturum kullanıcısı süzgeciyle silinir; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: 'a-1' }])) })
    expect(await adresKaldir(db.istemci, 'a-1')).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_addresses', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-1' },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
  })

  it('kaldır: hiç satır silinmediyse bulunamadi; boş ya da dizge olmayan id ağa çıkarmaz', async () => {
    const yok = sahteVeritabani({ yanit: sirali(basari([])) })
    expect(await adresKaldir(yok.istemci, 'a-9')).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
    for (const kotu of ['', '  ', 5, null, undefined, {}]) {
      const db = sahteVeritabani()
      expect(await adresKaldir(db.istemci, kotu)).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
      expect(db.cagrilar).toEqual([])
    }
  })

  it('varsayılan yap: sahiplik doğrulanır, başka satırın bayrağı kaldırılır, hedefe atanır; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), basari([]), basari(ADRES_SATIRI)) })
    expect(await adresVarsayilanYap(db.istemci, 'billing', 'a-1')).toEqual({ tur: 'tamam' })
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update').map((k) => k.yuk)).toEqual([{ is_default_billing: false }, { is_default_billing: true }])
  })

  it('varsayılan yap: tür shipping ya da billing dışında ise ağa çıkılmaz', async () => {
    for (const kotu of ['x', '', 1, null, undefined]) {
      const db = sahteVeritabani()
      expect(await adresVarsayilanYap(db.istemci, kotu, 'a-1')).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi' })
      expect(db.cagrilar).toEqual([])
    }
  })
})

describe('faturaProfiliFormuKaydet · doğrulama geçmezse ağa ÇIKILMAZ (ülke kodu ve tür-ad tutarlılığı dahil)', () => {
  it.each([
    ['ülke boş', { country: '' }, { country: ULKE }],
    ['ülke küçük harf', { country: 'tr' }, { country: ULKE }],
    ['ülke uzun ad', { country: 'Turkey' }, { country: ULKE }],
    ['bireysel: soyad boş', { last_name: '  ' }, { last_name: ZORUNLU }],
    ['kurumsal: unvan boş (ad soyad dolu olsa da)', { profile_type: 'corporate', company_name: '' }, { company_name: ZORUNLU }],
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
      { alanlar: { ...faturaAlanlari(), is_default: 'evet' } },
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
  it('yeni bireysel profil: kırpılır, firma unvanı null, vergi dairesi boşsa null, ülke kırpılmış TR', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI)) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari({ country: ' TR ', company_name: 'Eski Unvan' }) })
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
    expect(yukDegeri(ekleme, 'is_default')).toBe(false)
  })

  it('yeni kurumsal profil: ad soyad null, unvan ve vergi dairesi yazılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI)) })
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

  it('varsayılan işaretliyse satır önce bayraksız yazılır, sonra servis atar; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI), basari({ id: 'p-1' }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari({ is_default: true }) })
    expect(sonuc).toEqual({ tur: 'tamam' })
    expect(Object.keys(sonuc)).toEqual(['tur'])
    expect(yukDegeri(bul(db.cagrilar, 'user_invoice_profiles', 'insert'), 'is_default')).toBe(false)
  })

  it('düzenleme: id ve oturum kullanıcısı süzgeci; tür yamada olduğu için satırın türü ayrıca okunmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROFIL_SATIRI)) })
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: 'p-1', alanlar: faturaAlanlari() })).toEqual({ tur: 'tamam' })
    const guncelleme = bul(db.cagrilar, 'user_invoice_profiles', 'update')
    expect(guncelleme?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'p-1' },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(yukDegeri(guncelleme, 'profile_type')).toBe('individual')
    expect(yukDegeri(guncelleme, 'company_name')).toBeNull()
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'select')).toEqual([])
  })
})

describe('faturaProfiliFormuKaydet · DB CHECK ihlali (23514, STS-25) alan hatasına eşlenir', () => {
  it('bireysel profilde: ad ve soyad alanları tür-ad hatası alır (veri_hatasi DEĞİL)', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, { alanlar: faturaAlanlari() })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { first_name: TUR_AD, last_name: TUR_AD } })
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
    expect(JSON.stringify(sonuc)).not.toContain('ayse@example.com')
  })

  it('kurumsal profilde: firma unvanı alanı tür-ad hatası alır', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    const sonuc = await faturaProfiliFormuKaydet(db.istemci, {
      alanlar: faturaAlanlari({ profile_type: 'corporate', company_name: 'Örnek A.Ş.' }),
    })
    expect(sonuc).toEqual({ tur: 'alan_hatasi', alanlar: { company_name: TUR_AD } })
  })

  it('güncellemede de aynı eşleme', async () => {
    const db = sahteVeritabani({ yanit: () => dbHatasi('23514') })
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: 'p-1', alanlar: faturaAlanlari() })).toMatchObject({
      tur: 'alan_hatasi',
      alanlar: { first_name: TUR_AD },
    })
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
    expect(await faturaProfiliFormuKaydet(db.istemci, { id: 'p-9', alanlar: faturaAlanlari() })).toMatchObject({ tur: 'hata', kod: 'bulunamadi' })
  })
})

describe('faturaProfiliKaldir ve faturaProfiliVarsayilanYap', () => {
  it('kaldır: id ve oturum kullanıcısı süzgeciyle silinir; yok ise bulunamadi; kötü id ağa çıkarmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: 'p-1' }])) })
    expect(await faturaProfiliKaldir(db.istemci, 'p-1')).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'p-1' },
      { tur: 'eq', kolon: 'user_id', deger: 'u-1' },
    ])
    expect(await faturaProfiliKaldir(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, 'p-9')).toMatchObject({ kod: 'bulunamadi' })
    const kotu = sahteVeritabani()
    expect(await faturaProfiliKaldir(kotu.istemci, 7)).toMatchObject({ kod: 'gecersiz_girdi' })
    expect(kotu.cagrilar).toEqual([])
  })

  it('varsayılan yap: sahiplik, bayrak kaldır, ata; sonuç yalnız tur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' }), basari([]), basari({ ...PROFIL_SATIRI, is_default: true })) })
    expect(await faturaProfiliVarsayilanYap(db.istemci, 'p-1')).toEqual({ tur: 'tamam' })
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update').map((k) => k.yuk)).toEqual([{ is_default: false }, { is_default: true }])
  })
})
