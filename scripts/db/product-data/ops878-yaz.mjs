#!/usr/bin/env node
/**
 * OPS-878 (kart KTL-259): besleme gerilimi, yalnız canlı katalog_model.teknik, 10 model. Nordik HVLS 7 model: voltage_v KALDIRILIR, min_voltage_v / max_voltage_v yazılır
 * (sitedeki Besleme satırı "100–240 V · ..." / "200–480 V · ..." gösterir); H AD elektrikli 3 model: voltage_v 400 → 380. Kaynak: güncel baskı (Nordik: HVLS 194582 s.11, Ağustos 2026;
 * H AD: Air Door Range 189461 s.6, Mayıs 2025), prototip besleme metniyle uyuşur. DOLU alanı değiştirir: her hücrede ESKİ DEĞER KİLİDİ, model düzeyinde atlama + rapor.
 * Storm 10, Vorticel MP, Vorticel A-E, QBK SAL-KC EVO ve UnoPIM'de gerilimi boş 623 model pakette YOK. UnoPIM'e yazım yoktur.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ops878-manifest.json`, kurallar `ops878-kurallar.mjs`, motor `ops878-motor.mjs`, ortak yedek denetimi `yedek-denetim-kurallari.mjs`.
 * OPS-ONAY-NO: 878
 * OPS-ONAY-MANIFEST-SHA256: 4e6a73310b1cbac79400de15c0b5e1bafa8ae53c11d157aced242a1ca003131e
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops878-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops878-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops878',
  betikAd: 'ops878-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops878-manifest.json'),
  kural: {
    alanlar: { canli: ['voltage_v', 'min_voltage_v', 'max_voltage_v'] },
    beklenenSayim: { 'canli/voltage_v': 10, 'canli/min_voltage_v': 7, 'canli/max_voltage_v': 7 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
