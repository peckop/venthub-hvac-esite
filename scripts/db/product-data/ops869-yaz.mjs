#!/usr/bin/env node
/**
 * OPS-869 (kart OPS-869): SEAT teknik alanlar. SEAT broşürü Kasım 2024'ten boş/yanlış güç, akım (voltage_v ile aynı gerilimin değeri), ağırlık; canlıda boş voltage_v ve voltage_alt_v aynı baskı satırından;
 * SEA-51253300 akımı boşaltılır. İki hedef: canlı katalog_model.teknik (--hedef canli) ve UnoPIM values.common (--hedef unopim, ayrı koşum).
 * Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops869-manifest.json`, kurallar `ops869-kurallar.mjs`, motor `ops869-motor.mjs`.
 * OPS-ONAY-NO: 869
 * OPS-ONAY-MANIFEST-SHA256: e3ab8e2d16e02774bb132a9826f83ebc5210e45cb6e8a38ecea98576776d203e
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops869-yaz.mjs --hedef canli|unopim --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops869-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops869',
  betikAd: 'ops869-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops869-manifest.json'),
  kural: {
    alanlar: {"canli":["absorbed_current_a","max_absorbed_power_w","voltage_alt_v","voltage_v","weight_kg"],"unopim":["absorbed_current_a","max_absorbed_power_w","voltage_alt_v","voltage_v","weight_kg"]},
    beklenenSayim: {"canli/absorbed_current_a":28,"unopim/absorbed_current_a":27,"canli/weight_kg":2,"unopim/weight_kg":2,"canli/max_absorbed_power_w":20,"unopim/max_absorbed_power_w":20,"canli/voltage_v":7,"unopim/voltage_v":7,"canli/voltage_alt_v":6,"unopim/voltage_alt_v":6},
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
