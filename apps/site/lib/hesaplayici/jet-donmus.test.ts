// @vitest-environment node
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { jet, type JetGirdi } from './hesap'
import donmus from './jet-donmus.fikstur.json'
import { jetOner } from './otopark'
import { HESAP_VERISI } from './veri'

/**
 * HS3-127, HS3-245 (TSR-332): `jet()` çekirdeği ayrılırken Jet fan aracının sonucu değişmez. `jet-donmus.fikstur.json`, çekirdek ayrılmadan ÖNCEKİ kodla
 * (master 3861baea3) üretildi: ızgaranın her girdisi için `jet()` ve `jetOner()` çıktısının tamamının özeti (sha256) ve okunur üç sayı (debi, itki, adet).
 * Fikstür formül BİLEREK değişirse yeniden üretilir. TSR-335'te üretildi: otopark önerisi kat planının sıralı adedine geçti (`otopark.ts` `jetOner()`). Eskisiyle kıyas:
 * `jet()` özeti 216 satırın hepsinde, tünel satırlarının tamamı birebir aynı; adet yalnız 72 × 40 × 3 m, 5000/6000'de değişti (11 → 12, iki mod).
 * TSR-340'ta yeniden üretildi (MVZ-44): otoparkta trafik yerine kapasite × pay, tünelde kritik hız yangın gücünden, yangın kaybı ve giriş kaybı 0,4. Otopark satırlarında pay, eski
 * satırın hareketine en yakın değerdir (araç varsa %100, yoksa %20).
 */
const TABAN: ReadonlyArray<readonly [number, number, number, number, number]> = [
  // boy, en, yükseklik, kapasite, trafik: HS3-141…HS3-146
  [72, 40, 3, 100, 100], [50, 20, 3, 40, 40], [30, 20, 3, 100, 100], [100, 60, 3, 100, 100], [150, 100, 3, 100, 100], [72, 40, 3, 5000, 6000],
]
const IZGARA: ReadonlyArray<readonly [number, number, number, number, number]> = [
  ...TABAN,
  ...[15, 47.5, 120, 1000].flatMap((boy) => [12, 33.3, 100].flatMap((en) => [2.2, 4.75].flatMap((yuk) => ([[0, 0], [250, 640]] as const).map(([c, t]) => [boy, en, yuk, c, t] as const)))),
]

export const GIRDILER: readonly JetGirdi[] = ['otopark', 'tunel'].flatMap((tip) =>
  ['normal', 'duman'].flatMap((mod) => IZGARA.map(([boy, en, yukseklik, kapasite, trafik]): JetGirdi => ({ tip, mod, boy: String(boy), en: String(en), yukseklik: String(yukseklik), kapasite: String(kapasite), trafik: String(trafik), pay: kapasite > 0 ? '100' : '20', mevsim: 'yaz', guc: '30', karsi: '0' }))),
)

const ozet = (x: unknown): string => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 24)

function satir(g: JetGirdi): (string | number | null)[] {
  const s = jet(g), o = jetOner(s, HESAP_VERISI)
  return [s.hata === undefined ? s.debi : null, s.hata === undefined ? s.itki : null, o.liste[0]?.n ?? null, ozet(s), ozet(o)]
}

describe('jet() ve jetOner() donmuş çıktı (HS3-245)', () => {
  it('en az 200 girdi, otopark ve tünel, normal ve duman', () => {
    expect(GIRDILER.length).toBeGreaterThanOrEqual(200)
    expect(donmus).toHaveLength(GIRDILER.length)
  })

  it('her girdide jet() ve jetOner() çıktısı değişiklikten öncekiyle birebir', () => {
    expect(GIRDILER.map(satir)).toEqual(donmus)
  })
})
