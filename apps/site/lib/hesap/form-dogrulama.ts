/**
 * Hesabım formlarının SAF doğrulaması (STS-27). Ağ yok, istemci yok: istemci formu göndermeden önce çağırır, sunucu eylemi
 * (`form-islemleri.ts`) aynı işlevi yeniden çağırır; istemcide yapılan denetim kullanıcıya hız verir, güvenlik sağlamaz.
 *
 * İLKELER:
 *  - Zorunlu alanlar servislerle (`adres.ts`, `fatura-profili.ts`) AYNI çekirdeği korur: servisin ağa çıkmadan reddettiği
 *    boş alan burada da hatadır. Yeni kural eklenirse önce servis sözleşmesine bakılır (ortak şema testlerle bağlıdır).
 *  - Hata DEĞERİ metin değil sözlük ANAHTARIdır; metni ekran sözlükten çözer (kural 7). Fatura formunda adres ve ülke alanı yoktur
 *    (STS-82, prototip): bunlar burada doğrulanmaz.
 *  - Tür ile ad alanları tutarlıdır (ALT-289 CHECK kısıtının istemci karşılığı): bireysel profilde ad ve soyad, kurumsalda
 *    firma unvanı zorunludur; öbür türün alanı gizlidir ve DOLU olsa da hata vermez (servis onu null yazar).
 *  - Boşluk ölçütü `trim()`: DB kısıtı da `nullif(trim(x), '')` kullanır, yalnız boşluk dolu sayılmaz.
 */
import type { FaturaProfiliTuru } from './fatura-profili'

/**
 * Hata kodu → sözlük anahtarı. `hs.k-adr-zorunlu` ("Bu alan zorunlu.") ve `hf.h-tckn` ("T.C. kimlik no 11 hane olmalı.")
 * prototipin hazır metinleridir, kalanı `hesap.*` ekidir.
 */
export const FORM_HATA_ANAHTARLARI = {
  zorunlu: 'hs.k-adr-zorunlu',
  ulke: 'hesap.fatura.hata.ulke',
  turAd: 'hesap.fatura.hata.tur_ad',
  uzun: 'hesap.form.uzun',
  tckn: 'hf.h-tckn',
  vkn: 'hesap.fatura.hata.vkn',
} as const

/**
 * Alan başına ÜST SINIR (karakter, kırpılmış değer). Kaynak: güvenlik incelemesi #2970 madde (a). DB kolonları sınırsız `text`:
 * bunlar iş kuralı DEĞİL, savunma amaçlı sınırlardır (bir istek, bir satıra megabaytlarca metin yazamasın); meşru girdiyi kesmeyecek
 * kadar bol seçildi:
 *  - label 50: kısa ad ("Ev", "İş", "Şantiye");
 *  - full_name, first_name, last_name, company_name 300: çok parçalı ad ve en uzun ticari unvanlar için bol pay;
 *  - address_line 300: cadde, bina, kat, daire ve tarif için bol pay;
 *  - city, district, tax_office 100: il, ilçe ve vergi dairesi adları için bol pay;
 *  - phone 32: E.164 en çok 15 hane; ayraç, boşluk ve dahili için pay;
 *  - tax_number 11: T.C. kimlik no 11 hane (vergi no 10).
 * Posta kodu (en çok 10) güvenlik incelemesinde de sayıldı ama formda posta kodu alanı yok; alan eklenirse sınırı da buraya girer.
 * Aynı sınırlar sunucuda zod şemalarıyla da uygulanır (`form-islemleri.ts`), kaynak tektir.
 */
export const ALAN_SINIRLARI = {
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
} as const

type SinirliAlan = keyof typeof ALAN_SINIRLARI

/** Kırpılmış değer alan sınırını aşıyor mu (sunucu zod şemasıyla aynı ölçüt: önce kırp, sonra say). */
function uzunMu(alan: SinirliAlan, deger: string): boolean {
  return deger.trim().length > ALAN_SINIRLARI[alan]
}

/** Bireysel: T.C. kimlik no, tam 11 rakam. Kurumsal: vergi no 10 rakam; şahıs firması T.C. kimlik no ile (11 rakam) da yazılır. `\d` yalnız ASCII 0-9 eşler. */
const BIREYSEL_VERGI_NO = /^\d{11}$/
const KURUMSAL_VERGI_NO = /^\d{10,11}$/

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

/**
 * Adres formunun zorunlu alanları (HB-30..34, OPS kararı: prototip esas; prototip `ZOR = ad, tel, il, ilce, adres`). Servis (`adres.ts`)
 * yalnız adres, il, ilçeyi şart koşar (eski kayıtlar ad ve telefonsuz olabilir); ad soyad ve telefon formun (eylemin) kuralıdır.
 */
export const ADRES_ZORUNLU_ALANLAR = ['full_name', 'phone', 'address_line', 'city', 'district'] as const satisfies readonly AdresAlani[]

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

/** Üst sınırı olan adres alanları (hepsi metin). */
const ADRES_SINIRLI_ALANLAR = ['label', 'full_name', 'phone', 'address_line', 'city', 'district'] as const satisfies readonly (AdresAlani & SinirliAlan)[]

