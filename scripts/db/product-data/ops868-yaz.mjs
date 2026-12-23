#!/usr/bin/env node
/**
 * OPS-868 (kart OPS-868): CA-IL ve CA-IL Quiet 14 modelin boş kademe ses gücü (ses_lw = {govde}, Breakout LwA; 191875 s.94 ve s.100), yalnız BOŞ alana yazan paket.
 * Eşleme kilidi: kademenin canlı ses_lp_dba değeri baskıdaki o hızın Lp3m değerine eşit olmalı. "Sound power on extract/supply" pakette yok (emiş/üfleme eşlemesi baskıda tanımlı değil).
 * Tablo `katalog_model_kademe`; tek yazım yolu `katalog_yukle` RPC'si (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Yazılan kolon yalnız ses_lw ({govde}); dolu ve farklı hücre varsa ÇELİŞKİ, hiç yazılmaz. ses_lp yazılmaz.
 * Geri alma: yedek dosyasıyla; manifestteki satırlar yazım öncesi değerine (ses_lw boş) döner.
 * OPS-ONAY-NO: 868
 * OPS-ONAY-MANIFEST-SHA256: 13762924aec28f195caa7e618743ada3fbcec74598d0e57bb6b67c555c441870
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops868-yaz.mjs --cikti <dizin> [--apply | --rollback --yedek <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { KOLONLAR, TABLO, geriHedefi, manifestIhlalleri, rpcDenetle, satirlariKur, sonDenetim } from './ops868-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ops868-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false, rollback: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply' || ad === 'rollback') { a[ad] = true; continue }
    if (!ad || !['cikti', 'beklenen-ozet', 'yedek'].includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = d
  }
  if (a.apply && a.rollback) throw new Error('--apply ile --rollback birlikte verilmez')
  if (a.rollback && !a.yedek) throw new Error('--rollback için --yedek <yedek.json> gerekli')
  return a
}

/** Geri alma girdisi (yedek) bu paketin yazımından önce alınmış olmalı: aynı manifest, yalnız paket modellerinin satırları, tekrarsız. */
export function yedekIhlalleri(y, manifestSha, modelKimlikleri) {
  const h = []
  if (y.manifestSha256 !== manifestSha) h.push('yedek bu manifestle alınmamış (manifestSha256 eşleşmiyor)')
  const gorulen = new Set()
  for (const s of y.satirlar ?? []) {
    if (!modelKimlikleri.has(s.model_id)) h.push(`yedekte pakete ait olmayan model: ${s.model_id}`)
    const a = `${s.model_id}#${s.kademe_no}`
    if (gorulen.has(a)) h.push(`yedekte tekrarlı satır: ${a}`)
    gorulen.add(a)
  }
  return h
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
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ops868-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const skular = Object.keys(manifest.modeller)
  const modeller = await istek(`katalog_model?select=id,sku,durum&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)
  const kimlik = Object.fromEntries(modeller.map((m) => [m.sku, m.id]))
  const yayinda = modeller.filter((m) => m.durum !== 'yayinda').map((m) => m.sku)
  if (yayinda.length) { console.error(`⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: model yayında değil: ${yayinda.join(', ')}`); return 3 }
  if (modeller.length !== skular.length) { console.error('⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: manifestteki bazı modeller canlıda yok'); return 3 }
  const ids = modeller.map((m) => m.id).join(',')
  const oku = () => istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&model_id=in.(${ids})&order=model_id,kademe_no`)
  mkdirSync(a.cikti, { recursive: true })

  const once = await oku()
  let hedef
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.yedek, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    const yedekSorun = yedekIhlalleri(y, manifestOzeti(), new Set(Object.values(kimlik)))
    if (yedekSorun.length) { console.error(`⛔ YEDEK REDDEDİLDİ — HİÇ YAZILMADI:\n  ${yedekSorun.join('\n  ')}`); return 3 }
    const g = geriHedefi(manifest, kimlik, y.satirlar)
    if (g.eksik.length) { console.error(`⛔ YEDEKTE EKSİK SATIR — HİÇ YAZILMADI: ${g.eksik.join(', ')}`); return 3 }
    hedef = g.satirlar
  } else {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, once)
    if (celiski.length) { console.error(`⛔ ÇELİŞKİ — HİÇ YAZILMADI:\n  ${celiski.join('\n  ')}`); return 3 }
    if (satirlar.length !== manifest.beklenen_satir) { console.error(`⛔ SATIR SAYISI ${satirlar.length}, manifest beklenen ${manifest.beklenen_satir}: canlı durum değişmiş, yeni onay gerekir — HİÇ YAZILMADI`); return 3 }
    hedef = satirlar
  }
  const anahtarSatir = (s) => `${s.model_id}#${s.kademe_no}`
  const mevcutAnahtar = new Set(once.map(anahtarSatir))
  const mevcutAdet = hedef.filter((s) => mevcutAnahtar.has(anahtarSatir(s))).length
  const planSha = sha(JSON.stringify(hedef))
  writeFileSync(join(a.cikti, `plan-ops868-${a.rollback ? 'geri' : 'ileri'}.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, satirSayisi: hedef.length, satirlar: hedef }, null, 1))
  console.log(`${a.rollback ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO} · ${hedef.length} satır (${mevcutAdet} güncelleme, ${hedef.length - mevcutAdet} yeni) · ${a.apply || a.rollback ? 'YAZIM' : 'KURU KOŞU'}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)

  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, hedef.length, mevcutAdet)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply && !a.rollback) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }
  if (kuru.ozet.degismez === hedef.length) { console.log('Hedef değerler zaten canlıda; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ops868-${damga()}.json`)
  if (!a.rollback) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, satirlar: once.map((s) => ({ model_id: s.model_id, kademe_no: s.kademe_no, ...Object.fromEntries(KOLONLAR.map((k) => [k, s[k]])) })) }, null, 1))
  console.log(a.rollback ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek (yazımdan önce): ${yedek}`)
  const r = await yukle(hedef, false)
  writeFileSync(join(a.cikti, `yazim-ops868-${damga()}.json`), JSON.stringify(r, null, 1))
  const son = sonDenetim(once, await oku(), hedef)
  if (son.length) { console.error(`⛔ YAZILDI ama son denetim uyarıyor (yedek: ${yedek})\n  ${son.join('\n  ')}`); return 1 }
  console.log(`YAZILDI ve geri okumayla doğrulandı: ${JSON.stringify(r.ozet)}\nGERİ ALMA: node --env-file=<.env> scripts/db/product-data/ops868-yaz.mjs --cikti ${a.cikti} --rollback --yedek ${yedek} --beklenen-ozet ${manifestOzeti()}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--apply | --rollback --yedek <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
