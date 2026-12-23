import { GONE_SATIRLARI } from './gone'
import { HARITA_SATIRLARI } from './harita'
import { MODEL_KODU_SATIRLARI } from './model-kodu'

/**
 * Eski adres -> yeni adres 308 haritası ve kalıcı olarak kalkmış adres (410) kümesi (plan §2.8 madde 5, ALT-177; ALT-261
 * Dalga 0 parça E). Satırlar `harita.ts` ve `gone.ts`'de, `scripts/yonlendirme-uret.mjs` üretir (elle yazılmaz); kapı
 * INV-ADRES-HARITA-1 (`harita.test.ts`). `proxy.ts` yalnız bu işlevleri çağırır: statik veri, veritabanı sorgusu YOK (kural 12).
 *
 * Anahtar: dil önekli eski yol (kodlu `pathname`, sorgu ve sondaki `/` yok). Hedef: yeni sitenin yayında bir adresi, sorgusuz
 * (A7). Her anahtarın tek hedefi vardır; hedef başka bir anahtar olamaz (tek sıçrama, A9). Harita ile 410 kümesi KESİŞEMEZ.
 */
export const ESKI_ADRES_HARITASI: ReadonlyMap<string, string> = new Map(HARITA_SATIRLARI.map(([eski, yeni]) => [eski, yeni]))

/**
 * Proxy'nin KULLANDIĞI harita: üretilmiş harita + elle yazılmış model kodu değişimi (KTL-241, `model-kodu.ts`). Üretilmiş harita ve kapısı ayrı kalır;
 * yeni kümenin kapısı `model-kodu.test.ts`.
 */
export const YONLENDIRME_HARITASI: ReadonlyMap<string, string> = new Map([...ESKI_ADRES_HARITASI, ...MODEL_KODU_SATIRLARI])

/** Kalıcı olarak kalkmış eski adresler (anahtar biçimi haritayla aynı); `proxy.ts` bunlara 410 verir. */
export const GONE_ADRESLERI: ReadonlySet<string> = new Set(GONE_SATIRLARI.map(([eski]) => eski))

/**
 * 410 gövdesi: kısa iki dilli düz metin, sabit (yol ya da sorgu YANSITILMAZ: kullanıcı girdisini yanıta basmak enjeksiyon
 * yüzeyi açar). Sayfa çizilmez; kalkmış adres için kabuk, sözlük ve veri yolu açılmaz. `proxy.ts` kullanır, kapı birebir sınar.
 */
export const GONE_GOVDESI = '410 Gone\nBu adres kalıcı olarak kaldırıldı. / This address has been permanently removed.\n'

/** Eski yolun yeni hedefi; haritada yoksa `null` (yönlendirme yok). */
export function yonlendirmeHedefi(yol: string, harita: ReadonlyMap<string, string> = YONLENDIRME_HARITASI): string | null {
  return harita.get(yol) ?? null
}

/** Yol kalıcı olarak kalkmış bir adres mi (410). */
export function adresKalktiMi(yol: string, gone: ReadonlySet<string> = GONE_ADRESLERI): boolean {
  return gone.has(yol)
}
