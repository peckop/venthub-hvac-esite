import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Hesapla fan veri setinin SOĞUK yol ölçümü (URN-436). Önbellek kaçırılınca `fanVeriSetiOku` aşama aşama kurulur (seriler, kategoriler, markalar,
 * kullanımlar, modeller, kademe, hesap); sürelerin hangi aşamada harcandığı yayında görünmeden soğuk 5,8 sn'nin sebebi ölçülemez. Ölçüm YALNIZ
 * soğuk yolda çalışır: sıcak yolda `unstable_cache` geri çağrısı hiç koşmaz ve `asamaOlc` ölçer verilmezse `performance.now` bile çağırmaz.
 *
 * Süreler önbelleğe YAZILMAZ (girdi JSON'dur, ölçüm veri değildir): geri çağrı içinde toplanır, istek bağlamı varsa `AsyncLocalStorage` ile route'a
 * taşınır (`Server-Timing`), her koşuda ayrıca tek satır günlüğe de düşer. Sır ve kişisel veri taşımaz: yalnız aşama adı, süre ve bayt sayısı.
 */

export interface AsamaSuresi {
  ad: string
  ms: number
}

export type AsamaOlcer = (ad: string, ms: number) => void

const kapsam = new AsyncLocalStorage<AsamaSuresi[]>()

/** `is`i süreyle çalıştırır; `olcer` yoksa (sıcak yol, ölçüm istenmedi) hiçbir şey eklemez. Hata düşse de süre bildirilir, hata yutulmaz. */
export async function asamaOlc<T>(olcer: AsamaOlcer | undefined, ad: string, is: () => Promise<T>): Promise<T> {
  if (olcer === undefined) return is()
  const bas = performance.now()
  try {
    return await is()
  } finally {
    olcer(ad, performance.now() - bas)
  }
}

/** Route: `is` içinde (önbellek kaçırılırsa) bildirilen soğuk aşamaları isteğe özel toplar. Önbellek isabetinde liste boştur. */
export async function sogukAsamalariTopla<T>(is: () => Promise<T>): Promise<{ sonuc: T; asamalar: readonly AsamaSuresi[] }> {
  const liste: AsamaSuresi[] = []
  const sonuc = await kapsam.run(liste, is)
  return { sonuc, asamalar: liste }
}

/** Soğuk okumanın sonunda çağrılır; istek kapsamı yoksa (arka plan yenilemesi, başka çağıran) sessizce atılır. */
export function sogukAsamaBildir(asamalar: readonly AsamaSuresi[]): void {
  kapsam.getStore()?.push(...asamalar)
}

/** `Server-Timing` başlık değeri: `<ad>;dur=<ms>`. Jetona uymayan karakter tire olur; sonlu olmayan süre atılır. */
export function serverTiming(asamalar: readonly AsamaSuresi[]): string {
  return asamalar
    .filter((a) => Number.isFinite(a.ms) && a.ms >= 0)
    .map((a) => `${a.ad.replace(/[^A-Za-z0-9_-]/g, '-')};dur=${a.ms.toFixed(1)}`)
    .join(', ')
}

/** Soğuk aşamalar başlıkta `soguk-` önekiyle görünür (önbellek isabetinde hiç yoktur); önek burada, ad kuralı tek yerde. */
export function sogukBaslikAdi(asama: AsamaSuresi): AsamaSuresi {
  return { ad: `soguk-${asama.ad}`, ms: asama.ms }
}

/** Next veri önbelleği girdi sınırı 2 MB (`incremental-cache/index.js`: aşan girdi YAZILMAZ, her istek soğuk kalır); uyarı eşiği 1,5 MB. */
export const BOYUT_UYARI_BAYT = 1.5 * 1024 * 1024
export const BOYUT_SINIRI_BAYT = 2 * 1024 * 1024

export type BoyutDurumu = 'tamam' | 'uyari' | 'sinir-asildi'

export function boyutDurumu(bayt: number): BoyutDurumu {
  if (bayt > BOYUT_SINIRI_BAYT) return 'sinir-asildi'
  return bayt >= BOYUT_UYARI_BAYT ? 'uyari' : 'tamam'
}
