#!/usr/bin/env node
/**
 * OPS-865 (kart OPS-865): Lineo üç ailede (vortice-lineo, vortice-lineo-es, vortice-lineo-quiet-es) katalog_aile.olcu_cizimi alanına A harfi:
 * harf listesinin başına A, 33 modelin olcu satırına A değeri (güncel Lineo kataloğu 193047, teknik size_a_mm ile kıyaslı), çizimin konumuna A konumu.
 * Ek: VRT-17189 (LINEO 200 Q T) olcu satırındaki N=174,5 hücresi boşaltılır (kaynakta bu modelin N değeri yok; 250 Q T satırından karışmış), eski değer kilitli.
 * Başka harfe, görsele ve aileye dokunulmaz. Eski değer kilidi: canlı olcu_cizimi parmak izi manifestteki ile aynı olmalı.
 * Tablo `katalog_aile`; tek yazım yolu `katalog_yukle` RPC'si (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Geri alma: yedek dosyasıyla; üç ailenin olcu_cizimi yazım öncesi değerine döner. Veri `ops865-manifest.json`, kurallar `ops865-kurallar.mjs`.
 * OPS-ONAY-NO: 865
 * OPS-ONAY-MANIFEST-SHA256: 3824941850f1700671239476d8803f2a2252da022c90a8a043848410aaf767f0
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ops865-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { KOLON, TABLO, geriHedefi, manifestIhlalleri, rpcDenetle, satirlariKur, sonDenetim } from './ops865-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ops865-manifest.json')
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
  if (a.apply && a.rollback) throw new Error('yazım ve geri alma birlikte verilmez')
  if (a.rollback && !a.yedek) throw new Error('geri alma için --yedek <yedek.json> gerekli')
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
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ops865-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
  const kodlar = Object.keys(manifest.aileler)
  const oku = () => istek(`${TABLO}?select=kod,${KOLON}&tenant_id=eq.${encodeURIComponent(kiraci)}&kod=in.(${kodlar.join(',')})&order=kod`)
  mkdirSync(a.cikti, { recursive: true })
  const once = await oku()
  if (once.length !== kodlar.length) { console.error('⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: manifestteki bazı aileler canlıda yok'); return 3 }

  let hedef
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.yedek, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    if (y.manifestSha256 !== manifestOzeti()) { console.error('⛔ YEDEK REDDEDİLDİ — HİÇ YAZILMADI: yedek bu manifestle alınmamış'); return 3 }
    const g = geriHedefi(manifest, y.satirlar)
    if (g.eksik.length) { console.error(`⛔ YEDEKTE EKSİK AİLE — HİÇ YAZILMADI: ${g.eksik.join(', ')}`); return 3 }
    hedef = g.satirlar
  } else {
    const { satirlar, celiski } = satirlariKur(manifest, once)
    if (celiski.length) { console.error(`⛔ ÇELİŞKİ — HİÇ YAZILMADI:\n  ${celiski.join('\n  ')}`); return 3 }
    hedef = satirlar
  }
  const planSha = sha(JSON.stringify(hedef))
  writeFileSync(join(a.cikti, `plan-ops865-${a.rollback ? 'geri' : 'ileri'}.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, satirSayisi: hedef.length, satirlar: hedef }, null, 1))
  console.log(`${a.rollback ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO}.${KOLON} · ${hedef.length} aile · ${a.apply || a.rollback ? 'YAZIM' : 'KURU KOŞU'}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)
  if (!hedef.length) { console.log('Hedef değerler zaten canlıda; hiçbir şey yazılmadı.'); return 0 }

  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, hedef.length)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply && !a.rollback) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ops865-${damga()}.json`)
  if (!a.rollback) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, satirlar: once.map((s) => ({ kod: s.kod, [KOLON]: s[KOLON] ?? null })) }, null, 1))
  console.log(a.rollback ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek (yazımdan önce): ${yedek}`)
  const r = await yukle(hedef, false)
  writeFileSync(join(a.cikti, `yazim-ops865-${damga()}.json`), JSON.stringify(r, null, 1))
  const son = sonDenetim(once, await oku(), hedef)
  if (son.length) { console.error(`⛔ YAZILDI ama son denetim uyarıyor (yedek: ${yedek})\n  ${son.join('\n  ')}`); return 1 }
  console.log(`YAZILDI ve geri okumayla doğrulandı: ${JSON.stringify(r.ozet)}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım | geri alma --yedek <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
