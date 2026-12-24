// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  ADRES_ZORUNLU_ALANLAR,
  ALAN_SINIRLARI,
  FORM_HATA_ANAHTARLARI,
  adresDogrula,
  bosAdresAlanlari,
  bosFaturaProfiliAlanlari,
  faturaProfiliDogrula,
  gorunurFaturaAlanlari,
  ulkeKoduGecerliMi,
  type AdresAlanlari,
  type FaturaProfiliAlanlari,
} from './form-dogrulama'

/**
 * Hesabım formlarının SAF doğrulaması (STS-27). İstemci formu göndermeden önce çağırır; sunucu eylemi aynı işlevi yeniden
 * çağırır (istemciye güvenilmez). Beklenen DEĞERLER elle yazılmıştır: anahtar adları ve hangi alanın zorunlu olduğu kopyalanmaz.
 * Kurallar servislerle (adres.ts, fatura-profili.ts) aynı çekirdeği korur: zorunlu alanlar boşsa ağa çıkılmaz.
 */

const ZORUNLU = 'hs.k-adr-zorunlu'
const ULKE = 'hesap.fatura.hata.ulke'

const adres = (ek: Partial<AdresAlanlari> = {}): AdresAlanlari => ({
  ...bosAdresAlanlari(),
  full_name: 'Ayşe Kaya',
  phone: '05320000000',
  address_line: 'Atatürk Cad. No 5',
  city: 'İzmir',
  district: 'Bornova',
  ...ek,
})

const bireysel = (ek: Partial<FaturaProfiliAlanlari> = {}): FaturaProfiliAlanlari => ({
  ...bosFaturaProfiliAlanlari(),
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Yılmaz',
  tax_number: '11111111111',
  city: 'İzmir',
  district: 'Bornova',
  address_line: 'Atatürk Cad. No 5',
  country: 'TR',
  ...ek,
})

const kurumsal = (ek: Partial<FaturaProfiliAlanlari> = {}): FaturaProfiliAlanlari => ({
  ...bireysel(),
  profile_type: 'corporate',
  first_name: '',
  last_name: '',
  company_name: 'Örnek Havalandırma A.Ş.',
  tax_number: '1111111111',
  tax_office: 'Bornova',
  ...ek,
})

describe('FORM_HATA_ANAHTARLARI · sözlük anahtarları elle sabit', () => {
  it('zorunlu ve T.C. kimlik no hazır (prototipteki) anahtara, kalanı hesap.* anahtarlarına bağlı', () => {
    expect(FORM_HATA_ANAHTARLARI).toEqual({
      zorunlu: 'hs.k-adr-zorunlu',
      ulke: 'hesap.fatura.hata.ulke',
      turAd: 'hesap.fatura.hata.tur_ad',
      uzun: 'hesap.form.uzun',
      tckn: 'hf.h-tckn',
      vkn: 'hesap.fatura.hata.vkn',
    })
  })
})

describe('ALAN_SINIRLARI · savunma amaçlı üst sınırlar (güvenlik incelemesi #2970 a), değerler elle sabit', () => {
  it('etiket 50, ad ve unvan ve adres satırı 300, il ve ilçe ve vergi dairesi 100, telefon 32, vergi no 11', () => {
    expect(ALAN_SINIRLARI).toEqual({
      label: 50,
      full_name: 300,
      phone: 32,
      address_line: 300,
      city: 100,
      district: 100,
      first_name: 300,
      last_name: 300,
      company_name: 300,
      tax_number: 11,
      tax_office: 100,
    })
  })
})

describe('adresDogrula · uzunluk sınırı: sınırda geçer, bir fazlası ALAN hatasıdır (sunucuya genel hata gitmesin)', () => {
  it.each([
    ['label', 50],
    ['full_name', 300],
    ['phone', 32],
    ['address_line', 300],
    ['city', 100],
    ['district', 100],
  ] as const)('%s: sınırda (%i) geçer, bir fazlası uzun', (alan, sinir) => {
    expect(adresDogrula(adres({ [alan]: 'a'.repeat(sinir) }))).toEqual({})
    expect(adresDogrula(adres({ [alan]: 'a'.repeat(sinir + 1) }))).toEqual({ [alan]: 'hesap.form.uzun' })
  })

  it('uzunluk hatası zorunlu hatasının yerine geçmez: boş alan hâlâ zorunlu hatasıdır', () => {
    expect(adresDogrula(adres({ city: '', label: 'a'.repeat(51) }))).toEqual({ city: ZORUNLU, label: 'hesap.form.uzun' })
  })
})

