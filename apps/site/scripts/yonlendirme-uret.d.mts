/** yonlendirme-uret.mjs için tip bildirimi (kapı testi). Betikle birlikte güncellenir. */

/** Hedef ya sabit adrestir (`hedef`) ya da prototipteki seri kimliğinden çözülür (`aile`); tam biri verilir. */
export type KararGirdisi =
  | { readonly eski: string; readonly hedef: string; readonly aile?: undefined; readonly dayanak: string }
  | { readonly eski: string; readonly aile: string; readonly hedef?: undefined; readonly dayanak: string }

export interface GoneGirdisi {
  readonly eski: string
  readonly dayanak: string
}

export interface HaritaGirdisi {
  adres: Readonly<Record<string, unknown>>
  urn: ReadonlyArray<Readonly<Record<string, string>>>
  alt263: ReadonlyArray<Readonly<Record<string, string>>>
  eslesmeyen: ReadonlyArray<{ readonly yol: string; readonly neden: string }>
  siteHaritasi: readonly string[]
  kararGirdileri?: readonly KararGirdisi[]
  goneGirdileri?: readonly GoneGirdisi[]
}

export interface HaritaSonucu {
  satirlar: Array<[eski: string, yeni: string, kaynak: string]>
  gone: Array<[eski: string, kaynak: string]>
  karar: Array<[eski: string, aday: string, neden: string]>
  hedefsiz: Array<[eski: string, neden: string]>
  ozet: Record<string, unknown>
}

export const KARAR_GIRDILERI: readonly KararGirdisi[]
export const GONE_GIRDILERI: readonly GoneGirdisi[]
export const SITE_EKI_HEDEFLERI: readonly { tr: string; en: string }[]
export const VITRIN_DISI_KOKLER: readonly string[]
export const ESKI_UYGULAMA_KOKLERI: readonly string[]
export function haritaKur(girdi: HaritaGirdisi): HaritaSonucu
export function adresKumeleri(adres: object): {
  readonly tum: ReadonlySet<string>
  readonly yayinda: ReadonlySet<string>
}
export function kararHedefiCoz(
  girdi: KararGirdisi,
  adres: object,
): { readonly eski: string; readonly hedef: string; readonly aile?: string; readonly dayanak: string }
