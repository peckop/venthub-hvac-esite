import { dilMi } from '@/lib/dil'
import { aramaSorgusu, aramaYap, ARAMA_EN_AZ } from '@/lib/katalog/sayfa/arama'
import { belgeOnerileri, type BelgeOnerisi } from '@/lib/belgeler/oneri'
import { ARAMA_YUKLEYICILERI } from '@/lib/katalog/sayfa/arama-yukleyiciler'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cokFazlaIstek, oranSiniri } from '@/lib/yetki/oran-siniri'

/**
 * Arama önerisi ucu (URN-203 D3): başlıktaki arama kutusu yazarken çağırır. `GET /api/arama/oneri?q=…&lang=tr|en`.
 * Cetvel: yeni-site-standard.md Y25 (oran sınırı), rendering-cache-standard.md (anon okuma, kişiselleştirme yok).
 *
 * - Anonim, çerezsiz, fiyatsız: yanıt herkese aynıdır, kiracı sunucuda sabittir (`VITRIN_KIRACI_ID`, yükleyicilerde); istekten
 *   yalnız `q` ve `lang` okunur ve ikisi de doğrulanır (kural 12: kiracı sorgudan ASLA).
 * - Aynı arama mantığı: liste ilk ürünü = öneri ilk ürünü (K8.4); yeni eşleme yazılmaz, `aramaYap` yeniden kullanılır.
 * - Oran sınırı: `uc` kodda SABİT dizedir (istemci değerinden türetilmez; Y25). Sınırı aşan istek 429 + Retry-After alır.
 * - Hata gövdesi ayrıntı vermez (kural 11): okuma düşerse 500 ve yalnız `{ durum: 'hata' }`; neden günlüğe yazılır.
 * - Boyut: ürün (seri) en çok 4, model en çok 6 (prototip SearchBox ölçüsü); sorgu 2-64 karakter, kısaysa boş liste.
 */
export const dynamic = 'force-dynamic'

const UC = 'arama-oneri'
const PENCERE_MS = 10_000
const AZAMI = 30
const URUN_AZAMI = 4
const MODEL_AZAMI = 6

/** Yanıt gövdesi; alanlar arama sayfasıyla aynı kaynaktan (`aramaYap`) gelir. */
export interface OneriYaniti {
  durum: 'ok'
  q: string
  /** Doğrudan git: adı sorguyla eşleşen tür (kategori); yoksa null. */
  tur: { ad: string; adres: string | null; modelSayisi: number } | null
  urunler: { ad: string; modelSayisi: number; foto: string | null; adres: string | null }[]
  modeller: { ad: string; kod: string; seriAd: string; adres: string | null }[]
  /** AR-39: adı (katalog adı + marka) eşleşen kataloglar, en çok 3; `belgeler?q=<ad>` adresiyle. */
  belgeler: BelgeOnerisi[]
}

const BASLIK = { 'Cache-Control': 'public, max-age=60' } as const

export async function GET(istek: Request): Promise<Response> {
  const sinir = oranSiniri({ uc: UC, pencereMs: PENCERE_MS, azami: AZAMI }, istek.headers)
  if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)

  const url = new URL(istek.url)
  const dil = url.searchParams.get('lang')
  if (dil === null || !dilMi(dil)) return Response.json({ durum: 'gecersiz' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })

  const q = aramaSorgusu(url.searchParams.get('q') ?? undefined)
  if (Array.from(q).length < ARAMA_EN_AZ) {
    const bos: OneriYaniti = { durum: 'ok', q, tur: null, urunler: [], modeller: [], belgeler: [] }
    return Response.json(bos, { headers: BASLIK })
  }

  try {
    const sonuc = await aramaYap({ q, sayfa: 1, dil }, ARAMA_YUKLEYICILERI)
    const yanit: OneriYaniti = {
      durum: 'ok',
      q: sonuc.q,
      tur: sonuc.dogrudan === null ? null : { ad: sonuc.dogrudan.ad, adres: sonuc.dogrudan.href ?? null, modelSayisi: sonuc.dogrudan.modelSayisi },
      urunler: sonuc.seriler.slice(0, URUN_AZAMI).map((s) => ({ ad: s.ad, modelSayisi: s.modelSayisi, foto: s.foto ?? null, adres: s.href ?? null })),
      modeller: sonuc.modeller.slice(0, MODEL_AZAMI).map((m) => ({ ad: m.ad, kod: m.sku, seriAd: m.seriAd, adres: m.href ?? null })),
      belgeler: belgeOnerileri(sonuc.q, dil),
    }
    return Response.json(yanit, { headers: BASLIK })
  } catch (hata) {
    gunluk('hata', 'arama-oneri-okuma-dustu', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    return Response.json({ durum: 'hata' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
