import { canliYayinMi } from '@/lib/harita/yayin'
import { haritaXmlYukle } from '@/lib/harita/onbellek'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * `/sitemap.xml` (kart 1f9c27d4). Tek dosya. DERLEMEDE ÜRETİLMEZ (`force-dynamic`): harita canlı katalog okur, derleme yükü artmasın; ilk istekte
 * üretilir, `lib/harita/onbellek.ts` 6 saat saklar. Kurallar `lib/harita/` başlığındadır.
 *
 *  - ÖNİZLEMEDE 404: dizine açma şalteri kapalıyken (`VENTHUB_YAYIN` canli değil) harita YOKTUR; robots.txt de harita satırı taşımaz.
 *  - OKUMA HATASI 503 + Retry-After: boş 200 harita arama motoruna "site boşaldı" derdi. Eldeki son iyi harita varsa o sunulur (onbellek.ts).
 */
export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  if (!canliYayinMi()) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  try {
    const xml = await haritaXmlYukle()
    return new Response(xml, {
      status: 200,
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' },
    })
  } catch (hata) {
    gunluk('hata', 'site-haritasi-uretilemedi', { ileti: hata instanceof Error ? hata.message : String(hata) })
    return new Response('Service Unavailable', { status: 503, headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' } })
  }
}
