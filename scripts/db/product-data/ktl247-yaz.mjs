#!/usr/bin/env node
/**
 * KTL-247 · OPS-861: 13 Vort Quadro Evo modelinde canlı katalog_model.teknik.noise_lpa_3m_db (3 m ses basıncı, Mart 2023 baskısı) alanının boşaltılması.
 * Güncel resmî baskı (Residential Ventilation 2024 Eylül, s.97) yalnız 2 m ses basıncı verir; 2 m → 3 m dönüşümü hesapla yazılmaz. Kademe satırlarındaki 2 m değerleri değişmez.
 * Her satır eski değer KİLİTLİdir: alan yalnız manifestteki eski değerdeyse boşaltılır. Tek canlı yazım yolu `katalog_yukle` (karar 413).
 * Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz" dedikten sonra. Hedef yalnız `canli` (UnoPIM alanı ölçülemedi, pakette satırı yok).
 * Veri `ktl247-manifest.json`, kurallar `ktl247-kurallar.mjs`, motor `ktl247-motor.mjs`.
 * OPS-ONAY-NO: 861
 * OPS-ONAY-MANIFEST-SHA256: 1475114af7446fd0a71e156d3bf5ea534be43aebbeae205acdffa34bab455ede
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl247-yaz.mjs --hedef canli --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ktl247-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ktl247',
  betikAd: 'ktl247-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ktl247-manifest.json'),
  kural: {
    alanlar: { canli: ['noise_lpa_3m_db'], unopim: [] },
    beklenenSayim: { 'canli/noise_lpa_3m_db': 13 },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
