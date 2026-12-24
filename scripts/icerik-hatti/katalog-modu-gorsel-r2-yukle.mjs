#!/usr/bin/env node
/**
 * KTL-262 · OPS-881: 42 kataloğun katalog modu zemin görsellerini (470 sayfa, z<no>.jpg) R2'ye yükleme hazırlığı.
 * `katalog-modu-zemin-r2-yukle.mjs` (OPS-858, yalnız Lineo) düzeniyle aynı: varsayılan KURU KOŞU (hiçbir şey yazmaz), `--yaz` yalnız OPS koşar (Recep onayı).
 * OPS-ONAY-NO: 881
 * OPS-ONAY-MANIFEST-SHA256: 21b93407d90b8a7c586c66cc2ef45416e690b3485f29a7b393b819a896d28c6f
 *
 * Güvenceler:
 *  - Yazım kapısı OPS-879/880 ile aynı: `_ops-onay.mjs` (onayDurumu + betikIsNo) ve başlıktaki liste özeti denetlenir; yalnız liste özeti yetmez.
 *  - Yarıda kesilmeye dayanıklı: plan ve geri alma listesi ilk yüklemeden ÖNCE `--cikti` dosyasına yazılır, her yüklenen anahtar eklenince yeniden yazılır;
 *    yeniden koşu kalan yerden sürer (var olan atlanır) ve önceki koşunun yüklediği anahtarlar geri alma listesinde kalır.
 *  - 4 eşzamanlı yükleme, her dosya için en çok 2 yeniden deneme; yüklenemeyen dosyalar çıktıda listelenir.
 *  - Liste `veri/katalog-modu-gorseller.tsv` (adres, katalog, sayfa, bayt, sha256); özeti satır sonundan bağımsız (CRLF/LF) hesaplanır, `--yaz` için `--beklenen-ozet` listeyle eşit olmalı.
 *  - Yerel dosya (`<kaynak>/<katalog>/z<sayfa>.jpg`) bayt ve sha256 olarak listeyle birebir eşit olmalı; tek uyuşmazlıkta HİÇ yüklenmez.
 *  - Var olan nesnenin üstüne YAZILMAZ (HEAD 200 → atlanır; Lineo'nun yayındaki sayfaları böyle atlanır). Yalnız eksik olan yüklenir.
 *  - `--yaz` sonunda 470 adresin hepsi herkese açık adresten geri okunur; yüklenenin sha256'sı listeyle eşit olmalı (değilse hata), önceden var olanın farkı yalnız raporlanır.
 *  - Geri alma listesi `--cikti` dosyasına yazılır (yeni nesne olduğu için geri alma = silme; var olana dokunulmaz).
 *
 * Kullanım:
 *   node scripts/icerik-hatti/katalog-modu-gorsel-r2-yukle.mjs --kaynak <.../assets/ornek/katalog> --cikti <plan.json> [--yaz --beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'

const execFileAsync = promisify(execFile)

export const KOVA = 'venthub-gorsel'
export const TABAN = 'https://medya.venthub.com.tr/'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const LISTE_YOLU = join(BURASI, 'veri', 'katalog-modu-gorseller.tsv')
const BASLIK = 'adres\tkatalog\tsayfa\tyerel_var\tbayt\tsha256'

const sha = (b) => createHash('sha256').update(b).digest('hex')

/** Liste özeti: metin LF'ye çevrilip sha256 alınır (git CRLF/LF değiştirse de aynı kalır). */
export const listeOzeti = (metin) => sha(Buffer.from(String(metin).replace(/\r\n/g, '\n'), 'utf8'))

