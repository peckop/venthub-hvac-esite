import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'

/**
 * URN-379 test desteği: GERÇEK Supabase istemcisi, `fetch` sahte bir PostgREST'e yönlenmiş olarak kurulur (ağ yok, tip iddiası yok).
 * Yanıt kaynağa göre verilir (`mahal` = uygulama_mahal, `yazi` = icerik_yazi); `{ kod }` verilen kaynak o PostgREST hata koduyla döner (42501 → 403).
 * Dizi yanıt `offset` ve `limit` sorgu parametrelerine göre dilimlenir (gerçek PostgREST gibi: `.range()` sayfalaması sınanabilir). Her istek kaydedilir.
 */
export type SahteYanit = { veri: unknown } | { kod: string }
export type KaynakAdi = 'mahal' | 'yazi'
export type SahteYanitlar = Partial<Record<KaynakAdi, SahteYanit>>

export interface KayitliIstek {
  kaynak: KaynakAdi | 'bilinmeyen'
  yontem: string
  adres: URL
  apikey: string | null
}

export const ANON_ANAHTAR = 'anon-test-anahtari'

function kaynakBul(adres: URL): KaynakAdi | 'bilinmeyen' {
  if (adres.pathname.endsWith('/uygulama_mahal')) return 'mahal'
  if (adres.pathname.endsWith('/icerik_yazi')) return 'yazi'
  return 'bilinmeyen'
}

const json = { 'content-type': 'application/json' }

export function sahteIstemci(yanitlar: SahteYanitlar, istekler: KayitliIstek[] = []): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const kaynak = kaynakBul(adres)
    istekler.push({ kaynak, yontem: ayar?.method ?? 'GET', adres, apikey: new Headers(ayar?.headers).get('apikey') })
    const yanit = kaynak === 'bilinmeyen' ? undefined : yanitlar[kaynak]
    if (yanit === undefined) return new Response(JSON.stringify({ code: 'PGRST000', message: 'yanıt tanımlı değil', details: null, hint: null }), { status: 500, headers: json })
    if ('kod' in yanit) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: yanit.kod === '42501' ? 403 : 500, headers: json })
    if (!Array.isArray(yanit.veri)) return new Response(JSON.stringify(yanit.veri), { status: 200, headers: json })
    const bas = Number(adres.searchParams.get('offset') ?? '0')
    const sinir = adres.searchParams.get('limit')
    const dilim = sinir === null ? yanit.veri.slice(bas) : yanit.veri.slice(bas, bas + Number(sinir))
    return new Response(JSON.stringify(dilim), { status: 200, headers: json })
  }
  return createClient<Database>('http://127.0.0.1:1', ANON_ANAHTAR, { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
export async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

/** Ağaçtaki Suspense sınırları (çözülmemiş sayfa ağacında): sınırın neyi sardığı ve yedeği ölçülür. */
export function suspenseleriBul(dugum: ReactNode, bulunan: Array<ReactElement<{ fallback?: ReactNode; children?: ReactNode }>> = []): Array<ReactElement<{ fallback?: ReactNode; children?: ReactNode }>> {
  if (!isValidElement(dugum)) return bulunan
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) bulunan.push(el)
  for (const c of Children.toArray(el.props.children)) suspenseleriBul(c, bulunan)
  return bulunan
}

/** `uygulama_mahal` satırı (seçilen kolonlar). */
export const mahalSatiri = (kod: string, tip: 'bina' | 'mekan', adTr: string, adEn: string | null = null): Record<string, unknown> => ({
  id: `id-${kod}`, kod, tip, ad_tr: adTr, ad_en: adEn,
})

/** `icerik_yazi` satırı (seçilen kolonlar). */
export const yaziSatiri = (kod: string, baslik: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `id-${kod}`, kod, raf: 'konfor', baslik_tr: baslik, yayin_tarihi: '2026-11-03', durum: 'yayinda', ...ek,
})
