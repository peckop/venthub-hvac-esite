/**
 * Sağlık ucu (imaj HEALTHCHECK'i ve Coolify sağlık kontrolü). Canlı siteyle aynı yol: /api/health.
 * Veritabanına gitmez: süreç ayakta ve istek karşılıyorsa 200. Önbelleğe alınmaz.
 */
export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ durum: 'ok' }, { headers: { 'Cache-Control': 'no-store' } })
}
