#!/usr/bin/env node
/**
 * OPS-832 (OPS emri 23 Aralık, KTL-233) İKİNCİ PAKET: canlıda BOŞ olan `katalog_model.teknik` anahtarlarına: max_operating_temperature_c (katalog "azami sürekli çalışma sıcaklığı" diyen sayfalar),
 * max_ambient_temp_c (katalog "ortam sıcaklığı" diyen sayfalar; CA-RM ES), frequency_hz 50 (yalnız tek frekanslı ilanlar; "50/60 Hz" 68 model frequency_alt_hz canlı katalog_ozellik sözlüğünde olmadığı için pakette DEĞİL, bekliyor), max_delivery_m3h (binlik ayracı düzeltilmiş debi),
 * electrical_protection_class, weight_kg. Pakete yalnız KAYNAK İFADESİ (kaynak dizininden alıntı) bulunan değer girer; testte değer alıntıda aranır. Yalnız görsel okumayla bilinen değerler
 * (phase 72, frequency_hz 30, ip_rating 5, weight_kg 9, debi 6, class 3: sayfa metninde ifade yok) pakette DEĞİL, listede (OPS'a verildi). Dolu anahtara dokunulmaz; paket-1 (katalog-teknik-degerler.mjs) ile
 * anahtar kümesi ayrıktır (aynı anahtar ikisinde de varsa önceki değer kilidi ikinci yazımı atlar). Heatmaster F400 42 modeli (VRT-15260..15332) pakette YOKTUR (taşıma ayrı paket).
 * OPS-826 82 modeliyle kesişim 0 (CA-RM ES 8 modelin max_ambient_temp_c değeri 50 °C bu yüzden pakette değil; 826 yazılınca ayrıca eklenir). Sıcaklık anlamı sayfa dipnotuna göredir; belirsiz sayfalar (CA MD dipnotsuz, Air Door, Residential2024 vb.) pakete girmez.
 * Yazılan tek kolon `teknik` (jsonb); UnoPIM'e yazım YOK. Veri: `veri/katalog-teknik-degerler-2.json`, kaynak sayfaları `veri/katalog-teknik-degerler-2-kaynak.json` (özete girmez).
 *
 * OPS-ONAY-NO: 832
 * OPS-ONAY-MANIFEST-SHA256: 4d02a62d10600957b05aa604dd5a8ee31415a1f05b985fca5809cb0e58eef0d3
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_model, anahtar sku, P kolonu teknik). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: model canlıda yok / yayında değil / pakette yazılacak anahtar canlıda ne boş ne hedef ise HİÇBİRİ yazılmaz.
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`; yedek her modelin tam önceki `teknik` nesnesidir; geri alma kilidi: canlı teknik yedek ya da yedek+hedef olmalı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-teknik-degerler-2.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'
import { raporDenetle } from './katalog-vitrin-alanlari.mjs'

export const TABLO = 'katalog_model'
export const KOLON = 'teknik'
export const ANAHTARLAR = [
  'electrical_protection_class', 'frequency_hz', 'ip_rating', 'max_ambient_temp_c', 'max_delivery_m3h', 'max_operating_temperature_c', 'phase', 'weight_kg',
]
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-teknik-degerler-2.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))
/** sku → { anahtar: değer } */
export function paket(veri = veriOku()) {
  return new Map(Object.entries(veri.satirlar))
}

