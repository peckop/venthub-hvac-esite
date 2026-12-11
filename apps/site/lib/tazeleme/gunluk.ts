/**
 * Tazeleme ucunun yapılandırılmış günlüğü (ALT-261 Dalga 0 parça H). Yeni sitenin ESLint'i `console`'u yasaklar
 * (eslint.config.mjs `no-console`); eski uçtaki `console.warn/error` çağrılarının karşılığı buradadır: tek satır JSON,
 * `stderr`'e. Kişisel veri ve gövde YAZILMAZ (observability): yalnız tablo adı, olay türü, karar ve hata iletisi.
 */
export type GunlukSeviyesi = 'bilgi' | 'uyari' | 'hata'

export function gunluk(seviye: GunlukSeviyesi, olay: string, alanlar: Readonly<Record<string, unknown>> = {}): void {
  process.stderr.write(`${JSON.stringify({ ...alanlar, seviye, olay, zaman: new Date().toISOString() })}\n`)
}
