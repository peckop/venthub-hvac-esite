#!/usr/bin/env node
/**
 * KTL-242 · OPS-852: SEAT 50 serisi üç modelde (51501000, 51502000, 51502003) gürültü ölçüm noktasından gelen azami/asgari debi ve basıncın BOŞALTILMASI
 * (canlı katalog_model.teknik 12 hücre + UnoPIM 12 hücre). Değerler seat-brochure-2024-11.pdf s.20 NOISE LEVELS tablosunun çalışma noktalarıdır; model başına
 * gerçek azami değer sayısal okunamıyor (s.9: yalnız seri tavanı 5000-15000 m3/h, 1700 Pa), bu yüzden doğrusu yazılmaz. Her satır eski değer KİLİTLİdir.
 * Tek canlı yazım yolu `katalog_yukle` (karar 413). Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz" dedikten sonra.
 * Veri `ktl242-manifest.json`, kurallar `ktl240-kurallar.mjs`, motor `ktl240-motor.mjs`.
 * OPS-ONAY-NO: 852
 * OPS-ONAY-MANIFEST-SHA256: 6336b659daec6a4318efc95ff17681cf6bf121d24188851470dc395fe796ee53
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl242-yaz.mjs --hedef canli|unopim --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { main, manifestOzeti } from './ktl240-motor.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const BAG = {
  kod: 'ktl242',
  betikAd: 'ktl242-yaz.mjs',
  betik: fileURLToPath(import.meta.url),
  manifestYolu: join(BURASI, 'ktl242-manifest.json'),
  kural: {
    alanlar: {
      canli: ['max_delivery_m3h', 'min_delivery_m3h', 'max_static_pressure_pa', 'min_static_pressure_pa'],
      unopim: ['max_delivery_m3h', 'min_delivery_m3h', 'max_total_pressure_pa', 'min_static_pressure_pa'],
    },
    beklenenSayim: {
      'canli/max_delivery_m3h': 3, 'canli/min_delivery_m3h': 3, 'canli/max_static_pressure_pa': 3, 'canli/min_static_pressure_pa': 3,
      'unopim/max_delivery_m3h': 3, 'unopim/min_delivery_m3h': 3, 'unopim/max_total_pressure_pa': 3, 'unopim/min_static_pressure_pa': 3,
    },
  },
}
export const ozet = () => manifestOzeti(BAG.manifestYolu)

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2), BAG).then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