export const DILIM = 100
const HEATMASTER = new Set([...Array.from({ length: 11 }, (_, i) => 15260 + i), ...Array.from({ length: 10 }, (_, i) => 15301 + i), ...Array.from({ length: 21 }, (_, i) => 15312 + i)].map((n) => `VRT-${n}`))
/** Dilim raporlarını tek rapora çevirir: ok hepsi ok ise; ozet sayıları toplanır (sayı olmayan alan ilk dilimden); satırların `sira`sı dilim ofsetiyle kayar. */
export function raporBirlestir(parcalar, dilim = DILIM) {
  const ozet = {}
  for (const r of parcalar) for (const [k, v] of Object.entries(r.ozet ?? {})) ozet[k] = typeof v === 'number' ? (ozet[k] ?? 0) + v : (ozet[k] ?? v)
  const satirlar = parcalar.flatMap((r, i) => (r.satirlar ?? []).map((s) => (typeof s.sira === 'number' ? { ...s, sira: s.sira + i * dilim } : s)))
  return { ok: parcalar.every((r) => r.ok), ozet, satirlar }
}

const bos = (v) => v === undefined || v === null || v === ''
const nesne = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null)

/** Paket iç tutarlılığı: model sayısı, anahtar kümesi, değer türleri, besleme kuralları. */
export function paketDenetle(veri = veriOku()) {
  const h = []
  const p = paket(veri)
  if (veri.is !== 'ops832b') h.push(`is "${veri.is}", ops832b beklenir`)
  if (p.size !== veri.model) h.push(`model sayısı ${p.size}, dosyada ${veri.model}`)
  for (const [sku, a] of p) {
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(sku)) h.push(`SKU biçimi: ${sku}`)
    const anahtarlar = Object.keys(a)
    if (anahtarlar.length === 0) h.push(`${sku}: boş yama`)
    for (const k of anahtarlar) {
      if (!ANAHTARLAR.includes(k)) { h.push(`${sku}: izinli olmayan anahtar ${k}`); continue }
      const d = a[k]
      if (k === 'insulation_class' && !/^[B-H]$/.test(String(d))) h.push(`${sku}: insulation_class yalnız ısıl sınıf harfi olabilir ("${d}"; Class/Roma rakamı electrical_protection_class'a gider)`)
      if (k === 'electrical_protection_class' && !/^Class (I|II|III)$/.test(String(d))) h.push(`${sku}: electrical_protection_class "Class I|II|III" olmalı ("${d}")`)
      if (k === 'blade_diameter_mm' && !(d >= 100)) h.push(`${sku}: blade_diameter_mm ${d} < 100 (mm değil; yazılmaz)`)
      const yazi = ['phase', 'ip_rating', 'insulation_class', 'electrical_protection_class', 'thermal_efficiency_pct', 'humidity_removed_l_24h'].includes(k)
      if (yazi ? typeof d !== 'string' || d === '' : typeof d !== 'number' || !Number.isFinite(d) || d <= 0) h.push(`${sku}: ${k} değeri geçersiz (${JSON.stringify(d)})`)
    }
    if (a.phase !== undefined && !['1', '3'].includes(a.phase)) h.push(`${sku}: phase ${a.phase}`)
    if ((a.min_voltage_v === undefined) !== (a.max_voltage_v === undefined)) h.push(`${sku}: min/max_voltage_v birlikte olmalı`)
    if (a.min_voltage_v !== undefined && a.max_voltage_v !== undefined && a.min_voltage_v >= a.max_voltage_v) h.push(`${sku}: min_voltage_v max_voltage_v'den küçük olmalı`)
    if (a.min_voltage_v !== undefined && a.voltage_v !== undefined) h.push(`${sku}: aralık ve tek sayı birlikte yazılmaz`)
    if (a.voltage_alt_v !== undefined && a.voltage_v === undefined) h.push(`${sku}: voltage_alt_v tek başına`)
    if (a.voltage_alt_v !== undefined && a.voltage_v !== undefined && !(a.voltage_v === 400 && [230, 690].includes(a.voltage_alt_v))) h.push(`${sku}: voltage_alt_v ${a.voltage_alt_v}, voltage_v ${a.voltage_v} (yalnız 400/230 ve 400/690 çiftleri)`)
    if (a.frequency_alt_hz !== undefined && (a.frequency_alt_hz !== 60 || a.frequency_hz !== 50)) h.push(`${sku}: frequency_alt_hz yalnız 60 ve frequency_hz 50 ile birlikte`)
    for (const t of ['max_operating_temperature_c', 'max_ambient_temp_c']) if (a[t] !== undefined && !(a[t] >= 20 && a[t] <= 400)) h.push(`${sku}: ${t} ${a[t]} (20-400 °C dışı)`)
    if (a.max_operating_temperature_c !== undefined && a.max_ambient_temp_c !== undefined) h.push(`${sku}: iki sıcaklık anahtarı birlikte yazılmaz`)
    if (HEATMASTER.has(sku)) h.push(`${sku}: Heatmaster F400 bu pakette olamaz`)
    if (a.frequency_hz !== undefined && a.frequency_hz !== 50) h.push(`${sku}: frequency_hz ${a.frequency_hz} (yalnız 50 yazılır)`)
  }
  return h
}

