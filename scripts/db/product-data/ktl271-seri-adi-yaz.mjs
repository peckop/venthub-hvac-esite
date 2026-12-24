#!/usr/bin/env node
/**
 * KTL-271 (OPS-885) · Seri görünen adı: canlı `katalog_aile.kisa_ad_tr` (50 aile) ve `kisa_ad_en` (49 aile) BOŞ hücrelerine prototipteki yazım ("Ariett", "Punto Evo ES", "Vort HRI DH", "Platt" ...).
 * Kaynak: Venthub New prototip GÜNCEL kopya `C:/tmp/ops653/site/vitrin/assets/veri/katalog-2026-10-04.json` (dosya sha256 9a3b3624901dfd5175be25254ca58e87f6a988203678c2ed639b88f4c76c3fbc) aile.sAd/sAdEn (Ürün tablosu, 24 Aralık); eski kopyayla sAd/sAdEn/ad/en farkı 0. Tür adları (categories) kapsam dışı. Eski site bu kolonları okumaz (src/ ve supabase/functions ölçüldü).
 * Tek yazım yolu `katalog_yukle` RPC'si (p_tablo katalog_aile, anahtar kod, P kolonları kisa_ad_tr ve kisa_ad_en). Varsayılan KURU KOŞU; yazım ve geri alma bayrakları yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz). Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez (dur).
 * Veri: `ktl271-seri-adi-manifest.json`; kurallar (saf, testli): `ktl271-seri-adi-kurallar.mjs`. UnoPIM'e yazım yok. Onay numarası (OPS-ONAY-NO) OPS'ta Recep onayından sonra bu başlığa eklenir; eklenene dek yazım kapısı kapalıdır.
 * OPS-ONAY-NO: 885
 * OPS-ONAY-MANIFEST-SHA256: 7ffc7f2d24aa2c5885a42ceff9e0b51d32ca54d9329f51d4a3e40ac8e0f7d70f
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl271-seri-adi-yaz.mjs --cikti <dizin> [yazım bayrağı | geri alma bayrağı <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { aileGeriAl, aileKarari, manifestIhlalleri, rpcDenetle } from './ktl271-seri-adi-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl271-seri-adi-manifest.json')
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
    const ihlal = (y.satirlar ?? []).filter((x) => !m.satirlar?.some((s) => s.kod === x.kod && s.alan === x.alan)).map((x) => `aile ${x.kod}.${x.alan}`)
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl271-seri-adi-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_aile', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const k = encodeURIComponent(kiraci)
  const aileOku = async (kodlar) => {
    const out = new Map()
    for (let i = 0; i < kodlar.length; i += 40) {
      for (const x of await istek(`katalog_aile?select=kod,durum,kisa_ad_tr,kisa_ad_en&tenant_id=eq.${k}&kod=in.(${kodlar.slice(i, i + 40).join(',')})`)) out.set(x.kod, x)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })
  const satirlar = manifest.satirlar ?? []
  const kodlar = [...new Set(satirlar.map((s) => s.kod))]

  /* GERİ ALMA: yalnız yazılan ad yerindeyse hücreyi boşaltır (önceden NULL'dı); sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const atlanan = []
    const yeni = new Map()
    const simdi = await aileOku([...new Set((y.satirlar ?? []).map((x) => x.kod))])
    for (const x of y.satirlar ?? []) {
      const s = satirlar.find((t) => t.kod === x.kod && t.alan === x.alan)
      const g = s ? aileGeriAl(simdi.get(x.kod), s) : { durum: 'atla' }
      if (g.durum === 'geri') yeni.set(x.kod, { ...(yeni.get(x.kod) ?? { kod: x.kod }), [x.alan]: null })
      else atlanan.push({ kod: x.kod, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    const satir = [...yeni.values()]
    if (satir.length) {
      const sorun = rpcDenetle(await yukle(satir, true), satir.length, { izinli: ['kisa_ad_tr', 'kisa_ad_en'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(satir, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl271-seri-adi-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · aile ${satir.length} · atlanan ${atlanan.length}`)
    return 0
  }

  /* PLAN */
  const rapor = []
  const canli = await aileOku(kodlar)
  const yaz = new Map()
  const onceki = []
  for (const s of satirlar) {
    const x = canli.get(s.kod)
    if (!x) { rapor.push({ kod: s.kod, alan: s.alan, durum: 'canlida-yok' }); continue }
    if (x.durum !== 'yayinda') { rapor.push({ kod: s.kod, alan: s.alan, durum: 'yayinda-degil' }); continue }
    const kr = aileKarari(x, s)
    rapor.push({ kod: s.kod, alan: s.alan, durum: kr.durum, onceki: kr.onceki ?? null })
    if (kr.durum === 'yazilacak') { yaz.set(s.kod, { ...(yaz.get(s.kod) ?? { kod: s.kod }), [s.alan]: s.deger }); onceki.push({ kod: s.kod, alan: s.alan, onceki: null }) }
  }
  const satir = [...yaz.values()]
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl271-seri-adi.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [r.durum]: (m[r.durum] ?? 0) + 1 }), {})
  console.log(`PLAN aile ${satir.length}/${kodlar.length} · değer ${onceki.length}/${satirlar.length}`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'yayinda-degil', 'dolu-farkli'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.kod}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  if (!satir.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }

  const kuru = await yukle(satir, true)
  console.log(`RPC kuru koşu katalog_aile: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, satir.length, { izinli: ['kisa_ad_tr', 'kisa_ad_en'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl271-seri-adi-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ kiraci, manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: onceki }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-ktl271-seri-adi-${damga()}.json`), JSON.stringify(await yukle(satir, false), null, 1))

  const yanlis = []
  const sonra = await aileOku([...yaz.keys()])
  for (const s of satirlar) {
    if (yaz.has(s.kod) && aileKarari(sonra.get(s.kod), s).durum !== 'zaten-yeni') yanlis.push(`${s.kod}.${s.alan}`)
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
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
