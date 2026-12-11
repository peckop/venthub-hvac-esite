/**
 * Belge alanı: saf işlevler (ADM-16 dilim 1). KIRMIZI İSKELET: türler ve imzalar var, gövdeler boş değer döner;
 * gerçek mantık sonraki commit'te gelir.
 *
 * Kaynak: prototip _kart/belge.js, ADM-16. Eşlik: `__eslik__/belge.json` (üretici `__eslik__/uret.mjs`, elle koşar).
 */

export type BelgeTuru =
  | 'teklif'
  | 'siparis'
  | 'irsaliye'
  | 'fatura'
  | 'iade_fatura'
  | 'gider_pusulasi'
  | 'alis'
  | 'satinalma'
  | 'mal_kabul'
  | 'servis'

export interface TurTanimi {
  readonly onek: string
  readonly bicim: string
  readonly ilk: 'taslak'
  readonly eBelge?: true
}

export const TUR = {} as Readonly<Record<BelgeTuru, TurTanimi>>

export interface NumaraAyari {
  onek?: string
  bicim?: string
}
export type NumaraAyarlari = Partial<Record<BelgeTuru, NumaraAyari>>

export type Sayisal = number | string | null | undefined

export interface BelgeSatiri {
  fiyat?: Sayisal
  miktar?: Sayisal
  isk?: readonly Sayisal[] | null
  kdv?: Sayisal
  tevkifat?: Sayisal
  para?: string
  kurOran?: Sayisal
  alternatif?: boolean
  opsiyonel?: boolean
  bedel?: string
}

export interface SatirTutari {
  brut: number
  net: number
  iskonto: number
  kdv: number
  tevkifat: number
}

export interface BelgeToplami extends SatirTutari {
  kdvOran: Record<string, number>
  genel: number
}

export interface BelgeNoGirdisi {
  kod?: string
  revizyon?: number
  geciciNo?: string
}

export interface SilinebilirGirdisi {
  kod?: string
  bag?: readonly unknown[]
}

export function numaraBicimle(_tur: BelgeTuru, _yil: number, _sira: number, _ayar?: NumaraAyarlari): string {
  return ''
}

export function eBelgeSeriGecerli(_onek: string | undefined): boolean {
  return false
}

export function revizyonKodu(_revizyon: number | undefined): string {
  return ''
}

export function belgeNo(_b: BelgeNoGirdisi | null | undefined): string {
  return ''
}

export function silinebilir(_b: SilinebilirGirdisi | null | undefined): boolean {
  return false
}

export function kurus(_x: Sayisal): number {
  return 0
}

export function satirTutar(_s: BelgeSatiri): SatirTutari {
  return { brut: 0, net: 0, iskonto: 0, kdv: 0, tevkifat: 0 }
}

export function toplam(_b: { satirlar?: readonly BelgeSatiri[] }): BelgeToplami {
  return { brut: 0, net: 0, iskonto: 0, kdv: 0, tevkifat: 0, kdvOran: {}, genel: 0 }
}
