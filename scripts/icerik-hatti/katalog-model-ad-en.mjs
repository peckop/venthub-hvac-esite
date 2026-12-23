#!/usr/bin/env node
/**
 * OPS-824 (OPS emri 23 Aralık, Recep onayladı; kapsam 23 Aralık 12:30'da güncellendi): 43 yayındaki modelin adından Türkçe sözcük çıkar:
 *   - "temel" (23 model: PUNTO GHOST/FILO/FOUR/M/EVO, VORT PRESS, ARIETT; SKU VRT-11100 … VRT-12010): sözcük `ad_tr` ve `ad_en` sonundan SİLİNİR, yerine sözcük konmaz
 *     ("Vortice PUNTO M 100/4”"). BASIC, üreticinin tablosunda grup başlığıdır (Vortice Residential Ventilation 2024, Doc_Pubblicita_Residential_Ventilation2024_186926.pdf,
 *     s.7 ve s.13: sütun başlığı "BASIC | TIMER"; model adı yalın "M 100/4”"), adın parçası değildir.
 *   - "(kısa gövde)" (20 model: MPC ED F400 kısa gövde, Dahlander'lı dahil; SKU VRT-EDF-*-SC, -SC-D): yalnız `ad_en` "(short casing)" olur; `ad_tr` DEĞİŞMEZ.
 * Kaynak ("short casing"): prototipin MPC ED F400 EN sayfa etiketi kısa gövdeyi "short casing SC" diye yazıyor (scripts/icerik-hatti/veri/olcu-cizimi-dizin.json satır 5321, mpc-ed-f400).
 * `slug_tr`/`slug_en` ve başka hiçbir kolon DEĞİŞMEZ (adres sabit; benzersiz adres dizini slug + SKU üstündedir); UnoPIM'e yazım YOK (yalnız canlı veritabanı).
 * Bekçi: hedef adlar tüm katalog_model içinde benzersizdir (başka bir modelin adıyla çakışırsa HİÇBİRİ yazılmaz).
 *
 * OPS-ONAY-NO: 824
 * OPS-ONAY-MANIFEST-SHA256: 2ada6a6b8cf40948c591ed8d48ba5a1fc59fd62b57ca87a670cdff506bcc2f22
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_model, anahtar sku, P kolonları ad_tr/ad_en). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra).
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`. Geri alma kilidi: canlı ad değerleri ya yedeğin aynısı ya da paket hedefi olmalı.
 * Önceki değer kilidi: model canlıda yok / yayında değil / ad beklenen önceki metin ya da hedef değilse HİÇBİRİ yazılmaz.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-model-ad-en.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const TABLO = 'katalog_model'
export const KOLON = 'ad_en'
export const KOLON_TR = 'ad_tr'

const TEMEL = [
  ['VRT-11100', 'PUNTO GHOST MG 100/4” LL'], ['VRT-11102', 'PUNTO GHOST MG 120/5” LL'], ['VRT-11104', 'PUNTO GHOST MG 150/6” LL'],
  ['VRT-11110', 'PUNTO GHOST MG 90/3.5”'], ['VRT-11116', 'PUNTO GHOST MG 120/5”'], ['VRT-11117', 'PUNTO GHOST MG 150/6”'],
  ['VRT-11122', 'PUNTO FILO MF 90/3.5”'], ['VRT-11123', 'PUNTO FILO MF 100/4”'], ['VRT-11124', 'PUNTO FILO MF 120/5”'], ['VRT-11125', 'PUNTO FILO MF 150/6”'],
  ['VRT-11143', 'PUNTO FOUR MFO 90/3.5”'], ['VRT-11145', 'PUNTO FOUR MFO 100/4”'], ['VRT-11147', 'PUNTO FOUR MFO 120/5”'],
  ['VRT-11201', 'PUNTO M 100/4”'], ['VRT-11301', 'PUNTO M 120/5”'], ['VRT-11401', 'PUNTO M 150/6”'],
  ['VRT-11260', 'PUNTO EVO ME 100/4” LL'], ['VRT-11270', 'PUNTO EVO ME 120/5” LL'],
  ['VRT-11967', 'VORT PRESS 110 LL'], ['VRT-11971', 'VORT PRESS 140 LL I'], ['VRT-11977', 'VORT PRESS 220 LL'], ['VRT-11995', 'VORT PRESS 110 LL I'],
  ['VRT-12010', 'ARIETT LL I'],
]
const BOYLAR = [450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250]
const GOVDE = BOYLAR.flatMap((b) => [[`VRT-EDF-${b}-SC`, `MPC ED F400 ${b}`], [`VRT-EDF-${b}-SC-D`, `MPC ED F400 ${b} (Dahlander)`]])

/**
 * Onaylanan paket: her satır { sku, once (canlıdaki ad_en), yeni (hedef ad_en) } ve yalnız "temel" satırlarında ayrıca { onceTr, yeniTr } (ad_tr).
 * Başlıktaki özet bunun sha256'sıdır.
 */
