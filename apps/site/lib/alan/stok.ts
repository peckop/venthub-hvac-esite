/**
 * Stok alanı: saf işlevler (ADM-16 dilim 3). KIRMIZI İSKELET: türler ve imzalar var, gövdeler boş değer döner;
 * gerçek mantık sonraki commit'te gelir.
 *
 * Kaynak tablo stok_hareket (ERP-2, ALT-276); yanında depo, stok_rezervasyon, stok_sayim. Kaynak: prototip _kart/stok.js, ADM-16.
 * Eşlik: `__eslik__/stok.json`.
 */
import type { Sayisal } from './belge'

export type HareketTuru = 'giris' | 'cikis' | 'transfer'

/** stok_hareket satırı. Hareket silinmez; düzeltme `ters` alanıyla bağlı ters kayıtla yapılır. */
export interface StokHareket {
  id: string
  kod: string
  tarih: string
  tur: HareketTuru
  neden: string
  sku: string
  depo: string
  /** Yalnız transferde: hedef depo. */
  hedef: string
  miktar: number | string
  /** Kaynak belge (`tür:id`). */
  belge: string
  /** Bu hareketi düzelten ters kaydın kimliği (dolu ise düzeltilmiştir); ters kayıtta düzelttiği hareketin kimliği. */
  ters: string
  not: string
}

export type RezervasyonDurumu = 'aktif' | 'dustu' | 'kullanildi'

/** stok_rezervasyon satırı. */
export interface StokRezervasyon {
  id: string
  sku: string
  depo: string
  miktar: number | string
  kaynak: string
  bitis: string
  durum: RezervasyonDurumu
  neden: string
  not: string
}

/** Miktar hesabı için okunan alanlar: bilinmeyen `tur` ve sayı olmayan `miktar` sıfır sayılır. */
export interface HareketOzeti {
  sku: string
  tur: string
  miktar: Sayisal
  depo?: string
  hedef?: string
  tarih?: string
}

export interface RezervasyonOzeti {
  sku: string
  durum: string
  miktar: Sayisal
  depo?: string
}

export interface StokAyari {
  /** Doğruysa stok eksiye düşebilir. */
  eksi?: boolean
}

export interface HareketGirdisi {
  tur: HareketTuru
  sku: string
  depo?: string
  hedef?: string
  miktar?: Sayisal
}

export interface UrunSatiriGirdisi {
  hareketler: readonly HareketOzeti[]
  rezervasyonlar: readonly RezervasyonOzeti[]
  /** Ürün başına kritik stok seviyesi. */
  kritik?: Readonly<Record<string, Sayisal>>
  depo?: string
  /** Bugünün tarihi (YYYY-AA-GG): hareketsiz gün sayısı için. */
  bugun: string
}

export interface UrunSatiri {
  sku: string
  miktar: number
  rezerve: number
  ayrilan: number
  bekleyen: number
  kullanilabilir: number
  kritik: number | null
  altinda: boolean
  sonGiris: string
  sonCikis: string
  hareketsiz: number | null
}

export type HareketSonucu =
  | { ok: true }
  | { ok: false; hata: 'miktar' | 'hedef' }
  | { ok: false; hata: 'eksi'; mevcut: number }

export interface YeniStokHareket {
  tarih: string
  tur: HareketTuru
  neden: string
  sku: string
  depo: string
  hedef: string
  miktar: number | string
  belge: string
  ters: string
  not: string
}

export type TersSonucu = { ok: true; hareket: YeniStokHareket } | { ok: false; hata: 'yok' }

export function miktar(_hareketler: readonly HareketOzeti[], _sku: string, _depo?: string): number {
  return 0
}

export function rezerve(_rezervasyonlar: readonly RezervasyonOzeti[], _sku: string, _depo?: string): number {
  return 0
}

export function urunSatirlari(_g: UrunSatiriGirdisi): UrunSatiri[] {
  return []
}

export function hareketDogrula(
  _h: HareketGirdisi,
  _hareketler: readonly HareketOzeti[],
  _ayar: StokAyari,
): HareketSonucu {
  return { ok: false, hata: 'miktar' }
}

export function tersKayit(_h: StokHareket | null | undefined, _tarih: string): TersSonucu {
  return { ok: false, hata: 'yok' }
}