/** Hedef teknik: yalnız pakette olan anahtarlar eklenir; geri kalan her anahtar birebir. */
export function hedefTeknik(teknik, yama) {
  return { ...teknik, ...yama }
}
const hedefte = (t, yama) => nesne(t) !== null && Object.entries(yama).every(([k, v]) => jsonbEsit(t[k], v))
const bostaMi = (t, yama) => nesne(t) !== null && Object.keys(yama).every((k) => bos(t[k]))

/** Önceki değer kilidi (kısmen yazılmış hâl kabul: her anahtar ya boş ya hedefte). */
export function kilit(modeller, p = paket()) {
  const h = []
  for (const [sku, yama] of p) {
    const m = modeller.filter((x) => x.sku === sku)
    if (m.length !== 1) { h.push(`${sku}: canlıda ${m.length} satır (tam 1 beklenir)`); continue }
    if (m[0].durum !== 'yayinda') h.push(`${sku}: durum ${m[0].durum}, yayında olmalı`)
    const t = nesne(m[0][KOLON])
    if (t === null) { h.push(`${sku}: teknik nesne değil`); continue }
    for (const [k, v] of Object.entries(yama)) {
      if (!bos(t[k]) && !jsonbEsit(t[k], v)) h.push(`${sku}: ${k} canlıda dolu ("${t[k]}"), pakette "${v}" (değişmiş, yazılmaz)`)
    }
  }
  return h
}

/** RPC'ye giden satırlar: anahtar (sku) ve teknik. İleri: canlı teknikten türetilir; geri alma: yedekteki tam önceki nesne. */
export function hedefSatirlar(modeller, yedek = undefined, p = paket()) {
  return [...p].map(([sku, yama]) => {
    if (yedek) return { sku, [KOLON]: yedek.satirlar.find((s) => s.sku === sku)[KOLON] }
    return { sku, [KOLON]: hedefTeknik(modeller.find((m) => m.sku === sku)[KOLON], yama) }
  })
}

export function yazilacaklar(hedefler, modeller) {
  return hedefler.filter((x) => !jsonbEsit(modeller.find((s) => s.sku === x.sku)[KOLON], x[KOLON]))
}

