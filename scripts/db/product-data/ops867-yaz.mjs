#!/usr/bin/env node
/**
 * OPS-867 (kart OPS-867): teknik alanlar. (1) Vortice In-Line Fans 191875'te basılı çalışma sıcaklığı (CA V0, CA MD, CA ES: −25/+50 °C) ve motor ömrü ("en az" saat) boş hücreleri; (2) SEAT ailesi (broşür Kasım 2024)
 * boş güç/akım/ağırlık ve SEAT genel yanlış akım/ağırlık (STORM ve JET'te yalnız boş hücreler). İki hedef: canlı katalog_model.teknik (--hedef canli) ve UnoPIM values.common (--hedef unopim, ayrı koşum; UnoPIM'de motor ömrü yok).
 * Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops867-manifest.json`, kurallar `ops867-kurallar.mjs`, motor `ops867-motor.mjs`.
 * OPS-ONAY-NO: 867
 * OPS-ONAY-MANIFEST-SHA256: 9b63f5e9752912458e97e024f630e012fe0b0dc0ee2bfb930c1f590f95e38720
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops867-yaz.mjs --hedef canli|unopim --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops867-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops867',
  betikAd: 'ops867-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops867-manifest.json'),
  kural: {
    alanlar: {"canli":["absorbed_current_a","max_absorbed_power_w","max_operating_temperature_c","min_operating_temperature_c","motor_life_h","size_a_mm","size_b_mm","size_c_mm","weight_kg"],"unopim":["absorbed_current_a","max_absorbed_power_w","max_operating_temperature_c","min_operating_temperature_c","size_a_mm","size_b_mm","size_c_mm","weight_kg"]},
    beklenenSayim: {"canli/motor_life_h":59,"canli/max_operating_temperature_c":27,"unopim/max_operating_temperature_c":27,"canli/min_operating_temperature_c":27,"unopim/min_operating_temperature_c":27,"canli/absorbed_current_a":39,"unopim/absorbed_current_a":39,"canli/weight_kg":11,"unopim/weight_kg":11,"canli/max_absorbed_power_w":20,"unopim/max_absorbed_power_w":20,"canli/size_a_mm":8,"unopim/size_a_mm":8,"canli/size_b_mm":8,"unopim/size_b_mm":8,"canli/size_c_mm":8,"unopim/size_c_mm":8},
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
