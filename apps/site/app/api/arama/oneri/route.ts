import { dilMi } from '@/lib/dil'
import { aramaOneriEslesmeleri, aramaSorgusu, aramaYap, ARAMA_EN_AZ, type OneriEslesmeleri, type OneriMarkaSatiri } from '@/lib/katalog/sayfa/arama'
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
const MODEL_AZAMI = 4
const SAYFA_AZAMI = 4

/** Yanıt gövdesi; alanlar arama sayfasıyla aynı kaynaktan (`aramaYap`) gelir. */
export interface OneriYaniti {
  durum: 'ok'
  q: string
  /** Doğrudan git: adı sorguyla eşleşen tür (kategori); yoksa null. */
  tur: { ad: string; adres: string | null; modelSayisi: number } | null
  urunler: { ad: string; modelSayisi: number; foto: string | null; adres: string | null; tur?: string }[]
  modeller: { ad: string; kod: string; seriAd: string; adres: string | null; seriKodu: string }[]
  /** AR-39: adı (katalog adı + marka) eşleşen kataloglar, en çok 3; `belgeler?q=<ad>` adresiyle. */
  belgeler: BelgeOnerisi[]
  /** Prototip `ara()`: ad eşlemeli markalar (3), ürün grupları (2), ürün türleri (3). */
  markalar: OneriMarkaSatiri[]
  gruplar: OneriEslesmeleri['gruplar']
  turler: OneriEslesmeleri['turler']
  /** Sayfa bağlantıları (en çok 4): ad istemcide sözlük anahtarından yazılır. */
  sayfalar: { anahtar: string; href: string }[]
  /** SSS grubu (AR-P2): soru, alt satırda tür adı, tür sayfası; en çok 3. */
  sss: OneriEslesmeleri['sss']
  /** Yazım düzeltmesi ("Bunu mu demek istediniz") ve gevşetilmiş sorgu notu. */
  bunuMu: { ad: string; q: string } | null
  gevsek: { q: string; q2: string } | null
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
    const bos: OneriYaniti = { durum: 'ok', q, tur: null, urunler: [], modeller: [], belgeler: [], markalar: [], gruplar: [], turler: [], sayfalar: [], sss: [], bunuMu: null, gevsek: null }
    return Response.json(bos, { headers: BASLIK })
  }

  try {
    const [sonuc, eslesme] = await Promise.all([aramaYap({ q, sayfa: 1, dil }, ARAMA_YUKLEYICILERI), aramaOneriEslesmeleri({ q, dil }, ARAMA_YUKLEYICILERI)])
    const yanit: OneriYaniti = {
      durum: 'ok',
      q: sonuc.q,
      tur: sonuc.dogrudan === null ? null : { ad: sonuc.dogrudan.ad, adres: sonuc.dogrudan.href ?? null, modelSayisi: sonuc.dogrudan.modelSayisi },
      urunler: sonuc.seriler.slice(0, URUN_AZAMI).map((s) => ({ ad: s.ad, modelSayisi: s.modelSayisi, foto: s.foto ?? null, adres: s.href ?? null, ...(s.turAd === undefined ? {} : { tur: s.turAd }) })),
      modeller: sonuc.modeller.slice(0, MODEL_AZAMI).map((m) => ({ ad: m.ad, kod: m.sku, seriAd: m.seriAd, adres: m.href ?? null, seriKodu: m.seriKodu })),
      belgeler: belgeOnerileri(sonuc.q, dil),
      markalar: eslesme.markalar,
      gruplar: eslesme.gruplar,
      turler: eslesme.turler,
      sss: eslesme.sss,
      sayfalar: sonuc.sayfalar.slice(0, SAYFA_AZAMI).map((s) => ({ anahtar: s.anahtar, href: s.href })),
      bunuMu: sonuc.bunuMu,
      gevsek: sonuc.gevsek,
    }
    return Response.json(yanit, { headers: BASLIK })
  } catch (hata) {
    gunluk('hata', 'arama-oneri-okuma-dustu', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    return Response.json({ durum: 'hata' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
