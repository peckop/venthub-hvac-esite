#!/usr/bin/env node
/**
 * KTL-278 · Kalan boşlar paketi: canlı `katalog_model.teknik` BOŞ hücrelerine prototip `urun[sku].t` değerleri (17 anahtar, 345 model) ve
 * `katalog_aile.kisa_ad_tr/en` BOŞ hücrelerine prototip `aile[kod].sAd/sAdEn` (13 aile). 887 (ktl270) ve 891 (ktl275) hücreleri bu pakette yoktur.
 * Tek yazım yolu `katalog_yukle` RPC'si (karar 413; p_tablo katalog_model anahtar sku, katalog_aile anahtar kod). Varsayılan KURU KOŞU; yazım ve geri alma
 * bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez (dur); canlı değerlerle çapraz çelişen hücre varsa yazım durur. Kaynak dosya özeti kapısı (§6.9).
 * Geri alma: yazılan değer yerindeyse hücre/alan çıkarılır (önceden yoktu), sonradan değişene dokunulmaz.
 * Veri: `ktl278-bos-manifest.json`; kurallar: `ktl278-bos-kurallar.mjs`; üretici: `ktl278-bos-manifest-uret.mjs`. UnoPIM'e yazım yok.
 * OPS-ONAY-NO: 893
 * OPS-ONAY-MANIFEST-SHA256: a8175f25db3d692c263b92e48364541c84a63524c7ee90707fdaf578d1904bde
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl278-bos-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { aileGeriAl, aileKarari, caprazCeliski, manifestIhlalleri, rpcDenetle, teknikGeriAl, teknikKarari } from './ktl278-bos-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl278-bos-manifest.json')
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
    // yedek yalnız seçim yapar; geri alınacak değerler MANİFESTTEN gelir
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = [
      ...(y.model ?? []).filter((x) => !m.model_teknik?.some((s) => s.sku === x.sku && s.alan === x.alan)).map((x) => `model ${x.sku}.${x.alan}`),
      ...(y.satirlar ?? []).filter((x) => !m.satirlar?.some((s) => s.kod === x.kod && s.alan === x.alan)).map((x) => `aile ${x.kod}.${x.alan}`),
    ]
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl278-bos-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
  /** RPC en çok 50'lik dilim alır (832 dersi: büyük dilim statement timeout verdi); raporlar birleştirilir. */
  const yukle = async (tablo, satirlar, kuru) => {
    const parcalar = []
    for (let i = 0; i < satirlar.length; i += 50) {
      parcalar.push(await istek('rpc/katalog_yukle', {
        method: 'POST',
        body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar.slice(i, i + 50), p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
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
      for (const m of await istek(`katalog_model?select=sku,durum,teknik&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).join(',')})`)) out.set(m.sku, m)
    }
    return out
  }
  const aileOku = async (kodlar) => {
    const out = new Map()
    for (let i = 0; i < kodlar.length; i += 40) {
      for (const x of await istek(`katalog_aile?select=kod,durum,kisa_ad_tr,kisa_ad_en&tenant_id=eq.${k}&kod=in.(${kodlar.slice(i, i + 40).join(',')})`)) out.set(x.kod, x)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })
  const teknik = manifest.model_teknik ?? []
  const aileSatirlar = manifest.satirlar ?? []

  /* GERİ ALMA: yalnız yazılan değer yerindeyse alanı çıkarır (önceden yoktu); sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const atlanan = []
    const yeni = new Map()
    const simdiModel = await modelOku([...new Set((y.model ?? []).map((x) => x.sku))])
    for (const x of y.model ?? []) {
      const s = teknik.find((t) => t.sku === x.sku && t.alan === x.alan)
      const t = yeni.get(x.sku) ?? simdiModel.get(x.sku)?.teknik
      const g = s ? teknikGeriAl(t, s) : { durum: 'atla' }
      if (g.durum === 'geri') yeni.set(x.sku, g.yeniTeknik)
      else atlanan.push({ sku: x.sku, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    const modelSatir = [...yeni.entries()].map(([sku, t]) => ({ sku, teknik: t }))
    const yeniAile = new Map()
    const simdiAile = await aileOku([...new Set((y.satirlar ?? []).map((x) => x.kod))])
    for (const x of y.satirlar ?? []) {
      const s = aileSatirlar.find((t) => t.kod === x.kod && t.alan === x.alan)
      const g = s ? aileGeriAl(simdiAile.get(x.kod), s) : { durum: 'atla' }
      if (g.durum === 'geri') yeniAile.set(x.kod, { ...(yeniAile.get(x.kod) ?? { kod: x.kod }), [x.alan]: null })
      else atlanan.push({ kod: x.kod, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    const aileSatir = [...yeniAile.values()]
    if (modelSatir.length) {
      const sorun = rpcDenetle(await yukle('katalog_model', modelSatir, true), modelSatir.length, { izinli: ['teknik'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (model)\n  ${sorun.join('\n  ')}`)
    }
    if (aileSatir.length) {
      const sorun = rpcDenetle(await yukle('katalog_aile', aileSatir, true), aileSatir.length, { izinli: ['kisa_ad_tr', 'kisa_ad_en'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (aile)\n  ${sorun.join('\n  ')}`)
    }
    if (modelSatir.length) await yukle('katalog_model', modelSatir, false)
    if (aileSatir.length) await yukle('katalog_aile', aileSatir, false)
    writeFileSync(join(a.cikti, `geri-alma-ktl278-bos-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · model ${modelSatir.length} · aile ${aileSatir.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* SÖZLÜK: manifestteki her anahtar canlı sözlükte olmalı (bu pakette sözlük satırı eklenmez) */
  const bilinen = new Set((await istek(`katalog_ozellik?select=anahtar&tenant_id=eq.${k}&limit=1000`)).map((x) => x.anahtar))
  const eksikAnahtar = [...new Set(teknik.map((t) => t.alan))].filter((x) => !bilinen.has(x))
  if (eksikAnahtar.length) { console.error(`⛔ SÖZLÜKTE OLMAYAN ANAHTAR (hiçbiri yazılmaz): ${eksikAnahtar.join(', ')}`); return 3 }

  /* PLAN */
  const mevcutModel = await modelOku([...new Set(teknik.map((t) => t.sku))])
  const rapor = []
  const modelYaz = new Map()
  const modelOnceki = []
  for (const s of teknik) {
    const m = mevcutModel.get(s.sku)
    if (!m) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
    if (m.durum !== 'yayinda') { rapor.push({ sku: s.sku, alan: s.alan, durum: 'yayinda-degil' }); continue }
    const t = modelYaz.get(s.sku)?.teknik ?? m.teknik ?? {}
    const kr = teknikKarari(t, s)
    if (kr.durum === 'yazilacak') {
      const c = caprazCeliski(m.teknik, s.alan, s.deger)
      if (c) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'capraz-celiski', neden: c }); continue }
      modelYaz.set(s.sku, { sku: s.sku, teknik: kr.yeniTeknik }); modelOnceki.push({ sku: s.sku, alan: s.alan, onceki: kr.onceki })
    }
    rapor.push({ sku: s.sku, alan: s.alan, durum: kr.durum, onceki: kr.onceki ?? null })
  }
  const canliAile = await aileOku([...new Set(aileSatirlar.map((s) => s.kod))])
  const aileYaz = new Map()
  const aileOnceki = []
  for (const s of aileSatirlar) {
    const x = canliAile.get(s.kod)
    if (!x) { rapor.push({ kod: s.kod, alan: s.alan, durum: 'canlida-yok' }); continue }
    if (x.durum !== 'yayinda') { rapor.push({ kod: s.kod, alan: s.alan, durum: 'yayinda-degil' }); continue }
    const kr = aileKarari(x, s)
    rapor.push({ kod: s.kod, alan: s.alan, durum: kr.durum, onceki: kr.onceki ?? null })
    if (kr.durum === 'yazilacak') { aileYaz.set(s.kod, { ...(aileYaz.get(s.kod) ?? { kod: s.kod }), [s.alan]: s.deger }); aileOnceki.push({ kod: s.kod, alan: s.alan, onceki: null }) }
  }
  const modelSatir = [...modelYaz.values()]
  const aileSatir = [...aileYaz.values()]
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl278-bos.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN model ${modelSatir.length} ürün/${teknik.length} değer · aile ${aileSatir.length}/${new Set(aileSatirlar.map((s) => s.kod)).size} (${aileOnceki.length}/${aileSatirlar.length} değer)`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli', 'capraz-celiski'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku ?? r.kod}.${r.alan}(${r.durum}${r.neden ? `: ${r.neden}` : ''})`).join(', ')}`); return 3 }
  if (!modelSatir.length && !aileSatir.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  if (modelSatir.length) {
    const kuru = await yukle('katalog_model', modelSatir, true)
    console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, modelSatir.length, { izinli: ['teknik'] })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (model)\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (aileSatir.length) {
    const kuru = await yukle('katalog_aile', aileSatir, true)
    console.log(`RPC kuru koşu katalog_aile: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, aileSatir.length, { izinli: ['kisa_ad_tr', 'kisa_ad_en'] })
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (aile)\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl278-bos-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, model: modelOnceki, satirlar: aileOnceki }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  if (modelSatir.length) writeFileSync(join(a.cikti, `yazim-ktl278-bos-model-${damga()}.json`), JSON.stringify(await yukle('katalog_model', modelSatir, false), null, 1))
  if (aileSatir.length) writeFileSync(join(a.cikti, `yazim-ktl278-bos-aile-${damga()}.json`), JSON.stringify(await yukle('katalog_aile', aileSatir, false), null, 1))

  const yanlis = []
  const sonraModel = await modelOku(modelSatir.map((x) => x.sku))
  for (const x of modelSatir) {
    if (teknik.filter((t) => t.sku === x.sku).some((t) => teknikKarari(sonraModel.get(x.sku)?.teknik, t).durum !== 'zaten-yeni')) yanlis.push(`model ${x.sku}`)
  }
  const sonraAile = await aileOku([...aileYaz.keys()])
  for (const s of aileSatirlar) {
    if (aileYaz.has(s.kod) && aileKarari(sonraAile.get(s.kod), s).durum !== 'zaten-yeni') yanlis.push(`aile ${s.kod}.${s.alan}`)
  }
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
