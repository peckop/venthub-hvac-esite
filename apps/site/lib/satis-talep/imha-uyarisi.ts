import type { GunlukOkuma, ImhaUyarisi } from './tipler'

/** Son imha koşumundan bu yana geçebilecek en uzun süre: günlük cron + 12 saat pay (STS-47 planı). */
export const IMHA_ESIGI_MS = 36 * 60 * 60 * 1000

/**
 * Saf karar (zaman enjekte, ağ yok). Her koşum her kiracıya bir satır yazar; bu yüzden "son kayıt 36 saatten eski" imhanın
 * çalışmadığı demektir.
 * - okuma başarısız / bozuk zaman → 'olculemedi' (YEŞİL DEĞİL)
 * - hiç kayıt → 'hic-kosmadi' (uyarı)
 * - son koşum şu andan 36 saat (dahil) ya da daha eski → 'gecikti'; tam eşikte uyarı, 35s59 yeşil
 * - son koşum gelecekte (saat kayması) → 'tamam' sayılmaz, 'olculemedi'
 */
export function imhaUyarisi(okuma: GunlukOkuma, simdi: Date): ImhaUyarisi {
  if (okuma.durum !== 'tamam') return 'olculemedi'
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) return 'olculemedi'
  if (okuma.satirlar.length === 0) return 'hic-kosmadi'
  let enYeni = Number.NEGATIVE_INFINITY
  for (const satir of okuma.satirlar) {
    const ms = Date.parse(satir.kosum_zamani)
    if (Number.isNaN(ms)) return 'olculemedi'
    if (ms > enYeni) enYeni = ms
  }
  if (enYeni > simdiMs) return 'olculemedi'
  return simdiMs - enYeni >= IMHA_ESIGI_MS ? 'gecikti' : 'tamam'
}
