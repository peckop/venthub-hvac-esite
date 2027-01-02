import { etiketCoz } from '@/lib/tazeleme/etiket'
import { gercek, hesaplaIsit, type IsitmaBagimliliklari } from './isitma'

/**
 * Webhook sonrası yeniden ısıtma (URN-436): fiyat/yayın durumu/içerik olayı `hesapla-fan-veri-seti` etiketlerini
 * düşürünce ilk müşteri 5,8 sn beklemesin diye, tazelemeden SONRA (`after`) aynı uç tr ve en için ısıtılır.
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

/** Olaylar durulunca ısıt: son olaydan sonra bu kadar sessizlik beklenir (toplu yazımda olay yağmuru tek tura iner). */
export const SESSIZLIK_MS = 10_000
/**
 * İki tur başlangıcı arasındaki en az süre; aynı değer sessizlik beklemesinin tavanıdır (olaylar hiç durulmasa da ısıtma
 * en geç bu kadar fazladan bekleyip koşar, önbellek saatlerce soğuk kalmaz). Toplu yazımda veritabanı okuması bu tavanla
 * sınırlanır: dakikada en çok 1 tur (tr+en tam okuma), olay sayısından bağımsız.
 */
export const TUR_ARASI_MS = 60_000

/** Zaman bağımlılığı: bekleme ve saat enjekte edilir, sınavda sahte saatle ölçülür. */
export interface Zamanlama {
  bekle: (ms: number) => Promise<void>
  simdi: () => number
}

const gercekZaman: Zamanlama = { bekle: gercek.bekle, simdi: () => performance.now() }

let kosan: Promise<void> | null = null
let bekleyen = false
let olaySayaci = 0
let sonTurBasi = Number.NEGATIVE_INFINITY

/** Yalnız sınavlar için: modül durumunu sıfırlar. */
export function tetikSifirla(): void {
  kosan = null
  bekleyen = false
  olaySayaci = 0
  sonTurBasi = Number.NEGATIVE_INFINITY
}

/**
 * Tek uçuşlu, durulunca çalışan ısıtma. Her çağrı bir olay sayar; koşan döngü yoksa başlatır, varsa AYNI sürece bağlar.
 * Döngü: (1) önceki tur başlangıcından `TUR_ARASI_MS` dolana dek bekle, (2) `SESSIZLIK_MS` boyunca yeni olay gelmeyene dek
 * bekle (en çok `TUR_ARASI_MS` fazladan), (3) ısıt; ısıtma sürerken ya da bekleme sırasında olay geldiyse (2)'ye dön.
 * Bekleme `Zamanlama.bekle`'den geçer; gerçek bekleme `unref`'lidir (süreç kapanışını tutmaz). Hata fırlatmaz.
 */
export function yenidenIsit(calistir: () => Promise<void>, z: Zamanlama = gercekZaman): Promise<void> {
  olaySayaci++
  bekleyen = true
  if (kosan !== null) return kosan
  const tur = (async () => {
    try {
      // `kosan` atanana dek döngüye girilmez: eşzamanlı çağrı ayrı döngü açmasın (sahte saatte `bekle` eşzamanlı döner).
      await Promise.resolve()
      while (bekleyen) {
        const ara = sonTurBasi + TUR_ARASI_MS - z.simdi()
        if (ara > 0) await z.bekle(ara)
        const sessizlikBasi = z.simdi()
        let gorulen: number
        do {
          gorulen = olaySayaci
          await z.bekle(SESSIZLIK_MS)
        } while (gorulen !== olaySayaci && z.simdi() - sessizlikBasi < TUR_ARASI_MS)
        bekleyen = false
        sonTurBasi = z.simdi()
        await calistir()
      }
    } catch {
      /* ısıtma ateşle-unuttur; hata `hesaplaIsit` içinde günlüğe yazılır */
    } finally {
      kosan = null
    }
  })()
  kosan = tur
  return tur
}

/** Webhook kabuğunun çağırdığı tek işlev: yerel uca, ilk bekleme olmadan (sunucu zaten dinliyor). */
export function webhookSonrasiIsit(port: string, b?: IsitmaBagimliliklari, z?: Zamanlama): Promise<void> {
  return yenidenIsit(() => hesaplaIsit(port, b, 0), z)
}
