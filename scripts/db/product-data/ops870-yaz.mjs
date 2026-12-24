#!/usr/bin/env node
/**
 * OPS-870 (kart KTL-254): sıcaklık alanları, yalnız canlı katalog_model.teknik. Design prototipinin ürün verisinden (katalog-2026-10-04.json urun[sku].t), canlıda boş alanlara YALNIZ BOŞ alana yazılır
 * (86 hücre, 73 model). Her satırda kaynak dizini sayfası ve baskıdaki ifade (birebir); E ATEX satırlarında baskıdaki ad ile bizim ad yan yana. UnoPIM'e yazım yoktur.
 * Baskıda karşılığı olmayan 15 hücre pakete girmez (manifestte yalniz_prototipte). Heatmaster F400 (10 hücre) onay kalemi 871'dir, bu pakette yok.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops870-manifest.json`, kurallar `ops870-kurallar.mjs`, motor `ops870-motor.mjs`, ortak yedek denetimi `yedek-denetim-kurallari.mjs`.
 * OPS-ONAY-NO: 870
 * OPS-ONAY-MANIFEST-SHA256: 6b0a13610cbbdef60702d54b0463212d3299f4bba28c218b849e165568e0f020
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops870-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops870-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops870',
  betikAd: 'ops870-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops870-manifest.json'),
  kural: {
    alanlar: { canli: ['max_ambient_temp_c', 'min_operating_temperature_c', 'max_operating_temperature_c'] },
    beklenenSayim: { 'canli/max_ambient_temp_c': 30, 'canli/min_operating_temperature_c': 13, 'canli/max_operating_temperature_c': 43 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
