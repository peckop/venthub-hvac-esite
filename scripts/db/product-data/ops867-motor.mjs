/**
 * OPS-867 motoru: ktl247-motor.mjs kopyası (ops867-kurallar.mjs). Manifestteki "eski değer kilitli" düzeltmeleri iki hedefe uygular (canlı katalog_model.teknik, UnoPIM values.common);
 * `eski: null` satırları boş alanı doldurur, geri almada anahtar çıkarılır.
 * Çağıran betik (`ops867-yaz.mjs`) başlığında OPS-ONAY-NO ve OPS-ONAY-MANIFEST-SHA256 taşır; onay o betiğe bağlanır.
 * Varsayılan KURU KOŞU (yalnız okur). Yazım ve geri alma bayrakları yalnız OPS penceresinde, Recep "yaz" dedikten sonra, `--beklenen-ozet` ve `_ops-onay.mjs` kapısıyla.
 * Canlı yazım yalnız `katalog_yukle` RPC'si (karar 413); UnoPIM yazımı yalnız yerel REST (PUT, tam ürün yedeği alınır).
 */
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { rpcDenetle } from './ktl239-kurallar.mjs'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri, unopimUygula } from './ops867-kurallar.mjs'

const sha = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const grupla = (satirlar) => {
  const m = new Map()
  for (const s of satirlar) m.set(s.sku, [...(m.get(s.sku) ?? []), s])
  return m
}
const sayimla = (rapor) => rapor.reduce((a, r) => { a[r.durum] = (a[r.durum] ?? 0) + 1; return a }, {})

export const manifestOzeti = (yol) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['hedef', 'cikti', 'rollback', 'beklenen-ozet', 'sadece']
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

/**
 * Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez.
 * @param {any} a
 * @param {{ betik: string, manifestYolu: string, kural: any }} bag
 */
export function yazimOnayi(a, bag, env = process.env) {
  if (!a.apply && !a.rollback) return
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  const disk = manifestOzeti(bag.manifestYolu)
  if (a['beklenen-ozet'] !== disk) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet diskteki manifestin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(bag.betik) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(bag.betik, 'utf8'))?.[1]
  if (!beklenen || beklenen !== disk) throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki manifest özeti betik başlığındaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
  const ihlal = manifestIhlalleri(JSON.parse(readFileSync(bag.manifestYolu, 'utf8')), bag.kural)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback && JSON.parse(readFileSync(a.rollback, 'utf8')).manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
}

