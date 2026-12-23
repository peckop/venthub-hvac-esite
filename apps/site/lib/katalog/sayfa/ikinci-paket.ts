import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'

/**
 * OPS-832 ikinci paket (URN-338): frekans (50/60 Hz), sıcaklık, SEC, motor ömrü ve montaj yüksekliği değerleri.
 * Değer `teknikDegerleri` haritasına özellik sözlüğünden (katalog_ozellik) gelir; sözlükte anahtar henüz yoksa satır düşerdi.
 * Bu modül ham `model.teknik`ten tamamlar: sözlük girdisi OLAN anahtarın biçimi kazanır (yalnız eksik tamamlanır); tek istisna
 * frekanstır: `frequency_alt_hz` (60 Hz) doluysa "50/60 Hz" sözlüğün "50 Hz"inin yerine geçer. Eksik, boş, sonlu olmayan değer hiçbir şey eklemez.
 */

export const FREKANS_ANAHTARI = 'frequency_hz'
export const FREKANS_ALT_ANAHTARI = 'frequency_alt_hz'
/** Haritada yalnız birleşik çalışma sıcaklığı satırı için kullanılan yapay anahtar (veritabanı kolonu değil). */
export const SICAKLIK_ARALIGI_ANAHTARI = 'operating_temperature_range'
const SIC_MIN_ANAHTARI = 'min_operating_temperature_c'
const SIC_MAX_ANAHTARI = 'max_operating_temperature_c'

type SayisalYedek = { readonly anahtar: string; readonly birim: Readonly<Record<Dil, string>> }

/** Birim metinleri tek yerde (TR/EN). Sıcaklık, SEC ve motor ömrü sayıdır; montaj yüksekliği metindir (birim değerin içinde yazılı değil). */
const SAYISAL_YEDEKLER: readonly SayisalYedek[] = [
  { anahtar: 'min_operating_temperature_c', birim: { tr: '°C', en: '°C' } },
  { anahtar: 'max_operating_temperature_c', birim: { tr: '°C', en: '°C' } },
  { anahtar: 'max_ambient_temp_c', birim: { tr: '°C', en: '°C' } },
  { anahtar: 'sec_kwh_m2_yil', birim: { tr: 'kWh/m²·yıl', en: 'kWh/m²·yr' } },
  { anahtar: 'motor_life_h', birim: { tr: 'saat', en: 'hours' } },
]
const MONTAJ_ANAHTARI = 'mounting_height_text'
const MONTAJ_BIRIMI = 'm'
const HZ = 'Hz'
const HIZ_MIN_ANAHTARI = 'airflow_speed_min_ms'
const HIZ_MAX_ANAHTARI = 'airflow_speed_max_ms'
const HIZ_BIRIMI = 'm/s'

const YALITIM_ANAHTARI = 'insulation_class'
const GERILIM_ANAHTARI = 'voltage_v'
const GERILIM_ALT_ANAHTARI = 'voltage_alt_v'
const GERILIM_BIRIMI = 'V'
const NEM_ANAHTARI = 'humidity_removed_l_24h'
const NEM_BIRIMI: Readonly<Record<Dil, string>> = { tr: 'l/24 sa', en: 'l/24 h' }

/** Sözlükten gelen TR birim son ekini İngilizceye çevirir ("30.000 saat" → "30,000 hours" biçimi sayıya dokunmaz; yalnız birim). */
export function ingilizceBirim(deger: string): string {
  return deger.replace(/ saat$/, ' hours').replace(/\(m²·yıl\)$/, '(m²·yr)').replace(/m²·yıl$/, 'm²·yr')
}

/** "Class F" / "Sınıf F" / " f " → "F"; sınıf öneki atılır, tek harf büyütülür. */
export function yalitimSinifi(deger: string): string {
  const s = deger.trim().replace(/^(class|sınıf|sinif)\s+/i, '').trim()
  return /^[a-z]$/i.test(s) ? s.toLocaleUpperCase('en-US') : s
}

const yerelOf = (dil: Dil): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

/** `sayiYaz` (model-sayfasi.ts) ile aynı biçim; döngüsel içe aktarmayı önlemek için burada. */
function sayiYaz(n: number, dil: Dil): string {
  return new Intl.NumberFormat(yerelOf(dil), { maximumFractionDigits: 2 }).format(n)
}

/** Sıcaklık aralığı ucu: eksi "−" (U+2212), artı "+", sıfır işaretsiz. */
function isaretliSayi(n: number, dil: Dil): string {
  if (n === 0) return sayiYaz(0, dil)
  return `${n < 0 ? '−' : '+'}${sayiYaz(Math.abs(n), dil)}`
}

function alan(teknik: Json, anahtar: string): Json | undefined {
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return undefined
  return teknik[anahtar]
}

function sayi(teknik: Json, anahtar: string): number | null {
  const d = alan(teknik, anahtar)
  return typeof d === 'number' && Number.isFinite(d) ? d : null
}

/**
 * @param teknik ham `katalog_model.teknik`.
 * @param mevcut `teknikDegerleri`'nin sözlükten kurduğu harita (kazanan biçim); yalnız eksik anahtar tamamlanır.
 * @returns haritaya EKLENECEK anahtar → biçimli değer (boş olabilir).
 */
