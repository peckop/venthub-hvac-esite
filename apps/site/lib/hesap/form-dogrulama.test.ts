// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  ADRES_ZORUNLU_ALANLAR,
  FORM_HATA_ANAHTARLARI,
  adresDogrula,
  bosAdresAlanlari,
  bosFaturaProfiliAlanlari,
  faturaProfiliDogrula,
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
  it('zorunlu alan hazır (prototipteki) anahtara, ülke ve tür-ad hesap.* anahtarlarına bağlı', () => {
    expect(FORM_HATA_ANAHTARLARI).toEqual({
      zorunlu: 'hs.k-adr-zorunlu',
      ulke: 'hesap.fatura.hata.ulke',
      turAd: 'hesap.fatura.hata.tur_ad',
    })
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

describe('adresDogrula · zorunlu alanlar adres satırı, il, ilçe (servisle aynı çekirdek)', () => {
  it('zorunlu alan listesi elle sabit', () => {
    expect([...ADRES_ZORUNLU_ALANLAR]).toEqual(['address_line', 'city', 'district'])
  })

  it('boş formda yalnız üç zorunlu alan hata verir; ad, telefon, etiket isteğe bağlıdır', () => {
    expect(adresDogrula(bosAdresAlanlari())).toEqual({ address_line: ZORUNLU, city: ZORUNLU, district: ZORUNLU })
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

  it('vergi no, il, ilçe, adres satırı iki türde de zorunlu; vergi dairesi isteğe bağlı', () => {
    const bos = { tax_number: '', city: '', district: '', address_line: '' }
    const beklenen = { tax_number: ZORUNLU, city: ZORUNLU, district: ZORUNLU, address_line: ZORUNLU }
    expect(faturaProfiliDogrula(bireysel(bos))).toEqual(beklenen)
    expect(faturaProfiliDogrula(kurumsal({ ...bos, tax_office: '' }))).toEqual(beklenen)
    expect(faturaProfiliDogrula(kurumsal({ tax_office: '' }))).toEqual({})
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
