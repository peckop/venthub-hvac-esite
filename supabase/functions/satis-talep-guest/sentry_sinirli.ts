// SİTEDEN GELEN TALEP — SINIRLI SENTRY GÖNDERİMİ (STS-46 PR-B). Deno'ya bağlı DEĞİL; içe aktarma yok (gönderici dışarıdan verilir).
//
// NİÇİN: yapılandırma hatası (ortam değişkeni ya da ayar eksik) HER istekte aynı olayı üretir; kimliksiz ucta bu, saldırganın (ya da
// düz trafiğin) Sentry kotasını ve yanıt süresini tüketmesi demektir. İki sınır:
//  1) isolate başına, anahtar (hata kodu) başına en çok 5 dakikada bir gönderim (modül düzeyi son-gönderim zamanı); `console.error`
//     bu sınırın DIŞINDA kalır ve her seferinde yazılır (görünürlük kaybolmaz).
//  2) Yanıt en çok 2 sn bekler: Sentry yavaşsa ya da takılırsa istek bekletilmez. Ortak `_shared/sentry.ts` istek iptali (AbortSignal)
//     kabul etmez; bu yüzden zaman aşımı `Promise.race` ile uygulanır (gönderim arkada sürebilir, yanıt beklemez). Hata yutulur.
// Yalnız KOD gider; ek veri yok, kişisel veri taşıyabilecek hiçbir değer buradan geçmez.

export type SentryGondericisi = (mesaj: string, seviye: 'error', ek: Record<string, unknown>) => Promise<void>

export const SENTRY_ARALIK_MS = 5 * 60 * 1000
export const SENTRY_BEKLEME_MS = 2000
/** Anahtar sayısı sabit kodlardan gelir; yine de bellek sınırı (hata kodu değişkense harita sınırsız büyümesin). */
const SENTRY_ANAHTAR_SINIRI = 50

export type SentrySecenek = { simdi?: () => number; aralikMs?: number; beklemeMs?: number }

export function sinirliSentry(
  gonder: SentryGondericisi,
  secenek: SentrySecenek = {},
): (anahtar: string, mesaj: string, ek?: Record<string, unknown>) => Promise<void> {
  const simdi = secenek.simdi ?? (() => Date.now())
  const aralikMs = secenek.aralikMs ?? SENTRY_ARALIK_MS
  const beklemeMs = secenek.beklemeMs ?? SENTRY_BEKLEME_MS
  const sonGonderim = new Map<string, number>()

  return async (anahtar, mesaj, ek = {}) => {
    const t = simdi()
    const onceki = sonGonderim.get(anahtar)
    if (onceki !== undefined && t - onceki < aralikMs) return
    if (sonGonderim.size >= SENTRY_ANAHTAR_SINIRI) sonGonderim.clear()
    sonGonderim.set(anahtar, t)
    let zamanlayici: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        Promise.resolve().then(() => gonder(mesaj, 'error', { kod: anahtar, ...ek })),
        new Promise<void>((coz) => {
          zamanlayici = setTimeout(coz, beklemeMs)
        }),
      ])
    } catch {
      // Gözlem kanalı isteği düşürmez: hata yutulur.
    } finally {
      if (zamanlayici !== undefined) clearTimeout(zamanlayici)
    }
  }
}
