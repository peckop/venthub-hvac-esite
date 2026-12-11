/**
 * Cari alanı: saf işlevler (ADM-16 dilim 2). KIRMIZI İSKELET: türler ve imzalar var, gövdeler boş değer döner;
 * gerçek mantık sonraki commit'te gelir.
 *
 * Kaynak: prototip _kart/cari.js (+ risk için belge.js), ADM-16. Eşlik: `__eslik__/cari.json`.
 */
import type { BelgeSatiri, Sayisal } from './belge'

export type BicimAlani = 'vergiNo' | 'vade' | 'risk' | 'eposta' | 'tel'

export interface BicimHatasi {
  alan: BicimAlani
  sekme: 'bilgiler' | 'yetkililer'
  /** Yetkili sekmesindeki hatalarda yetkilinin sırası. */
  i?: number
}

export interface BicimDenetimi {
  vergiNo?: string | null
  vade?: Sayisal
  risk?: Sayisal
  yetkililer?: readonly { eposta?: string | null; tel?: string | null }[] | null
}

export interface HizliCariGirdisi {
  vergiNo?: string | null
  eposta?: string | null
  tel?: string | null
}

export interface CariAyari {
  vade: string | number
  para: string
  odeme: string
  /** Risk kuralı: `yok` | `uyar` | `engelle`. */
  risk: string
  zVergi: boolean
  zYetkili: boolean
  zAdres: boolean
  mutGun: string
  /** Açıksa açık teklifler de riske girer. */
  riskTeklif?: boolean
}

/** Saklanan ayarın ham hâli: alanlar eksik ya da boş olabilir. */
export type CariAyarHam = { readonly [K in keyof CariAyari]?: CariAyari[K] | null }

export interface CariYetkili {
  id?: string
  ad?: string
  unvan?: string
  tel?: string
  eposta?: string
  birincil?: boolean
}

export interface Cari {
  id: string | null
  kod: string
  tur: 'tuzel' | 'sahis'
  unvan: string
  kisaAd: string
  vergiDairesi: string
  vergiNo: string
  efatura: boolean
  senaryo: string
  eIrsaliye: boolean
  sektor: string
  web: string
  anaCari: string
  kanal: string[]
  teslim: string
  uyari: string
  blokaj: boolean
  blokajNeden: string
  roller: string[]
  grup: string
  bayi: boolean
  vade: string | number
  odeme: string
  para: string
  risk: string
  sorumlu: string
  etiket: string
  not: string
  pasif: boolean
  yetkililer: CariYetkili[]
  adresler: unknown[]
  fatura: { unvan: string; eposta: string; etiket: string; muhasebeKodu: string; tevkifat: string }
  bankalar: unknown[]
  teminatlar: unknown[]
  dosyalar: unknown[]
}

export interface YeniCariGirdisi {
  vade?: string | number | null
  odeme?: string | null
  para?: string | null
}

export interface RiskBelgesi {
  id?: string
  tur?: string
  cari?: string
  durum?: string
  para?: string
  kur?: Sayisal
  iade?: boolean
  bag?: readonly { belge?: string }[]
  satirlar?: readonly BelgeSatiri[]
}

export interface RiskEvraki {
  cari?: string
  yon?: string
  durum?: string
  /** Kuruş (prototip ham toplar). */
  tutar?: Sayisal
}

export interface RiskGirdisi {
  /** Cari kartındaki risk limiti metni (TL, Türkçe yazım); cari yoksa `undefined`. */
  limit?: string | null
  /** Cari ekstresinin bakiyesi (kuruş). */
  bakiye?: number
  belge: RiskBelgesi
  /** Aynı kayıt deposundaki belgeler (açık sipariş ve teklifleri bulmak için). */
  belgeler: readonly RiskBelgesi[]
  evraklar: readonly RiskEvraki[]
  ayar: { risk?: string; riskTeklif?: boolean }
  /** Kural `yok` olsa da hesapla (rapor ekranları). */
  hep?: boolean
}

export interface RiskSonucu {
  kural: string
  /** Kuruş. */
  limit: number
  bakiye: number
  siparis: number
  bu: number
  evrak: number
  teklif: number
  toplam: number
  /** Yüzde (tamsayı). */
  oran: number
  asar: boolean
}

export type RiskKarari = 'gec' | 'uyar' | 'engelle'

export const CARI_AYAR0: Readonly<CariAyari> = {
  vade: '30',
  para: 'TRY',
  odeme: 'havale',
  risk: 'uyar',
  zVergi: false,
  zYetkili: false,
  zAdres: false,
  mutGun: '15',
}

export function cariKod(_sira: number): string {
  return ''
}

export function bicimHata(_k: BicimDenetimi): BicimHatasi[] {
  return []
}

export function hizliHata(_d: HizliCariGirdisi | null | undefined): BicimAlani[] {
  return []
}

export function vergiGecerli(_no: string | null | undefined): boolean | null {
  return null
}

export function riskTL(_risk: string | null | undefined): number {
  return 0
}

export function cariAyar(_ham: CariAyarHam | null | undefined): CariAyari {
  return { ...CARI_AYAR0 }
}

export function bosCari(): Cari {
  return {} as Cari
}

export function yeniCari(_ayar: CariAyari): Cari {
  return {} as Cari
}

export function yeniCariAlanlari(
  _k: YeniCariGirdisi,
  _ayar: CariAyari,
): { vade: string | number; odeme: string; para: string } {
  return { vade: '', odeme: '', para: '' }
}

export function riskKullanimi(_g: RiskGirdisi): RiskSonucu | null {
  return null
}

export function riskKarari(_s: RiskSonucu | null): RiskKarari {
  return 'gec'
}
