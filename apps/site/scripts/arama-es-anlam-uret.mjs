// URN-371: arama eş anlam verisini prototipten üretir (elle liste yok).
//   node scripts/arama-es-anlam-uret.mjs <prototip vitrin klasörü>
// Yazar: lib/katalog/sayfa/arama-es-anlam.json (prototip assets/veri/arama-es-anlam.json birebir kopya) ve
//        lib/katalog/sayfa/arama-kok-dal.json (prototip katalog verisindeki `kok[].dal`: ürün grubu kimliği → ürün türü kodları).
// `kok:<grup>` hedefi sitede bu türlerin köklerine çözülür (sitenin kök kategori kodları prototipin grup kimlikleriyle aynı değil).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const kok = process.argv[2]
if (!kok) throw new Error('kullanım: node scripts/arama-es-anlam-uret.mjs <prototip vitrin klasörü>')
const hedef = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'katalog', 'sayfa')
const es = readFileSync(join(kok, 'assets', 'veri', 'arama-es-anlam.json'), 'utf8')
JSON.parse(es)
writeFileSync(join(hedef, 'arama-es-anlam.json'), es)
const katalog = JSON.parse(readFileSync(join(kok, 'assets', 'veri', 'katalog-2026-10-04.json'), 'utf8'))
const grup = {}
for (const g of katalog.kok) grup[g.id] = [...g.dal]
writeFileSync(join(hedef, 'arama-kok-dal.json'), `${JSON.stringify(grup, null, 1)}\n`)
process.stdout.write(`es anlam kopyalandı; ${Object.keys(grup).length} grup yazıldı\n`)
