import { HARITA_SATIRLARI } from './harita'

/**
 * Eski adres -> yeni adres 308 haritası (plan §2.8 madde 5, ALT-177; ALT-261 Dalga 0 parça E). Satırlar `harita.ts`'de,
 * `scripts/yonlendirme-uret.mjs` üretir (elle yazılmaz); kapı INV-ADRES-HARITA-1 (`harita.test.ts`). `proxy.ts` yalnız bu
 * işlevi çağırır: statik harita, veritabanı sorgusu YOK (kural 12).
 *
 * Anahtar: dil önekli eski yol (kodlu `pathname`, sorgu ve sondaki `/` yok). Hedef: yeni sitenin yayında bir adresi, sorgusuz
 * (A7). Her anahtarın tek hedefi vardır; hedef başka bir anahtar olamaz (tek sıçrama, A9).
 */
export const ESKI_ADRES_HARITASI: ReadonlyMap<string, string> = new Map(HARITA_SATIRLARI.map(([eski, yeni]) => [eski, yeni]))

/** Eski yolun yeni hedefi; haritada yoksa `null` (yönlendirme yok). */
export function yonlendirmeHedefi(yol: string, harita: ReadonlyMap<string, string> = ESKI_ADRES_HARITASI): string | null {
  return harita.get(yol) ?? null
}
