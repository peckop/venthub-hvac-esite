#!/usr/bin/env node
/**
 * KTL-222 (OPS emri 23 Aralık; Ürün GR-41: "Ofis ve mağaza" 164 ↔ prototip 170): vortice-ca-we-d serisinin Ofis bağı canlıda VAR ama `taslak`.
 * İki mevcut satırın `durum`u taslaktan yayına alınır; YENİ SATIR YOK, SİLME YOK, başka kolon ve başka satır değişmez:
 *   - katalog_aile_uygulama  (vortice-ca-we-d → ticari-alan-ofis)
 *   - uygulama_bolum_kalemi  (ticari-alan-ofis/kanal → vortice-ca-we-d, hariç değil)
 * Site yalnız `durum = 'yayinda'` bağı ve kalemi okur; serinin 6 modeli (VRT-16087, 16088, 16089, 16091, 16092, 16093) bu yüzden Ofis kartında yok.
 * Neden yalnız bu iki satır: prototip kuralından türeyen 140 bağ ve 56 bölüm kaleminin geri kalanı canlıda yayında (ölçüm 23 Aralık, durum dahil).
 *
 * OPS-ONAY-NO: 822
 * OPS-ONAY-MANIFEST-SHA256: 4f3f417aa0c87c9dcff74be25a9c85f39c9aed574937b6c42d3e20f875cc37a9
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413; `durum` bu iki tabloda paket kaynağına açıktır, migration 20261215120000). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256> --kaynak-dizin <prototip veri dizini>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra).
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>` (yedek yalnız bu iki satırı taşıyabilir). Önceki değer kilidi: canlıda iki satırın
 * `durum`u taslak (önceki hâl) ya da yayinda (hedef) değilse, seri/alan/bölüm yayında değilse ya da prototip kuralı bağı üretmiyorsa HİÇBİRİ yazılmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-baglanti-yayin.mjs --kiraci <uuid> --cikti <dizin> [--kaynak-dizin <dizin>] [--yaz --beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { aileSatirlari, kategoriSatirlari, uygulamaSatirlari } from './katalog-m2-paket-kurallar.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const AILE = 'vortice-ca-we-d'
export const ALAN = 'ticari-alan-ofis'
export const BOLUM = 'kanal'
export const ONCEKI = 'taslak'
export const HEDEF = 'yayinda'
/** Onaylanan paket: (tablo, aile, alan ya da alan/bölüm, önceki, hedef). Başlıktaki OPS-ONAY-MANIFEST-SHA256 bunun özetidir. */
export const PAKET = [
  ['katalog_aile_uygulama', AILE, ALAN, ONCEKI, HEDEF],
  ['uygulama_bolum_kalemi', AILE, `${ALAN}/${BOLUM}`, ONCEKI, HEDEF],
]
export const ozet = () => createHash('sha256').update(JSON.stringify(PAKET)).digest('hex')

/** Prototip dosyaları (23 Aralık kopyası) özetle sabittir; paket başka bir sürümden kurulmaz. */
export const KAYNAKLAR = {
  'katalog-2026-10-04.json': '9a3b3624901dfd5175be25254ca58e87f6a988203678c2ed639b88f4c76c3fbc',
  'adres.json': '5f63759a178bea805a3831393074d8f57bee8484356eb44274385453c0aadb7f',
  'katalog-grup-2026-11-24b.json': '012c0414c5983be6b916d7c560a2ce7c09bb8212ccf9c793b7cf6e103bba17c4',
  'kart-dili-veri-2026-10-23.json': '4cecc4fff4dea0933506d0cbd0f52f9d5020a30adec03134632222234d08b64c',
  'uygulama-alani.json': 'f49a4c08a8f91cc923ce1bc39d1f4d9301f7b8c0c8b37664f34fcd480dc2604a',
  'seri-uygulama-etiket.json': 'eecf6be85bb95d5347ee102f9bdab7fa6bf6b9d3024c73f9d00f7ed2bbb72ce9',
}

/**
 * Prototip kuralından (katalog-m2-paket-kurallar.mjs, KTL-148/162/163) türeyen bağ ve bölüm kalemi paketle aynı olmalı:
 * ca-we-d → ticari-alan-ofis bağı ve ticari-alan-ofis/kanal kalemi (hariç değil) kuralda VAR. Sapma → ihlal listesi.
 */
