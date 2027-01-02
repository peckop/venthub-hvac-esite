#!/usr/bin/env node
/**
 * OPS-867 (kart OPS-867): teknik alanlar. (1) Vortice In-Line Fans 191875'te basılı çalışma sıcaklığı (CA V0, CA MD, CA ES: −25/+50 °C) ve motor ömrü ("en az" saat) boş hücreleri; (2) SEAT ailesi (broşür Kasım 2024)
 * boş güç/akım/ağırlık ve SEAT genel yanlış akım/ağırlık (STORM ve JET'te yalnız boş hücreler). İki hedef: canlı katalog_model.teknik (--hedef canli) ve UnoPIM values.common (--hedef unopim, ayrı koşum; UnoPIM'de motor ömrü yok).
 * Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops867-manifest.json`, kurallar `ops867-kurallar.mjs`, motor `ops867-motor.mjs`.
 * OPS-ONAY-NO: 867
 * OPS-ONAY-MANIFEST-SHA256: 6ffcefae5641874fea2892d56321a1669736f8527756ba2ce74019bf261c46ed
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
    alanlar: {"canli":["max_operating_temperature_c","min_operating_temperature_c","motor_life_h","size_a_mm","size_b_mm","size_c_mm"],"unopim":["max_operating_temperature_c","min_operating_temperature_c","size_a_mm","size_b_mm","size_c_mm"]},
    beklenenSayim: {"canli/motor_life_h":59,"canli/max_operating_temperature_c":27,"unopim/max_operating_temperature_c":27,"canli/min_operating_temperature_c":27,"unopim/min_operating_temperature_c":27,"canli/size_a_mm":8,"unopim/size_a_mm":8,"canli/size_b_mm":8,"unopim/size_b_mm":8,"canli/size_c_mm":14,"unopim/size_c_mm":14},
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