describe('faturaProfiliDogrula · uzunluk sınırı (ad alanları yalnız görünür türde sayılır)', () => {
  it.each([
    ['bireysel', 'first_name', 300],
    ['bireysel', 'last_name', 300],
    ['kurumsal', 'company_name', 300],
    ['kurumsal', 'tax_office', 100],
    ['bireysel', 'city', 100],
    ['bireysel', 'district', 100],
    ['bireysel', 'address_line', 300],
  ] as const)('%s %s: sınırda (%i) geçer, bir fazlası uzun', (tur, alan, sinir) => {
    const kur = tur === 'bireysel' ? bireysel : kurumsal
    expect(faturaProfiliDogrula(kur({ [alan]: 'a'.repeat(sinir) }))).toEqual({})
    expect(faturaProfiliDogrula(kur({ [alan]: 'a'.repeat(sinir + 1) }))).toEqual({ [alan]: 'hesap.form.uzun' })
  })
})

describe('faturaProfiliDogrula · vergi no yalnız RAKAM: bireysel 11 hane, kurumsal 10 ya da 11 hane (şahıs firması) (güvenlik incelemesi #2970 c)', () => {
  const TCKN = 'hf.h-tckn'
  const VKN = 'hesap.fatura.hata.vkn'

  it.each([
    ['11 rakam', '11111111111', true],
    ['baştaki sıfırlar korunur', '00123456789', true],
    ['kırpılır', ' 11111111111 ', true],
    ['10 rakam', '1111111111', false],
    ['12 rakam', '111111111111', false],
    ['harf', 'abcdefghijk', false],
    ['bir harf karışmış', '1111111111a', false],
    ['araya boşluk', '1111 1111111', false],
    ['tire', '111-1111-111', false],
    ['Arapça-Hintçe rakam (yalnız ASCII 0-9)', '١١١١١١١١١١١', false],
    ['ondalık', '1111111111.', false],
  ])('bireysel: %s → %s', (_ad, deger, gecer) => {
    expect(faturaProfiliDogrula(bireysel({ tax_number: deger }))).toEqual(gecer ? {} : { tax_number: TCKN })
  })

  it.each([
    ['10 rakam (VKN)', '1111111111', true],
    ['11 rakam (şahıs firması, T.C. kimlik no)', '11111111111', true],
    ['9 rakam', '111111111', false],
    ['12 rakam', '111111111111', false],
    ['harf', 'abcdefghij', false],
    ['bir harf karışmış', '111111111a', false],
    ['araya boşluk', '11111 11111', false],
  ])('kurumsal: %s → %s', (_ad, deger, gecer) => {
    expect(faturaProfiliDogrula(kurumsal({ tax_number: deger }))).toEqual(gecer ? {} : { tax_number: VKN })
  })

  it('HB-44: bireyselde boş T.C. kimlik no GEÇERLİDİR (isteğe bağlı); kurumsalda boş vergi no ZORUNLU hatasıdır (biçim hatası değil)', () => {
    expect(faturaProfiliDogrula(bireysel({ tax_number: '' }))).toEqual({})
    expect(faturaProfiliDogrula(bireysel({ tax_number: '   ' }))).toEqual({})
    expect(faturaProfiliDogrula(kurumsal({ tax_number: '  ' }))).toEqual({ tax_number: ZORUNLU })
  })
})

describe('ulkeKoduGecerliMi · kayıtlı ülke kodunu form açılırken sınamak için dışa açık ölçüt', () => {
  it.each(['TR', 'DE', ' TR '])('%j geçerli (iki büyük harf, kırpılmış)', (kod) => {
    expect(ulkeKoduGecerliMi(kod)).toBe(true)
  })

  it.each(['', '   ', 'tr', 'Tr', 'TUR', 'T', 'T1', 'Turkey', 'TÜ'])('%j geçersiz', (kod) => {
    expect(ulkeKoduGecerliMi(kod)).toBe(false)
  })

  it('faturaProfiliDogrula ile aynı ölçüt: ikisi de aynı kodda aynı sonucu verir', () => {
    for (const kod of ['TR', 'tr', '', 'TUR', ' DE ']) {
      const hatali = faturaProfiliDogrula({ ...bosFaturaProfiliAlanlari(), country: kod }).country !== undefined
      expect(ulkeKoduGecerliMi(kod), kod).toBe(!hatali)
    }
  })
})

