#!/usr/bin/env node
/**
 * KTL-216 · seri açıklamaları (`katalog_aile.aciklama_tr` / `aciklama_en`, 17 seri, 20 düzeltme): yalnız gerçek hata (başka üründen karışan EN, tek modelin değerini seriye yazan EN, Türkçe sızıntı).
 * AVenS fiyat listesinde yazan ifade KALIR (OPS kararı 23 Aralık); fiyat listesi ile üretici baskısı arasındaki fark paket dışı ayrı listededir. Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde, Recep "yaz"
 * dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Tek yazım yolu `katalog_yukle` RPC'si (karar 413).
 * Veri: `ktl216-manifest.json` (her düzeltme: yol, eski, yeni, kaynak nedeni; canlı kaydın önceki/hedef özeti); kurallar (saf, testli): `ktl216-kurallar.mjs`.
 * Canlı kayıt manifestteki önceki hâlde değilse (biri değiştirmiş) HİÇBİRİ yazılmaz. Geri alma ters yönde, değerler manifestten.
 *
 * OPS-ONAY-NO: 820
 * OPS-ONAY-MANIFEST-SHA256: b9ee7eddfba995ca1211c5c531fcc52210b05c1152fc60f9af93d78061956ab3
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl216-yaz.mjs --cikti <dizin> [--apply | --rollback] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { geriKarar, ileriKarar, manifestIhlalleri, ozet, rpcDenetle } from './ktl216-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl216-manifest.json')
const TABLO = 'katalog_aile'
const KOLON = 'aciklama_tr,aciklama_en'
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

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
  if (a.apply && a.rollback) throw new Error('--apply ile --rollback birlikte verilmez')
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
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl216-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
}

export async function calis(a, manifest) {
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = manifest.kiraci
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const kodlar = manifest.aileler.map((x) => x.kod)
  const oku = async () => new Map((await istek(`${TABLO}?select=kod,${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&kod=in.(${kodlar.join(',')})`)).map((x) => [x.kod, { aciklama_tr: x.aciklama_tr, aciklama_en: x.aciklama_en }]))
  mkdirSync(a.cikti, { recursive: true })

  const once = await oku()
  const eksik = kodlar.filter((k) => once.get(k) === undefined || once.get(k) === null)
  if (eksik.length) { console.error(`⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: canlıda kayıt ya da açıklama yok: ${eksik.join(', ')}`); return 3 }

  const rapor = []
  const satirlar = []
  for (const x of manifest.aileler) {
    const kr = a.rollback ? geriKarar(once.get(x.kod), x) : ileriKarar(once.get(x.kod), x)
    rapor.push({ kod: x.kod, durum: kr.durum, neden: kr.neden ?? null, duzeltme: x.ops.length })
    if (kr.durum === 'yazilacak' || kr.durum === 'geri') satirlar.push({ kod: x.kod, ...kr.hedef })
  }
  const planSha = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, `plan-ktl216-${a.rollback ? 'geri' : 'ileri'}.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, satirlar: rapor }, null, 1))
  console.log(`PLAN ${a.rollback ? 'GERİ ALMA' : 'YAZIM'} · ${JSON.stringify(rapor)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)
  const durdur = rapor.filter((r) => r.durum === 'kilit' || r.durum === 'manifest-uyumsuz')
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.kod}(${r.durum}: ${r.neden})`).join(', ')}`); return 3 }
  if (!satirlar.length) { console.log('Yazılacak satır yok (hepsi zaten hedef hâlde).'); return 0 }

  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu ${TABLO}.${KOLON}: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, satirlar.length)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply && !a.rollback) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl216-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, yon: a.rollback ? 'geri' : 'ileri', satirlar: satirlar.map((s) => ({ kod: s.kod, ...once.get(s.kod) })) }, null, 1))
  console.log(`Yedek (yazımdan önce, tam kayıt): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-ktl216-${damga()}.json`), JSON.stringify(await yukle(satirlar, false), null, 1))

  const sonra = await oku()
  const yanlis = satirlar.filter((s) => !jsonbEsit(sonra.get(s.kod), { aciklama_tr: s.aciklama_tr, aciklama_en: s.aciklama_en }))
  const ozetYanlis = satirlar.filter((s) => ozet(sonra.get(s.kod)) !== manifest.aileler.find((x) => x.kod === s.kod)[a.rollback ? 'onceki_sha256' : 'hedef_sha256'])
  if (yanlis.length || ozetYanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${[...yanlis, ...ozetYanlis].map((s) => s.kod).join(', ')} · yedek: ${yedek}`); return 1 }
  console.log(`YAZILDI ve geri okumayla doğrulandı (${satirlar.length} satır, özetler manifestle aynı).\nGERİ ALMA: node scripts/db/product-data/ktl216-yaz.mjs --cikti ${a.cikti} --rollback --beklenen-ozet ${manifestOzeti()}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--apply | --rollback] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