export function kaynakDenetle(dizin, oku = (yol) => readFileSync(yol)) {
  const veri = {}
  for (const [dosya, beklenen] of Object.entries(KAYNAKLAR)) {
    const icerik = oku(join(dizin, dosya))
    if (createHash('sha256').update(icerik).digest('hex') !== beklenen) throw new Error(`${dosya}: özet uyuşmuyor; prototipin bu paketi kuran dosyası değil`)
    veri[dosya] = JSON.parse(icerik.toString('utf8'))
  }
  const kat = kategoriSatirlari(veri['katalog-grup-2026-11-24b.json'], veri['adres.json'], veri['katalog-2026-10-04.json'])
  const aile = aileSatirlari(veri['katalog-2026-10-04.json'], veri['adres.json'], kat.aileKategori, veri['kart-dili-veri-2026-10-23.json'])
  const aileKodlari = new Set(aile.satirlar.map((a) => a.kod))
  const u = uygulamaSatirlari(veri['uygulama-alani.json'], veri['seri-uygulama-etiket.json'], aileKodlari, {}, kat.aileKategori)
  const h = []
  if (!aileKodlari.has(AILE)) h.push(`${AILE}: prototip paketinde seri yok`)
  if (!u.aileUyg.some((x) => x.aile_id.anahtar[0] === AILE && x.alan_id.anahtar[0] === ALAN)) h.push(`${AILE} → ${ALAN}: prototip kuralı bu bağı üretmiyor`)
  if (!u.kalem.some((x) => x.aile_id.anahtar[0] === AILE && x.bolum_id.anahtar.join('/') === `${ALAN}/${BOLUM}` && !x.haric)) h.push(`${ALAN}/${BOLUM} → ${AILE}: prototip kuralı bu kalemi üretmiyor ya da hariç tutuyor`)
  return h
}

/** Canlı okuma: { aile, alan, bolum, bag, kalem } satır dizileri (REST, `select=*`). */
export function satirlariBul(canli) {
  const aile = canli.aile.find((s) => s.kod === AILE)
  const alan = canli.alan.find((s) => s.kod === ALAN)
  const bolum = alan ? canli.bolum.find((s) => s.alan_id === alan.id && s.kod === BOLUM) : undefined
  const bag = aile && alan ? canli.bag.filter((s) => s.aile_id === aile.id && s.alan_id === alan.id) : []
  const kalem = aile && bolum ? canli.kalem.filter((s) => s.aile_id === aile.id && s.bolum_id === bolum.id) : []
  return { aile, alan, bolum, bag, kalem }
}

/**
 * Önceki değer kilidi (yazımdan ve geri almadan önce). Hiçbiri yazılmaz eğer: seri, alan ya da bölüm yok ya da yayında değil; bağ ya da kalem tam
 * BİR satır değil; `durum` taslak (önceki hâl) ya da yayinda (hedef) dışında. İki satırın durumu birbirinden farklı olabilir (YARIM YAZIM: iki ayrı
 * RPC'nin ilki yazılıp ikincisi düşmüş); bu hâl kabul edilir, ileri koşu eksiği tamamlar ve geri alma kalanı döndürür (bkz. karisikMi, yazilacaklar).
 */
export function kilit(canli) {
  const { aile, alan, bolum, bag, kalem } = satirlariBul(canli)
  const h = []
  if (!aile) h.push(`${AILE}: canlıda yok`)
  else if (aile.durum !== HEDEF) h.push(`${AILE}: seri durumu ${aile.durum}, yayında olmalı`)
  if (!alan) h.push(`${ALAN}: canlıda yok`)
  else if (alan.durum !== HEDEF) h.push(`${ALAN}: alan durumu ${alan.durum}, yayında olmalı`)
  if (alan && !bolum) h.push(`${ALAN}/${BOLUM}: bölüm canlıda yok`)
  else if (bolum && bolum.durum !== HEDEF) h.push(`${ALAN}/${BOLUM}: bölüm durumu ${bolum.durum}, yayında olmalı`)
  if (bag.length !== 1) h.push(`bağ ${AILE} → ${ALAN}: ${bag.length} satır (tam 1 beklenir)`)
  if (kalem.length !== 1) h.push(`kalem ${ALAN}/${BOLUM} → ${AILE}: ${kalem.length} satır (tam 1 beklenir)`)
  for (const [ad, s] of [['bağ', bag[0]], ['kalem', kalem[0]]]) {
    if (!s) continue
    if (s.durum !== ONCEKI && s.durum !== HEDEF) h.push(`${ad}: durum ${s.durum} (önceki hâl ${ONCEKI} ya da hedef ${HEDEF} olmalı; değer değişmiş, yazılmaz)`)
  }
  if (kalem[0]?.haric) h.push('kalem: haric=true (bu paket yalnız dahil edilen kalemi yayına alır)')
  // İki satırın durumu farklı olabilir (taslak/yayinda karışık): iki ayrı RPC'nin ilki yazılıp ikincisi düşerse oluşan YARIM YAZIM hâlidir.
  // Kabul edilir (ileri yazım eksiği tamamlar, geri alma kalanı döndürür); taslak/yayinda dışındaki değer yukarıda reddedilir.
  return h
}

