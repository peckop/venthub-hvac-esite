/**
 * Hesabım formlarının SAF doğrulaması (STS-27). Ağ yok, istemci yok: istemci formu göndermeden önce çağırır, sunucu eylemi
 * (`form-islemleri.ts`) aynı işlevi yeniden çağırır; istemcide yapılan denetim kullanıcıya hız verir, güvenlik sağlamaz.
 *
 * İLKELER:
 *  - Zorunlu alanlar servislerle (`adres.ts`, `fatura-profili.ts`) AYNI çekirdeği korur: servisin ağa çıkmadan reddettiği
 *    boş alan burada da hatadır. Yeni kural eklenirse önce servis sözleşmesine bakılır (ortak şema testlerle bağlıdır).
 *  - Hata DEĞERİ metin değil sözlük ANAHTARIdır; metni ekran sözlükten çözer (kural 7). Tek kural: ülke kodu iki BÜYÜK harf
 *    (ISO 3166-1 alpha-2; STS-25 kolon varsayılanı 'TR').
 *  - Tür ile ad alanları tutarlıdır (ALT-289 CHECK kısıtının istemci karşılığı): bireysel profilde ad ve soyad, kurumsalda
 *    firma unvanı zorunludur; öbür türün alanı gizlidir ve DOLU olsa da hata vermez (servis onu null yazar).
 *  - Boşluk ölçütü `trim()`: DB kısıtı da `nullif(trim(x), '')` kullanır, yalnız boşluk dolu sayılmaz.
 */
import type { FaturaProfiliTuru } from './fatura-profili'

/** Hata kodu → sözlük anahtarı. `hs.k-adr-zorunlu` prototipin hazır metnidir ("Bu alan zorunlu."), ikisi `hesap.*` ekidir. */
export const FORM_HATA_ANAHTARLARI = {
  zorunlu: 'hs.k-adr-zorunlu',
  ulke: 'hesap.fatura.hata.ulke',
  turAd: 'hesap.fatura.hata.tur_ad',
} as const

/** Ülke kodu: tam iki büyük ASCII harf. Kırpılmış değere uygulanır. */
const ULKE_KODU = /^[A-Z]{2}$/

/** Adres formunun alanları (hepsi metin; bayraklar mantıksal). Eşleme: `AdresGirdisi` (adres.ts). */
export interface AdresAlanlari {
  label: string
  full_name: string
  phone: string
  address_line: string
  city: string
  district: string
  is_default_shipping: boolean
  is_default_billing: boolean
}

export type AdresAlani = keyof AdresAlanlari

/** Servisin ağa çıkmadan reddettiği zorunlu alanlar (`adresOlustur` ve `adresGuncelle`). */
export const ADRES_ZORUNLU_ALANLAR = ['address_line', 'city', 'district'] as const satisfies readonly AdresAlani[]

/** Alan adı → sözlük anahtarı (yalnız hatalı alanlar bulunur). */
export type AdresHatalari = Partial<Record<AdresAlani, string>>

export function bosAdresAlanlari(): AdresAlanlari {
  return {
    label: '',
    full_name: '',
    phone: '',
    address_line: '',
    city: '',
    district: '',
    is_default_shipping: false,
    is_default_billing: false,
  }
}

function bosMu(deger: string): boolean {
  return deger.trim() === ''
}

export function adresDogrula(alanlar: AdresAlanlari): AdresHatalari {
  const hatalar: AdresHatalari = {}
  for (const alan of ADRES_ZORUNLU_ALANLAR) {
    if (bosMu(alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.zorunlu
  }
  return hatalar
}

/** Fatura profili formunun alanları. Eşleme: `FaturaProfiliGirdisi` (fatura-profili.ts). */
export interface FaturaProfiliAlanlari {
  profile_type: FaturaProfiliTuru
  first_name: string
  last_name: string
  company_name: string
  tax_number: string
  tax_office: string
  city: string
  district: string
  address_line: string
  country: string
  is_default: boolean
}

export type FaturaProfiliAlani = keyof FaturaProfiliAlanlari

export type FaturaProfiliHatalari = Partial<Record<FaturaProfiliAlani, string>>

export function bosFaturaProfiliAlanlari(): FaturaProfiliAlanlari {
  return {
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
  }
}

/** Ad alanları: metin alanlarıdır (tür ve bayrak değil), bu yüzden doğrulama bunlara `trim()` uygulayabilir. */
export type FaturaProfiliAdAlani = 'first_name' | 'last_name' | 'company_name'

/** Türün ad alanları: bireysel = ad ve soyad, kurumsal = firma unvanı. Öbür türün alanı gizlidir. */
export function turunAdAlanlari(tur: FaturaProfiliTuru): readonly FaturaProfiliAdAlani[] {
  return tur === 'individual' ? ['first_name', 'last_name'] : ['company_name']
}

const FATURA_ORTAK_ZORUNLU = ['tax_number', 'city', 'district', 'address_line'] as const satisfies readonly FaturaProfiliAlani[]

export function faturaProfiliDogrula(alanlar: FaturaProfiliAlanlari): FaturaProfiliHatalari {
  const hatalar: FaturaProfiliHatalari = {}
  for (const alan of turunAdAlanlari(alanlar.profile_type)) {
    if (bosMu(alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.zorunlu
  }
  for (const alan of FATURA_ORTAK_ZORUNLU) {
    if (bosMu(alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.zorunlu
  }
  if (!ULKE_KODU.test(alanlar.country.trim())) hatalar.country = FORM_HATA_ANAHTARLARI.ulke
  return hatalar
}
