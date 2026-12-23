#!/usr/bin/env node
/**
 * OPS-875 (kart KTL-254): 9 serideki 49 modelin kısa açıklaması (katalog_model.kisa_aciklama_tr / kisa_aciklama_en), UnoPIM short_description'dan,
 * HTML etiketi sıyrılmış düz metin, YALNIZ BOŞ alana (98 hücre). Her satırda UnoPIM ham metni ve kaynak dizini sayfa eşleşmesi. UnoPIM'e yazım yoktur.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops875-manifest.json`, kurallar `ops875-kurallar.mjs`, motor `ops875-motor.mjs`, ortak yedek denetimi `yedek-denetim-kurallari.mjs`.
 * OPS-ONAY-NO: 875
 * OPS-ONAY-MANIFEST-SHA256: 8261fac2935b6d63b1f8841709b9c455a8a86e830326e901ffb9536d78ebde49
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops875-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops875-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops875',
  betikAd: 'ops875-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops875-manifest.json'),
  kural: { beklenenSayim: { kisa_aciklama_tr: 49, kisa_aciklama_en: 49 } },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
