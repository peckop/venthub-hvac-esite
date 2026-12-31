import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Açılış hazırlık bayrağı (ALT-494): yayın sonrası yeni kapsayıcı Docker/Coolify sağlık kontrolünü açılış ısıtması
 * bitmeden geçerse trafik soğuk önbellekli kapsayıcıya binerdi (ölçüm 31 Aralık: ilk `/tr/hesapla` 21,7 sn). `/api/health`
 * bu bayrak kalkana dek 503 `isiniyor` döner; Traefik "starting" kapsayıcıyı yönlendirmez, eski kapsayıcı kapanmaz.
 *
 * Sözleşme:
 * - Bayrak yalnız AÇILIŞTA geçerlidir: bir kez hazır olan kapsayıcı, sonradan webhook ısıtması ya da veritabanı hatası
 *   yüzünden bir daha 503 dönmez (hazır geri alınmaz).
 * - Tavan: açılıştan `HAZIR_TAVAN_MS` sonra ısıtma bitmemiş olsa da hazır sayılır (veritabanı kapalıyken yayın takılmasın).
 *   Tavan, Docker `start-period` (30 sn) ile Coolify deneme payının (5 sn aralık × 10 deneme) içinde kalır.
 * - Isıtma kapalıysa (geliştirme, test, derleme, `VENTHUB_ISITMA=0`) bayrak yoktur: hemen hazır.
 *
 * Durum `globalThis` üzerinde tutulur: `instrumentation.ts` ve rota paketleri ayrı derlenebilir, modül örneği paylaşılmaz.
 */
export const HAZIR_TAVAN_MS = 40_000

const ANAHTAR = Symbol.for('venthub.baslangic.hazirlik')

interface Durum {
  hazir: boolean
}

function durum(): Durum {
  const kap = globalThis as unknown as Record<symbol, Durum | undefined>
  return (kap[ANAHTAR] ??= { hazir: false })
}

/** Bayrağı kaldırır (yalnız ilk çağrı etkilidir; neden günlüğe yazılır, kişisel veri taşımaz). */
export function hazirIsaretle(neden: 'isitma-bitti' | 'isitma-baslamadi' | 'tavan'): void {
  const d = durum()
  if (d.hazir) return
  d.hazir = true
  gunluk(neden === 'tavan' ? 'uyari' : 'bilgi', 'acilis-hazir', { neden, uptimeSn: Math.floor(process.uptime()) })
}

/**
 * Kapsayıcı trafiğe hazır mı. `gerekli` = açılış ısıtması bu süreçte koşuyor mu (`isitmaGerekli(process.env)`); koşmuyorsa
 * beklenecek bir şey yoktur. Tavan dolunca bayrak kalıcı olarak kalkar.
 */
export function hazirMi(gerekli: boolean, uptimeSn: number = process.uptime()): boolean {
  if (!gerekli) return true
  if (durum().hazir) return true
  if (uptimeSn * 1000 >= HAZIR_TAVAN_MS) {
    hazirIsaretle('tavan')
    return true
  }
  return false
}

/** Yalnız sınav için: bayrağı açılış öncesi duruma getirir. */
export function hazirlikiSifirla(): void {
  durum().hazir = false
}
