import { canliYayinMi } from '@/lib/harita/yayin'
import { llmsMetniYukle } from '@/lib/harita/onbellek'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * `/llms.txt` (kart ALT-466). `/sitemap.xml` ile aynı kurallar: ÖNİZLEMEDE 404 (dizine açma şalteri `VENTHUB_YAYIN=canli` kapalıyken dosya YOKTUR),
 * derlemede üretilmez (`force-dynamic`; canlı katalog okur), harita önbelleği ve etiketleriyle tazelenir, okuma hatasında 503 + Retry-After
 * (boş 200 değil). Metin `lib/harita/llms.ts`te üretilir: sayılar harita kümelerinden, adresler rota modülünden.
 */
export const dynamic = 'force-dynamic'

export async function GET(): Promise<Response> {
  if (!canliYayinMi()) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  try {
    const metin = await llmsMetniYukle()
    return new Response(metin, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' },
    })
  } catch (hata) {
    gunluk('hata', 'llms-txt-uretilemedi', { ileti: hata instanceof Error ? hata.message : String(hata) })
    return new Response('Service Unavailable', { status: 503, headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' } })
  }
}