describe('gorunurFaturaAlanlari · gizli türün alanları gönderilmez (uzunluk ve tutarlılık için)', () => {
  it('bireysel: firma unvanı ve vergi dairesi boşaltılır; ad, soyad ve ortak alanlar aynen', () => {
    const girdi = bireysel({ company_name: 'Eski Unvan', tax_office: 'Eski Daire' })
    expect(gorunurFaturaAlanlari(girdi)).toEqual({ ...girdi, company_name: '', tax_office: '' })
  })

  it('kurumsal: ad ve soyad boşaltılır; unvan ve vergi dairesi aynen', () => {
    const girdi = kurumsal({ first_name: 'Eski', last_name: 'Ad' })
    expect(gorunurFaturaAlanlari(girdi)).toEqual({ ...girdi, first_name: '', last_name: '' })
  })

  it('girdiyi değiştirmez (yeni nesne döner: yazılanlar tür değişince form durumunda korunur)', () => {
    const girdi = bireysel({ company_name: 'Eski Unvan' })
    const kopya = { ...girdi }
    gorunurFaturaAlanlari(girdi)
    expect(girdi).toEqual(kopya)
  })
})

describe('boş form durumları · ülke varsayılanı TR, bayraklar kapalı', () => {
  it('adres: tüm metin alanları boş, iki varsayılan bayrağı kapalı', () => {
    expect(bosAdresAlanlari()).toEqual({
      label: '',
      full_name: '',
      phone: '',
      address_line: '',
      city: '',
      district: '',
      is_default_shipping: false,
      is_default_billing: false,
    })
  })

  it('fatura profili: tür bireysel, ülke TR (STS-25 varsayılanı ile aynı), varsayılan kapalı', () => {
    expect(bosFaturaProfiliAlanlari()).toEqual({
      profile_type: 'individual',
      first_name: '',
      last_name: '',
      company_name: '',
      tax_number: '',
      tax_office: '',
      city: '',
      district: '',
      address_line: '',
      country: 'TR',
      is_default: false,
    })
  })
})

describe('adresDogrula · zorunlu alanlar ad soyad, telefon, adres satırı, il, ilçe (HB-30..34: prototip ZOR)', () => {
  it('zorunlu alan listesi elle sabit', () => {
    expect([...ADRES_ZORUNLU_ALANLAR]).toEqual(['full_name', 'phone', 'address_line', 'city', 'district'])
  })

  it('boş formda beş zorunlu alan hata verir; yalnız adres adı (etiket) ve bayraklar isteğe bağlıdır', () => {
    expect(adresDogrula(bosAdresAlanlari())).toEqual({ full_name: ZORUNLU, phone: ZORUNLU, address_line: ZORUNLU, city: ZORUNLU, district: ZORUNLU })
  })

  it.each(['full_name', 'phone'] as const)('HB-30/31: %s boş ya da yalnız boşluksa kendi alanına zorunlu hatası verir', (alan) => {
    expect(adresDogrula(adres({ [alan]: '' }))).toEqual({ [alan]: ZORUNLU })
    expect(adresDogrula(adres({ [alan]: '   ' }))).toEqual({ [alan]: ZORUNLU })
  })

  it('yalnız boşluk içeren alan boş sayılır (servis de trim ile boş sayar)', () => {
    expect(adresDogrula(adres({ address_line: '   ', city: '\t', district: ' ' }))).toEqual({
      address_line: ZORUNLU,
      city: ZORUNLU,
      district: ZORUNLU,
    })
  })

  it('tek alan eksikse yalnız o alan hatalıdır', () => {
    expect(adresDogrula(adres({ district: '' }))).toEqual({ district: ZORUNLU })
  })

  it('geçerli adres: hata yok; varsayılan bayrakları hata üretmez', () => {
    expect(adresDogrula(adres())).toEqual({})
    expect(adresDogrula(adres({ is_default_shipping: true, is_default_billing: true, label: 'Ev', full_name: 'Ayşe', phone: '0532' }))).toEqual({})
  })
})