/** @type {{ sku: string, once: string, yeni: string, onceTr?: string, yeniTr?: string }[]} */
export const PAKET = [
  ...TEMEL.map(([sku, ad]) => ({ sku, once: `Vortice ${ad} temel`, yeni: `Vortice ${ad}`, onceTr: `${ad} temel`, yeniTr: ad })),
  ...GOVDE.map(([sku, ad]) => ({ sku, once: `Vortice ${ad} (kısa gövde)`, yeni: `Vortice ${ad} (short casing)` })),
]
export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = () => sha(JSON.stringify(PAKET))

const TR_SOZCUK = /[ğüşıöçĞÜŞİÖÇ]|\b(temel|kısa|gövde)\b/i
export const trliMi = (s) => TR_SOZCUK.test(s)
const temelli = (p) => p.onceTr !== undefined

/** Paket iç tutarlılığı: 43 benzersiz SKU, 23+20, hedef EN ad Türkçe sözcük taşımaz, hedef adlar yalnız sözcük silme/değiştirmeyle türer, hedef adlar paket içinde benzersiz. */
export function paketDenetle() {
  const h = []
  if (PAKET.length !== 43) h.push(`paket ${PAKET.length} satır (43 beklenir)`)
  if (new Set(PAKET.map((p) => p.sku)).size !== PAKET.length) h.push('tekrarlı SKU var')
  if (PAKET.filter((p) => p.once.endsWith(' temel')).length !== 23) h.push('"temel" satırı 23 değil')
  if (PAKET.filter((p) => p.once.endsWith('(kısa gövde)')).length !== 20) h.push('"(kısa gövde)" satırı 20 değil')
  for (const p of PAKET) {
    if (trliMi(p.yeni)) h.push(`${p.sku}: hedef EN ad Türkçe sözcük taşıyor (${p.yeni})`)
    const beklenen = p.once.replace(/ temel$/, '').replace(/\(kısa gövde\)$/, '(short casing)')
    if (beklenen !== p.yeni) h.push(`${p.sku}: hedef "${p.yeni}" önceki metinden yalnız sözcük değişimiyle türemiyor`)
    if (temelli(p)) {
      if (!p.once.endsWith(' temel')) h.push(`${p.sku}: ad_tr değişen satır "temel" satırı olmalı`)
      if (p.onceTr.replace(/ temel$/, '') !== p.yeniTr || /\btemel\b/i.test(p.yeniTr)) h.push(`${p.sku}: hedef ad_tr "${p.yeniTr}" önceki metinden yalnız "temel" silinerek türemiyor`)
      if (`Vortice ${p.yeniTr}` !== p.yeni) h.push(`${p.sku}: hedef ad_tr ile ad_en tutarsız`)
    }
  }
  const adlar = PAKET.flatMap((p) => [p.yeni.toLowerCase(), ...(temelli(p) ? [p.yeniTr.toLowerCase()] : [])])
  if (new Set(adlar).size !== adlar.length) h.push('paket içinde tekrarlı hedef ad var')
  return h
}

