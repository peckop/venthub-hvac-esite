import { randomUUID } from 'node:crypto'
import path from 'node:path'

/**
 * DERLEME KİMLİĞİ (ALT-460 madde 2): `next build` işçi süreçleri katalog anlık görüntüsünü her biri ayrı okuyordu (süreç başına bir kez, `derleme-okuma.ts`).
 * Süreçler arası paylaşım için her derlemeye TEK, rastgele bir kimlik ve bir paylaşım dizini verilir; ikisi ortam değişkeni olarak işçilere miras kalır
 * (jest-worker çocuk sürece `process.env`'i aynen geçirir). Kimlik rastgeledir ve her derlemede yenidir: önceki derlemeden kalmış bir dosya (kalıcı `.next/cache`)
 * yeni derlemede ASLA okunmaz, bu yüzden bayat veri yayınlanamaz.
 *
 * NEREDE KURULUR: `next.config.ts` yüklenirken (ana derleme sürecinde, işçiler doğmadan önce). `NEXT_PHASE` o anda henüz yazılmamıştır (Next onu yapılandırma
 * yüklendikten SONRA koyar), bu yüzden derleme komut satırından tanınır: `next build` (argv[2] === 'build'). `next dev`, `next start` ve test süreçleri bu kimliği
 * KURMAZ; kimlik yoksa paylaşım kapalıdır ve her süreç eskisi gibi kendi okumasını yapar (`derleme-paylasim.ts`).
 */
export const DERLEME_KIMLIGI_ENV = 'VENTHUB_DERLEME_KIMLIGI'
export const DERLEME_DIZINI_ENV = 'VENTHUB_DERLEME_DIZINI'

/** `process.env` ile uyumlu ortam tipi; `NodeJS.ProcessEnv` bu depoda NODE_ENV ve NEXT_PUBLIC_* anahtarlarını zorunlu kılar, çıplak nesne vermek tsc'yi kırar. */
export type Ortam = Record<string, string | undefined>

/** Paylaşım dosyalarının `.next` içindeki yeri (Next `cache` dizinini derleme temizliğinde korur; imaj katmanına yalnız derleme çıktısı girer). */
const DIZIN_PARCALARI = ['.next', 'cache', 'venthub-derleme'] as const

export function derlemeKimligiHazirla(
  argv: readonly string[],
  env: Ortam,
  calismaDizini: string,
  uret: () => string = randomUUID,
): boolean {
  if (argv[2] !== 'build') return false
  // İşçi süreçleri yapılandırmayı yeniden yükler; ana süreçten gelen kimlik EZİLMEZ (aynı derlemede tek kimlik).
  if (env[DERLEME_KIMLIGI_ENV] !== undefined && env[DERLEME_KIMLIGI_ENV] !== '') return false
  env[DERLEME_KIMLIGI_ENV] = uret()
  env[DERLEME_DIZINI_ENV] = path.join(calismaDizini, ...DIZIN_PARCALARI)
  return true
}
