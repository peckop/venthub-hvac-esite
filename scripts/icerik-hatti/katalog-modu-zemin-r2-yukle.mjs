#!/usr/bin/env node
/**
 * KTL-245 · OPS-858: Lineo katalog modu zemin görsellerini (z13-z37, 16 JPEG) R2'ye yükleme hazırlığı.
 * Düzen `seri-gorsel-r2-yukle.mjs` ile aynı: varsayılan KURU KOŞU (hiçbir şey yazmaz), `--yaz` yalnız OPS koşar (Recep onayı).
 * OPS-ONAY-NO: 858
 *
 * Güvenceler:
 *  - Liste `veri/katalog-modu-zemin-lineo.json`; yerel dosyanın bayt ve sha256 değeri listedekiyle birebir eşit olmalı, değilse HİÇ yüklenmez.
 *  - Var olan nesnenin üstüne YAZILMAZ (HEAD 200 → atlanır); yayındaki z12 yalnız varlığı için denetlenir.
 *  - Yüklemeden sonra her nesne herkese açık adresten çekilip sha256 karşılaştırılır; uyuşmazlık hata verir.
 *  - Geri alma listesi `--cikti` dosyasına yazılır (yeni nesne olduğu için geri alma = silme).
 *
 * Kullanım:
 *   node scripts/icerik-hatti/katalog-modu-zemin-r2-yukle.mjs --kaynak <zemin-uretim-dizini> --cikti <plan.json> [--yaz]
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const KOVA = 'venthub-gorsel'
export const TABAN = 'https://medya.venthub.com.tr/'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const LISTE_YOLU = join(BURASI, 'veri', 'katalog-modu-zemin-lineo.json')

const sha = (b) => createHash('sha256').update(b).digest('hex')

/** Liste → nesne anahtarı öneki ("katalog/lineo/"); taban adres R2 tabanıyla başlamalı. */
export function anahtarOnek(liste) {
  if (!liste.taban_adres?.startsWith(TABAN)) throw new Error(`taban adres ${TABAN} ile başlamıyor`)
  const onek = liste.taban_adres.slice(TABAN.length)
  if (!/^katalog\/[a-z0-9-]+\/$/.test(onek)) throw new Error(`anahtar öneki biçimsiz: ${onek}`)
  return onek
}

/**
 * Plan: her yüklenecek dosya için yerel dosya var mı, bayt ve sha256 listeyle eşit mi. Eşit olmayan ya da eksik dosya `sorun` olarak döner;
 * herhangi bir sorun varsa yükleme yapılmaz.
 */
export function planKur(liste, kaynakDizin, var_mi = existsSync, oku = (y) => readFileSync(y)) {
  const onek = anahtarOnek(liste)
  const gorulen = new Set()
  const plan = []
  const sorun = []
  for (const g of liste.yuklenecek) {
    if (!/^z\d{2}\.jpg$/.test(g.dosya)) throw new Error(`dosya adı biçimsiz: ${g.dosya}`)
    if (gorulen.has(g.dosya)) throw new Error(`çakışan dosya: ${g.dosya}`)
    gorulen.add(g.dosya)
    if (liste.yayinda_olan?.includes(g.dosya)) throw new Error(`${g.dosya} hem yayında hem yüklenecek listesinde`)
    const yerel = join(kaynakDizin, g.dosya)
    const p = { dosya: g.dosya, anahtar: onek + g.dosya, adres: TABAN + onek + g.dosya, yerel, beklenenBayt: g.bayt, beklenenSha256: g.sha256 }
    if (!var_mi(yerel)) { sorun.push(`${g.dosya}: yerel dosya yok`); plan.push(p); continue }
    const ham = oku(yerel)
    if (ham.length !== g.bayt) sorun.push(`${g.dosya}: bayt ${ham.length}, listede ${g.bayt}`)
    if (sha(ham) !== g.sha256) sorun.push(`${g.dosya}: sha256 listeyle eşleşmiyor`)
    plan.push(p)
  }
  return { plan, sorun }
}

/** HEAD: 200 var, 404 yok, başka durum hata. */
export async function nesneVarMi(adres) {
  const r = await fetch(adres, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
  if (r.status === 200) return true
  if (r.status === 404) return false
  throw new Error(`HEAD ${adres} beklenmeyen durum ${r.status}`)
}

async function adrestenSha(adres) {
  const r = await fetch(adres, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`GET ${adres} durum ${r.status}`)
  return sha(Buffer.from(await r.arrayBuffer()))
}

async function main() {
  const a = process.argv.slice(2)
  const al = (ad) => (a.includes(ad) ? a[a.indexOf(ad) + 1] : null)
  const kaynak = al('--kaynak')
  const cikti = al('--cikti')
  const yaz = a.includes('--yaz')
  if (!kaynak || !cikti) throw new Error('--kaynak ve --cikti zorunlu')
  const liste = JSON.parse(readFileSync(LISTE_YOLU, 'utf8'))
  const onek = anahtarOnek(liste)
  const { plan, sorun } = planKur(liste, kaynak)
  if (sorun.length) throw new Error(`HİÇ YÜKLENMEDİ — yerel dosya listeyle uyuşmuyor:\n  ${sorun.join('\n  ')}`)
  const yokOlmali = []
  for (const d of liste.yayinda_olan ?? []) if (!(await nesneVarMi(TABAN + onek + d))) yokOlmali.push(d)
  if (yokOlmali.length) throw new Error(`yayında sayılan nesne bulunamadı: ${yokOlmali.join(', ')}`)
  const yuklenen = []
  const atlanan = []
  for (const p of plan) {
    if (await nesneVarMi(p.adres)) { atlanan.push(p.anahtar); continue }
    if (yaz) execFileSync('npx', ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${KOVA}/${p.anahtar}`, '--file', `"${p.yerel}"`, '--remote', '--content-type', 'image/jpeg'], { stdio: 'inherit', shell: true })
    yuklenen.push(p.anahtar)
  }
  const dogrulanan = []
  if (yaz) {
    for (const p of plan.filter((x) => yuklenen.includes(x.anahtar))) {
      const s = await adrestenSha(p.adres)
      if (s !== p.beklenenSha256) throw new Error(`YÜKLENDİ ama doğrulama başarısız: ${p.adres} sha256 ${s}, beklenen ${p.beklenenSha256}`)
      dogrulanan.push(p.anahtar)
    }
  }
  writeFileSync(cikti, JSON.stringify({ onayNo: 858, kova: KOVA, yazildi: yaz, plan, yuklenecekVeyaYuklenen: yuklenen, varOlduguIcinAtlanan: atlanan, adresleDogrulanan: dogrulanan, geriAlma: yuklenen.map((k) => `wrangler r2 object delete ${KOVA}/${k} --remote`) }, null, 1))
  console.log(`${yaz ? 'YAZILDI' : 'KURU KOŞU'}: ${plan.length} görsel, yüklenecek ${yuklenen.length}, zaten var ${atlanan.length}${yaz ? `, adresle sha256 doğrulanan ${dogrulanan.length}` : ''}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1) })
