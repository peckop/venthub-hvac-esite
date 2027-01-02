#!/usr/bin/env node
/**
 * KTL-246 · OPS-857: Lineo 200/250/315 (VRT-17180, 17181, 17182) ölçü (A, B, C) ve ağırlık düzeltmesi (canlı katalog_model.teknik + UnoPIM) ve UnoPIM koruma sınıfı (IP44 → IPX5).
 * Kaynak: Lineo Range 193047 (Mayıs 2026) s.28 (ağırlık, IPX5) ve s.29 (ölçüler); In-Line Fans Range 191875 s.24-25 aynı değerleri verir. Canlı ve UnoPIM'deki eski değerler
 * eski V0 baskısındaki Lineo 200 Q / 250 Q / 315 satırlarıdır. Her satır eski değer KİLİTLİdir: alan yalnız manifestteki eski değerdeyse değişir.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ktl246-manifest.json`, kurallar `ktl246-kurallar.mjs`, motor `ktl246-motor.mjs`.
 * OPS-ONAY-NO: 857
 * OPS-ONAY-MANIFEST-SHA256: d443a5177162ebcf9e5b3074d1c53202b862fabd1c75478d05c5d8e383dd2aec
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl246-yaz.mjs --hedef canli|unopim --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ktl246-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ktl246',
  betikAd: 'ktl246-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ktl246-manifest.json'),
  kural: {
    alanlar: {
      canli: ['size_a_mm', 'size_b_mm', 'size_c_mm', 'weight_kg'],
      unopim: ['size_a_mm', 'size_b_mm', 'size_c_mm', 'weight_kg', 'ip_rating'],
    },
    beklenenSayim: {
      'canli/size_a_mm': 2, 'canli/size_b_mm': 3, 'canli/size_c_mm': 3, 'canli/weight_kg': 2,
      'unopim/size_a_mm': 2, 'unopim/size_b_mm': 3, 'unopim/size_c_mm': 3, 'unopim/weight_kg': 2, 'unopim/ip_rating': 3,
    },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
