import type { GunlukOkuma, ImhaUyarisi } from './tipler'

/** Son imha koşumundan bu yana geçebilecek en uzun süre: günlük cron + 12 saat pay (STS-47 planı). */
export const IMHA_ESIGI_MS = 36 * 60 * 60 * 1000

/**
 * Saf karar (zaman enjekte, ağ yok). Her koşum her kiracıya bir satır yazar; bu yüzden "son kayıt 36 saatten eski" imhanın
 * çalışmadığı demektir.
 * - okuma başarısız / bozuk zaman → 'olculemedi' (YEŞİL DEĞİL)
 * - hiç kayıt → 'hic-kosmadi' (uyarı)
 * - yetki yok → 'yetkisiz' (hüküm yok; "hiç koşmadı" DENMEZ)
 * - son koşum taze ama kalan > 0 → 'eksik'; kalan = 0 → 'tamam'
 * - son koşum şu andan 36 saat (dahil) ya da daha eski → 'gecikti'; tam eşikte uyarı, 35s59 yeşil
 * - son koşum gelecekte (saat kayması) → 'tamam' sayılmaz, 'olculemedi'
 */
export function imhaUyarisi(okuma: GunlukOkuma, simdi: Date): ImhaUyarisi {
  if (okuma.durum === 'yetkisiz') return 'yetkisiz'
  if (okuma.durum !== 'tamam') return 'olculemedi'
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) return 'olculemedi'
  if (okuma.satirlar.length === 0) return 'hic-kosmadi'
  let enYeni = Number.NEGATIVE_INFINITY
  let enYeniKalan = 0
  for (const satir of okuma.satirlar) {
    const ms = Date.parse(satir.kosum_zamani)
    if (Number.isNaN(ms)) return 'olculemedi'
    if (ms > enYeni) {
      enYeni = ms
      enYeniKalan = satir.kalan
    }
  }
  if (enYeni > simdiMs) return 'olculemedi'
  if (simdiMs - enYeni >= IMHA_ESIGI_MS) return 'gecikti'
  // Son koşum süresi geçen satırı bitiremedi (azami parti, zaman bütçesi ya da kilitli satır): ertesi koşuma kalır, ama görünür olmalı.
  return enYeniKalan > 0 ? 'eksik' : 'tamam'
}
