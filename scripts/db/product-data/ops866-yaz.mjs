#!/usr/bin/env node
/**
 * OPS-866 (kart OPS-866): Lineo Quiet (6) ve Quiet ES (6) modelde teknik.noise_level_db_a = 193047 baskısı en yüksek hız emiş (INTAKE) Lp (OPS kararı; şimdiki değer 2020 baskısı gövde sütunu).
 * İki hedef: canlı katalog_model.teknik (--hedef canli) ve UnoPIM values.common (--hedef unopim, ayrı koşum). Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413).
 * Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra. Kademe tablosu canlıda zaten güncel baskıyla aynı: pakette yazılmaz.
 * Veri `ops866-manifest.json`, kurallar `ops866-kurallar.mjs`, motor `ops866-motor.mjs`.
 * OPS-ONAY-NO: 866
 * OPS-ONAY-MANIFEST-SHA256: abaab5310a2e2e688821259c489c71ccbe711cce1514c48072e803f00126d93c
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops866-yaz.mjs --hedef canli|unopim --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops866-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops866',
  betikAd: 'ops866-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops866-manifest.json'),
  kural: {
    alanlar: { canli: ['noise_level_db_a'], unopim: ['noise_level_db_a'] },
    beklenenSayim: { 'canli/noise_level_db_a': 12, 'unopim/noise_level_db_a': 12 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
