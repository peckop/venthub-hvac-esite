import { karsilastirEtiketleri } from '@/lib/katalog/sayfa/karsilastir-etiket'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { KARSILASTIR_ADAY_EN_COK, karsilastirEgrileri, karsilastirVerisi, skulerAyikla } from '@/lib/katalog/sayfa/karsilastir'
import { KARSILASTIR_YUKLEYICILERI } from '@/lib/katalog/sayfa/karsilastir-yukleyiciler'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cokFazlaIstek, oranSiniri } from '@/lib/yetki/oran-siniri'

/**
 * Karşılaştır verisi ucu (URN-270, TSR-165): `GET /api/karsilastir?skuler=A,B,C,D&lang=tr|en`. Sayfa statiktir; seçili modeller
 * (adres sorgusu ya da tarayıcıdaki kıyas listesi) yalnız istemcide bilinir, bu uç yalnız o en çok 4 modeli okur.
 * Cetvel: yeni-site-standard.md Y25 (oran sınırı), rendering-cache-standard.md (anon okuma, kişiselleştirme yok).
 *
 * - `&parca=egri` (URN-447): aynı modellerin yalnız fan eğrileri (`{ durum, egriler }`). Hız kademesi eğrileri yanıtın en ağır parçasıdır; pencere önce tabloyu çizer, bunu
 *   sonra ister.
 * - Anonim, çerezsiz, fiyatsız: yanıt herkese aynıdır, kiracı yükleyicilerde sabittir; istekten yalnız `skuler`, `lang` ve `parca` okunur ve
 *   üçü de doğrulanır (kural 12: kiracı sorgudan ASLA). SKU biçimi `skulerAyikla` ile doğrulanır, en çok 8 aday (KS-6: katalogda olmayan düşer, sonra en çok 4 model kalır); bilinmeyen SKU sessizce düşer.
 * - Oran sınırı: `uc` kodda SABİT dizedir. Sınırı aşan istek 429 + Retry-After alır.
 * - Hata gövdesi ayrıntı vermez (kural 11): okuma düşerse 500 ve yalnız `{ durum: 'hata' }`; neden günlüğe yazılır.
 * - Önbellek: kısa `s-maxage` (katalog etiket tazelemesi bu uca yetişmez; 5 dakikalık bayatlık kabul).
 */
export const dynamic = 'force-dynamic'

const UC = 'karsilastir'
const PENCERE_MS = 10_000
const AZAMI = 30

const BASLIK = { 'Cache-Control': 'public, max-age=60, s-maxage=300' } as const
const ONBELLEKSIZ = { 'Cache-Control': 'no-store' } as const

export async function GET(istek: Request): Promise<Response> {
  const sinir = oranSiniri({ uc: UC, pencereMs: PENCERE_MS, azami: AZAMI }, istek.headers)
  if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)

  const url = new URL(istek.url)
  const dil = url.searchParams.get('lang')
  if (dil === null || !dilMi(dil)) return Response.json({ durum: 'gecersiz' }, { status: 400, headers: ONBELLEKSIZ })

  const parca = url.searchParams.get('parca')
  if (parca !== null && parca !== 'egri') return Response.json({ durum: 'gecersiz' }, { status: 400, headers: ONBELLEKSIZ })

  const skuler = skulerAyikla(url.searchParams.get('skuler'), KARSILASTIR_ADAY_EN_COK)
  if (skuler.length === 0) {
    return Response.json(parca === 'egri' ? { durum: 'ok', egriler: [] } : { durum: 'ok', veri: { modeller: [], satirlar: [], farkYok: false, oneri: [] } }, { headers: BASLIK })
  }

  const etiketler = karsilastirEtiketleri(sozluk(dil))
  try {
    if (parca === 'egri') return Response.json({ durum: 'ok', egriler: await karsilastirEgrileri(skuler, dil, KARSILASTIR_YUKLEYICILERI, etiketler) }, { headers: BASLIK })
    const veri = await karsilastirVerisi(skuler, dil, KARSILASTIR_YUKLEYICILERI, etiketler)
    return Response.json({ durum: 'ok', veri }, { headers: BASLIK })
  } catch (hata) {
    gunluk('hata', 'karsilastir-okuma-dustu', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    return Response.json({ durum: 'hata' }, { status: 500, headers: ONBELLEKSIZ })
  }
}
