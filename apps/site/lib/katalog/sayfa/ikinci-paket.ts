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

type SayisalYedek = { readonly anahtar: string; readonly birim: Readonly<Record<Dil, string>> }

/** Birim metinleri tek yerde (TR/EN). Sıcaklık, SEC ve motor ömrü sayıdır; montaj yüksekliği metindir (birim değerin içinde yazılı değil). */
const SAYISAL_YEDEKLER: readonly SayisalYedek[] = [
  { anahtar: 'max_operating_temperature_c', birim: { tr: '°C', en: '°C' } },
  { anahtar: 'max_ambient_temp_c', birim: { tr: '°C', en: '°C' } },
  { anahtar: 'sec_kwh_m2_yil', birim: { tr: 'kWh/m²·yıl', en: 'kWh/m²·yr' } },
  { anahtar: 'motor_life_h', birim: { tr: 'saat', en: 'hours' } },
]
const MONTAJ_ANAHTARI = 'mounting_height_text'
const MONTAJ_BIRIMI = 'm'
const HZ = 'Hz'

const YALITIM_ANAHTARI = 'insulation_class'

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

  const hz = sayi(teknik, FREKANS_ANAHTARI)
  const alt = sayi(teknik, FREKANS_ALT_ANAHTARI)
  if (hz !== null && alt !== null) eklenecek.set(FREKANS_ANAHTARI, `${sayiYaz(hz, dil)}/${sayiYaz(alt, dil)} ${HZ}`)
  else if (hz !== null && !mevcut.has(FREKANS_ANAHTARI)) eklenecek.set(FREKANS_ANAHTARI, `${sayiYaz(hz, dil)} ${HZ}`)

  return eklenecek
}
