#!/usr/bin/env node
/**
 * OPS-876 (kart KTL-255): max_delivery_ls, yalnız canlı katalog_model.teknik. Prototipte dolu, canlıda boş; aynı modelin canlı max_delivery_m3h değerinden ÷ 3,6 ile hesaplanıp prototip değeriyle ±0,01 içinde tutan 229 hücre (yalnız boş alana).
 * Baskıda otomatik doğrulanamayan, baskıda farklı ya da hiç olmayan hücreler pakete girmez (tahmin yok); ad farkı (alias) olan 626 hücre canlıda zaten dolu sayılır, yazılmaz.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops876-manifest.json`, kurallar `ops876-kurallar.mjs`, motor `ops876-motor.mjs`, ortak yedek denetimi `yedek-denetim-kurallari.mjs`.
 * OPS-ONAY-NO: 876
 * OPS-ONAY-MANIFEST-SHA256: 206888b3e618d66a8bc6635341b91bbd9eae578569f8c46e19157f50c35c5050
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops876-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops876-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops876',
  betikAd: 'ops876-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops876-manifest.json'),
  kural: {
    alanlar: { canli: ['max_delivery_ls'] },
    beklenenSayim: { 'canli/max_delivery_ls': 229 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