describe('faturaProfiliDogrula · tür ile ad alanları tutarlı olmalı (STS-25 CHECK kısıtının istemci karşılığı)', () => {
  it('bireysel: ad ve soyad zorunlu, firma unvanı hata vermez (alan gizli)', () => {
    expect(faturaProfiliDogrula(bireysel({ first_name: '', last_name: ' ', company_name: '' }))).toEqual({ first_name: ZORUNLU, last_name: ZORUNLU })
  })

  it('kurumsal: firma unvanı zorunlu, ad ve soyad hata vermez (alan gizli)', () => {
    expect(faturaProfiliDogrula(kurumsal({ company_name: '  ', first_name: '', last_name: '' }))).toEqual({ company_name: ZORUNLU })
  })

  it('tür değiştirilince eski türün doldurulmuş alanı hata yaratmaz (servis onu null yazar)', () => {
    expect(faturaProfiliDogrula(kurumsal({ first_name: 'Ayşe', last_name: 'Yılmaz' }))).toEqual({})
    expect(faturaProfiliDogrula(bireysel({ company_name: 'Eski Unvan' }))).toEqual({})
  })

  it('il, ilçe, adres satırı iki türde de zorunlu; vergi no ve vergi dairesi yalnız kurumsalda zorunlu (HB-44, HB-45)', () => {
    const bos = { tax_number: '', city: '', district: '', address_line: '' }
    const beklenen = { city: ZORUNLU, district: ZORUNLU, address_line: ZORUNLU }
    expect(faturaProfiliDogrula(bireysel(bos))).toEqual(beklenen)
    expect(faturaProfiliDogrula(kurumsal({ ...bos, tax_office: '' }))).toEqual({ ...beklenen, tax_number: ZORUNLU, tax_office: ZORUNLU })
  })

  it('HB-45: kurumsalda vergi dairesi boş ya da yalnız boşluksa zorunlu hatası verir; bireyselde alan yoktur, hata vermez', () => {
    expect(faturaProfiliDogrula(kurumsal({ tax_office: '' }))).toEqual({ tax_office: ZORUNLU })
    expect(faturaProfiliDogrula(kurumsal({ tax_office: '   ' }))).toEqual({ tax_office: ZORUNLU })
    expect(faturaProfiliDogrula(bireysel({ tax_office: '' }))).toEqual({})
  })

  it('geçerli bireysel ve kurumsal profil: hata yok; varsayılan bayrağı hata üretmez', () => {
    expect(faturaProfiliDogrula(bireysel())).toEqual({})
    expect(faturaProfiliDogrula(kurumsal())).toEqual({})
    expect(faturaProfiliDogrula(kurumsal({ is_default: true }))).toEqual({})
  })
})

describe('faturaProfiliDogrula · ülke kodu: iki BÜYÜK harf (ISO 3166-1 alpha-2), boş ya da bozuksa alan hatası', () => {
  it.each([
    ['boş', ''],
    ['yalnız boşluk', '   '],
    ['küçük harf', 'tr'],
    ['karışık harf', 'Tr'],
    ['tek harf', 'T'],
    ['üç harf', 'TUR'],
    ['uzun ad (eski varsayılan)', 'Turkey'],
    ['rakam', 'T1'],
    ['iki rakam', '90'],
    ['araya boşluk', 'T R'],
    ['Türkçe harf (ASCII dışı)', 'TÜ'],
    ['nokta', 'T.'],
  ])('%s → ülke alanı hatalı', (_ad, ulke) => {
    expect(faturaProfiliDogrula(bireysel({ country: ulke }))).toEqual({ country: ULKE })
    expect(faturaProfiliDogrula(kurumsal({ country: ulke }))).toEqual({ country: ULKE })
  })

  it.each([
    ['TR', 'TR'],
    ['DE', 'DE'],
    ['baştaki ve sondaki boşluk kırpılır', ' TR '],
  ])('%s → geçerli', (_ad, ulke) => {
    expect(faturaProfiliDogrula(bireysel({ country: ulke }))).toEqual({})
  })

  it('ülke hatası başka alan hatalarının yanında da raporlanır (tek geçişte hepsi)', () => {
    expect(faturaProfiliDogrula(bireysel({ country: 'tr', city: '' }))).toEqual({ country: ULKE, city: ZORUNLU })
  })
})
