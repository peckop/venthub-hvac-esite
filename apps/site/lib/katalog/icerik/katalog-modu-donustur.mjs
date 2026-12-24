#!/usr/bin/env node
/**
 * URN-354: prototipin katalog modu katman dosyalarını (`icerik/aile/<ad>-katalog.<dil>.json`) Lineo'nun depo biçimine çevirir:
 * `katalog-modu/<ad>.<dil>.json` = { surum, dil, kaynak, not, sayfalar: [{ no, zemin, alt, katman }] }.
 *
 * - `zemin`: https://medya.venthub.com.tr/katalog/<ad>/z<no>.jpg (prototipteki göreli `katalog/<ad>/z<no>.jpg` yolu tam adrese çevrilir).
 *   Görseller bu betikle YÜKLENMEZ (yükleme Recep onayı + OPS); yerelde var olduğu doğrulanır ve eksik sayısı rapora yazılır.
 * - `surum` ve `kaynak`: ad ile aynı adlı seri/aile içerik dosyasındaki `kaynak` (başındaki "Kaynak: " / "Source: " atılır); yoksa damga metninin ilk cümlesi.
 * - Lineo atlanır (elle bakılan, çevrilmiş dosyası depoda).
 * - Çıktı kararlıdır: aynı girdi aynı bayt (diff gürültüsü yok).
 *
 * Kullanım: node apps/site/lib/katalog/icerik/katalog-modu-donustur.mjs --girdi <icerik/aile dizini> --ornek <assets/ornek dizini> [--yaz]
 *   --yaz yoksa yalnız rapor verir (KURU KOŞU).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TABAN = 'https://medya.venthub.com.tr/katalog/'
const BURASI = dirname(fileURLToPath(import.meta.url))
const HEDEF = join(BURASI, 'katalog-modu')
const ATLA = new Set(['lineo'])

const oku = (yol) => JSON.parse(readFileSync(yol, 'utf8'))
const KAYNAK_ONEKI = /^(Kaynak|Source):\s*/i

/** Ham prototip dosyası → depo biçimi. `kaynakMetni` seri/aile dosyasındaki kaynak satırıdır (yoksa `null`). */
export function donustur(ad, dil, ham, kaynakMetni) {
  const damga = typeof ham._damga === 'string' ? ham._damga : ''
  const kaynak = kaynakMetni === null ? damga.split(/(?<=[.])\s/)[0] : kaynakMetni.replace(KAYNAK_ONEKI, '').trim()
  const sayfalar = ham.sayfalar.map((s) => {
    const zeminAd = String(s.zemin).replace(/^.*\//, '')
    if (!/^z\d+\.jpg$/.test(zeminAd)) throw new Error(`${ad}.${dil}: beklenmeyen zemin adı ${s.zemin}`)
    return { no: s.no, zemin: `${TABAN}${ad}/${zeminAd}`, alt: s.alt, katman: s.katman }
  })
  return { surum: kaynak, dil, kaynak, not: damga, sayfalar }
}

/** Lineo biçimi: üst düzey girintili, her sayfa tek satır. */
export function yaz(v) {
  const ust = { ...v }
  delete ust.sayfalar
  const govde = Object.entries(ust).map(([k, d]) => ` ${JSON.stringify(k)}: ${JSON.stringify(d)}`)
  const sayfalar = v.sayfalar.map((s) => `  ${JSON.stringify(s)}`).join(',\n')
  return `{\n${govde.join(',\n')},\n "sayfalar": [\n${sayfalar}\n ]\n}\n`
}

function arg(ad) {
  const i = process.argv.indexOf(`--${ad}`)
  return i < 0 ? null : process.argv[i + 1]
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const girdi = arg('girdi')
  const ornek = arg('ornek')
  if (girdi === null || ornek === null) {
    process.stderr.write('Kullanım: --girdi <icerik/aile> --ornek <assets/ornek> [--yaz]\n')
    process.exit(2)
  }
  const yazilsin = process.argv.includes('--yaz')
  const adlar = readdirSync(girdi).flatMap((f) => (f.match(/^(.*)-katalog\.tr\.json$/) ? [f.replace(/-katalog\.tr\.json$/, '')] : [])).filter((a) => !ATLA.has(a)).sort()
  let sayfa = 0
  let eksikZemin = 0
  const sorunlar = []
  for (const ad of adlar) {
    for (const dil of ['tr', 'en']) {
      const yol = join(girdi, `${ad}-katalog.${dil}.json`)
      if (!existsSync(yol)) { sorunlar.push(`${ad}.${dil}: prototip dosyası yok`); continue }
      const ham = oku(yol)
      const seri = join(girdi, `${ad}.${dil}.json`)
      const kaynakMetni = existsSync(seri) && typeof oku(seri).kaynak === 'string' ? oku(seri).kaynak : null
      const v = donustur(ad, dil, ham, kaynakMetni)
      if (dil === 'tr') {
        sayfa += v.sayfalar.length
        for (const s of v.sayfalar) if (!existsSync(join(ornek, 'katalog', ad, s.zemin.replace(/^.*\//, '')))) eksikZemin++
      }
      if (yazilsin) writeFileSync(join(HEDEF, `${ad}.${dil}.json`), yaz(v))
    }
  }
  process.stdout.write(JSON.stringify({ katalog: adlar.length, sayfaTr: sayfa, eksikZemin, sorunlar, yazildi: yazilsin }) + '\n')
}