/** Karışık hâl: iki satırın durumu farklı (yarım yazım ya da elle değişiklik; iki değer de taslak/yayinda ise kilit geçer). */
export function karisikMi(canli) {
  const { bag, kalem } = satirlariBul(canli)
  return !!(bag[0] && kalem[0] && bag[0].durum !== kalem[0].durum)
}

/** Yalnız durumu hedeften farklı olan satırlar yazılır (tamamlanan satır yeniden yazılmaz, yedeği ezilmez). */
export function yazilacaklar(hedefler, mevcut) {
  return hedefler.filter((x) => mevcut[x.tablo].durum !== x.satir.durum)
}

/** RPC'ye giden satırlar: yalnız iş anahtarı kimlikleri ve `durum`. `deger` yedekten geri almada önceki değerdir. */
export function hedefSatirlar(canli, deger = HEDEF) {
  const { aile, alan, bolum } = satirlariBul(canli)
  return [
    { tablo: 'katalog_aile_uygulama', satir: { aile_id: aile.id, alan_id: alan.id, durum: deger } },
    { tablo: 'uygulama_bolum_kalemi', satir: { bolum_id: bolum.id, aile_id: aile.id, durum: deger } },
  ]
}

/** Yedek yalnız bu iki satırın önceki durumunu taşır; başka tablo, başka satır ya da başka kolon yedeği reddedilir. */
export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek.is !== 'ktl222' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  const adlar = s.map((x) => x.tablo).sort()
  if (adlar.join() !== 'katalog_aile_uygulama,uygulama_bolum_kalemi') h.push(`yedek tabloları ${adlar.join(', ')}; tam iki satır (katalog_aile_uygulama, uygulama_bolum_kalemi) beklenir`)
  for (const x of s) {
    if (x.durum !== ONCEKI && x.durum !== HEDEF) h.push(`${x.tablo}: yedekteki durum ${x.durum} (${ONCEKI} ya da ${HEDEF} olmalı)`)
    if (!x.id) h.push(`${x.tablo}: yedekte satır kimliği yok`)
  }
  return h
}

const BETIK = fileURLToPath(import.meta.url)

