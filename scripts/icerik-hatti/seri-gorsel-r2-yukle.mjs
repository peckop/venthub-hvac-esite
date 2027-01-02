#!/usr/bin/env node
/**
 * KTL-177 · Seri kaydı (katalog_aile.seri_kaydi) görsellerini R2'ye yükleme hazırlığı: Lineo Quiet yapı kesiti, Lineo Quiet ölçü
 * çizimleri (A ve B), Commercial In-Line Circular ölçü çizimi.
 *
 * Varsayılan KURU KOŞU: dosyaları okur, md5 çıkarır, herkese açık adrese HEAD atar, planı basar; hiçbir şey yazmaz.
 * Kaynak dosyası olmayan görsel HATA değil, "eksik" olarak listelenir (seri kaydı paketi o alanı atlar). `--yaz` yalnız OPS koşar
 * (Recep onayı). Aynı adda nesne varsa (HEAD 200) üstüne YAZILMAZ, atlanır. Geri alma listesi `--cikti` dosyasına yazılır
 * (yeni nesne olduğu için geri alma = silme).
 *
 * Kullanım:
 *   node scripts/icerik-hatti/seri-gorsel-r2-yukle.mjs --kaynak <gorsel-dizini> --cikti <plan.json> [--yaz]
 * Kaynak dizin: tablodaki `dosya` adlarını içerir (ölçü çizimleri prototipin gorsel-ek.json base64 webp kaydından çıkarılır,
 * kesit görseli prototipin assets/ornek klasöründedir).
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const KOVA = 'venthub-gorsel'
export const TABAN = 'https://medya.venthub.com.tr/'
const TUR = { '.png': 'image/png', '.webp': 'image/webp' }

/**
 * goreli = seri kaydındaki prototip yolu; anahtar = R2 nesne adı (kalıcı, içerikten bağımsız); dosya = kaynak dizinindeki dosya adı.
 * mevcut = nesne 24 Kasım ölçü çizimi yüklemesiyle R2'de zaten var (22 Aralık HEAD ile 200 image/png); yüklenmez, yalnız varlığı denetlenir.
 */
export const SERI_GORSELLERI = [
  { goreli: 'gorsel/lineo-quiet-yapi-kesit.png', anahtar: 'seri/vortice-lineo-quiet/yapi-kesit.png', dosya: 'lineo-quiet-yapi-kesit.png' },
  { goreli: 'gorsel/olcu/lineo-quiet-a.png', anahtar: 'olcu/lineo-quiet-a.png', mevcut: true },
  { goreli: 'gorsel/olcu/lineo-quiet-b.png', anahtar: 'olcu/lineo-quiet-b.png', mevcut: true },
  { goreli: 'gorsel/olcu/in-line-yuvarlak-s45.png', anahtar: 'olcu/in-line-yuvarlak-s45.png', mevcut: true },
]

const uzanti = (a) => a.slice(a.lastIndexOf('.'))

/** Plan: dosyası olan görsel için md5/boyut/tür, olmayan için eksik=true. Anahtar biçimi ve çakışma denetlenir. */
export function planKur(gorseller, kaynakDizin, var_mi = existsSync, oku = (y) => readFileSync(y)) {
  const gorulen = new Set()
  return gorseller.map((g) => {
    if (!/^(seri\/[a-z0-9-]+|olcu)\/[a-z0-9-]+\.(png|webp)$/.test(g.anahtar)) throw new Error(`anahtar biçimsiz: ${g.anahtar}`)
    if (gorulen.has(g.anahtar)) throw new Error(`çakışan anahtar: ${g.anahtar}`)
    gorulen.add(g.anahtar)
    if (g.mevcut) return { goreli: g.goreli, anahtar: g.anahtar, eksik: false, mevcut: true }
    const yerel = join(kaynakDizin, g.dosya)
    if (!var_mi(yerel)) return { goreli: g.goreli, anahtar: g.anahtar, yerel, eksik: true }
    const ham = oku(yerel)
    return { goreli: g.goreli, anahtar: g.anahtar, yerel, eksik: false, md5: createHash('md5').update(ham).digest('hex'), boyut: ham.length, tur: TUR[uzanti(g.anahtar)] }
  })
}

export async function nesneVarMi(anahtar) {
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
  const plan = planKur(SERI_GORSELLERI, kaynak)
  const yuklenen = []
  const atlanan = []
  const yok = []
  for (const p of plan.filter((x) => !x.eksik)) {
    const var_ = await nesneVarMi(p.anahtar)
    if (p.mevcut) { if (!var_) yok.push(p.anahtar); else atlanan.push(p.anahtar); continue }
    if (var_) { atlanan.push(p.anahtar); continue }
    if (yaz) execFileSync('npx', ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${KOVA}/${p.anahtar}`, '--file', `"${p.yerel}"`, '--remote', '--content-type', p.tur], { stdio: 'inherit', shell: true })
    yuklenen.push(p.anahtar)
  }
  if (yok.length) throw new Error(`R2'de var sayılan nesne bulunamadı: ${yok.join(', ')}`)
  const eksik = plan.filter((x) => x.eksik).map((x) => x.goreli)
  writeFileSync(cikti, JSON.stringify({ kova: KOVA, yazildi: yaz, plan, yuklenecekVeyaYuklenen: yuklenen, varOlduguIcinAtlanan: atlanan, kaynagiOlmayan: eksik, geriAlma: yuklenen.map((k) => `wrangler r2 object delete ${KOVA}/${k} --remote`) }, null, 1))
  console.log(`${yaz ? 'YAZILDI' : 'KURU KOŞU'}: ${plan.length} görsel, yüklenecek ${yuklenen.length}, zaten var ${atlanan.length}, kaynağı olmayan ${eksik.length}${eksik.length ? ` (${eksik.join(', ')})` : ''}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1) })
