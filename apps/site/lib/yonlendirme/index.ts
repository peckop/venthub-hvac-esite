/**
 * Eski adres → yeni adres 308 haritası (plan §2.8 madde 5, ALT-177). İskelette BOŞ; harita Dalga 0 parça E ile
 * dolar (adres.json'daki yönlendirmeler + URN-157 tablosu). `proxy.ts` (parça C) yalnız bu işlevi çağırır:
 * statik harita, veritabanı sorgusu YOK (kural 12).
 */
export const ESKI_ADRES_HARITASI: ReadonlyMap<string, string> = new Map()

/** Eski yolun yeni hedefi; haritada yoksa `null` (yönlendirme yok). */
export function yonlendirmeHedefi(yol: string, harita: ReadonlyMap<string, string> = ESKI_ADRES_HARITASI): string | null {
  return harita.get(yol) ?? null
}
