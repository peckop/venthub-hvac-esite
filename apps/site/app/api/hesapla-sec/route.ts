import { satirlariZenginlestir } from '@/lib/hesaplayici/fan-urun-bilgi'
import { fanUrunBilgisiYukle, fanVeriSetiYukle } from '@/lib/hesaplayici/fan-veri-yukle'
import { hesaplaSecIsle } from '@/lib/hesaplayici/hesapla-sec'
import { ISITMA_BASLIGI } from '@/lib/baslangic/isitma'
import { istekKaynagiCoz, serverTiming, sogukAsamalariTopla, sogukBaslikAdi } from '@/lib/katalog/sayfa/hesapla-soguk-olcum'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cokFazlaIstek, oranSiniri } from '@/lib/yetki/oran-siniri'

/**
 * Hesapla aracı fan önerisi ucu (TSR-311 dilim 2b): `GET /api/hesapla-sec?lang&q&p&kul&cikis&cap[&tur&alt]`.
 * Çekirdek `lib/hesaplayici/hesapla-sec.ts` (`hesaplaSecIsle`, testli); bu dosya ince kabuktur: oran sınırı, veri yükleyicisi, başlıklar.
 * Seçimden sonra dönen satırlar (en çok 25) marka, seri, fotoğraf ve model adresiyle zenginleşir (`fan-urun-bilgi.ts`, HS2-113).
 * Anonim, çerezsiz, kiracı sunucuda sabit (kural 12: istekten asla okunmaz); yanıt herkese aynıdır, bu yüzden `public, s-maxage=300`.
 * Girdi sunucuda doğrulanır (geçersiz → 400), yükleyici düşerse 503; hata gövdesi ayrıntı vermez ve önbelleğe girmez (kural 11).
 * Ürün bilgisi okuması düşerse satırlar eksik alanlı döner ve yanıt önbelleğe girmez (kart yine çizilir, istemci sonra yeniden dener).
 * Cetvel: yeni-site-standard.md Y25 (oran sınırı), rendering-cache-standard.md (anonim okuma).
 */
export const dynamic = 'force-dynamic'

const UC = 'hesapla-sec'
const PENCERE_MS = 10_000
const AZAMI = 30

const gunlugeYaz = (olay: string) => (hata: unknown): void => {
  gunluk('hata', olay, { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
}

export async function GET(istek: Request): Promise<Response> {
  const sinir = oranSiniri({ uc: UC, pencereMs: PENCERE_MS, azami: AZAMI }, istek.headers)
  if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)
  const arama = new URL(istek.url).searchParams
  const { sonuc, asamalar } = await sogukAsamalariTopla(
    () => hesaplaSecIsle(arama, fanVeriSetiYukle, gunlugeYaz('hesapla-sec-veri-okunamadi')),
    istekKaynagiCoz(istek.headers.get(ISITMA_BASLIGI)),
  )
  let govde = sonuc.govde
  let tamam = true
  const zenginBas = performance.now()
  if (sonuc.durum === 200 && govde.durum === 'ok') {
    const z = await satirlariZenginlestir(govde, arama.get('lang') === 'en' ? 'en' : 'tr', fanUrunBilgisiYukle, gunlugeYaz('hesapla-sec-urun-okunamadi'))
    govde = z.yanit
    tamam = z.tamam
  }
  const zenginMs = performance.now() - zenginBas
  const basliklar: Record<string, string> = sonuc.durum === 200 && tamam ? { 'Cache-Control': 'public, s-maxage=300' } : { 'Cache-Control': 'no-store' }
  // Server-Timing (URN-436): önbellek kaçırılırsa veri setinin aşama süreleri; zenginleştirme her yanıtta. CDN'de önbelleğe girmiş yanıt, onu üreten
  // isteğin süresini taşır (`Age` başlığı ayırır). Süreler gizli değildir: yalnız aşama adı ve ms.
  basliklar['Server-Timing'] = serverTiming([...asamalar.map(sogukBaslikAdi), { ad: 'zenginlestirme', ms: zenginMs }])
  return Response.json(govde, { status: sonuc.durum, headers: basliklar })
}
