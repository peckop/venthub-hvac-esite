#!/usr/bin/env node
/**
 * OPS-866 (kart OPS-866): Lineo Quiet / Quiet T / Quiet ES 19 modelde teknik.noise_level_db_a = 193047 baskısı en yüksek hız GÖVDE (BREAKOUT) Lp (OPS kararı; eski site güncel gövde değerinde,
 * emiş noise_lpa_3m_db alanında); boş noise_lpa_3m_db ve noise_lpa_3m_casing_db hücreleri güncel baskıdan doldurulur (yalnız boş alana). Sayfada görünen ses hiçbir modelde değişmez.
 * İki hedef: canlı katalog_model.teknik (--hedef canli) ve UnoPIM values.common (--hedef unopim, ayrı koşum). Her satır eski değer KİLİTLİdir. Tek canlı yazım yolu `katalog_yukle` (karar 413).
 * Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra. Kademe tablosu canlıda zaten güncel baskıyla aynı: pakette yazılmaz.
 * Veri `ops866-manifest.json`, kurallar `ops866-kurallar.mjs`, motor `ops866-motor.mjs`.
 * OPS-ONAY-NO: 866
 * OPS-ONAY-MANIFEST-SHA256: 52704b5a3f7f08e687ee0fb78041acbf9890928ac950e332e2d12c43facfd3fa
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops866-yaz.mjs --hedef canli|unopim --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ops866-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ops866',
  betikAd: 'ops866-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ops866-manifest.json'),
  kural: {
    alanlar: { canli: ['noise_level_db_a', 'noise_lpa_3m_db', 'noise_lpa_3m_casing_db'], unopim: ['noise_level_db_a', 'noise_lpa_3m_db', 'noise_lpa_3m_casing_db'] },
    beklenenSayim: {"canli/noise_level_db_a":19,"unopim/noise_level_db_a":19,"unopim/noise_lpa_3m_db":7,"unopim/noise_lpa_3m_casing_db":7,"canli/noise_lpa_3m_db":1,"canli/noise_lpa_3m_casing_db":1},
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