/** Önceki değer kilidi (kısmen yazılmış hâl kabul: ad hedefte olabilir). */
export function kilit(modeller) {
  const h = []
  for (const p of PAKET) {
    const m = modeller.filter((x) => x.sku === p.sku)
    if (m.length !== 1) { h.push(`${p.sku}: canlıda ${m.length} satır (tam 1 beklenir)`); continue }
    if (m[0].durum !== 'yayinda') h.push(`${p.sku}: durum ${m[0].durum}, yayında olmalı`)
    if (m[0][KOLON] !== p.once && m[0][KOLON] !== p.yeni) h.push(`${p.sku}: ad_en "${m[0][KOLON]}", beklenen "${p.once}" (değer değişmiş, yazılmaz)`)
    if (temelli(p) && m[0][KOLON_TR] !== p.onceTr && m[0][KOLON_TR] !== p.yeniTr) h.push(`${p.sku}: ad_tr "${m[0][KOLON_TR]}", beklenen "${p.onceTr}" (değer değişmiş, yazılmaz)`)
  }
  return h
}

/** Bekçi: hedef adlar tüm katalog_model içinde benzersiz (ad_tr ve ad_en, büyük/küçük harf duyarsız); başka bir modelin adıyla çakışan hedef varsa hiçbiri yazılmaz. */
export function adCakismasi(hedefler, modeller) {
  const h = []
  const paketSku = new Set(hedefler.map((x) => x.sku))
  const baskalari = modeller.filter((m) => !paketSku.has(m.sku))
  const var_ = new Map()
  for (const m of baskalari) for (const k of [KOLON, KOLON_TR]) if (typeof m[k] === 'string') var_.set(`${k}|${m[k].toLowerCase()}`, m.sku)
  for (const x of hedefler) for (const k of [KOLON, KOLON_TR]) {
    if (typeof x[k] !== 'string') continue
    const c = var_.get(`${k}|${x[k].toLowerCase()}`)
    if (c) h.push(`${x.sku}: hedef ${k} "${x[k]}" başka modelle (${c}) aynı`)
  }
  const kendi = hedefler.flatMap((x) => [KOLON, KOLON_TR].filter((k) => typeof x[k] === 'string').map((k) => `${k}|${x[k].toLowerCase()}`))
  if (new Set(kendi).size !== kendi.length) h.push('hedef adlar kendi aralarında tekrarlı')
  return h
}

/** RPC'ye giden satırlar: anahtar (sku) ve ad_en; "temel" satırlarında ayrıca ad_tr. Geri almada değerler yedekteki önceki değerlerdir. */
export function hedefSatirlar(yedek = undefined) {
  return PAKET.map((p) => {
    const y = yedek ? yedek.satirlar.find((s) => s.sku === p.sku) : undefined
    const satir = { sku: p.sku, [KOLON]: yedek ? y[KOLON] : p.yeni }
    if (temelli(p)) satir[KOLON_TR] = yedek ? y[KOLON_TR] : p.yeniTr
    return satir
  })
}

export function yazilacaklar(hedefler, modeller) {
  return hedefler.filter((x) => {
    const m = modeller.find((s) => s.sku === x.sku)
    return m[KOLON] !== x[KOLON] || (KOLON_TR in x && m[KOLON_TR] !== x[KOLON_TR])
  })
}

/** Geri alma kilidi: canlı adlar ya yedeğin aynısı (zaten geri alınmış) ya da paket hedefi olmalı; başka değerse (biri değiştirmiş) HİÇBİRİ yazılmaz. */
export function geriAlmaKilidi(modeller, yedek) {
  const h = []
  for (const p of PAKET) {
    const y = yedek.satirlar.find((s) => s.sku === p.sku)
    const m = modeller.find((s) => s.sku === p.sku)
    if (!y || !m) { h.push(`${p.sku}: yedekte ya da canlıda yok`); continue }
    if (m[KOLON] !== y[KOLON] && m[KOLON] !== p.yeni) h.push(`${p.sku}: canlı ad_en ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
    if (temelli(p) && m[KOLON_TR] !== y[KOLON_TR] && m[KOLON_TR] !== p.yeniTr) h.push(`${p.sku}: canlı ad_tr ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek.is !== 'ops824' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.sku).sort().join() !== PAKET.map((p) => p.sku).sort().join()) h.push(`yedek modelleri paketin ${PAKET.length} modeliyle aynı değil`)
  for (const x of s) {
    const p = PAKET.find((q) => q.sku === x.sku)
    if (!p) continue
    const beklenenKolon = temelli(p) ? 'ad_en,ad_tr,sku' : 'ad_en,sku'
    if (Object.keys(x).sort().join() !== beklenenKolon) h.push(`${x.sku}: yedek satırında beklenen kolonlar (${beklenenKolon}) dışında kolon var ya da eksik`)
    if (x[KOLON] !== p.once) h.push(`${x.sku}: yedekteki ad_en beklenen önceki metin değil`)
    if (temelli(p) && x[KOLON_TR] !== p.onceTr) h.push(`${x.sku}: yedekteki ad_tr beklenen önceki metin değil`)
  }
  return h
}

