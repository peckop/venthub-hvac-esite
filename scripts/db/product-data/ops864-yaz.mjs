#!/usr/bin/env node
/**
 * OPS-864 (KTL kartı OPS-864): (1) 10 Vort Quadro Evo tek hızlı modelde canlı katalog_model.teknik.noise_lpa_3m_db (3 m, Mart 2023 baskısı) boşaltılır (KTL-247 ile aynı karar);
 * (2) H AD 1500 T (VRT-65158) weight_kg 18,5 → 18,0 (Air Door Range Mayıs 2025 s.6). Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413).
 * Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra. Hedef yalnız `canli`.
 * Veri `ops864-manifest.json`, kurallar `ktl247-kurallar.mjs`, motor `ktl247-motor.mjs` (ortak).
 * OPS-ONAY-NO: 864
 * OPS-ONAY-MANIFEST-SHA256: 7f2e7a51cf7b8faf4984db373a1f3ab99b65775945a200966a72bde8fa78b02c
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops864-yaz.mjs --hedef canli --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ktl247-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops864',
  betikAd: 'ops864-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops864-manifest.json'),
  kural: {
    alanlar: { canli: ['noise_lpa_3m_db', 'weight_kg'], unopim: [] },
    beklenenSayim: { 'canli/noise_lpa_3m_db': 10, 'canli/weight_kg': 1 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
