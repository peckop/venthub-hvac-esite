#!/usr/bin/env node
/**
 * KTL-277 · Kalan eğrisiz modellere kademe satırı (egri_pq) ekleme paketi (esas prototip). Tablo `katalog_model_kademe`; tek yazım yolu `katalog_yukle` RPC'si (karar 413).
 * Varsayılan KURU KOŞU; canlı yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve
 * `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Yalnız YENİ satır eklenir (hiç kademe satırı olmayan model); egri_pw yazılmaz. Manifest `ktl277-egri-manifest-uret.mjs` ile üretilir
 * (eğri tablo değeriyle ve UnoPIM ile sınanmıştır: ktl277-egri-kurallar.mjs); canlı tablo değeri sınamadan farklıysa yazım durur.
 * Manifest `kaynak_dosyalar` taşır; `_kaynak-ozeti.mjs` kapısı kaynak dosya değişmişse durdurur (catalog-ingestion-standard §6.9).
 * Geri alma: eklenen satırlar durum 'arsiv' yapılır (satır silinmez).
 * OPS-ONAY-NO: 892
 * OPS-ONAY-MANIFEST-SHA256: 0d769c8a47d27b56fd908ad32248400d686bfec51652a4653a04b7bd3191584c
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl277-egri-yaz.mjs --cikti <dizin> [yazım | geri alma bayrağı] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { kaynakDosyaKapisi } from './_kaynak-ozeti.mjs'
import { KOLONLAR, TABLO, geriAlmaSatirlari, manifestIhlalleri, raporDenetle, satirlariKur, sonDenetim } from './ktl277-egri-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl277-egri-manifest.json')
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
  if (a.apply && a.rollback) throw new Error('yazım ile geri alma birlikte verilmez')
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
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl277-egri-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
  const modeller = await istek(`katalog_model?select=id,sku,durum,teknik&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)
  if (modeller.length !== skular.length) { console.error('⛔ ÖN KOŞUL İHLALİ — HİÇ YAZILMADI: manifestteki bazı modeller canlıda yok'); return 3 }
  const ids = modeller.map((m) => m.id).join(',')
  const oku = () => istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&model_id=in.(${ids})&order=model_id,kademe_no`)
  mkdirSync(a.cikti, { recursive: true })

  const once = await oku()
  // Geri almada satırlar zaten vardır: hedef aynı manifestten, mevcut satırsız kurulur.
  const { satirlar, celiski } = satirlariKur(manifest, modeller, a.rollback ? [] : once)
  if (celiski.length) { console.error(`⛔ ÇELİŞKİ — HİÇ YAZILMADI:\n  ${celiski.join('\n  ')}`); return 3 }
  if (satirlar.length !== manifest.beklenen_satir) { console.error(`⛔ SATIR SAYISI ${satirlar.length}, manifest beklenen ${manifest.beklenen_satir}: canlı durum değişmiş, yeni onay gerekir — HİÇ YAZILMADI`); return 3 }
  const hedef = a.rollback ? geriAlmaSatirlari(satirlar, []) : satirlar
  const anahtarSatir = (s) => `${s.model_id}#${s.kademe_no}`
  const mevcutAnahtar = new Set(once.map(anahtarSatir))
  const mevcutAdet = hedef.filter((s) => mevcutAnahtar.has(anahtarSatir(s))).length
  if (a.rollback && mevcutAdet !== hedef.length) { console.error(`⛔ GERİ ALMA: ${hedef.length - mevcutAdet} satır canlıda yok (yazılmamış ya da silinmiş) — HİÇ YAZILMADI`); return 3 }
  if (!a.rollback && mevcutAdet) { console.error(`⛔ ${mevcutAdet} satır canlıda zaten var — HİÇ YAZILMADI`); return 3 }
  const planSha = sha(JSON.stringify(hedef))
  writeFileSync(join(a.cikti, `plan-ktl277-egri-${a.rollback ? 'geri' : 'ileri'}.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: planSha, satirSayisi: hedef.length, satirlar: hedef }, null, 1))
  console.log(`${a.rollback ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO} · ${hedef.length} satır (${mevcutAdet} güncelleme, ${hedef.length - mevcutAdet} yeni) · ${a.apply || a.rollback ? 'YAZIM' : 'KURU KOŞU'}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${planSha}`)

  const kuru = await yukle(hedef, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, hedef.length, mevcutAdet)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply && !a.rollback) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }
  if (kuru.ozet.degismez === hedef.length) { console.log('Hedef değerler zaten canlıda; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl277-egri-${damga()}.json`)
  if (!a.rollback) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, manifestSha256: manifestOzeti(), planSha256: planSha, satirlar: once.map((s) => ({ model_id: s.model_id, kademe_no: s.kademe_no, ...Object.fromEntries(KOLONLAR.map((k) => [k, s[k]])) })) }, null, 1))
  console.log(a.rollback ? 'Geri alma: satırlar arşive alınıyor.' : `Yedek (yazımdan önce; yeni satır eklendiği için boş olabilir): ${yedek}`)
  const r = await yukle(hedef, false)
  writeFileSync(join(a.cikti, `yazim-ktl277-egri-${damga()}.json`), JSON.stringify(r, null, 1))
  const son = sonDenetim(once, await oku(), hedef)
  if (son.length) { console.error(`⛔ YAZILDI ama son denetim uyarıyor (yedek: ${yedek})\n  ${son.join('\n  ')}`); return 1 }
  console.log(`YAZILDI ve geri okumayla doğrulandı: ${JSON.stringify(r.ozet)}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [yazım | geri alma bayrağı] [--beklenen-ozet <sha256>]'), { kod: 2 })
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
