#!/usr/bin/env node
/**
 * OPS-ONAY-NO: 805
 * OPS-ONAY-MANIFEST-SHA256: 7c1d32cb863f9fa28299afa9833a419266ec479d8858da612896a3c1bf754b08
 * DEĞER DÜZELTME (19 satır; OPS hükmü 22 Aralık, KTL-192 madde 2, KTL-195, KTL-200; yalnız hazırla, kuru koş, YAZMA): DOLU alanı DEĞİŞTİREN paket; iki hedef
 * (UnoPIM, canlı katalog_model.teknik). AVE-248636106 max_delivery_m3h 14280→14820; VRT-11177, VRT-11903 max_pressure_pa 76→86,3;
 * VRT-16257 max_pressure_pa 225→922. duzeltme4-yaz.mjs'in kopyasıdır (o dosya boş alana yazar, bu dolu alanı değiştirir). Kaynak: `duzeltme4-manifest.json`.
 * Kurallar (saf, testli): `duzeltme4-kurallar.mjs`. ESKİ DEĞER KİLİTLİDİR: hedefteki değer manifestteki `beklenen`e eşit değilse (boş dahil)
 * paket DURUR (çıkış 3, hiçbir şey yazılmaz); değer zaten yeniyse satır değişmez.
 *
 * VARSAYILAN = KURU KOŞU (hiçbir şey yazmaz; canlıda RPC `p_kuru_kosu: true`). Yazım yalnız onay bayrağı + OPS onay anahtarı
 * (`_ops-onay.mjs`) ve Recep'in "yaz" sözü sonrası OPS tarafından koşulur. Katalog penceresi koşmaz.
 *
 * Kullanım (iki hedef ayrı koşulur; ikisinde de `--cikti` plan, yedek ve rapor dosyalarının yeridir):
 *   canlı  : node --env-file=<.env> scripts/db/product-data/duzeltme4-yaz.mjs --hedef canli  --cikti <dizin> [--apply | --rollback <yedek.json>]
 *            ortam: SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY
 *   UnoPIM : node scripts/db/product-data/duzeltme4-yaz.mjs --hedef unopim --cikti <dizin> [--apply | --rollback <yedek.json>]
 *            ortam: UNOPIM_KOK (varsayılan http://localhost:8000, yalnız yerel), UNOPIM_SIR (anahtar dosyası, varsayılan C:/tmp/pim-unopim/.sirlar/api-anahtari.json)
 *   --sadece <sku> bir ürünle sınırlar. Çıkış: 0 temiz · 1 yazım/doğrulama hatası · 2 girdi · 3 ön koşul ihlali.
 * Geri alma yalnız bu paketin yazdığı alanı geri çevirir; değer sonradan değişmişse dokunmaz ve raporlar.
 */
