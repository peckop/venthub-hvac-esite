import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * URN-383 test desteği: GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok; yeniden deneme kapalı).
 * Yanıtı bir sağlayıcı işlev verir (istek adresindeki `offset`/`limit`/süzgeç parametrelerine bakabilir); her istek kaydedilir.
 * `{ kod }` o PostgREST hata koduyla döner (42501 → 403), `{ ag: true }` fetch'in fırlatmasıdır, `toplam` Content-Range'e yazılır.
 * `diziyiKes` PostgREST'in tek yanıtta en çok `maxSatir` satır döndürmesini ve sessizce kesmesini taklit eder (canlıda 1000).
 */
export type SahteYanit = { veri: unknown; toplam?: number } | { kod: string } | { ag: true }
export type KaynakAdi = 'iliski' | 'model'

export interface KayitliIstek {
  kaynak: KaynakAdi | 'bilinmeyen'
  yontem: string
  adres: URL
}

export type YanitSaglayici = (istek: KayitliIstek) => SahteYanit | undefined

export const KIRACI = '11111111-1111-4111-8111-111111111111'

/** Hata yanıtının mesajı: hiçbir çıktıda görünmemelidir (ayrıntı sızıntısı testi bunu arar). */
export const GIZLI_AYRINTI = 'gizli-ayrinti-tablo-adi-ve-kolon'

function kaynakBul(adres: URL): KaynakAdi | 'bilinmeyen' {
  const yol = adres.pathname
  if (yol.endsWith('/katalog_model_iliski')) return 'iliski'
  if (yol.endsWith('/katalog_model')) return 'model'
  return 'bilinmeyen'
}

export function sahteIstemci(saglayici: YanitSaglayici, istekler: KayitliIstek[] = []): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const istek: KayitliIstek = { kaynak: kaynakBul(adres), yontem: ayar?.method ?? 'GET', adres }
    istekler.push(istek)
    const yanit = saglayici(istek)
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST000', message: GIZLI_AYRINTI, details: GIZLI_AYRINTI, hint: null }), { status: 500, headers: { 'content-type': 'application/json' } })
    if ('ag' in yanit) throw new TypeError(GIZLI_AYRINTI)
    if ('kod' in yanit) return new Response(JSON.stringify({ code: yanit.kod, message: GIZLI_AYRINTI, details: GIZLI_AYRINTI, hint: null }), { status: yanit.kod === '42501' ? 403 : 500, headers: { 'content-type': 'application/json' } })
    const bas = Number(istek.adres.searchParams.get('offset') ?? '0')
    const n = Array.isArray(yanit.veri) ? yanit.veri.length : 0
    const aralik = yanit.toplam === undefined ? null : `${n === 0 ? '*' : `${bas}-${bas + n - 1}`}/${yanit.toplam}`
    return new Response(JSON.stringify(yanit.veri), { status: 200, headers: { 'content-type': 'application/json', ...(aralik === null ? {} : { 'content-range': aralik }) } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', {
    global: { fetch: sahteFetch },
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
  })
}

/** İstek adresindeki `offset` ve `limit` (range). */
export const aralik = (istek: KayitliIstek): { bas: number; adet: number } => ({ bas: Number(istek.adres.searchParams.get('offset') ?? '0'), adet: Number(istek.adres.searchParams.get('limit') ?? '0') })

/** Bir tabloyu (dizi) istenen aralıkla ve en çok `maxSatir` satırla döndürür: PostgREST tavanı taklidi. */
export function diziyiKes(tum: readonly unknown[], istek: KayitliIstek, maxSatir = 1000): SahteYanit {
  const { bas, adet } = aralik(istek)
  return { veri: tum.slice(bas, bas + Math.min(adet, maxSatir)), toplam: tum.length }
}

/** `katalog_model` satırı (okunan kolonlar). */
export const modelSatiri = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id: `m${n}`, sku: `SKU-${n}`, ad_tr: `Model ${n}`, ad_en: `Model ${n} en`, ...ek })

/** `katalog_model_iliski` satırı (okunan kolonlar). */
export const iliskiSatiriHam = (kaynak: number, hedef: number, tur = 'aksesuar', sira = 0): Record<string, unknown> => ({ kaynak_model_id: `m${kaynak}`, hedef_model_id: `m${hedef}`, tur, sira })