/** Yazım onayı yazımın yapıldığı işlevde aranır; kuru koşu onay istemez. */
export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  if (!a['geri-al'] && !a['kaynak-dizin']) throw new Error('YAZIM ONAYI YOK (yazımda --kaynak-dizin zorunlu: bağ prototip dosyalarıyla yazımdan önce karşılaştırılır)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: paket özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'kaynak-dizin', 'beklenen-ozet']

/** Bilinmeyen ya da değersiz bayrakta durur: yanlış yazılmış `--geri-al` sessizce İLERİ yazıma dönmesin. */
export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]} (bayrak=değer biçimi yok; değer boşlukla yazılır)`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

/** Yazım sonrası: iki hedef satırda yalnız `durum` (ve updated_at) değişti, hedef değerde; başka satır ve tablo satır sayısı aynı. */
export function sonDenetim(once, sonra, hedefId, deger) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.id}: satır yok`); continue }
    for (const k of Object.keys(e)) {
      if (k === 'updated_at' || (k === 'durum' && e.id === hedefId)) continue
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.id}: beklenmeyen değişiklik (${k})`)
    }
    if (e.id === hedefId && y.durum !== deger) h.push(`${e.id}: durum ${y.durum}, beklenen ${deger}`)
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--kaynak-dizin <dizin>] [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]')
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json', Range: '0-9999' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const oku = async () => {
    const k = encodeURIComponent(kiraci)
    const [aile, alan, bolum, bag, kalem] = await Promise.all(
      ['katalog_aile', 'uygulama_alani', 'uygulama_bolumu', 'katalog_aile_uygulama', 'uygulama_bolum_kalemi'].map((t) => istek(`${t}?select=*&tenant_id=eq.${k}`)),
    )
    return { aile, alan, bolum, bag, kalem }
  }
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  if (a['kaynak-dizin']) {
    const sapma = kaynakDenetle(a['kaynak-dizin'])
    if (sapma.length) throw new Error(`PROTOTİP KURALI UYUŞMUYOR (paket kurulmaz, OPS'a yazılır)\n  ${sapma.join('\n  ')}`)
    console.log('Prototip dosyalarının özetleri doğru; kural ca-we-d → ticari-alan-ofis bağını ve ticari-alan-ofis/kanal kalemini üretiyor.')
  }
  const once = await oku()
  const k = kilit(once)
  if (k.length) throw new Error(`ÖNCEKİ DEĞER KİLİDİ (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const { bag, kalem } = satirlariBul(once)
  const mevcut = { katalog_aile_uygulama: bag[0], uygulama_bolum_kalemi: kalem[0] }
  const satirYedek = (t) => ({ tablo: t, id: mevcut[t].id, durum: mevcut[t].durum })
  const hedefler = hedefSatirlar(once, geriAl ? undefined : HEDEF).map((x) => {
    if (!geriAl) return x
    const y = yedekGirdi.satirlar.find((s) => s.tablo === x.tablo)
    return { ...x, satir: { ...x.satir, durum: y.durum } }
  })
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${hedefler.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  for (const x of hedefler) console.log(`  ${x.tablo}.durum: ${JSON.stringify(mevcut[x.tablo].durum)} → ${JSON.stringify(x.satir.durum)}`)

  for (const x of hedefler) {
    const kuru = await yukle(x.tablo, [x.satir], true)
    console.log(`RPC kuru koşu ${x.tablo}: ${JSON.stringify(kuru.ozet)}`)
    const sorun = raporDenetle(kuru, 'durum', 1)
    if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ (${x.tablo})\n  ${sorun.join('\n  ')}`)
  }
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  const yazilacak = yazilacaklar(hedefler, mevcut)
  if (!yazilacak.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (karisikMi(once)) {
    // Yarım yazım (ya da biri elle değişmiş): yeni yedek ALINMAZ; yazılmış satır "önceki hâl" diye kaydedilip ilk yedeğin yerine geçerdi.
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ktl222-.*\.json$/.test(f)).sort()[0]
    yedekDosyasi = ilk ? join(cikti, ilk) : undefined
    console.log(`${geriAl ? 'YARIM GERİ ALMA' : 'YARIM YAZIM'} TAMAMLANIYOR: yazılacak ${yazilacak.map((x) => x.tablo).join(', ')}; öteki satır zaten hedef değerde.`)
    console.log(ilk
      ? `Yeni yedek alınmadı; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`
      : `Yeni yedek alınmadı ve ${cikti} dizininde ilk yedek (yedek-ktl222-*.json) bulunamadı: geri alma için ilk koşunun yedeğini bulun, bu koşunun durumunu yedek saymayın.`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ktl222-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ktl222', kiraci, satirlar: hedefler.map((x) => satirYedek(x.tablo)) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }

  const tablolar = { katalog_aile_uygulama: 'bag', uygulama_bolum_kalemi: 'kalem' }
  const sonuc = []
  try {
    for (const x of yazilacak) {
      const r = await yukle(x.tablo, [x.satir], false)
      sonuc.push({ tablo: x.tablo, rapor: r })
      const sonra = await oku()
      const son = sonDenetim(once[tablolar[x.tablo]], sonra[tablolar[x.tablo]], mevcut[x.tablo].id, x.satir.durum)
      if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor (${x.tablo})\n  ${son.join('\n  ')}`)
    }
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `yazim-ktl222-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${sonuc.map((s) => `${s.tablo} ${JSON.stringify(s.rapor.ozet)}`).join(' · ')} · yalnız durum (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