import { betikIsNo, onayDurumu } from './_ops-onay.mjs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { METIN_ALANLARI, beklenenDurumda, canliHedef, degerEsit, geriAlKarari, manifestIhlalleri, metinHedef, metinMi, rpcDenetle, unopimHedef } from './duzeltme4-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** UnoPIM ölçü nesnesinin şekli bu ürünlerden OKUNUP kopyalanır (sembol ve taban birim UnoPIM'in kendi yazımı). */
const DONOR = { max_delivery_m3h: 'VRT-17160', max_pressure_pa: 'VRT-17160', diameter_mm: 'VRT-17162', rated_power_w: 'AVE-NS4012100', absorbed_current_a: 'AVE-NS4012100' }

const sha = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const damga = () => new Date().toISOString().replace(/[:.]/g, '-')
const grupla = (satirlar) => {
  const m = new Map()
  for (const s of satirlar) m.set(s.sku, [...(m.get(s.sku) ?? []), s])
  return m
}
/** values içinde bir alanın değeri: metin alanlarında tanımlı yol, ölçü alanlarında values.common[alan]. */
export const alanDegeri = (values, alan) => (metinMi(alan) ? METIN_ALANLARI[alan].unopim.reduce((o, k) => o?.[k], values) : values?.common?.[alan])
/** values'un kopyası, alan yazılmış (deger === undefined: alan silinir). Başka hiçbir yola dokunmaz. */
export function alanYaz(values, alan, deger) {
  const k = JSON.parse(JSON.stringify(values ?? {}))
  if (metinMi(alan)) {
    const yol = METIN_ALANLARI[alan].unopim
    let o = k
    for (const a of yol.slice(0, -1)) { if (!o[a] || typeof o[a] !== 'object') o[a] = {}; o = o[a] }
    if (deger === undefined) delete o[yol[yol.length - 1]]; else o[yol[yol.length - 1]] = deger
    return k
  }
  k.common = k.common ?? {}
  if (deger === undefined) delete k.common[alan]; else k.common[alan] = deger
  return k
}
const sayimla = (rapor) => rapor.reduce((a, r) => { a[r.durum] = (a[r.durum] ?? 0) + 1; return a }, {})

/**
 * Yazım onayı YAZIMIN YAPILDIĞI İŞLEVDE aranır (içe aktarılan `_ops-onay.mjs` yalnız komut satırı bayrağına bakar; bu işlevler
 * dışa aktarıldığı için başka bir modül onsuz çağırabilirdi). `--apply` ya da `--rollback` varsa anahtar dosyası + ortam değişkeni
 * birlikte gerekir; yoksa hiçbir şey okunmadan ya da yazılmadan atılır. Kuru koşu onay istemez.
 * @param {{ apply?: boolean, rollback?: string, manifest?: string, kiraci?: string, 'beklenen-ozet'?: string }} a
 * @param {{ satirlar: Array<{ sku: string, alan: string, deger: number }> }} manifest
 * @param {{ manifest: string }} planSha
 */
function yazimOnayi(a, manifest, planSha) {
  if (!a.apply && !a.rollback) return
  // OPS-805: koşan, onaylanan manifest özetini verir; diskteki manifest o özetle uyuşmuyorsa HİÇBİR ŞEY yazılmaz (onay özet değişince geçersizdir)
  // ZORUNLU (OPS kararı 22 Aralık): özet verilmeden --apply/--rollback koşmaz; kuru koşu özet istemez
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan manifest özetini verir)')
  if (a['beklenen-ozet'] !== planSha.manifest) throw new Error(`YAZIM ONAYI YOK (verilen --beklenen-ozet ${a['beklenen-ozet'].slice(0, 12)}… diskteki manifestle (${planSha.manifest.slice(0, 12)}…) uyuşmuyor: onay geçersiz, yeniden sorulur)`)
  const d = onayDurumu([a.rollback ? '--rollback' : '--apply'], process.env, undefined, { isNo: betikIsNo(fileURLToPath(import.meta.url)) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return // anahtar yolu eskisi gibi; YAPILANDIRILMIŞ alan (sebep metnine bağlı değil): 'anahtar' dışındaki her şey yazılı onay sayılır ve pakete bağlanır
  // OPS-804: yazılı onay "<iş no> evet" sözüdür, içerik taşımaz; bu yüzden ONAYLI PAKETE bağlanır (güvenlik denetimi, PR 3281).
  if (a.manifest || a.kiraci) throw new Error('YAZIM ONAYI YOK (yazılı onay yolunda --manifest/--kiraci ile paket değiştirilemez)')
  // özet ÇAĞIRANIN verdiği değerden değil, diskteki SABİT manifest dosyasından hesaplanır; yazılacak içerik de bu dosyayla birebir aynı olmalı
  const ham = readFileSync(join(BURASI, 'duzeltme4-manifest.json'), 'utf8')
  const diskManifest = JSON.parse(ham)
  const beklenen = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(readFileSync(fileURLToPath(import.meta.url), 'utf8'))?.[1]
  if (!beklenen || beklenen !== sha(ham.replace(/\r\n/g, '\n')) || JSON.stringify(manifest) !== JSON.stringify(diskManifest) || planSha.manifest !== beklenen) {
    throw new Error('YAZIM ONAYI YOK (manifest onaylı pakette değil: diskteki duzeltme4-manifest.json özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile ya da yazılacak içerikle eşleşmiyor; yeni içerik yeni onay ister)')
  }
  const ihlal = manifestIhlalleri(diskManifest)
  if (ihlal.length) throw new Error(`YAZIM ONAYI YOK (manifest ihlali: ${ihlal.join('; ')})`)
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.manifestSha256 !== beklenen) throw new Error('YAZIM ONAYI YOK (yedek bu manifestin yazımından değil)')
    const dizi = Array.isArray(y.urunler)
    const girdi = dizi ? y.urunler.map((u) => [u.sku, u]) : Object.entries(y.urunler ?? {})
    for (const [sku, u] of girdi) {
      for (const [alan, yazilan] of Object.entries(u.yazilan ?? {})) {
        const satir = diskManifest.satirlar.find((r) => r.sku === sku && r.alan === alan)
        if (!satir) throw new Error(`YAZIM ONAYI YOK (yedekteki ${sku}/${alan} manifestte yok)`)
        // paket dolu alanı DEĞİŞTİRİR: yedekteki önceki değer manifestteki `beklenen` olmalı; canlı yedekte yazılan değer manifestteki değerdir (UnoPIM yedeğinde ölçü nesnesi, yalnız üyelik denetlenir)
        if (!beklenenDurumda(u.onceki?.[alan], satir.beklenen)) throw new Error(`YAZIM ONAYI YOK (yedekteki ${sku}/${alan} önceki değeri manifestteki beklenen eski değer değil: bu paket yalnız kilitli eski değeri değiştirir)`)
        if (!degerEsit(yazilan, satir.deger)) throw new Error(`YAZIM ONAYI YOK (yedekteki ${sku}/${alan} değeri manifestteki değerle eşleşmiyor)`)
      }
    }
  }
}

