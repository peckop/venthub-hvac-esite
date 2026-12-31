import { monitorEventLoopDelay } from 'node:perf_hooks'
import os from 'node:os'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Makine yükü günlüğü (ALT-494): yayın geçişinde bozulmanın 2 dk önce başladığı görüldü (ölçüm 3); nedenini sunucuya
 * girmeden ayırmak için uygulama kendi yük satırını yazar: makine yükü (`loadavg`, kapsayıcıda ana makineyi gösterir),
 * boş bellek, olay döngüsü gecikmesi (p99 ve en büyük), süreç belleği. Açılıştan sonra ilk 3 dk 10 sn'de bir (yeni
 * kapsayıcının açılış eğrisi), sonra 60 sn'de bir (yayında eski kapsayıcının kapanış öncesi eğrisi görünür).
 *
 * Bedel: örnek başına iki sistem çağrısı ve bir histogram okuması (mikrosaniye düzeyi); 60 sn'de bir ~230 bayt satır,
 * günde ≈330 KB. Kişisel veri yok. Zamanlayıcı `unref`: süreç çıkışını geciktirmez. Kapatma: `VENTHUB_YUK_GUNLUGU=0`.
 */
export const SIK_ARALIK_MS = 10_000
export const SIK_SURE_MS = 180_000
export const SEYREK_ARALIK_MS = 60_000

export interface YukOrnegi {
  yuk1dk: number
  bosBellekMB: number
  olayGecikmeP99Ms: number
  olayGecikmeEnCokMs: number
  rssMB: number
  uptimeSn: number
}

export interface YukBagimliliklari {
  ornekAl: () => YukOrnegi
  /** Zamanlayıcı kurar; dönen işlev durdurur. */
  zamanla: (is: () => void, ms: number) => () => void
}

const MB = 1024 * 1024
const yuvarla = (n: number, basamak: number): number => (Number.isFinite(n) ? Math.round(n * 10 ** basamak) / 10 ** basamak : 0)

export function gercekBagimliliklar(): YukBagimliliklari {
  const histogram = monitorEventLoopDelay({ resolution: 20 })
  histogram.enable()
  return {
    ornekAl: () => {
      const p99 = histogram.percentile(99) / 1e6
      const enCok = histogram.max / 1e6
      histogram.reset()
      return {
        yuk1dk: yuvarla(os.loadavg()[0] ?? 0, 2),
        bosBellekMB: Math.round(os.freemem() / MB),
        olayGecikmeP99Ms: yuvarla(p99, 1),
        olayGecikmeEnCokMs: yuvarla(enCok, 1),
        rssMB: Math.round(process.memoryUsage.rss() / MB),
        uptimeSn: Math.floor(process.uptime()),
      }
    },
    zamanla: (is, ms) => {
      const kimlik = setInterval(is, ms)
      kimlik.unref()
      return () => clearInterval(kimlik)
    },
  }
}

/** Günlük yalnız üretim sunucusunda (derleme ve geliştirme dışında) yazılır; `VENTHUB_YUK_GUNLUGU=0` kapatır. */
export function yukGunluguGerekli(ortam: Readonly<Record<string, string | undefined>>): boolean {
  return ortam.NODE_ENV === 'production' && ortam.NEXT_PHASE !== 'phase-production-build' && ortam.VENTHUB_YUK_GUNLUGU !== '0'
}

/** Günlüğü başlatır; dönen işlev durdurur. Hata fırlatmaz (ölçüm uygulamayı düşürmez). */
export function yukGunluguBaslat(b: YukBagimliliklari = gercekBagimliliklar()): () => void {
  let durdur: () => void = () => undefined
  let sayac = 0
  const yaz = (): void => {
    try {
      gunluk('bilgi', 'makine-yuku', { ...b.ornekAl() })
    } catch (hata) {
      gunluk('uyari', 'makine-yuku-hata', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    }
  }
  const sikAdet = Math.floor(SIK_SURE_MS / SIK_ARALIK_MS)
  const seyrekBaslat = (): void => {
    durdur = b.zamanla(yaz, SEYREK_ARALIK_MS)
  }
  const dur = b.zamanla(() => {
    yaz()
    sayac += 1
    if (sayac >= sikAdet) {
      dur()
      seyrekBaslat()
    }
  }, SIK_ARALIK_MS)
  durdur = dur
  return () => durdur()
}