/** Geri alma kilidi: canlı teknik ya yedeğin aynısı (zaten geri alınmış) ya da yedek+paket hedefi olmalı; başka değerse (biri değiştirmiş) HİÇBİRİ yazılmaz. */
export function geriAlmaKilidi(modeller, yedek, p = paket()) {
  const h = []
  for (const [sku, yama] of p) {
    const y = yedek.satirlar.find((s) => s.sku === sku)
    const canli = modeller.find((s) => s.sku === sku)?.[KOLON]
    if (!y || canli === undefined) { h.push(`${sku}: yedekte ya da canlıda yok`); continue }
    if (!jsonbEsit(canli, y[KOLON]) && !jsonbEsit(canli, hedefTeknik(y[KOLON], yama))) h.push(`${sku}: canlı teknik ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci, p = paket()) {
  const h = []
  if (yedek.is !== 'ops832b' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.sku).sort().join() !== [...p.keys()].sort().join()) h.push(`yedek modelleri paketin ${p.size} modeliyle aynı değil`)
  for (const x of s) {
    const yama = p.get(x.sku)
    if (!yama) continue
    if (Object.keys(x).sort().join() !== 'sku,teknik') h.push(`${x.sku}: yedek satırında sku ve teknik dışında kolon var`)
    if (!bostaMi(x[KOLON], yama) && !hedefte(x[KOLON], yama)) h.push(`${x.sku}: yedekteki teknik beklenen önceki durumda değil (yazılacak anahtarlar boş olmalı)`)
  }
  return h
}

export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu([a['geri-al'] ? '--rollback' : '--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: veri dosyası özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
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

/** Yazım sonrası: satır sayısı aynı; paket dışı her satır birebir aynı; paket satırlarında yalnız teknik (ve updated_at) değişti ve beklenen nesnede; `beklenen`: sku → teknik. */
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
      if (hedef !== undefined && k === KOLON) {
        if (!jsonbEsit(y[k], hedef)) h.push(`${e.sku}: teknik beklenen nesnede değil`)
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
  /** RPC en çok 500 satır alır: 100'lük dilimler (400 satır statement timeout verdi); raporlar birleştirilir (sayılar toplanır, satırlar sıra numarası kaydırılarak eklenir). */
  const yukle = async (satirlar, kuru) => {
    const parcalar = []
    for (let i = 0; i < satirlar.length; i += DILIM) {
      parcalar.push(await istek('rpc/katalog_yukle', {
        method: 'POST',
        body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar.slice(i, i + DILIM), p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
      }))
    }
    return raporBirlestir(parcalar, DILIM)
  }

  const p = paket()
  const yedekGirdi = geriAl ? JSON.parse(readFileSync(geriAl, 'utf8')) : undefined
  if (yedekGirdi) {
    const yh = yedekDenetle(yedekGirdi, kiraci, p)
    if (yh.length) throw new Error(`YEDEK BU PAKETİN YEDEĞİ DEĞİL (geri alma yapılmaz)\n  ${yh.join('\n  ')}`)
  }
  const once = await oku()
  const k = yedekGirdi ? geriAlmaKilidi(once, yedekGirdi, p) : kilit(once, p)
  if (k.length) throw new Error(`${yedekGirdi ? 'GERİ ALMA KİLİDİ' : 'ÖNCEKİ DEĞER KİLİDİ'} (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)

  const hedefler = hedefSatirlar(once, yedekGirdi, p)
  const yazilacak = yazilacaklar(hedefler, once)
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${hedefler.length} model (canlıda farklı: ${yazilacak.length}) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(hedefler, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, KOLON, hedefler.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  const degisenKolonlar = [...new Set((kuru.satirlar ?? []).flatMap((s) => Object.keys(s.fark ?? {})))].sort()
  console.log(`Kuru koşuda değişen kolonlar: ${degisenKolonlar.join(', ') || '(yok)'}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  if (!yazilacak.length) return console.log('Hedef değerler zaten canlıda; yedek alınmadı, hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  let yedekDosyasi
  if (geriAl) {
    yedekDosyasi = geriAl
    console.log(`GERİ ALMA: yedek ${geriAl}; yeni yedek alınmaz.`)
  } else if (yazilacak.length < hedefler.length) {
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ops832b-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} model zaten hedef durumda ama ${cikti} dizininde ilk yedek (yedek-ops832b-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops832b-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops832b', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, [KOLON]: once.find((s) => s.sku === sku)[KOLON] })) }, null, 1))
    console.log(`Yedek: ${yedekDosyasi}`)
  }

  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, new Map(hedefler.map((x) => [x.sku, x[KOLON]])))
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut değerleri okuyun. Geri alma yedeği: ${yedekDosyasi}`)
  }
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops832b-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız teknik (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