const BETIK = fileURLToPath(import.meta.url)

export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: paket özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'beklenen-ozet']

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

/**
 * Yazım sonrası: satır sayısı aynı; paket dışı her satır birebir aynı; paket satırlarında yalnız ad kolonları (ve updated_at) değişti ve beklenen değerde;
 * `beklenen`: sku → hedef satır ({ad_en} ya da {ad_en, ad_tr}). slug dahil diğer her kolonun değişmesi uyarıdır.
 */
export function sonDenetim(once, sonra, beklenen) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.id, s]))
  if (once.length !== sonra.length) h.push(`tablo satır sayısı ${once.length} → ${sonra.length}`)
  for (const e of once) {
    const y = yeni.get(e.id)
    if (!y) { h.push(`${e.sku}: satır yok`); continue }
    const hedef = beklenen.get(e.sku)
    for (const k of Object.keys(e)) {
      if (k === 'updated_at') continue
      if (hedef !== undefined && (k === KOLON || k === KOLON_TR) && k in hedef) {
        if (y[k] !== hedef[k]) h.push(`${e.sku}: ${k} beklenen değerde değil`)
        continue
      }
      if (!jsonbEsit(e[k], y[k])) h.push(`${e.sku}: beklenmeyen değişiklik (${k})`)
    }
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  const geriAl = a['geri-al']
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]')
  const ph = paketDenetle()
  if (ph.length) throw new Error(`PAKET TUTARSIZ\n  ${ph.join('\n  ')}`)
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}, ek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: { ...baslik, ...ek } })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  /** PostgREST 1000 satır sınırı: sayfalı okuma. */
  const oku = async () => {
    const hepsi = []
    for (let b = 0; ; b += 1000) {
      const s = await istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=sku`, {}, { Range: `${b}-${b + 999}` })
      hepsi.push(...s)
      if (s.length < 1000) return hepsi
    }
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  const once = await oku()
  const k = yedekGirdi ? geriAlmaKilidi(once, yedekGirdi) : kilit(once)
  if (k.length) throw new Error(`${yedekGirdi ? 'GERİ ALMA KİLİDİ' : 'ÖNCEKİ DEĞER KİLİDİ'} (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const hedefler = hedefSatirlar(yedekGirdi)
  const cakisma = yedekGirdi ? [] : adCakismasi(hedefler, once)
  if (cakisma.length) throw new Error(`AD ÇAKIŞMASI (hiçbiri yazılmaz)\n  ${cakisma.join('\n  ')}`)
  const yazilacak = yazilacaklar(hedefler, once)
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${hedefler.length} model (canlıda farklı: ${yazilacak.length}; ad_tr da değişen: ${hedefler.filter((x) => KOLON_TR in x).length}) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(hedefler, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, [KOLON, KOLON_TR], hedefler.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  const degisenKolonlar = [...new Set((kuru.satirlar ?? []).flatMap((s) => Object.keys(s.fark ?? {})))].sort()
  console.log(`Kuru koşuda değişen kolonlar: ${degisenKolonlar.join(', ') || '(yok)'} (slug_tr/slug_en değişmez)`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (!yazilacak.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else if (yazilacak.length < hedefler.length) {
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ops824-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} model zaten hedef değerde ama ${cikti} dizininde ilk yedek (yedek-ops824-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops824-${damga}.json`)
    const yedekSatir = (p) => {
      const m = once.find((s) => s.sku === p.sku)
      return temelli(p) ? { sku: p.sku, [KOLON]: m[KOLON], [KOLON_TR]: m[KOLON_TR] } : { sku: p.sku, [KOLON]: m[KOLON] }
    }
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops824', kiraci, satirlar: PAKET.map(yedekSatir) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }

  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, new Map(hedefler.map((x) => [x.sku, x])))
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops824-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız ad_tr/ad_en (ve updated_at) değişti; slug değişmedi.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
