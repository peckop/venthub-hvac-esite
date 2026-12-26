import type { DosyaRedSebebi } from './tipler'

/**
 * Dosya kapısı (IA-4, F3, F4). İstemci kapısıdır: kaza önleyicidir, güvenlik sınırı değildir (yazma yetkisini veritabanı verir).
 * Yalnız `.xlsx` ve `.csv`; `.xls` ve diğer her uzantı reddedilir. 5 MB ve 5000 veri satırı sınırı: aşan dosya TAMAMEN reddedilir.
 * Tarayıcının bildirdiği MIME türüne bakılmaz (işletim sistemleri tutarsız bildirir); uzantı ve boyut karar verir.
 */
export const ICE_AKTAR_MAKS_BAYT = 5 * 1024 * 1024
export const ICE_AKTAR_MAKS_SATIR = 5000

export type DosyaTuru = 'csv' | 'xlsx'

export interface DosyaBilgisi {
  readonly ad: string
  readonly boyut: number
}

export type DosyaKapisiSonucu =
  | { readonly ok: true; readonly tur: DosyaTuru }
  | { readonly ok: false; readonly sebep: Extract<DosyaRedSebebi, 'uzanti' | 'bos' | 'boyut'> }

export function dosyaKapisi(dosya: DosyaBilgisi): DosyaKapisiSonucu {
  const uzanti = /\.(csv|xlsx)$/i.exec(dosya.ad)
  if (uzanti === null) return { ok: false, sebep: 'uzanti' }
  if (!Number.isFinite(dosya.boyut) || dosya.boyut <= 0) return { ok: false, sebep: 'bos' }
  if (dosya.boyut > ICE_AKTAR_MAKS_BAYT) return { ok: false, sebep: 'boyut' }
  return { ok: true, tur: uzanti[1]?.toLocaleLowerCase('en-US') === 'xlsx' ? 'xlsx' : 'csv' }
}

/** Dolu veri satırı sayısı sınırı (başlık hariç). Sınırın kendisi kabul edilir; bir fazlası reddedilir. */
export const satirSayisiKabulEdilir = (doluSatirSayisi: number): boolean => doluSatirSayisi <= ICE_AKTAR_MAKS_SATIR
