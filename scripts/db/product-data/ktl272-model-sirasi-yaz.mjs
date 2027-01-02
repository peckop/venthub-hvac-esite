#!/usr/bin/env node
/**
 * KTL-272 (OPS-888, seçim B) · Seri içi model sırası: prototip `aile[seri].urun` dizi sırası → canlı `katalog_model.sira` (yeni kolon; tam sayı, seri içinde 1'den; 104 seri, 1301 yayındaki model).
 * Kolonu ALTYAPI'nın migration'ı açar; kolon canlıya girmeden kuru koşu yapılamaz (RPC bilinmeyen kolonu reddeder). `ekstra` kolonu nesne taşımaz (katalog_model_ekstra_dizi_ck).
 * Kaynak: Venthub New prototip GÜNCEL kopya `C:/tmp/ops653/site/vitrin/assets/veri/katalog-2026-10-04.json`, dosya sha256 9a3b3624901dfd5175be25254ca58e87f6a988203678c2ed639b88f4c76c3fbc (Design İçerik; kaynak PDF okunmadı).
 * Yalnız TAM seriler girer (yayındaki her modeli prototip dizisinde olan seri); güncel kopyada yayındaki 104 serinin hepsi tamdır. Yayında olmayan model atlanır.
 * Yalnız boş (null ya da 0) `sira` hücresine yazılır; dolu farklıysa hiçbiri yazılmaz (ön koşul ihlali: durulur).
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). UnoPIM'e yazım yok.
 * Veri: `ktl272-model-sirasi-manifest.json`; kurallar (saf, testli): `ktl272-model-sirasi-kurallar.mjs`.
 * Geri alma: yedek her modelin önceki `sira` değeridir (null ya da 0); yazılan sıra yerindeyse önceki değere döner, sonradan değişene dokunulmaz.
 * OPS-ONAY-NO: 888
 * OPS-ONAY-MANIFEST-SHA256: 8e9a598ff0609100ba392868a01d03560006ccf61bad7d0b71b126d804f02a12
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl272-model-sirasi-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { manifestIhlalleri, rpcDenetle, siraGeriAl, siraKarari } from './ktl272-model-sirasi-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl272-model-sirasi-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')

export const manifestOzeti = (yol = MANIFEST_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['cikti', 'rollback', 'beklenen-ozet']
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !degerli.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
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
  if (a.rollback) {
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = (y.model ?? []).filter((x) => !m.model_siralari?.some((s) => s.sku === x.sku)).map((x) => `model ${x.sku}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl272-model-sirasi-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(manifestYolu, 'utf8')))
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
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
  /** RPC en çok 50'lik dilim alır (832 dersi); raporlar birleştirilir. */
  const yukle = async (satirlar, kuru) => {
    const parcalar = []
    for (let i = 0; i < satirlar.length; i += 50) {
      parcalar.push(await istek('rpc/katalog_yukle', {
        method: 'POST',
        body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar.slice(i, i + 50), p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
      }))
    }
    const ozet = {}
    for (const r of parcalar) for (const [k, v] of Object.entries(r.ozet ?? {})) ozet[k] = typeof v === 'number' ? (ozet[k] ?? 0) + v : (ozet[k] ?? v)
    return { ok: parcalar.every((r) => r.ok), ozet, satirlar: parcalar.flatMap((r) => r.satirlar ?? []) }
  }
  const k = encodeURIComponent(kiraci)
  const modelOku = async (skular) => {
    const out = new Map()
    for (let i = 0; i < skular.length; i += 40) {
      for (const m of await istek(`katalog_model?select=sku,durum,sira&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).join(',')})`)) out.set(m.sku, m)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })
  const siralar = manifest.model_siralari ?? []

  /* GERİ ALMA */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const atlanan = []
    const satirlar = []
    const simdi = await modelOku((y.model ?? []).map((x) => x.sku))
    for (const x of y.model ?? []) {
      const s = siralar.find((t) => t.sku === x.sku)
      const g = s ? siraGeriAl(simdi.get(x.sku)?.sira, s.sira, x.onceki ?? null) : { durum: 'atla' }
      if (g.durum === 'geri') satirlar.push({ sku: x.sku, sira: g.yeniSira })
      else atlanan.push({ sku: x.sku, neden: 'canlı sıra yazılan sıra değil' })
    }
    if (satirlar.length) {
      const sorun = rpcDenetle(await yukle(satirlar, true), satirlar.length, { izinli: ['sira'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(satirlar, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl272-model-sirasi-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · model ${satirlar.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* PLAN */
  const mevcut = await modelOku(siralar.map((t) => t.sku))
  const rapor = []
  const yaz = []
  const yedekModel = []
  for (const s of siralar) {
    const m = mevcut.get(s.sku)
    if (!m) { rapor.push({ sku: s.sku, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ sku: s.sku, durum: 'yayinda-degil' }); continue }
    const kr = siraKarari(m.sira, s.sira)
    rapor.push({ sku: s.sku, durum: kr.durum, onceki: kr.onceki ?? null })
    if (kr.durum === 'yazilacak') { yaz.push({ sku: s.sku, sira: s.sira }); yedekModel.push({ sku: s.sku, onceki: kr.onceki }) }
  }
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl272-model-sirasi.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN model ${yaz.length}/${siralar.length}`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}(${r.durum})`).join(', ')}`); return 3 }
  if (!yaz.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  const kuru = await yukle(yaz, true)
  console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, yaz.length, { izinli: ['sira'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl272-model-sirasi-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, model: yedekModel }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-ktl272-model-sirasi-${damga()}.json`), JSON.stringify(await yukle(yaz, false), null, 1))

  const sonra = await modelOku(yaz.map((x) => x.sku))
  const yanlis = siralar.filter((s) => yaz.some((x) => x.sku === s.sku) && siraKarari(sonra.get(s.sku)?.sira, s.sira).durum !== 'zaten-yeni').map((s) => s.sku)
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: yedek ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı. Geri alma yedeği: ${yedek}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
