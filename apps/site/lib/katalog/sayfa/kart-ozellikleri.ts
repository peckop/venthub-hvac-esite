import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import { ekBirimYaz } from './ek-birim'
import { SES_ANAHTARLARI } from './ses-alani'

/**
 * Model kartının üç özellik satırı (URN-245): SAF kurucu. Sütun seçimi prototipin `kart-dili-modeller-2026-10-23.json` `kol`
 * (tür) ve `kolKok` (grup) tablolarıdır; tür kimliği kategorinin `kod`udur (slug değil: DB `slug_en` farklıdır).
 * Değerler `katalog_model.teknik`ten okunur; anahtar önceliği 20 Aralık'ta prototip satırlarıyla (1297 ortak model) ölçüldü ve
 * prototipin teknik alan sözlüğündeki `db` sırasından güç ile seste AYRILIR, basınçta `max_pressure_pa` ekler.
 */

interface Sutun {
  /** `teknik` anahtarları, öncelik sırasıyla: ilk dolu olan. */
  anahtarlar: readonly string[]
  /** Prototipin birimi (iki dilde aynı); metin sütununda yok. */
  birim?: string
}

const SUTUNLAR = {
  debi: { anahtarlar: ['max_delivery_m3h', 'nominal_delivery_m3h'], birim: 'm³/h' },
  basinc: { anahtarlar: ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'], birim: 'Pa' },
  ses: { anahtarlar: SES_ANAHTARLARI, birim: 'dB(A)' },
  guc: { anahtarlar: ['rated_power_w', 'max_absorbed_power_w'], birim: 'W' },
  akim: { anahtarlar: ['absorbed_current_a', 'max_current_a'], birim: 'A' },
  gerilim: { anahtarlar: ['voltage_v'], birim: 'V' },
  isitma: { anahtarlar: ['heating_capacity_kw'], birim: 'kW' },
  cap: { anahtarlar: ['diameter_mm'], birim: 'mm' },
  uyumlu: { anahtarlar: ['compatible_model'] },
} satisfies Record<string, Sutun>

/** Sütun kodunun `teknik` anahtarları (öncelik sırasıyla); panel ürün kartı özeti, türün anahtar listesini aynı sütun koduna eşler. */
export function sutunAnahtarlari(kod: SutunKodu): readonly string[] {
  return SUTUNLAR[kod].anahtarlar
}

/** Sütun kodu; etiketi sözlükte `kol.<kod>`. */
export type SutunKodu = keyof typeof SUTUNLAR

export const KART_SUTUN_KODLARI = Object.keys(SUTUNLAR).filter(sutunKoduMu)

function sutunKoduMu(kod: string): kod is SutunKodu {
  return Object.hasOwn(SUTUNLAR, kod)
}

const HAVA: readonly SutunKodu[] = ['debi', 'basinc', 'ses']

/**
 * Prototip `kol`. `jet-fans` orada anahtar değildir: 37 modelinin tamamı prototip verisinde duman egzoz dalındadır ve kartı o
 * dalın sütunlarıyla çizilir.
 */
const TUR_SUTUNLARI: Readonly<Record<string, readonly SutunKodu[]>> = {
  'duct-fans': HAVA,
  'acid-resistant-fans': HAVA,
  'smoke-exhaust-fans': ['debi', 'guc', 'cap'],
  'jet-fans': ['debi', 'guc', 'cap'],
  'roof-fans': ['debi', 'guc', 'cap'],
  'axial-industrial-fans': HAVA,
  'chimney-fans': HAVA,
  'bathroom-toilet-fans': HAVA,
  'industrial-ceiling-fans': ['debi', 'guc', 'akim'],
  'centrifugal-fans': ['debi', 'guc', 'akim'],
  'plug-fans': ['debi', 'basinc', 'guc'],
  'cabinet-fans': ['debi', 'basinc', 'guc'],
  'frequency-converters': ['guc', 'akim', 'gerilim'],
  'speed-controllers': ['akim'],
  'water-coil-duct-heaters': ['debi', 'uyumlu'],
  'electric-duct-heaters': ['debi', 'isitma', 'uyumlu'],
  dehumidifiers: ['debi', 'ses', 'guc'],
  'ducted-central-hrv': HAVA,
  'single-room-hrv': HAVA,
  'unheated-air-curtains': ['debi', 'ses', 'guc'],
  'electric-heated-air-curtains': ['debi', 'ses', 'isitma'],
  'shelter-ventilation': ['debi', 'guc'],
  'spare-parts-sensors': ['uyumlu'],
}

/** Prototip `kolKok`, bugünkü kök `kod`larıyla (yalnız türü tabloda olmayan kategori buraya düşer). */
const KOK_SUTUNLARI: Readonly<Record<string, readonly SutunKodu[]>> = {
  igk: HAVA,
  isitici: ['debi', 'uyumlu', 'gerilim'],
  kontrol: ['guc', 'akim', 'gerilim'],
  perde: ['debi', 'ses', 'isitma'],
  siginak: ['debi', 'guc'],
}

/** `kartKolonlari` (`katalog_kategori.kart_kolonlari`) tanınan sütun kodu taşıyorsa o; yoksa tür, kök, varsayılan. En çok 3. */
export function sutunSec(kategoriKod: string, kokKod: string, kartKolonlari: readonly string[]): readonly SutunKodu[] {
  const veriden = kartKolonlari.filter(sutunKoduMu)
  const sutunlar = veriden.length > 0 ? veriden : (TUR_SUTUNLARI[kategoriKod] ?? KOK_SUTUNLARI[kokKod] ?? HAVA)
  return sutunlar.slice(0, 3)
}

/** Ağaçtaki her kategori kimliğine kart sütunları. */
export function kategoriSutunlari(agac: readonly KategoriDugumu[]): Map<string, readonly SutunKodu[]> {
  const harita = new Map<string, readonly SutunKodu[]>()
  const gez = (dugum: KategoriDugumu, kokKod: string): void => {
    harita.set(dugum.id, sutunSec(dugum.kod, kokKod, dugum.kart_kolonlari))
    for (const cocuk of dugum.cocuklar) gez(cocuk, kokKod)
  }
  for (const kok of agac) gez(kok, kok.kod)
  return harita
}

/** `ProductCardUrun.degerler` satırı. */
export interface KartDegeri {
  k: SutunKodu
  v: string
  birim?: string
  /** Yalnız `ekBirim` istenince, İngilizce debi/basınç: "(453 CFM)". */
  ek?: string
}

/** Prototip `fmt`: sayı dilin yerelinde, en çok 2 ondalık; metin olduğu gibi. Boş ya da başka tür: yok. */
function bicimle(deger: Json | undefined, yerel: string): string | null {
  if (typeof deger === 'number') return new Intl.NumberFormat(yerel, { maximumFractionDigits: 2 }).format(deger)
  return typeof deger === 'string' && deger.trim() !== '' ? deger.trim() : null
}

/** Modelin `teknik` alanından kart satırları; değeri olmayan sütunun satırı yoktur (prototip `degerler`). */
export function kartDegerleri(teknik: Json, sutunlar: readonly SutunKodu[], dil: Dil, ekBirim = false): KartDegeri[] {
  if (teknik === null || typeof teknik !== 'object' || Array.isArray(teknik)) return []
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  return sutunlar.flatMap((k) => {
    const sutun: Sutun = SUTUNLAR[k]
    for (const anahtar of sutun.anahtarlar) {
      const ham = teknik[anahtar]
      const v = bicimle(ham, yerel)
      if (v === null) continue
      // Yalnız istenen yüzeyde (arama satırı): İngilizce debi/basınçta ABD birimi (prototip `ekBirim`); öteki listeler değişmez.
      const ek = ekBirim && (k === 'debi' || k === 'basinc') && typeof ham === 'number' ? ekBirimYaz(k, ham, dil) : null
      return [{ k, v, ...(sutun.birim === undefined ? {} : { birim: sutun.birim }), ...(ek === null ? {} : { ek }) }]
    }
    return []
  })
}
