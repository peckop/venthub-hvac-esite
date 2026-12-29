import { fanVeriSetiYukle } from '@/lib/hesaplayici/fan-veri-yukle'
import { hesaplaSecIsle } from '@/lib/hesaplayici/hesapla-sec'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cokFazlaIstek, oranSiniri } from '@/lib/yetki/oran-siniri'

/**
 * Hesapla aracı fan önerisi ucu (TSR-311 dilim 2b): `GET /api/hesapla-sec?lang&q&p&kul&cikis&cap[&tur&alt]`.
 * Çekirdek `lib/hesaplayici/hesapla-sec.ts` (`hesaplaSecIsle`, testli); bu dosya ince kabuktur: oran sınırı, veri yükleyicisi, başlıklar.
 * Anonim, çerezsiz, kiracı sunucuda sabit (kural 12: istekten asla okunmaz); yanıt herkese aynıdır, bu yüzden `public, s-maxage=300`.
 * Girdi sunucuda doğrulanır (geçersiz → 400), yükleyici düşerse 503; hata gövdesi ayrıntı vermez ve önbelleğe girmez (kural 11).
 * Cetvel: yeni-site-standard.md Y25 (oran sınırı), rendering-cache-standard.md (anonim okuma).
 */
export const dynamic = 'force-dynamic'

const UC = 'hesapla-sec'
const PENCERE_MS = 10_000
const AZAMI = 30

export async function GET(istek: Request): Promise<Response> {
  const sinir = oranSiniri({ uc: UC, pencereMs: PENCERE_MS, azami: AZAMI }, istek.headers)
  if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)
  const sonuc = await hesaplaSecIsle(new URL(istek.url).searchParams, fanVeriSetiYukle, (hata) => {
    gunluk('hata', 'hesapla-sec-veri-okunamadi', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
  })
  const basliklar = sonuc.durum === 200 ? { 'Cache-Control': 'public, s-maxage=300' } : { 'Cache-Control': 'no-store' }
  return Response.json(sonuc.govde, { status: sonuc.durum, headers: basliklar })
}
