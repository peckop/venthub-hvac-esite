#!/usr/bin/env node
/**
 * KTL-297 · Özellik sözlüğü etiket adlarını prototipin HVAC teknik alan sözlüğüne çeken paket: 14 çakışmasız anahtarın etiket_tr / etiket_en değeri + "Ölçü ve ağırlık" grup adı.
 * Çok anahtarlı etiketler (Debi, Güç, Akım, Besleme…) ve "Yalıtım / ısıl sınıf" adı pakette YOK. Yalnız etiket_tr / etiket_en değişir; başka kolon, başka satır değişmez.
 * Tek yazım yolu `katalog_yukle` RPC'si (p_tablo katalog_ozellik: anahtar; katalog_ozellik_grup: kod). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Kaynak dosya özeti kapısı (§6.9).
 * Sözlük sonradan değişmişse (canlı değer ne manifestteki eski ne yeni değer) yazım DURUR. Geri alma eski değeri ONAYLI MANIFESTTEN alır ve yalnız değer hâlâ yazdığımız değerdeyse geri koyar.
 * Veri: `ktl297-sozluk-etiket-manifest.json`; kurallar: `ktl297-sozluk-etiket-kurallar.mjs`; üretici: `ktl297-sozluk-etiket-manifest-uret.mjs`. UnoPIM'e yazım yok.
 * OPS-ONAY-NO: 903
 * OPS-ONAY-MANIFEST-SHA256: 6414712ae9007ee9ca61f8604743e8223c28de8bc544ec03ca77d5ad3832efc3
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl297-sozluk-etiket-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { dilimDenetle, geriAl, karar, manifestIhlalleri, sonDenetim } from './ktl297-sozluk-etiket-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl297-sozluk-etiket-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const ANAHTAR_KOLONU = { katalog_ozellik: 'anahtar', katalog_ozellik_grup: 'kod' }
const KOLONLAR = ['etiket_tr', 'etiket_en', 'durum', 'sira', 'grup', 'birim', 'bicim', 'kaynak']
const DURDURANLAR = ['yok', 'dolu-farkli']

export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false, rollback: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply' || ad === 'rollback') { a[ad] = true; continue }
    if (!ad || !['cikti', 'beklenen-ozet'].includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  return a
}

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, env = process.env, manifestYolu = MANIFEST_YOLU) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti(manifestYolu)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(BETIK) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.slice(0, 10).join('; ')})`)
}

/** Değişiklikleri tablo ve satır başına birleştirir: aynı anahtarın etiket_tr ve etiket_en'i tek RPC satırı olur. */
export function satirKur(degisiklikler, secim) {
  const por = new Map()
  for (const d of degisiklikler) {
    const k = `${d.tablo}|${d.anahtar}`
    por.set(k, { ...(por.get(k) ?? { __tablo: d.tablo, [ANAHTAR_KOLONU[d.tablo]]: d.anahtar }), [d.alan]: secim(d) })
  }
  const tablolar = {}
  for (const { __tablo, ...satir } of por.values()) (tablolar[__tablo] ??= []).push(satir)
  return tablolar
}

