#!/usr/bin/env node
/**
 * KTL-170 · Belgeler sayfası kapaklarını (42 JPEG) R2'ye yükleme hazırlığı.
 *
 * Varsayılan KURU KOŞU: dosyaları okur, md5 çıkarır, herkese açık adrese HEAD atar, planı basar; hiçbir şey yazmaz.
 * `--yaz` yalnız OPS koşar (Recep onayı, OPS-793). Aynı adda nesne varsa (HEAD 200) o kapağın üstüne YAZILMAZ, atlanır.
 * Geri alma listesi `--cikti` dosyasına yazılır: yüklenen anahtarlar (yeni nesne olduğu için geri alma = silme).
 *
 * Kullanım:
 *   node scripts/icerik-hatti/belge-kapak-r2-yukle.mjs --kaynak <ornek-dizini> --cikti <plan.json> [--yaz]
 * Kaynak dizin: prototipin assets/ornek klasörü (içinde katalog/<aile>/zN.jpg).
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const KOVA = 'venthub-gorsel'
export const TABAN = 'https://medya.venthub.com.tr/'
const KOK = dirname(fileURLToPath(import.meta.url))

export function planKur(satirlar, kaynakDizin, oku = (y) => readFileSync(y)) {
  const gorulen = new Set()
  return satirlar.map((s) => {
    if (!/^katalog\/[a-z0-9-]+\/z\d+\.jpg$/.test(s.kapak)) throw new Error(`kapak anahtarı biçimsiz: ${s.kapak}`)
    if (gorulen.has(s.kapak)) throw new Error(`çakışan kapak adı: ${s.kapak}`)
    gorulen.add(s.kapak)
    const yerel = join(kaynakDizin, s.kapak)
    const ham = oku(yerel)
    return { anahtar: s.kapak, yerel, md5: createHash('md5').update(ham).digest('hex'), boyut: ham.length, tur: 'image/jpeg' }
  })
}

async function var_mi(anahtar) {
  const r = await fetch(TABAN + anahtar, { method: 'HEAD', signal: AbortSignal.timeout(5000) })
  if (r.status === 200) return true
  if (r.status === 404) return false
  throw new Error(`HEAD ${anahtar} beklenmeyen durum ${r.status}`)
}

async function main() {
  const a = process.argv.slice(2)
  const al = (ad) => (a.includes(ad) ? a[a.indexOf(ad) + 1] : null)
  const kaynak = al('--kaynak')
  const cikti = al('--cikti')
  const yaz = a.includes('--yaz')
  if (!kaynak || !cikti) throw new Error('--kaynak ve --cikti zorunlu')
  const dizin = JSON.parse(readFileSync(join(KOK, 'veri', 'belge-katalog-dizini.json'), 'utf8'))
  const plan = planKur(dizin, kaynak)
  const yuklenen = []
  const atlanan = []
  for (const p of plan) {
    if (await var_mi(p.anahtar)) { atlanan.push(p.anahtar); continue }
    if (yaz) {
      execFileSync('npx', ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${KOVA}/${p.anahtar}`, '--file', `"${p.yerel}"`, '--remote', '--content-type', p.tur], { stdio: 'inherit', shell: true })
    }
    yuklenen.push(p.anahtar)
  }
  writeFileSync(cikti, JSON.stringify({ kova: KOVA, yazildi: yaz, plan, yuklenecekVeyaYuklenen: yuklenen, varOlduguIcinAtlanan: atlanan, geriAlma: yuklenen.map((k) => `wrangler r2 object delete ${KOVA}/${k} --remote`) }, null, 1))
  console.log(`${yaz ? 'YAZILDI' : 'KURU KOŞU'}: ${plan.length} kapak, yüklenecek ${yuklenen.length}, zaten var ${atlanan.length}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1) })