/** TSV → satır dizisi. Adres, TABAN + katalog + z<sayfa>.jpg ile birebir eşleşmeli; çakışma ve biçim hatası fırlatır. */
export function listeOku(metin) {
  const satirlar = String(metin).replace(/\r\n/g, '\n').split('\n').filter((s) => s.length)
  if (satirlar[0] !== BASLIK) throw new Error('liste başlığı beklenen değil')
  const gorulen = new Set()
  return satirlar.slice(1).map((s, i) => {
    const [adres, katalog, sayfa, yerelVar, bayt, sha256] = s.split('\t')
    if (!/^[a-z0-9-]+$/.test(katalog ?? '')) throw new Error(`satır ${i + 2}: katalog adı biçimsiz`)
    if (!/^[1-9]\d*$/.test(sayfa ?? '')) throw new Error(`satır ${i + 2}: sayfa biçimsiz`)
    if (adres !== `${TABAN}katalog/${katalog}/z${sayfa}.jpg`) throw new Error(`satır ${i + 2}: adres katalog/sayfa ile eşleşmiyor`)
    if (yerelVar !== 'evet') throw new Error(`satır ${i + 2}: yerel dosya yok görünüyor`)
    if (!/^[1-9]\d*$/.test(bayt ?? '')) throw new Error(`satır ${i + 2}: bayt biçimsiz`)
    if (!/^[0-9a-f]{64}$/.test(sha256 ?? '')) throw new Error(`satır ${i + 2}: sha256 biçimsiz`)
    if (gorulen.has(adres)) throw new Error(`çakışan adres: ${adres}`)
    gorulen.add(adres)
    return { adres, katalog, sayfa: Number(sayfa), anahtar: adres.slice(TABAN.length), bayt: Number(bayt), sha256 }
  })
}

/** Plan: her satır için yerel dosya var mı, bayt ve sha256 listeyle eşit mi. Sorun varsa yükleme yapılmaz. */
export function planKur(satirlar, kaynakDizin, var_mi = existsSync, oku = (y) => readFileSync(y)) {
  const plan = []
  const sorun = []
  for (const g of satirlar) {
    const yerel = join(kaynakDizin, g.katalog, `z${g.sayfa}.jpg`)
    const p = { ...g, yerel }
    plan.push(p)
    if (!var_mi(yerel)) { sorun.push(`${g.katalog}/z${g.sayfa}.jpg: yerel dosya yok`); continue }
    const ham = oku(yerel)
    if (ham.length !== g.bayt) sorun.push(`${g.katalog}/z${g.sayfa}.jpg: bayt ${ham.length}, listede ${g.bayt}`)
    if (sha(ham) !== g.sha256) sorun.push(`${g.katalog}/z${g.sayfa}.jpg: sha256 listeyle eşleşmiyor`)
  }
  return { plan, sorun }
}

/** Yazım onayı (liste özeti): --yaz için --beklenen-ozet listenin özetine eşit olmalı. */
export function yazimOnayi(yaz, beklenen, ozet) {
  if (!yaz) return null
  if (!beklenen) return '--yaz için --beklenen-ozet zorunlu'
  if (beklenen !== ozet) return `liste özeti beklenenle eşleşmiyor (liste ${ozet}, beklenen ${beklenen})`
  return null
}

const baslikDegeri = (ad, yol) => new RegExp(`^[ \\t]*\\*[ \\t]*${ad}:[ \\t]*([0-9a-f]{64})[ \\t]*\\r?$`, 'm').exec(readFileSync(yol, 'utf8'))?.[1]