export async function calis(a, manifest) {
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = manifest.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(60000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })
  const oku = async () => {
    const harita = new Map()
    for (const tablo of Object.keys(ANAHTAR_KOLONU)) {
      const satirlar = await istek(`${tablo}?select=${[ANAHTAR_KOLONU[tablo], ...KOLONLAR.filter((k) => !(tablo === 'katalog_ozellik_grup' && ['grup', 'birim', 'bicim'].includes(k)))].join(',')}&tenant_id=eq.${encodeURIComponent(kiraci)}&limit=1000`)
      for (const s of satirlar) harita.set(`${tablo}|${s[ANAHTAR_KOLONU[tablo]]}`, s)
    }
    return harita
  }
  mkdirSync(a.cikti, { recursive: true })
  const once = await oku()
  const satirOf = (d) => once.get(`${d.tablo}|${d.anahtar}`)

  /* ───────────────────────── GERİ ALMA ───────────────────────── */
  if (a.rollback) {
    const geri = []
    const atlanan = []
    for (const d of manifest.degisiklikler) {
      if (geriAl(satirOf(d), d).durum === 'geri') geri.push(d); else atlanan.push({ tablo: d.tablo, anahtar: d.anahtar, alan: d.alan })
    }
    for (const [tablo, satirlar] of Object.entries(satirKur(geri, (d) => d.onceki))) {
      const kuru = await yukle(tablo, satirlar, true)
      const s = dilimDenetle(kuru, { toplam: satirlar.length, ekle: 0, guncelle: satirlar.length }, ['etiket_tr', 'etiket_en'])
      if (s.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (${tablo})\n  ${s.join('\n  ')}`)
      await yukle(tablo, satirlar, false)
      console.log(`GERİ ALMA yazıldı ${tablo}: ${satirlar.length} satır`)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl297-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · değişiklik ${geri.length} · atlanan ${atlanan.length}`)
    return atlanan.length ? 1 : 0
  }

  /* ───────────────────────── PLAN ───────────────────────── */
  const rapor = manifest.degisiklikler.map((d) => ({ tablo: d.tablo, anahtar: d.anahtar, alan: d.alan, ...karar(satirOf(d), d) }))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  const planSha = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl297-sozluk-etiket.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, degisiklikler: rapor }, null, 1))
  console.log(`PLAN ${manifest.degisiklikler.length} değişiklik · SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)
  const durdur = rapor.filter((r) => DURDURANLAR.includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.anahtar}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  const yazilacak = manifest.degisiklikler.filter((_, i) => rapor[i].durum === 'yazilacak')
  if (!yazilacak.length) { console.log('Yazılacak bir şey yok (hepsi zaten yeni hâlde).'); return 0 }
  const tablolar = satirKur(yazilacak, (d) => d.deger)
  for (const [tablo, satirlar] of Object.entries(tablolar)) {
    const kuru = await yukle(tablo, satirlar, true)
    const s = dilimDenetle(kuru, { toplam: satirlar.length, ekle: 0, guncelle: satirlar.length }, ['etiket_tr', 'etiket_en'])
    if (s.length) throw new Error(`KURU KOŞU REDDEDİLDİ (${tablo})\n  ${s.join('\n  ')}`)
    console.log(`RPC kuru koşu ${tablo}: ${satirlar.length} satır güncellenecek, hata 0`)
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl297-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, onceki: yazilacak.map((d) => ({ tablo: d.tablo, anahtar: d.anahtar, alan: d.alan, onceki: satirOf(d)[d.alan] })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  for (const [tablo, satirlar] of Object.entries(tablolar)) { await yukle(tablo, satirlar, false); console.log(`YAZILDI ${tablo}: ${satirlar.length} satır`) }
  const sonra = await oku()
  const hedefler = new Set(yazilacak.map((d) => `${d.tablo}|${d.anahtar}|${d.alan}`))
  const sorun = [...sonDenetim(once, sonra, hedefler, KOLONLAR)]
  for (const d of yazilacak) if ((sonra.get(`${d.tablo}|${d.anahtar}`)?.[d.alan] ?? null) !== d.deger) sorun.push(`${d.anahtar}.${d.alan}: yazılan değer okunamadı`)
  if (sorun.length) { console.error(`⛔ YAZILDI ama son denetim temiz değil (${sorun.length}): ${sorun.slice(0, 20).join(' | ')} · geri al: yedek ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı. Geri alma yedeği: ${yedek}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım bayrağı | geri alma bayrağı] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.slice(0, 30).join('\n  ')}`); return 3 }
  kaynakDosyaKapisi(manifest)
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz · kaynak dosya özeti tutuyor`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
