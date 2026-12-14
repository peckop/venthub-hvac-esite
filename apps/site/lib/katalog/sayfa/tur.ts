import type { SozlukAnahtari } from '@/i18n'
import type { RotaTuru } from '@/lib/rota'

/**
 * `[bolum]/[slug]` rotasının D0'da çizdiği rota türleri ve her birinin görünen etiketi (URN-189).
 *
 * Çizilmeyenler: `aileSayfa` (üst aile; ad yükleyicisi yok, bkz. `statik-parametreler.test.ts` başı), `marka`, `rehber`,
 * `sabit` ve `kok` (bunlar başka rotaların işidir ya da tek parçalı adreslerdir). Tür bu listede değilse rota 404 verir.
 */
export const SAYFA_TURLERI = ['kategori', 'aile', 'urun', 'uygulama'] as const satisfies readonly RotaTuru[]

export type SayfaTuru = (typeof SAYFA_TURLERI)[number]

export function sayfaTuruMu(tur: RotaTuru): tur is SayfaTuru {
  return (SAYFA_TURLERI as readonly RotaTuru[]).includes(tur)
}

/**
 * Tür etiketinin sözlük anahtarı (kural 7: görünen metin sözlükten gelir). Anahtarlar üretilmiş sözlükte VAR olan
 * karşılıklara bağlıdır (site-ek kuralı 3: prototipte karşılığı olan metin yinelenmez); anahtar sözlükten kalkarsa bu
 * tablo derlenmez. `aile` = seri (vitrin birimi, `katalog_aile`), `urun` = model (SKU).
 */
export const TUR_ETIKETI = {
  kategori: 'ps.kategori',
  aile: 'ds.duzey-seri',
  urun: 'pu.model',
  uygulama: 'ds.uygulama-alani-ust',
} as const satisfies Record<SayfaTuru, SozlukAnahtari>