/** Yazım izni (OPS-879/880 ile aynı kapı): OPS onayı (_ops-onay) ve başlıktaki liste özeti. Yoksa fırlatır. */
export function yazimIzni(yaz, ozet, env = process.env, betikYolu = fileURLToPath(import.meta.url)) {
  if (!yaz) return
  const d = onayDurumu(['--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): yükleme yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  if (baslikDegeri('OPS-ONAY-MANIFEST-SHA256', betikYolu) !== ozet) throw new Error('YAZIM ONAYI YOK (başlıktaki OPS-ONAY-MANIFEST-SHA256 liste özetiyle eşleşmiyor)')
}

/** Önceki koşunun çıktı dosyası aynı listeye aitse yüklediği anahtarları döndürür (geri alma listesi kaybolmasın). */
export function oncekiYuklenen(metin, ozet) {
  if (!metin) return []
  let j
  try { j = JSON.parse(metin) } catch { throw new Error('önceki çıktı dosyası okunamıyor (elle bakın; üzerine yazılmadı)') }
  if (j.listeOzeti !== ozet) throw new Error('çıktı dosyası başka bir listeye ait (farklı --cikti verin; üzerine yazılmadı)')
  return Array.isArray(j.yuklenen) ? j.yuklenen.map((x) => x.anahtar) : []
}

/** Sınırlı eşzamanlılıkla işle; her öğe için en çok `deneme` yeniden deneme. Hata veren öğeler döner, diğerleri sürer. */
export async function sinirliYukle(oge, eszamanli, yenidenDeneme, is, beklemeMs = 1500) {
  const hatalar = []
  let i = 0
  await Promise.all(Array.from({ length: Math.min(eszamanli, oge.length) }, async () => {
    while (i < oge.length) {
      const o = oge[i++]
      let son
      for (let d = 0; d <= yenidenDeneme; d++) {
        try { await is(o); son = null; break } catch (e) { son = e; if (d < yenidenDeneme && beklemeMs) await new Promise((r) => setTimeout(r, beklemeMs)) }
      }
      if (son) hatalar.push({ oge: o, hata: son.message })
    }
  }))
  return hatalar
}

export const ISTEK_SURESI_MS = 30000
export const ISTEK_YENIDEN_DENEME = 3

/** Geçici hata: zaman aşımı, ağ hatası, 5xx ya da 429 (kalıcı durumlar, örn. 403, yeniden denenmez). */
export const gecici = (e) => e?.gecici === true || ['TimeoutError', 'AbortError'].includes(e?.name) || e instanceof TypeError

/**
 * `f` geçici hatada artan beklemeyle (1 sn, 2 sn, 4 sn …) en çok `deneme` kez yeniden denenir; kalıcı hata hemen fırlar.
 * Deneme bitince hata adresle birlikte yazılır (tek adres bütün koşuyu adressiz düşürmesin).
 */
export async function yenidenDenemeli(adres, f, deneme = ISTEK_YENIDEN_DENEME, beklemeMs = 1000) {
  let son
  for (let d = 0; d <= deneme; d++) {
    try { return await f() } catch (e) {
      son = e
      if (!gecici(e)) break
      if (d < deneme && beklemeMs) await new Promise((r) => setTimeout(r, beklemeMs * 2 ** d))
    }
  }
  throw new Error(`${adres}: ${son?.name === 'TimeoutError' || son?.name === 'AbortError' ? `zaman aşımı (${ISTEK_SURESI_MS / 1000} sn)` : son?.message ?? son}${gecici(son) ? ` (${deneme} yeniden denemeden sonra)` : ''}`, { cause: son })
}

const durumHatasi = (yontem, adres, durum) => Object.assign(new Error(`${yontem} ${adres} durum ${durum}`), { gecici: durum === 429 || durum >= 500 })

/** HEAD: 200 var, 404 yok, 429/5xx/zaman aşımı/ağ hatası yeniden denenir, başka durum hata. */
export function nesneVarMi(adres, f = fetch, beklemeMs = 1000) {
  return yenidenDenemeli(adres, async () => {
    const r = await f(adres, { method: 'HEAD', signal: AbortSignal.timeout(ISTEK_SURESI_MS) })
    if (r.status === 200) return true
    if (r.status === 404) return false
    throw durumHatasi('HEAD', adres, r.status)
  }, ISTEK_YENIDEN_DENEME, beklemeMs)
}

export function adrestenSha(adres, f = fetch, beklemeMs = 1000) {
  return yenidenDenemeli(adres, async () => {
    const r = await f(adres, { signal: AbortSignal.timeout(ISTEK_SURESI_MS) })
    if (!r.ok) throw durumHatasi('GET', adres, r.status)
    return sha(Buffer.from(await r.arrayBuffer()))
  }, ISTEK_YENIDEN_DENEME, beklemeMs)
}

/** Sınırlı eşzamanlılıkla haritala (sıra korunur). */
async function sinirliHaritala(dizi, n, f) {
  const sonuc = new Array(dizi.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, dizi.length) }, async () => {
    while (i < dizi.length) { const k = i++; sonuc[k] = await f(dizi[k]) }
  }))
  return sonuc
}

