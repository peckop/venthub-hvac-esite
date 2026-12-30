import { etiketCoz } from '@/lib/tazeleme/etiket'
import { hesaplaIsit, type IsitmaBagimliliklari } from './isitma'

/**
 * Webhook sonrası yeniden ısıtma (URN-436): fiyat/yayın durumu/içerik olayı `hesapla-fan-veri-seti` etiketlerini
 * düşürünce ilk müşteri 5,8 sn beklemesin diye, tazelemeden SONRA (`after`) aynı uç tr ve en için bir kez çağrılır.
 * Webhook profiline ve etiket tablosuna dokunmaz; yalnız hangi etiketlerin veri setini düşürdüğünü okur.
 */

/** Veri setinin okuduğu liste türleri (`fanVeriSetiYukle` etiketleri: aile, urun, kategori, marka) ve kademe. */
const VERI_SETI_LISTELERI: ReadonlySet<string> = new Set(['aile', 'urun', 'kategori', 'marka'])

/** Tazelenen etiketlerden biri hesapla veri setini düşürüyor mu? Bozuk etiket yok sayılır (fırlatmaz). */
export function hesapEtkilendiMi(etiketler: readonly string[]): boolean {
  return etiketler.some((e) => {
    const c = etiketCoz(e)
    if (c === null) return false
    if (c.alan === 'kademe') return true
    return c.alan === 'liste' && c.kimlik !== undefined && VERI_SETI_LISTELERI.has(c.kimlik)
  })
}

let kosan: Promise<void> | null = null
let bekleyen = false

/**
 * Tek uçuşlu ısıtma: koşan tur varsa yenisi AYNI sürece bağlanır (ayrı ısıtma açılmaz); koşan turun BAŞLADIĞI andan sonra
 * gelen tazeleme için en çok BİR tur daha koşar (tazeleme bitmeden gelen olayın etkisi kaçmasın). Ardışık N webhook
 * en çok 2 tur eder. Hata fırlatmaz.
 */
export function yenidenIsit(calistir: () => Promise<void>): Promise<void> {
  if (kosan !== null) {
    bekleyen = true
    return kosan
  }
  const tur = (async () => {
    try {
      do {
        bekleyen = false
        await calistir()
      } while (bekleyen)
    } catch {
      /* ısıtma ateşle-unuttur; hata `hesaplaIsit` içinde günlüğe yazılır */
    } finally {
      kosan = null
    }
  })()
  kosan = tur
  return tur
}

/** Webhook kabuğunun çağırdığı tek işlev: yerel uca, bekleme olmadan (sunucu zaten dinliyor). */
export function webhookSonrasiIsit(port: string, b?: IsitmaBagimliliklari): Promise<void> {
  return yenidenIsit(() => hesaplaIsit(port, b, 0))
}
