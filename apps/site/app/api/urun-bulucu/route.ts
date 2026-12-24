import { kokBulucuAgirVerisi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/kok-bulucu-veri'
import { dilMi } from '@/lib/dil'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cokFazlaIstek, oranSiniri } from '@/lib/yetki/oran-siniri'

/**
 * Ürünler kökü ürün bulucusunun ağır verisi (URN-314): `GET /api/urun-bulucu?lang=tr|en`. Kök sayfa model listesini HTML'inde taşımaz; istemci
 * ilk seçimde ya da adreste `?b=`/`#marka=`/`?ihtD=` varken bu uçtan (dil başına) bir kez çeker. Cetvel: yeni-site-standard.md Y25 (oran sınırı),
 * rendering-cache-standard.md (anonim okuma, kişiselleştirme yok, fiyat yok).
 *
 * - Anonim, çerezsiz, fiyatsız: yanıt herkese aynıdır; istekten yalnız `lang` okunur ve doğrulanır (kural 12: kiracı sorgudan ASLA).
 * - Oran sınırı: `uc` kodda SABİT dizedir. Sınırı aşan istek 429 + Retry-After alır.
 * - Hata gövdesi ayrıntı vermez (kural 11): okuma düşerse 500 ve yalnız `{ durum: 'hata' }`; neden günlüğe yazılır.
 * - Önbellek: dil başına paylaşılan (CDN `s-maxage`); katalog etiket tazelemesi bu uca yetişmez, bir saatlik bayatlık kabul (bulucu yardımcı yüzeydir).
 */
export const dynamic = 'force-dynamic'

const UC = 'urun-bulucu'
const PENCERE_MS = 10_000
const AZAMI = 30

const BASLIK = { 'Cache-Control': 'public, max-age=300, s-maxage=3600' } as const
const ONBELLEKSIZ = { 'Cache-Control': 'no-store' } as const

export async function GET(istek: Request): Promise<Response> {
  const sinir = oranSiniri({ uc: UC, pencereMs: PENCERE_MS, azami: AZAMI }, istek.headers)
  if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)

  const dil = new URL(istek.url).searchParams.get('lang')
  if (dil === null || !dilMi(dil)) return Response.json({ durum: 'gecersiz' }, { status: 400, headers: ONBELLEKSIZ })

  try {
    const { veri, eksik } = await kokBulucuAgirVerisi(dil)
    // Bulucu kurulamıyorsa (veri yok, eşik aşılmıyor) boş ağır parça: istemci bölümü zaten çizmemiştir; yanıt yine geçerlidir.
    return Response.json({ durum: 'ok', veri: veri ?? { modeller: [], urunler: [], turler: [], gruplar: [] } }, { headers: eksik ? ONBELLEKSIZ : BASLIK })
  } catch (hata) {
    gunluk('hata', 'urun-bulucu-okuma-dustu', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    return Response.json({ durum: 'hata' }, { status: 500, headers: ONBELLEKSIZ })
  }
}