async function main() {
  const a = process.argv.slice(2)
  const al = (ad) => (a.includes(ad) ? a[a.indexOf(ad) + 1] : null)
  const kaynak = al('--kaynak')
  const cikti = al('--cikti')
  const yaz = a.includes('--yaz')
  if (!kaynak || !cikti) throw new Error('--kaynak ve --cikti zorunlu')
  const metin = readFileSync(LISTE_YOLU, 'utf8')
  const ozet = listeOzeti(metin)
  const onayHatasi = yazimOnayi(yaz, al('--beklenen-ozet'), ozet)
  if (onayHatasi) throw new Error(onayHatasi)
  const satirlar = listeOku(metin)
  const { plan, sorun } = planKur(satirlar, kaynak)
  if (sorun.length) throw new Error(`HİÇ YÜKLENMEDİ — yerel dosya listeyle uyuşmuyor:\n  ${sorun.join('\n  ')}`)
  yazimIzni(yaz, ozet)
  const var_ = await sinirliHaritala(plan, 8, (p) => nesneVarMi(p.adres))
  const yuklenecek = plan.filter((_, i) => !var_[i])
  const zatenVar = plan.filter((_, i) => var_[i])
  // Önceki koşunun yüklediği anahtarlar geri alma listesinden düşmez (yeniden koşuda HEAD 200 → "zaten var" görünürler).
  const onceki = oncekiYuklenen(existsSync(cikti) ? readFileSync(cikti, 'utf8') : null, ozet)
  const planMap = new Map(plan.map((p) => [p.anahtar, p]))
  const yuklenen = onceki.filter((k) => planMap.has(k)).map((k) => ({ anahtar: k, bayt: planMap.get(k).bayt, sha256: planMap.get(k).sha256 }))
  const hatalar = []
  const dogrulanan = []
  const farkliVarOlan = []
  const kaydet = () => writeFileSync(cikti, JSON.stringify({
    onayNo: 881, kova: KOVA, yazildi: yaz, listeOzeti: ozet, adres: plan.length,
    yuklenecek: yuklenecek.map((p) => p.anahtar),
    yuklenen,
    varOlduguIcinAtlanan: zatenVar.map((p) => p.anahtar).filter((k) => !yuklenen.some((y) => y.anahtar === k)),
    hatalar: hatalar.map((h) => ({ anahtar: h.oge.anahtar, hata: h.hata })),
    adresleDogrulanan: dogrulanan, listedenFarkliOlanVarOlan: farkliVarOlan,
    geriAlma: yuklenen.map((y) => `wrangler r2 object delete ${KOVA}/${y.anahtar} --remote`),
  }, null, 1))
  kaydet() // plan ve geri alma listesi İLK yüklemeden önce yazılır; her yüklenen anahtar eklenince yeniden yazılır
  if (yaz) {
    const kalan = yuklenecek.filter((p) => !yuklenen.some((y) => y.anahtar === p.anahtar))
    const h = await sinirliYukle(kalan, 4, 2, async (p) => {
      await execFileAsync('npx', ['--yes', 'wrangler@4', 'r2', 'object', 'put', `${KOVA}/${p.anahtar}`, '--file', `"${p.yerel}"`, '--remote', '--content-type', 'image/jpeg'], { shell: true })
      yuklenen.push({ anahtar: p.anahtar, bayt: p.bayt, sha256: p.sha256 })
      kaydet()
    })
    hatalar.push(...h)
    kaydet()
    if (hatalar.length) throw new Error(`${hatalar.length} dosya yüklenemedi (çıktı dosyasında); aynı komutla yeniden koşun, kalan yerden sürer. İlk hata: ${hatalar[0].oge.anahtar}: ${hatalar[0].hata}`)
    const yuklenenAnahtar = new Set(yuklenen.map((y) => y.anahtar))
    const s = await sinirliHaritala(plan, 6, async (p) => ({ p, s: await adrestenSha(p.adres) }))
    for (const { p, s: gelen } of s) {
      if (gelen === p.sha256) { dogrulanan.push(p.anahtar); continue }
      if (yuklenenAnahtar.has(p.anahtar)) { kaydet(); throw new Error(`YÜKLENDİ ama doğrulama başarısız: ${p.adres} sha256 ${gelen}, beklenen ${p.sha256}`) }
      farkliVarOlan.push(p.anahtar)
    }
    kaydet()
  }
  const toplamBayt = yuklenecek.reduce((t, p) => t + p.bayt, 0)
  console.log(`${yaz ? 'YAZILDI' : 'KURU KOŞU'}: liste özeti ${ozet} · ${plan.length} adres, yüklenecek ${yuklenecek.length} (${(toplamBayt / 1048576).toFixed(1)} MB), zaten var ${zatenVar.length}${yaz ? `, bu ve önceki koşularda yüklenen ${yuklenen.length}, adresle sha256 doğrulanan ${dogrulanan.length}, listeden farklı var olan ${farkliVarOlan.length}` : ''}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1) })
