#!/usr/bin/env node
/**
 * KTL-210 · biriken veri düzeltmeleri tek paket (OPS onay kartı 816). Varsayılan KURU KOŞU; `--apply`/`--rollback` yalnız OPS penceresinde,
 * Recep "yaz" dedikten sonra, `--beklenen-ozet <sha256>` ve `_ops-onay.mjs` kapısıyla koşulur (bu pencere koşmaz).
 * Üç bölüm (hepsi `katalog_yukle` RPC'si; karar 413): (1) katalog_aile.ad_en, (2) SSS satırında kaynak adı (kategori sil-yaz, 812 ya da 812+815 hâli),
 * (3) katalog_model.teknik boş alanı (diameter_mm, max_operating_temperature_c). Veri: `ktl210-manifest.json`; kurallar (saf, testli): `ktl210-kurallar.mjs`.
 * Uygulama sırası aile → sss → model; her bölümün kuru koşusu yazımdan ÖNCE geçmeli, biri kilitliyse HİÇBİRİ yazılmaz.
 * OPS-ONAY-NO: 816
 * OPS-ONAY-MANIFEST-SHA256: 5feba63f26685b4af997b29db7524a5c12b12375aa465c979707e4d30613c0b0
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/db/product-data/ktl210-yaz.mjs --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { aileKarari, manifestIhlalleri, rpcDenetle, sssKarari, sssKume, sssSatirlari, teknikGeriAl, teknikKarari } from './ktl210-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const BETIK = fileURLToPath(import.meta.url)
const MANIFEST_YOLU = join(BURASI, 'ktl210-manifest.json')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const SSS_SECILI = 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak'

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
    // iki onay yolunda da: yedek yalnız seçim yapar; geri alınacak değerler MANİFESTTEN gelir, yedekteki değer manifestle aynı olmalı
    const m = JSON.parse(readFileSync(manifestYolu, 'utf8'))
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    const ihlal = [
      ...(y.aile ?? []).filter((x) => m.aile_ad_en?.find((s) => s.kod === x.kod)?.beklenen !== x.onceki).map((x) => `aile ${x.kod}`),
      ...(y.model ?? []).filter((x) => !m.model_teknik?.some((s) => s.sku === x.sku && s.alan === x.alan)).map((x) => `model ${x.sku}`),
    ]
    if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (yedek manifestle uyuşmuyor: ${ihlal.join(', ')})`)
  }
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(BETIK, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki ktl210-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const k = encodeURIComponent(kiraci)
  const aileOku = async (kodlar) => new Map((await istek(`katalog_aile?select=kod,ad_en&tenant_id=eq.${k}&kod=in.(${kodlar.join(',')})`)).map((x) => [x.kod, x.ad_en]))
  const modelOku = async (skular) => {
    const out = new Map()
    for (let i = 0; i < skular.length; i += 40) {
      for (const m of await istek(`katalog_model?select=sku,teknik&tenant_id=eq.${k}&sku=in.(${skular.slice(i, i + 40).join(',')})`)) out.set(m.sku, m)
    }
    return out
  }
  const sssKategoriId = async (kod) => (await istek(`katalog_kategori?select=id&tenant_id=eq.${k}&kod=eq.${encodeURIComponent(kod)}`))[0]?.id ?? null
  const sssOku = async (id) => istek(`katalog_kategori_sss?select=${SSS_SECILI}&tenant_id=eq.${k}&kategori_id=eq.${id}&order=sira`)
  mkdirSync(a.cikti, { recursive: true })

  const aile = manifest.aile_ad_en ?? []
  const sss = manifest.sss_kaynak_adi ?? null
  const teknik = manifest.model_teknik ?? []

  /* GERİ ALMA: yalnız yazılan değer yerindeyse eski hâline çevirir; sonradan değişene dokunmaz. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.kiraci !== kiraci) throw new Error('yedek dosyası bu kiracı için değil')
    const atlanan = []
    const aileSatir = []
    const simdiAile = await aileOku((y.aile ?? []).map((x) => x.kod))
    for (const x of y.aile ?? []) {
      const m = aile.find((s) => s.kod === x.kod)
      if (m && simdiAile.get(x.kod) === m.deger) aileSatir.push({ kod: x.kod, ad_en: m.beklenen })
      else atlanan.push({ bolum: 'aile', kod: x.kod, neden: 'canlı değer yazılan değer değil' })
    }
    const modelSatir = []
    const simdiModel = await modelOku((y.model ?? []).map((x) => x.sku))
    for (const x of y.model ?? []) {
      const s = teknik.find((t) => t.sku === x.sku && t.alan === x.alan)
      const g = s ? teknikGeriAl(simdiModel.get(x.sku)?.teknik, s) : { durum: 'atla' }
      if (g.durum === 'geri') modelSatir.push({ sku: x.sku, teknik: g.yeniTeknik })
      else atlanan.push({ bolum: 'model', sku: x.sku, alan: x.alan, neden: 'canlı değer yazılan değer değil' })
    }
    let sssSatir = []
    if (y.sss && sss) {
      const id = await sssKategoriId(sss.kategori)
      const canliSss = id ? await sssOku(id) : null
      const kt = canliSss ? sssKarari(canliSss, { ...sss, durumlar: sss.durumlar.filter((d) => d.ad === y.sss.durumAdi) }) : { durum: 'kilit' }
      if (kt.durum === 'zaten-yeni') sssSatir = sssSatirlari(sss.durumlar.find((d) => d.ad === y.sss.durumAdi).satirlar, id)
      else atlanan.push({ bolum: 'sss', neden: 'canlı satırlar yazılan paketle aynı değil' })
    }
    for (const [tablo, satir] of [['katalog_aile', aileSatir], ['katalog_model', modelSatir], ['katalog_kategori_sss', sssSatir]]) {
      if (!satir.length) continue
      const sorun = rpcDenetle(await yukle(tablo, satir, true), satir.length, { izinli: ['ad_en', 'teknik'], silEkle: tablo === 'katalog_kategori_sss' })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`)
      await yukle(tablo, satir, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-ktl210-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM · aile ${aileSatir.length} · model ${modelSatir.length} · sss ${sssSatir.length} · atlanan ${JSON.stringify(atlanan)}`)
    return 0
  }

  /* PLAN */
  const rapor = []
  const mevcutAile = await aileOku(aile.map((s) => s.kod))
  const aileYaz = []
  for (const s of aile) {
    const canliDeger = mevcutAile.has(s.kod) ? mevcutAile.get(s.kod) : undefined
    const kr = canliDeger === undefined ? { durum: 'canlida-yok' } : aileKarari(canliDeger, s)
    rapor.push({ bolum: 'aile', kod: s.kod, ...kr })
    if (kr.durum === 'yazilacak') aileYaz.push({ kod: s.kod, ad_en: s.deger })
  }
  let sssPlan = null
  let sssYaz = []
  if (sss) {
    const id = await sssKategoriId(sss.kategori)
    const canliSss = id ? await sssOku(id) : null
    const kr = canliSss ? sssKarari(canliSss, sss) : { durum: 'kategori-yok' }
    rapor.push({ bolum: 'sss', kategori: sss.kategori, durum: kr.durum, durumAdi: kr.durumAdi ?? null, canli: canliSss?.length ?? null })
    if (kr.durum === 'yazilacak') { sssPlan = { id, durumAdi: kr.durumAdi, onceki: canliSss }; sssYaz = sssSatirlari(kr.hedef, id) }
  }
  const mevcutModel = await modelOku([...new Set(teknik.map((t) => t.sku))])
  const modelYaz = new Map()
  const modelOnceki = []
  for (const s of teknik) {
    const m = mevcutModel.get(s.sku)
    if (!m) { rapor.push({ bolum: 'model', sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
    const t = modelYaz.get(s.sku)?.teknik ?? m.teknik ?? {}
    const kr = teknikKarari(t, s)
    rapor.push({ bolum: 'model', sku: s.sku, alan: s.alan, durum: kr.durum, onceki: kr.onceki ?? null })
    if (kr.durum === 'yazilacak') { modelYaz.set(s.sku, { sku: s.sku, teknik: kr.yeniTeknik }); modelOnceki.push({ sku: s.sku, alan: s.alan, onceki: kr.onceki }) }
  }
  const modelSatir = [...modelYaz.values()]
  const sha1 = sha(JSON.stringify(rapor))
  writeFileSync(join(a.cikti, 'plan-ktl210.json'), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: manifestOzeti(), planSha256: sha1, satirlar: rapor }, null, 1))
  const say = rapor.reduce((m, r) => ({ ...m, [`${r.bolum}:${r.durum}`]: (m[`${r.bolum}:${r.durum}`] ?? 0) + 1 }), {})
  console.log(`PLAN aile ${aileYaz.length}/${aile.length} · sss ${sssYaz.length ? 'yazılacak' : 'değişmez'} · model ${modelSatir.length} ürün/${teknik.length} değer`)
  console.log(`SAYIM ${JSON.stringify(say)}\nPARMAK İZİ manifest ${manifestOzeti()} · plan ${sha1}`)
  const durdur = rapor.filter((r) => ['kilit', 'canlida-yok', 'kategori-yok', 'dolu-farkli'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.bolum}:${r.kod ?? r.sku ?? r.kategori}${r.alan ? '.' + r.alan : ''}(${r.durum})`).join(', ')}`); return 3 }

  const bolumler = [
    ['katalog_aile', aileYaz, { izinli: ['ad_en'] }],
    ['katalog_kategori_sss', sssYaz, { izinli: [], silEkle: true }],
    ['katalog_model', modelSatir, { izinli: ['teknik'] }],
  ].filter(([, s]) => s.length)
  for (const [tablo, satir, secenek] of bolumler) {
    const kuru = await yukle(tablo, satir, true)
    console.log(`RPC kuru koşu ${tablo}: ${JSON.stringify(kuru.ozet)}`)
    const sorun = rpcDenetle(kuru, satir.length, secenek)
    if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ (${tablo})\n  ${sorun.join('\n  ')}`); return 3 }
  }
  if (!bolumler.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-ktl210-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({
    kiraci, manifestSha256: manifestOzeti(), planSha256: sha1,
    aile: aileYaz.map((x) => ({ kod: x.kod, onceki: aile.find((s) => s.kod === x.kod).beklenen })),
    sss: sssPlan ? { kategori: sss.kategori, durumAdi: sssPlan.durumAdi, onceki: sssPlan.onceki } : null,
    model: modelOnceki,
  }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  for (const [tablo, satir] of bolumler) writeFileSync(join(a.cikti, `yazim-ktl210-${tablo}-${damga()}.json`), JSON.stringify(await yukle(tablo, satir, false), null, 1))

  const yanlis = []
  const sonraAile = await aileOku(aileYaz.map((x) => x.kod))
  for (const x of aileYaz) if (sonraAile.get(x.kod) !== x.ad_en) yanlis.push(`aile ${x.kod}`)
  if (sssYaz.length) {
    const kr = sssKarari(await sssOku(sssPlan.id), sss)
    if (kr.durum !== 'zaten-yeni' || sssKume(await sssOku(sssPlan.id)) === sssKume(sssPlan.onceki)) yanlis.push(`sss ${sss.kategori}`)
  }
  const sonraModel = await modelOku(modelSatir.map((x) => x.sku))
  for (const x of modelSatir) if (JSON.stringify(sonraModel.get(x.sku)?.teknik) !== JSON.stringify(x.teknik) && teknik.filter((t) => t.sku === x.sku).some((t) => teknikKarari(sonraModel.get(x.sku)?.teknik, t).durum !== 'zaten-yeni')) yanlis.push(`model ${x.sku}`)
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: --rollback ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı.\nGERİ ALMA: node scripts/db/product-data/ktl210-yaz.mjs --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${manifestOzeti()}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!a.cikti) throw Object.assign(new Error('Kullanım: --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const manifest = JSON.parse(readFileSync(MANIFEST_YOLU, 'utf8'))
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${MANIFEST_YOLU} · temiz`)
  return calis(a, manifest)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