export function argumanlar(argv) {
  const a = { apply: false }
  const degerli = ['hedef', 'cikti', 'rollback', 'manifest', 'kiraci', 'sadece', 'beklenen-ozet']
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

/* ───────────────────────── canlı katalog_model.teknik ───────────────────────── */
/**
 * @param {{ cikti: string, apply?: boolean, rollback?: string, sadece?: string, kiraci?: string, 'beklenen-ozet'?: string }} a
 * @param {{ satirlar: Array<{ sku: string, alan: string, deger: number }> }} manifest
 * @param {{ manifest: string }} planSha
 */
export async function canli(a, manifest, planSha) {
  yazimOnayi(a, manifest, planSha)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = a.kiraci ?? KIRACI
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(20000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: 'katalog_model', p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const oku = async (skular) => {
    const out = new Map()
    for (let i = 0; i < skular.length; i += 40) {
      const dilim = skular.slice(i, i + 40)
      const s = await istek(`katalog_model?select=sku,durum,teknik,ad_tr,ad_en&tenant_id=eq.${encodeURIComponent(kiraci)}&sku=in.(${dilim.join(',')})`)
      for (const m of s) out.set(m.sku, m)
    }
    return out
  }
  mkdirSync(a.cikti, { recursive: true })

  /* GERİ ALMA: yedeğin yazdığı alanları, değer yerindeyse eski hâline çevirir. */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.hedef !== 'canli' || y.kiraci !== kiraci || !Array.isArray(y.urunler)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    const simdi = await oku(y.urunler.map((u) => u.sku))
    const satirlar = []
    const atlanan = []
    for (const u of y.urunler) {
      const m = simdi.get(u.sku)
      if (!m) { atlanan.push({ sku: u.sku, neden: 'canlıda yok' }); continue }
      const t = { ...(m.teknik ?? {}) }
      const kolon = {}
      let degisti = false
      for (const [alan, yazilan] of Object.entries(u.yazilan)) {
        if (metinMi(alan)) {
          const kol = METIN_ALANLARI[alan].canli
          if (!kol) continue
          const kt = geriAlKarari(m[kol], yazilan, u.onceki[alan])
          if (kt.eylem === 'atla') { atlanan.push({ sku: u.sku, alan, neden: kt.neden }); continue }
          if (kt.eylem === 'eski') { kolon[kol] = kt.deger; degisti = true }
          continue
        }
        const k = geriAlKarari(t[alan], yazilan, u.onceki[alan])
        if (k.eylem === 'atla') { atlanan.push({ sku: u.sku, alan, neden: k.neden }); continue }
        if (k.eylem === 'sil') delete t[alan]; else t[alan] = k.deger
        degisti = true
      }
      if (degisti) satirlar.push({ sku: u.sku, teknik: t, ...kolon })
    }
    console.log(`GERİ ALMA (canlı): ${satirlar.length} ürün geri çevrilecek · atlanan ${atlanan.length}`)
    if (satirlar.length) {
      const sorun = rpcDenetle(await yukle(satirlar, true), satirlar.length)
      if (sorun.length) throw new Error(`GERİ ALMA KURU KOŞUSU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
      await yukle(satirlar, false)
      const sonra = await oku(satirlar.map((s) => s.sku))
      const yanlis = satirlar.filter((s) => !jsonbEsit(sonra.get(s.sku)?.teknik, s.teknik) || Object.entries(s).some(([k, v]) => k !== 'sku' && k !== 'teknik' && sonra.get(s.sku)?.[k] !== v))
      if (yanlis.length) throw new Error(`GERİ ALINDI ama ${yanlis.length} ürün beklenen hâlde değil: ${yanlis.map((s) => s.sku).join(', ')}`)
    }
    writeFileSync(join(a.cikti, `geri-alma-canli-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM: ${satirlar.length} ürün eski hâline döndü · atlanan ${JSON.stringify(atlanan)}`)
    return 0
  }

  const secili = manifest.satirlar.filter((s) => !a.sadece || s.sku === a.sadece)
  const grup = grupla(secili)
  const mevcut = await oku([...grup.keys()])
  const rapor = []
  const yazilacak = []
  for (const [sku, satirlar] of grup) {
    const m = mevcut.get(sku)
    if (!m) { for (const s of satirlar) rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: 'canlida-yok' }); continue }
    let t = m.teknik ?? {}
    const yazilan = {}
    const onceki = {}
    const kolon = {}
    for (const s of satirlar) {
      if (metinMi(s.alan)) {
        const kol = METIN_ALANLARI[s.alan].canli
        if (!kol) { rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: 'canli-disi' }); continue }
        const h = metinHedef(m[kol], s)
        rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: h.durum, onceki: h.onceki })
        if (h.durum === 'degisecek') { kolon[kol] = h.yeni; yazilan[s.alan] = h.yeni; onceki[s.alan] = h.onceki }
        continue
      }
      const h = canliHedef(t, s)
      rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: h.durum, onceki: h.onceki })
      if (h.durum === 'degisecek') { t = h.yeniTeknik; yazilan[s.alan] = s.deger; onceki[s.alan] = h.onceki }
    }
    if (Object.keys(yazilan).length) yazilacak.push({ sku, durum: m.durum, onceTeknik: m.teknik ?? {}, yeniTeknik: t, yazilan, onceki, kolon })
  }
  const plan = { hedef: 'canli', uretim: new Date().toISOString(), manifestSha256: planSha.manifest, satirlar: rapor }
  plan.planSha256 = sha(rapor)
  writeFileSync(join(a.cikti, 'plan-canli.json'), JSON.stringify(plan, null, 1))
  console.log(`HEDEF canlı katalog_model.teknik · ${secili.length} satır · ${yazilacak.length} ürün değişecek`)
  console.log(`SAYIM ${JSON.stringify(sayimla(rapor))}`)
  console.log(`PARMAK İZİ manifest ${planSha.manifest} · plan ${plan.planSha256}`)
  for (const r of rapor.filter((x) => x.durum !== 'degisecek')) console.log(`  DEĞİŞMEZ ${r.durum.padEnd(14)} ${r.sku} ${r.alan}: canlı ${JSON.stringify(r.onceki ?? null)} · beklenen ${r.beklenen} · yeni ${r.deger}`)
  const durdur = rapor.filter((x) => x.durum === 'beklenen-degil' || x.durum === 'canlida-yok')
  if (durdur.length) { console.error(`⛔ BEKLENEN DEĞİL (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((x) => `${x.sku}/${x.alan}`).join(', ')}`); return 3 }
  if (!yazilacak.length) { console.log('Değişecek satır yok.'); return 0 }

  const satirlar = yazilacak.map((u) => ({ sku: u.sku, teknik: u.yeniTeknik, ...u.kolon }))
  const kuru = await yukle(satirlar, true)
  const sorun = rpcDenetle(kuru, satirlar.length)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  if (sorun.length) { console.error(`⛔ KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.'); return 0 }

  const yedek = join(a.cikti, `yedek-canli-${damga()}.json`)
  writeFileSync(yedek, JSON.stringify({ hedef: 'canli', kiraci, manifestSha256: planSha.manifest, planSha256: plan.planSha256, urunler: yazilacak.map((u) => ({ sku: u.sku, yazilan: u.yazilan, onceki: u.onceki, onceTeknik: u.onceTeknik })) }, null, 1))
  console.log(`Yedek (yazımdan önce): ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(a.cikti, `yazim-canli-${damga()}.json`), JSON.stringify(r, null, 1))
  const sonra = await oku(satirlar.map((s) => s.sku))
  const yanlis = yazilacak.filter((u) => !jsonbEsit(sonra.get(u.sku)?.teknik, u.yeniTeknik) || Object.entries(u.kolon).some(([k, v]) => sonra.get(u.sku)?.[k] !== v))
  if (yanlis.length) {
    console.error(`⛔ YAZILDI ama ${yanlis.length} ürün beklenen hâlde değil: ${yanlis.map((u) => u.sku).join(', ')} · geri al: --rollback ${yedek}`)
    return 1
  }
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}\nGERİ ALMA: node scripts/db/product-data/duzeltme4-yaz.mjs --hedef canli --cikti ${a.cikti} --rollback ${yedek}`)
  return 0
}

/* ───────────────────────── UnoPIM (values.common) ───────────────────────── */
/**
 * @param {{ cikti: string, apply?: boolean, rollback?: string, sadece?: string, 'beklenen-ozet'?: string }} a
 * @param {{ satirlar: Array<{ sku: string, alan: string, deger: number }> }} manifest
 * @param {{ manifest: string }} planSha
 */
export async function unopim(a, manifest, planSha) {
  yazimOnayi(a, manifest, planSha)
  const kok = process.env.UNOPIM_KOK || 'http://localhost:8000'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(kok)) throw new Error(`DUR: UNOPIM_KOK yalnız yerel adres olabilir (${kok}).`)
  const require = createRequire(import.meta.url)
  let jeton = null
  const token = async () => {
    if (jeton) return jeton
    const sir = require(process.env.UNOPIM_SIR || 'C:/tmp/pim-unopim/.sirlar/api-anahtari.json')
    const r = await fetch(`${kok}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ grant_type: 'password', ...sir }) })
    if (!r.ok) throw new Error(`UnoPIM token ${r.status}`)
    jeton = (await r.json()).access_token
    return jeton
  }
  const api = async (method, yol, govde) => {
    for (let d = 0; d < 12; d++) {
      await bekle(Number(process.env.UNOPIM_BEKLE_MS ?? 400))
      const r = await fetch(`${kok}${yol}`, { method, headers: { authorization: `Bearer ${await token()}`, accept: 'application/json', ...(govde ? { 'content-type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined })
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
  const koy = (urun, values) => api('PUT', `/api/v1/rest/products/${encodeURIComponent(urun.sku)}`, { sku: urun.sku, parent: urun.parent ?? null, family: urun.family, additional: urun.additional ?? null, status: urun.status, values })
  /** Hedef alanlar + updated_at dışındaki her şey yazımdan sonra BİREBİR aynı kalmalı. */
  const hedefDisi = (urun, alanlar) => {
    const k = JSON.parse(JSON.stringify(urun))
    delete k.updated_at
    for (const f of alanlar) k.values = alanYaz(k.values, f, undefined)
    return JSON.stringify(k)
  }
  mkdirSync(a.cikti, { recursive: true })

  /* GERİ ALMA */
  if (a.rollback) {
    const y = JSON.parse(readFileSync(a.rollback, 'utf8'))
    if (y.hedef !== 'unopim' || !y.urunler) throw new Error('yedek dosyası bu iş için değil')
    let geri = 0
    const atlanan = []
    for (const [sku, u] of Object.entries(y.urunler)) {
      const simdi = await getir(sku)
      if (!simdi) { atlanan.push({ sku, neden: 'UnoPIM\'de yok' }); continue }
      let values = simdi.values ?? {}
      let degisti = false
      for (const [alan, yazilan] of Object.entries(u.yazilan)) {
        const k = geriAlKarari(alanDegeri(values, alan), yazilan, u.onceki[alan])
        if (k.eylem === 'atla') { atlanan.push({ sku, alan, neden: k.neden }); continue }
        values = alanYaz(values, alan, k.eylem === 'sil' ? undefined : k.deger)
        degisti = true
      }
      if (!degisti) continue
      const p = await koy(simdi, values)
      if (!p.ok) throw new Error(`GERİ ALMA PUT ${sku}: HTTP ${p.status}`)
      geri += 1
    }
    writeFileSync(join(a.cikti, `geri-alma-unopim-${damga()}.json`), JSON.stringify({ atlanan }, null, 1))
    console.log(`GERİ ALMA TAMAM (UnoPIM): ${geri} ürün · atlanan ${JSON.stringify(atlanan)}`)
    return 0
  }

  const secili = manifest.satirlar.filter((s) => !a.sadece || s.sku === a.sadece)
  const donor = {}
  for (const alan of new Set(secili.map((s) => s.alan))) if (!metinMi(alan)) donor[alan] = (await getir(DONOR[alan]))?.values?.common?.[alan] ?? null
  console.log(`DONOR şekli: ${JSON.stringify(Object.fromEntries(Object.entries(donor).map(([k, v]) => [k, v ? `${v.unit}/${v.family}/${v.base_unit}` : 'yok (sabit şekil)'])))}`)
  const rapor = []
  const isler = []
  for (const [sku, satirlar] of grupla(secili)) {
    const urun = await getir(sku)
    if (!urun) { for (const s of satirlar) rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: 'unopimde-yok' }); continue }
    let values = urun.values ?? {}
    const yazilan = {}
    const onceki = {}
    for (const s of satirlar) {
      const h = metinMi(s.alan) ? metinHedef(alanDegeri(values, s.alan), s) : unopimHedef(values.common ?? {}, s, donor[s.alan])
      rapor.push({ sku, alan: s.alan, deger: s.deger, beklenen: s.beklenen, durum: h.durum, onceki: h.onceki })
      if (h.durum === 'degisecek') { values = alanYaz(values, s.alan, h.yeni); yazilan[s.alan] = h.yeni; onceki[s.alan] = h.onceki }
    }
    if (Object.keys(yazilan).length) isler.push({ urun, values, yazilan, onceki })
  }
  const plan = { hedef: 'unopim', uretim: new Date().toISOString(), manifestSha256: planSha.manifest, satirlar: rapor }
  plan.planSha256 = sha(rapor)
  writeFileSync(join(a.cikti, 'plan-unopim.json'), JSON.stringify(plan, null, 1))
  console.log(`HEDEF UnoPIM values.common · ${secili.length} satır · ${isler.length} ürün değişecek`)
  console.log(`SAYIM ${JSON.stringify(sayimla(rapor))}`)
  console.log(`PARMAK İZİ manifest ${planSha.manifest} · plan ${plan.planSha256}`)
  for (const r of rapor.filter((x) => x.durum !== 'degisecek')) console.log(`  DEĞİŞMEZ ${r.durum.padEnd(14)} ${r.sku} ${r.alan}: UnoPIM ${JSON.stringify(r.onceki ?? null)} · beklenen ${r.beklenen} · yeni ${r.deger}`)
  const durdur = rapor.filter((x) => x.durum === 'beklenen-degil' || x.durum === 'unopimde-yok')
  if (durdur.length) { console.error(`⛔ BEKLENEN DEĞİL (${durdur.length}) — HİÇ YAZILMADI: ${durdur.map((x) => `${x.sku}/${x.alan}`).join(', ')}`); return 3 }
  if (!a.apply) { console.log('KURU KOŞU: UnoPIM yalnız okundu, hiçbir şey yazılmadı.'); return 0 }
  if (!isler.length) { console.log('Değişecek satır yok.'); return 0 }

  const yedek = join(a.cikti, `yedek-unopim-${damga()}.json`)
  const yedekGovde = { hedef: 'unopim', manifestSha256: planSha.manifest, planSha256: plan.planSha256, urunler: {}, tamUrunler: {} }
  for (const is of isler) { yedekGovde.urunler[is.urun.sku] = { yazilan: { ...is.yazilan }, onceki: is.onceki }; yedekGovde.tamUrunler[is.urun.sku] = is.urun }
  writeFileSync(yedek, JSON.stringify(yedekGovde))
  console.log(`Yedek (yazımdan önce, tam ürünler): ${yedek}`)
  let ok = 0
  for (const is of isler) {
    const p = await koy(is.urun, is.values)
    if (!p.ok) { console.error(`⛔ ${is.urun.sku} PUT HTTP ${p.status} — DUR (yazılan ${ok}/${isler.length}) · geri al: --rollback ${yedek}`); return 1 }
    const sonra = await getir(is.urun.sku)
    const alanlar = Object.keys(is.yazilan)
    const tamam = alanlar.every((f) => degerEsit(alanDegeri(sonra?.values, f), is.yazilan[f]))
    const temiz = hedefDisi(is.urun, alanlar) === hedefDisi(sonra, alanlar)
    if (!tamam || !temiz) { console.error(`⛔ ${is.urun.sku} doğrulama başarısız (geri okuma ${tamam}, hedef dışı değişmedi ${temiz}) — DUR · geri al: --rollback ${yedek}`); return 1 }
    ok += 1
  }
  console.log(`YAZILDI ve doğrulandı: ${ok}/${isler.length} ürün\nGERİ ALMA: node scripts/db/product-data/duzeltme4-yaz.mjs --hedef unopim --cikti ${a.cikti} --rollback ${yedek}`)
  return 0
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  if (!['canli', 'unopim'].includes(a.hedef) || !a.cikti) throw Object.assign(new Error('Kullanım: --hedef canli|unopim --cikti <dizin> [--apply | --rollback <yedek.json>] [--sadece <sku>] [--beklenen-ozet <sha256>]'), { kod: 2 })
  const yol = resolve(a.manifest ?? join(BURASI, 'duzeltme4-manifest.json'))
  const ham = readFileSync(yol, 'utf8')
  const manifest = JSON.parse(ham)
  const ihlal = manifestIhlalleri(manifest)
  if (ihlal.length) { console.error(`⛔ MANIFEST İHLALİ (${ihlal.length}) — HİÇ YAZILMADI:\n  ${ihlal.join('\n  ')}`); return 3 }
  // Parmak izi satır sonundan bağımsız (git CRLF/LF çevirisi izi değiştirmesin): CRLF → LF sonra özet.
  const planSha = { manifest: sha(ham.replace(/\r\n/g, '\n')) }
  console.log(`MANIFEST ${yol} · ${manifest.satirlar.length} satır · temiz`)
  return a.hedef === 'canli' ? canli(a, manifest, planSha) : unopim(a, manifest, planSha)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