/* ───────────────────────── canlı ───────────────────────── */
export async function canli(a, manifest, bag, env = process.env) {
  yazimOnayi(a, bag, env)
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = env.SUPABASE_SERVICE_ROLE_KEY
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
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const modelOku = async (skular) => {
    const out = new Map()
    for (const m of await istek(`katalog_model?select=sku,teknik&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${skular.join(',')})`)) out.set(m.sku, m)
    return out
  }
  const satirlar = manifest.satirlar.filter((s) => s.hedef === 'canli')
  mkdirSync(a.cikti, { recursive: true })
  const ozet = manifestOzeti(bag.manifestYolu)

  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.hedef !== 'canli' || y.kiraci !== kiraci) throw new Error('yedek dosyası bu iş için değil')
    const simdi = await modelOku([...new Set(y.satirlar.map((x) => x.sku))])
    const yeni = new Map()
    const atlanan = []
    for (const x of y.satirlar) {
      const s = satirlar.find((q) => q.sku === x.sku && q.alan === x.alan)
      const t = yeni.get(x.sku) ?? simdi.get(x.sku)?.teknik
      const k = s ? geriAlKarari(t?.[x.alan], s) : { eylem: 'atla', neden: 'manifestte yok' }
      if (k.eylem === 'geri') { const tt = { ...(t ?? {}) }; if (s.eski === null) delete tt[x.alan]; else tt[x.alan] = s.eski; yeni.set(x.sku, tt) }
      else atlanan.push({ sku: x.sku, alan: x.alan, neden: k.neden })
    }
    const sat = [...yeni.entries()].map(([sku, teknik]) => ({ sku, teknik }))
    if (sat.length) {
      const sorun = rpcDenetle(await yukle(sat, true), sat.length, { izinli: ['teknik'] })
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(sat, false)
    }
    writeFileSync(join(a.cikti, `geri-alma-${bag.kod}-canli-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM (canlı) · model ${sat.length} · atlanan ${atlanan.length}`)
    return 0
  }

  const mevcut = await modelOku([...new Set(satirlar.map((s) => s.sku))])
  const rapor = []
  const yaz = new Map()
  const yedekSatir = []
  for (const s of satirlar) {
    const m = mevcut.get(s.sku)
    if (!m) { rapor.push({ sku: s.sku, alan: s.alan, durum: 'canlida-yok' }); continue }
    const t = yaz.get(s.sku) ?? m.teknik ?? {}
    const k = hedefKarari(t[s.alan], s)
    rapor.push({ sku: s.sku, alan: s.alan, durum: k.durum, onceki: k.onceki ?? null })
    if (k.durum === 'yazilacak') { yaz.set(s.sku, canliUygula(t, s)); yedekSatir.push({ sku: s.sku, alan: s.alan, onceki: k.onceki }) }
  }
  const sat = [...yaz.entries()].map(([sku, teknik]) => ({ sku, teknik }))
  const planSha = sha(rapor)
  writeFileSync(join(a.cikti, `plan-${bag.kod}-canli.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: ozet, planSha256: planSha, satirlar: rapor }, null, 1))
  console.log(`HEDEF canlı katalog_model.teknik · ${satirlar.length} satır · ${sat.length} model yazılacak\nSAYIM ${JSON.stringify(sayimla(rapor))}\nPARMAK İZİ manifest ${ozet} · plan ${planSha}`)
  const durdur = rapor.filter((r) => ['canlida-yok', 'beklenmeyen'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum}: ${JSON.stringify(r.onceki)})`).join(', ')}`); return 3 }
  if (!sat.length) { console.log('Yazılacak satır yok (hepsi zaten yeni hâlde).'); return 0 }
  const kuru = await yukle(sat, true)
  console.log(`RPC kuru koşu katalog_model: ${JSON.stringify(kuru.ozet)}`)
  const sorun = rpcDenetle(kuru, sat.length, { izinli: ['teknik'] })
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-${bag.kod}-canli-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ hedef: 'canli', kiraci, manifestSha256: ozet, planSha256: planSha, satirlar: yedekSatir }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  writeFileSync(join(a.cikti, `yazim-${bag.kod}-canli-${damga()}.json`), JSON.stringify(await yukle(sat, false), null, 1))
  const sonra = await modelOku(sat.map((x) => x.sku))
  const yanlis = satirlar.filter((s) => hedefKarari(sonra.get(s.sku)?.teknik?.[s.alan], s).durum !== 'zaten-yeni').map((s) => `${s.sku}.${s.alan}`)
  if (yanlis.length) { console.error(`⛔ YAZILDI ama beklenen hâlde değil: ${yanlis.join(', ')} · geri al: --hedef canli --rollback ${yedek}`); return 1 }
  console.log(`YAZILDI ve doğrulandı.\nGERİ ALMA: node scripts/db/product-data/${bag.betikAd} --hedef canli --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}`)
  return 0
}

/* ───────────────────────── UnoPIM ───────────────────────── */
export async function unopim(a, manifest, bag, env = process.env) {
  yazimOnayi(a, bag, env)
  const kok = env.UNOPIM_KOK || 'http://localhost:8000'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(kok)) throw new Error(`DUR: UNOPIM_KOK yalnız yerel adres olabilir (${kok}).`)
  const require = createRequire(import.meta.url)
  let jeton = null
  const token = async () => {
    if (jeton) return jeton
    const sir = require(env.UNOPIM_SIR || 'C:/tmp/pim-unopim/.sirlar/api-anahtari.json')
    const r = await fetch(`${kok}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ grant_type: 'password', ...sir }) })
    if (!r.ok) throw new Error(`UnoPIM token ${r.status}`)
    jeton = (await r.json()).access_token
    return jeton
  }
  const api = async (method, yol, govde) => {
    for (let d = 0; d < 12; d++) {
      await bekle(Number(env.UNOPIM_BEKLE_MS ?? 400))
      const r = await fetch(`${kok}${yol}`, { method, headers: { authorization: `Bearer ${await token()}`, accept: 'application/json', ...(govde ? { 'content-type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined, signal: AbortSignal.timeout(60000) })
      if (r.status !== 429) return r
      await bekle(5000 * (d + 1))
    }
    throw new Error('UnoPIM 429 aşılamadı')
  }
  const getir = async (sku) => {
    const r = await api('GET', `/api/v1/rest/products/${encodeURIComponent(sku)}`)
    if (r.status === 404) return null
    if (!r.ok) throw new Error(`UnoPIM GET ${sku}: HTTP ${r.status}`)
    return r.json()
  }
  const koy = (urun, common) => api('PUT', `/api/v1/rest/products/${encodeURIComponent(urun.sku)}`, { sku: urun.sku, parent: urun.parent ?? null, family: urun.family, additional: urun.additional ?? null, status: urun.status, values: { ...(urun.values ?? {}), common } })
  const hedefDisi = (urun, alanlar) => {
    const k = JSON.parse(JSON.stringify(urun))
    delete k.updated_at
    for (const f of alanlar) delete k.values?.common?.[f]
    return JSON.stringify(k)
  }
  const ozet = manifestOzeti(bag.manifestYolu)
  const secili = manifest.satirlar.filter((s) => s.hedef === 'unopim' && (!a.sadece || s.sku === a.sadece))
  mkdirSync(a.cikti, { recursive: true })

  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.hedef !== 'unopim' || !y.urunler) throw new Error('yedek dosyası bu iş için değil')
    let geri = 0
    const atlanan = []
    for (const [sku, u] of Object.entries(y.urunler)) {
      const simdi = await getir(sku)
      if (!simdi) { atlanan.push({ sku, neden: 'UnoPIM\'de yok' }); continue }
      const common = { ...(simdi.values?.common ?? {}) }
      let degisti = false
      for (const alan of Object.keys(u.yazilan)) {
        const s = secili.find((q) => q.sku === sku && q.alan === alan) ?? manifest.satirlar.find((q) => q.hedef === 'unopim' && q.sku === sku && q.alan === alan)
        const k = s ? geriAlKarari(common[alan], s) : { eylem: 'atla', neden: 'manifestte yok' }
        if (k.eylem === 'atla') { atlanan.push({ sku, alan, neden: k.neden }); continue }
        common[alan] = u.onceki[alan]
        degisti = true
      }
      if (!degisti) continue
      const p = await koy(simdi, common)
      if (!p.ok) throw new Error(`GERİ ALMA PUT ${sku}: HTTP ${p.status}`)
      geri += 1
    }
    writeFileSync(join(a.cikti, `geri-alma-${bag.kod}-unopim-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM (UnoPIM): ${geri} ürün · atlanan ${JSON.stringify(atlanan)}`)
    return 0
  }

  const donor = {}
  for (const alan of new Set(secili.filter((s) => s.yeni !== null).map((s) => s.alan))) donor[alan] = (await getir(bag.donor?.[alan] ?? secili.find((s) => s.alan === alan).sku))?.values?.common?.[alan] ?? null
  const rapor = []
  const isler = []
  for (const [sku, satirlar] of grupla(secili)) {
    const urun = await getir(sku)
    if (!urun) { for (const s of satirlar) rapor.push({ sku, alan: s.alan, durum: 'unopimde-yok' }); continue }
    let common = urun.values?.common ?? {}
    const yazilan = {}
    const onceki = {}
    for (const s of satirlar) {
      const k = hedefKarari(common[s.alan], s)
      rapor.push({ sku, alan: s.alan, durum: k.durum, onceki: k.onceki ?? null })
      if (k.durum === 'yazilacak') { common = unopimUygula(common, s, donor[s.alan]); yazilan[s.alan] = s.yeni; onceki[s.alan] = k.onceki }
    }
    if (Object.keys(yazilan).length) isler.push({ urun, common, yazilan, onceki })
  }
  const planSha = sha(rapor)
  writeFileSync(join(a.cikti, `plan-${bag.kod}-unopim.json`), JSON.stringify({ uretim: new Date().toISOString(), manifestSha256: ozet, planSha256: planSha, satirlar: rapor }, null, 1))
  console.log(`HEDEF UnoPIM values.common · ${secili.length} satır · ${isler.length} ürün yazılacak\nSAYIM ${JSON.stringify(sayimla(rapor))}\nPARMAK İZİ manifest ${ozet} · plan ${planSha}`)
  const durdur = rapor.filter((r) => ['unopimde-yok', 'beklenmeyen'].includes(r.durum))
  if (durdur.length) { console.error(`⛔ ÖN KOŞUL İHLALİ (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((r) => `${r.sku}.${r.alan}(${r.durum})`).join(', ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU: UnoPIM yalnız okundu, hiçbir şey yazılmadı.'); return 0 }
  if (!isler.length) { console.log('Yazılacak satır yok.'); return 0 }

  const yedek = join(a.cikti, `yedek-${bag.kod}-unopim-${damga()}.json`)
  const govde = { hedef: 'unopim', manifestSha256: ozet, planSha256: planSha, urunler: {}, tamUrunler: {} }
  for (const is of isler) { govde.urunler[is.urun.sku] = { yazilan: is.yazilan, onceki: is.onceki }; govde.tamUrunler[is.urun.sku] = is.urun }
  writeFileSync(yedek, JSON.stringify(govde))
  console.log(`Yedek (yazımdan önce, tam ürünler): ${yedek}`)
  let ok = 0
  for (const is of isler) {
    const p = await koy(is.urun, is.common)
    if (!p.ok) { console.error(`⛔ ${is.urun.sku} PUT HTTP ${p.status} — DUR (yazılan ${ok}/${isler.length}) · geri al: --hedef unopim --rollback ${yedek}`); return 1 }
    const sonra = await getir(is.urun.sku)
    const alanlar = Object.keys(is.yazilan)
    const satirlar = secili.filter((s) => s.sku === is.urun.sku)
    const tamam = satirlar.every((s) => hedefKarari(sonra?.values?.common?.[s.alan], s).durum === 'zaten-yeni')
    const temiz = hedefDisi(is.urun, alanlar) === hedefDisi(sonra, alanlar)
    if (!tamam || !temiz) { console.error(`⛔ ${is.urun.sku} doğrulama başarısız (geri okuma ${tamam}, hedef dışı değişmedi ${temiz}) — DUR · geri al: --hedef unopim --rollback ${yedek}`); return 1 }
    ok += 1
  }
  console.log(`YAZILDI ve doğrulandı: ${ok}/${isler.length} ürün\nGERİ ALMA: node scripts/db/product-data/${bag.betikAd} --hedef unopim --cikti ${a.cikti} --rollback ${yedek} --beklenen-ozet ${ozet}`)
  return 0
}

/** Ortak giriş: argümanları okur, manifesti doğrular, hedefe yönlendirir. */
export async function main(argv, bag) {
  const a = argumanlar(argv)
  if (!['canli', 'unopim'].includes(a.hedef) || !a.cikti) throw Object.assign(new Error(`Kullanım: ${bag.betikAd} --hedef canli|unopim --cikti <dizin> [--apply | --rollback <yedek.json>] [--beklenen-ozet <sha256>] [--sadece <sku>]`), { kod: 2 })
  const manifest = JSON.parse(readFileSync(bag.manifestYolu, 'utf8'))
  const ihlal = manifestIhlalleri(manifest, bag.kural)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  console.log(`MANIFEST ${bag.manifestYolu} · temiz`)
  return a.hedef === 'canli' ? canli(a, manifest, bag) : unopim(a, manifest, bag)
}
