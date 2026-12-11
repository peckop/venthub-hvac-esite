/** yonlendirme-uret.mjs için tip bildirimi (kapı testi). Betikle birlikte güncellenir. */

export interface KararGirdisi {
  readonly eski: string
  readonly hedef: string
  readonly dayanak: string
}

export interface HaritaGirdisi {
  adres: Readonly<Record<string, unknown>>
  urn: ReadonlyArray<Readonly<Record<string, string>>>
  alt263: ReadonlyArray<Readonly<Record<string, string>>>
  eslesmeyen: ReadonlyArray<{ readonly yol: string; readonly neden: string }>
  siteHaritasi: readonly string[]
  kararGirdileri?: readonly KararGirdisi[]
}

export interface HaritaSonucu {
  satirlar: Array<[eski: string, yeni: string, kaynak: string]>
  karar: Array<[eski: string, aday: string, neden: string]>
  hedefsiz: Array<[eski: string, neden: string]>
  ozet: Record<string, unknown>
}

export const KARAR_GIRDILERI: readonly KararGirdisi[]
export const VITRIN_DISI_KOKLER: readonly string[]
export function haritaKur(girdi: HaritaGirdisi): HaritaSonucu
