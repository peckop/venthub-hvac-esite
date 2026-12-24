#!/usr/bin/env node
/**
 * KTL-296 · Kademe tablosu BOŞ hücre paketi: `katalog_model_kademe` satırı ZATEN var olan modellerde yalnız BOŞ guc_w, akim_a, devir_dk, debi_m3h, basinc_pa hücreleri
 * (prototip Design İçerik kademe verisi). Satır eklenmez, dolu hücre ezilmez, ses_lp_dba pakette yok. Kaynak dosya özeti kapısı (§6.9).
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413; p_tablo katalog_model_kademe, anahtar model_id + kademe_no). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız
 * OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Geri alma: yazılan değer yerindeyse hücre tekrar boşalır (önceden boştu), sonradan değişene dokunulmaz.
 * Veri: `ktl296-kademe-bos-manifest.json`; kurallar: `ktl296-kademe-bos-kurallar.mjs`; üretici: `ktl296-kademe-bos-manifest-uret.mjs`. UnoPIM'e yazım yok.
 * OPS-ONAY-NO: 899
 * OPS-ONAY-MANIFEST-SHA256: 9921b1243dc4afd830593c1af4c4773e510b159db510d8ecf0900d895b5ab2c0
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl296-kademe-bos-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { TABLO, hucreGeriAl, hucreKarari, manifestIhlalleri, rpcDenetle } from './ktl296-kademe-bos-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl296-kademe-bos-manifest.json')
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
    const ihlal = (y.hucreler ?? []).filter((x) => !m.hucreler?.some((s) => s.sku === x.sku && s.kademe_no === x.kademe_no && s.alan === x.alan)).map((x) => `${x.sku}.k${x.kademe_no}.${x.alan}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
        body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar.slice(i, i + 50), p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
      }))
    }
    const ozet = {}
    for (const r of parcalar) for (const [k, v] of Object.entries(r.ozet ?? {})) ozet[k] = typeof v === 'number' ? (ozet[k] ?? 0) + v : (ozet[k] ?? v)
    return { ok: parcalar.every((r) => r.ok), ozet, satirlar: parcalar.flatMap((r) => r.satirlar ?? []) }
  }
  const k = encodeURIComponent(kiraci)
  const skular = [...new Set(manifest.hucreler.map((h) => h.sku))]
  const kimlik = new Map()
  for (let i = 0; i < skular.length; i += 40) {
    for (const m of await istek(`katalog_model?select=id,sku,durum&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).join(',')})`)) kimlik.set(m.sku, m)
  }
  const kademeOku = async () => {
    const out = new Map()
    for (const [sku, m] of kimlik) {
      for (const s of await istek(`katalog_model_kademe?select=model_id,kademe_no,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa&tenant_id=eq.${k}&model_id=eq.${m.id}`)) out.set(`${sku}|${s.kademe_no}`, s)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })
  const hucreler = manifest.hucreler

  /* GERİ ALMA: yazılan değer yerindeyse hücre boşalır; sonradan değişene dokunulmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const simdi = await kademeOku()
    const yeni = new Map()
    const atlanan = []
    for (const x of y.hucreler ?? []) {
      const s = hucreler.find((h) => h.sku === x.sku && h.kademe_no === x.kademe_no && h.alan === x.alan)
      const satir = simdi.get(`${x.sku}|${x.kademe_no}`)
      if (s && hucreGeriAl(satir, s).durum === 'geri') {
        const an = `${x.sku}|${x.kademe_no}`
        yeni.set(an, { ...(yeni.get(an) ?? { model_id: kimlik.get(x.sku).id, kademe_no: x.kademe_no }), [x.alan]: null })
      } else atlanan.push({ sku: x.sku, kademe_no: x.kademe_no, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    const satirlar = [...yeni.values()]
    if (satirlar.length) {
      const sorun = rpcDenetle(await yukle(satirlar, true), satirlar.length, { izinli: ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(satirlar, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl296-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · satır ${satirlar.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* PLAN */
  const mevcut = await kademeOku()
  const rapor = []
  const yaz = new Map()
  const onceki = []
  for (const h of hucreler) {
    const m = kimlik.get(h.sku)
    if (!m) { rapor.push({ sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: 'yayinda-degil' }); continue }
    const kr = hucreKarari(mevcut.get(`${h.sku}|${h.kademe_no}`), h)
    rapor.push({ sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, durum: kr.durum, onceki: kr.onceki })
    if (kr.durum === 'yazilacak') {
      const an = `${h.sku}|${h.kademe_no}`
      yaz.set(an, { ...(yaz.get(an) ?? { model_id: m.id, kademe_no: h.kademe_no }), [h.alan]: h.deger })
      onceki.push({ sku: h.sku, kademe_no: h.kademe_no, alan: h.alan, onceki: null })
    }
  }
  const satirlar = [...yaz.values()]
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl296-kademe-bos.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN ${satirlar.length} kademe satırı güncellenecek / ${hucreler.length} hücre`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli', 'satir-yok'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.k${r.kademe_no}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  if (!satirlar.length) { console.log('Yazılacak hücre yok (hepsi zaten yeni hâlde).'); return 0 }

  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu ${TABLO}: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, satirlar.length, { izinli: ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl296-kademe-bos-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, hucreler: onceki }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-ktl296-kademe-bos-${damga()}.json`), JSON.stringify(await yukle(satirlar, false), null, 1))

  const sonra = await kademeOku()
  const yanlis = hucreler.filter((h) => hucreKarari(sonra.get(`${h.sku}|${h.kademe_no}`), h).durum !== 'zaten-yeni').map((h) => `${h.sku}.k${h.kademe_no}.${h.alan}`)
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
  kaynakDosyaKapisi(manifest)
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz · kaynak dosya özeti tutuyor`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