export function adresDogrula(alanlar: AdresAlanlari): AdresHatalari {
  const hatalar: AdresHatalari = {}
  for (const alan of ADRES_ZORUNLU_ALANLAR) {
    if (bosMu(alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.zorunlu
  }
  // Uzunluk hatası zorunlu hatasının yerine geçmez (boş alan uzun olamaz); dolu alan sınırı aşarsa ALAN hatası alır.
  for (const alan of ADRES_SINIRLI_ALANLAR) {
    if (hatalar[alan] === undefined && uzunMu(alan, alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.uzun
  }
  return hatalar
}

/**
 * Fatura bilgisi formunun alanları (STS-82, prototip `faturaVals`: adres, il, ilçe, ülke ve varsayılan alanı YOK). Eşleme:
 * `FaturaProfiliGirdisi` (fatura-profili.ts); adres alanlarını sunucu eylemi null yazar, ülkeyi servis oluştururken 'TR' yazar.
 * Bireyselde ad soyad TEK alandır; gönderilirken `adSoyadAyir` ile `first_name` ve `last_name` olur.
 */
export interface FaturaProfiliAlanlari {
  profile_type: FaturaProfiliTuru
  first_name: string
  last_name: string
  company_name: string
  tax_number: string
  tax_office: string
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
  }
}

/**
 * "Ad soyad" tek alanını ad ve soyada böler: SON boşluktan (soyad = son kelime, ad = geri kalan). Tek kelime ise soyad boş kalır
 * (doğrulama bunu zorunlu hatası sayar). Baştaki ve sondaki boşluk atılır.
 */
export function adSoyadAyir(adSoyad: string): { first_name: string; last_name: string } {
  const kirpilmis = adSoyad.trim()
  const eslesme = /^(.*\S)\s+(\S+)$/s.exec(kirpilmis)
  if (eslesme === null) return { first_name: kirpilmis, last_name: '' }
  return { first_name: (eslesme[1] ?? '').trim(), last_name: eslesme[2] ?? '' }
}

/** `adSoyadAyir`ın tersi: düzenleme formunda kayıtlı ad ve soyad tek alanda gösterilir. */
export function adSoyadBirlestir(ad: string | null | undefined, soyad: string | null | undefined): string {
  return [ad, soyad]
    .map((parca) => (parca ?? '').trim())
    .filter((parca) => parca !== '')
    .join(' ')
}

/** Ad alanları: metin alanlarıdır (tür ve bayrak değil), bu yüzden doğrulama bunlara `trim()` uygulayabilir. */
export type FaturaProfiliAdAlani = 'first_name' | 'last_name' | 'company_name'

/** Türün ad alanları: bireysel = ad ve soyad, kurumsal = firma unvanı. Öbür türün alanı gizlidir. */
export function turunAdAlanlari(tur: FaturaProfiliTuru): readonly FaturaProfiliAdAlani[] {
  return tur === 'individual' ? ['first_name', 'last_name'] : ['company_name']
}

// Vergi no bireyselde ZORUNLU DEĞİL (HB-44, OPS kararı: prototip esas; T.C. kimlik no isteğe bağlı); kurumsalda zorunludur. Girilirse biçim denetlenir.

/** Türe göre GÖRÜNEN, üst sınırı olan metin alanları (vergi no biçim kuralıyla denetlenir, uzunluk hatası almaz). */
function sinirliFaturaAlanlari(tur: FaturaProfiliTuru): readonly (FaturaProfiliAlani & SinirliAlan)[] {
  return tur === 'individual' ? ['first_name', 'last_name'] : ['company_name', 'tax_office']
}

export function faturaProfiliDogrula(alanlar: FaturaProfiliAlanlari): FaturaProfiliHatalari {
  const hatalar: FaturaProfiliHatalari = {}
  for (const alan of turunAdAlanlari(alanlar.profile_type)) {
    if (bosMu(alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.zorunlu
  }
  for (const alan of sinirliFaturaAlanlari(alanlar.profile_type)) {
    if (hatalar[alan] === undefined && uzunMu(alan, alanlar[alan])) hatalar[alan] = FORM_HATA_ANAHTARLARI.uzun
  }
  // Vergi dairesi kurumsalda ZORUNLUDUR (HB-45, prototip `!t(f.vd)`: unvan, vergi no ve vergi dairesi üçü zorunlu); bireyselde alan yoktur.
  if (alanlar.profile_type === 'corporate' && bosMu(alanlar.tax_office)) hatalar.tax_office = FORM_HATA_ANAHTARLARI.zorunlu
  // Vergi no yalnız rakam (güvenlik incelemesi #2970 c): bireysel T.C. kimlik no 11 hane (boş olabilir); kurumsal 10 hane, şahıs firması 11 hane (boş olamaz).
  const bireysel = alanlar.profile_type === 'individual'
  const vergiNoBos = bosMu(alanlar.tax_number)
  if (vergiNoBos) {
    if (!bireysel) hatalar.tax_number = FORM_HATA_ANAHTARLARI.zorunlu
  } else if (!(bireysel ? BIREYSEL_VERGI_NO : KURUMSAL_VERGI_NO).test(alanlar.tax_number.trim())) {
    hatalar.tax_number = bireysel ? FORM_HATA_ANAHTARLARI.tckn : FORM_HATA_ANAHTARLARI.vkn
  }
  return hatalar
}

/**
 * Gönderilecek alanlar: öbür türün (GİZLİ) alanları boşaltılır. Tür değişince yazılanlar form durumunda korunur (geri dönülürse
 * kaybolmaz) ama gizli alan sunucuya gitmez: gizli alandaki eski değer uzunluk sınırını aşıp tüm isteği reddettirmesin, bireysele
 * firma unvanı ya da vergi dairesi yazılmasın. Yeni nesne döner, girdiyi değiştirmez.
 */
export function gorunurFaturaAlanlari(alanlar: FaturaProfiliAlanlari): FaturaProfiliAlanlari {
  return alanlar.profile_type === 'individual'
    ? { ...alanlar, company_name: '', tax_office: '' }
    : { ...alanlar, first_name: '', last_name: '' }
}