export function ikinciPaketDegerleri(teknik: Json, dil: Dil, mevcut: ReadonlyMap<string, string> = new Map()): Map<string, string> {
  const eklenecek = new Map<string, string>()

  for (const y of SAYISAL_YEDEKLER) {
    if (mevcut.has(y.anahtar)) continue
    const d = sayi(teknik, y.anahtar)
    if (d !== null) eklenecek.set(y.anahtar, `${sayiYaz(d, dil)} ${y.birim[dil]}`)
  }

  const montaj = alan(teknik, MONTAJ_ANAHTARI)
  if (!mevcut.has(MONTAJ_ANAHTARI) && typeof montaj === 'string' && montaj.trim() !== '') eklenecek.set(MONTAJ_ANAHTARI, `${montaj.trim()} ${MONTAJ_BIRIMI}`)

  // Sözlük birimi tek sütun (katalog_ozellik.birim, TR): İngilizce sayfada birim dil eşlemesiyle çevrilir.
  if (dil === 'en') {
    for (const anahtar of ['motor_life_h', 'sec_kwh_m2_yil']) {
      const m = mevcut.get(anahtar)
      if (m !== undefined) {
        const en = ingilizceBirim(m)
        if (en !== m) eklenecek.set(anahtar, en)
      }
    }
  }

  // Yalıtım sınıfı canlıda "Class F" ve "F" iki biçimde birlikte; gösterimde tek biçim: harf ("F").
  const ham = mevcut.get(YALITIM_ANAHTARI) ?? alan(teknik, YALITIM_ANAHTARI)
  if (typeof ham === 'string') {
    const sinif = yalitimSinifi(ham)
    if (sinif !== '' && sinif !== ham) eklenecek.set(YALITIM_ANAHTARI, sinif)
  }

  // İkinci gerilim (OPS-832: AVE-30110 400 + 230 V): ikisi de sayıysa "230/400 V", küçük önce ("50/60 Hz" ile aynı kalıp);
  // alt değer yoksa ya da gerilim sayı değilse bugünkü çıktı aynen kalır (tek gerilimli modelde değişiklik yok).
  const volt = sayi(teknik, GERILIM_ANAHTARI)
  const voltAlt = sayi(teknik, GERILIM_ALT_ANAHTARI)
  if (volt !== null && voltAlt !== null && volt !== voltAlt) {
    eklenecek.set(GERILIM_ANAHTARI, `${sayiYaz(Math.min(volt, voltAlt), dil)}/${sayiYaz(Math.max(volt, voltAlt), dil)} ${GERILIM_BIRIMI}`)
  }

  // Nem alma: canlıda bir modelde (VRT-45091) sayı METİN saklı ("30.1"); sayıya çevrilip aynı biçimle yazılır, çevrilemezse satır çizilmez ('' atlanır).
  const nem = alan(teknik, NEM_ANAHTARI)
  if (typeof nem === 'string') {
    const s = nem.trim()
    eklenecek.set(NEM_ANAHTARI, /^-?\d+([.,]\d+)?$/.test(s) ? `${sayiYaz(Number(s.replace(',', '.')), dil)} ${NEM_BIRIMI[dil]}` : '')
  }

  // Hava hızı aralığı (URN-339): en düşük ve en yüksek birlikte doluysa "en düşük–en yüksek m/s" ("2,5–4 m/s"), hava hızı satırında; eşitse tek değer sözlüğün biçimiyle kalır.
  const hizMin = sayi(teknik, HIZ_MIN_ANAHTARI)
  const hizMax = sayi(teknik, HIZ_MAX_ANAHTARI)
  if (hizMin !== null && hizMax !== null && hizMin !== hizMax) {
    eklenecek.set(HIZ_MAX_ANAHTARI, `${sayiYaz(Math.min(hizMin, hizMax), dil)}–${sayiYaz(Math.max(hizMin, hizMax), dil)} ${HIZ_BIRIMI}`)
  }

  // Çalışma sıcaklığı aralığı (URN-350): en düşük ve en yüksek çalışma sıcaklığı ikisi de doluysa tek satır "−25 / +50 °C"; yalnız biri doluysa bugünkü satır kalır.
  const sicMin = sayi(teknik, SIC_MIN_ANAHTARI)
  const sicMax = sayi(teknik, SIC_MAX_ANAHTARI)
  if (sicMin !== null && sicMax !== null) eklenecek.set(SICAKLIK_ARALIGI_ANAHTARI, `${isaretliSayi(sicMin, dil)} / ${isaretliSayi(sicMax, dil)} °C`)

  const hz = sayi(teknik, FREKANS_ANAHTARI)
  const alt = sayi(teknik, FREKANS_ALT_ANAHTARI)
  if (hz !== null && alt !== null) eklenecek.set(FREKANS_ANAHTARI, `${sayiYaz(hz, dil)}/${sayiYaz(alt, dil)} ${HZ}`)
  else if (hz !== null && !mevcut.has(FREKANS_ANAHTARI)) eklenecek.set(FREKANS_ANAHTARI, `${sayiYaz(hz, dil)} ${HZ}`)

  return eklenecek
}
