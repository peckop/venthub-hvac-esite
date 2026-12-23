#!/usr/bin/env node
/**
 * OPS-873 (kart KTL-252): teknik alan aktarımı, yalnız canlı katalog_model.teknik. Design prototipinin ürün verisinden (katalog-2026-10-04.json urun[sku].t), canlıda olmayan teknik alanlar YALNIZ BOŞ alana yazılır
 * (62 hücre, 30 model). Her satırda kaynak ve kaynak dizini sayfa eşleşmesi (birebir | çevrim | yok). UnoPIM'e yazım yoktur.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops873-manifest.json`, kurallar `ops873-kurallar.mjs`, motor `ops873-motor.mjs`.
 * OPS-ONAY-NO: 873
 * OPS-ONAY-MANIFEST-SHA256: bc37c83f6538f9aadb27616e5d6f47b1301dc30085cd5cde419cc696b1759d45
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops873-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops873-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops873',
  betikAd: 'ops873-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops873-manifest.json'),
  kural: {
    alanlar: {"canli":["absorbed_current_a","atex_marking","atex_zone","compatible_model","frequency_hz","insulation_class","ip_rating","max_absorbed_power_w","max_delivery_ls","max_delivery_m3h","max_static_pressure_pa","motor_type","noise_level_db_a","nominal_delivery_m3h","rated_power_w","rpm_max","voltage_alt_v","voltage_v","weight_kg"]},
    beklenenSayim: {"canli/max_delivery_m3h":15,"canli/max_delivery_ls":7,"canli/compatible_model":6,"canli/nominal_delivery_m3h":6,"canli/motor_type":3,"canli/rpm_max":2,"canli/voltage_v":2,"canli/weight_kg":6,"canli/rated_power_w":2,"canli/atex_zone":1,"canli/ip_rating":1,"canli/atex_marking":1,"canli/frequency_hz":1,"canli/voltage_alt_v":1,"canli/insulation_class":1,"canli/absorbed_current_a":2,"canli/max_absorbed_power_w":1,"canli/max_static_pressure_pa":2,"canli/noise_level_db_a":2},
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
