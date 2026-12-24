#!/usr/bin/env node
/**
 * KTL-240 · OPS-851: SEAT 51302000, 51350000 ve 51302003 modellerinin DOLU ağırlık değerinin düzeltilmesi (canlı katalog_model.teknik + UnoPIM).
 * Kaynak: seat-brochure-2024-11.pdf (iki sayfada aynı değer; manifestte sayfa/satır alıntısı). ÇEKİNCE: 2024-03 fişi eski baskıdır ve bu üç satırda
 * SEAT 35 değerlerini taşır (canlı ve UnoPIM bu eski değerle aynıydı). Her satır eski değer KİLİTLİdir: alan yalnız manifestteki eski değerdeyse değişir.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ktl240-manifest.json`, kurallar `ktl240-kurallar.mjs`, motor `ktl240-motor.mjs`.
 * OPS-ONAY-NO: 851
 * OPS-ONAY-MANIFEST-SHA256: f7a21af99dda1f7cd7823d2071501bb05d8d3be96cad6789794cfc12f9a3ab03
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl240-yaz.mjs --hedef canli|unopim --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ktl240-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ktl240',
  betikAd: 'ktl240-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ktl240-manifest.json'),
  kural: {
    alanlar: { canli: ['weight_kg'], unopim: ['weight_kg'] },
    beklenenSayim: { 'canli/weight_kg': 3, 'unopim/weight_kg': 3 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
