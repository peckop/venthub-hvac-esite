import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Kapanış tarafı (ALT-497): yayın geçişinde eski kapsayıcı SIGTERM alınca Next kendi işleyicisiyle HEMEN sunucuyu kapatır
 * (`server.close()`, sonra çıkış 143); vekil sunucu (Traefik) kapsayıcıyı Docker `die` olayında ancak biraz sonra yönlendirmeden
 * çıkarır. Aradaki pencerede gelen istekler kapalı porta düşer: 502 (ölçüm: 66-147 ms'de dönen hızlı hata) ve açık bağlantıda
 * 504 (30 sn). Çözüm: SIGTERM'de sunucuyu `DRAIN_MS` boyunca AÇIK tut (istek karşılamaya devam eder), `/api/health` 503
 * `kapaniyor` döner, sonra Next'in kendi kapanışına devret (uçuştaki istekleri bitirir, çıkar).
 *
 * Sınır: toplam süre Docker durdurma süresini (varsayılan 10 sn) aşmamalı, yoksa SIGKILL isteği yine keser. `KAPANIS_TAVAN_MS`
 * sonrasında süreç zorla 143 ile çıkar. Docker durdurma süresi sunucuda ölçülmedi; değer varsayılana göre seçildi.
 *
 * Next'in işleyicisi `start-server`'da `register` çalışmadan ÖNCE kurulur; bu yüzden onu söküp sarmalarız (`NEXT_MANUAL_SIG_HANDLE`
 * ortam değişkeni imaj ayarı ister). Next işleyici bırakmadıysa (sürüm değişti) drain sonunda doğrudan 143 ile çıkarız;
 * günlükte `onceki: 0` yazar. Durum `globalThis` üzerinde: sağlık ucu ayrı pakette olabilir.
 */
export const DRAIN_MS = 5_000
export const KAPANIS_TAVAN_MS = 8_500

interface Durum {
  kapaniyor: boolean
  kuruldu: boolean
}

declare global {
  var venthubKapanisDurumu: Durum | undefined
}

function durum(): Durum {
  return (globalThis.venthubKapanisDurumu ??= { kapaniyor: false, kuruldu: false })
}

/** SIGTERM alındıktan sonra true; sağlık ucu 503 `kapaniyor` döner (kalkmaz, süreç çıkana dek). */
export function kapaniyorMu(): boolean {
  return durum().kapaniyor
}

/** Süreç yüzeyi (sınavda sahte, üretimde `process`). */
export interface KapanisSureci {
  listeners: () => NodeJS.SignalsListener[]
  removeAllListeners: () => void
  on: (is: NodeJS.SignalsListener) => void
  exit: (kod: number) => void
  uptime: () => number
}

export interface KapanisBagimliliklari {
  surec: KapanisSureci
  zamanla: (is: () => void, ms: number) => void
}

export function gercekKapanis(): KapanisBagimliliklari {
  return {
    surec: {
      listeners: () => process.listeners('SIGTERM'),
      removeAllListeners: () => {
        process.removeAllListeners('SIGTERM')
      },
      on: (is) => {
        process.on('SIGTERM', is)
      },
      exit: (kod) => process.exit(kod),
      uptime: () => process.uptime(),
    },
    zamanla: (is, ms) => {
      setTimeout(is, ms)
    },
  }
}

/** Yalnız üretim sunucusunda (derleme ve geliştirme dışında); `VENTHUB_KAPANIS=0` kapatır. */
export function kapanisGerekli(ortam: Readonly<Record<string, string | undefined>>): boolean {
  return ortam.NODE_ENV === 'production' && ortam.NEXT_PHASE !== 'phase-production-build' && ortam.VENTHUB_KAPANIS !== '0'
}

/** İşleyiciyi kurar (süreç başına bir kez; tekrar çağrı etkisizdir). Hata fırlatmaz. */
export function kapanisiKur(b: KapanisBagimliliklari = gercekKapanis()): void {
  const d = durum()
  if (d.kuruldu) return
  d.kuruldu = true
  try {
    const onceki = b.surec.listeners()
    b.surec.removeAllListeners()
    b.surec.on((sinyal) => {
      if (d.kapaniyor) return // ikinci SIGTERM: ilk kapanış sürüyor
      d.kapaniyor = true
      gunluk('bilgi', 'kapanis-basladi', { onceki: onceki.length, drainMs: DRAIN_MS, uptimeSn: Math.floor(b.surec.uptime()) })
      b.zamanla(() => {
        gunluk('bilgi', 'kapanis-drain-bitti', { uptimeSn: Math.floor(b.surec.uptime()) })
        if (onceki.length === 0) {
          b.surec.exit(143)
          return
        }
        for (const is of onceki) is(sinyal)
      }, DRAIN_MS)
      b.zamanla(() => {
        gunluk('uyari', 'kapanis-zorla', { tavanMs: KAPANIS_TAVAN_MS })
        b.surec.exit(143)
      }, KAPANIS_TAVAN_MS)
    })
  } catch (hata) {
    gunluk('uyari', 'kapanis-kurulamadi', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
  }
}

/** Yalnız sınav için. */
export function kapanisiSifirla(): void {
  const d = durum()
  d.kapaniyor = false
  d.kuruldu = false
}
