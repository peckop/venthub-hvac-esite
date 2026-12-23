#!/usr/bin/env node
/**
 * OPS-832 (OPS kararı 23 Aralık, SEAT seri sayfası doğrulaması): SEAT 50 (3 model) kaynağında her devir için iki çalışma noktası vardır
 * (seat-brochure-2024-11.pdf s.20, Qv/Sp tablosu; hangisinin "nominal" olduğu yazılı değil). Canlıda yüksek statik basınç `max_total_pressure_pa`
 * (yanlış ad), alt nokta `min_static_pressure_pa`, ses `noise_lpa_3m_db` boş. Bu paket: yüksek nokta `max_static_pressure_pa` (sayı değişmez), `max_total_pressure_pa` kalkar,
 * `noise_lpa_3m_db` yüksek noktanın LpA'sı (3 m) gelir; alt nokta `min_static_pressure_pa`'da AYNEN kalır. Hiçbir nokta nominal yazılmaz.
 * Dolu bir değeri taşıdığı için boş-doldurma paketlerinden ayrı dosya ve AYRI onaydır (Heatmaster taşımasıyla aynı kalıp).
 * Veri: `veri/katalog-seat50-tasima.json` ({ satirlar: { <sku>: { yuksek_statik_pa, alt_statik_pa, ses_lpa_3m_db } } }). Yazılan tek kolon `teknik` (jsonb); gövde birebir. UnoPIM'e yazım YOK.
 *
 * OPS-ONAY-NO: 832
 * OPS-ONAY-MANIFEST-SHA256: 10edf230879a56fe3a5bba70b5a5962c820560c2420ced366691997f6697111a
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_model, anahtar sku, P kolonu teknik). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: her model canlıda yayında olmalı ve ya ÖNCE durumda (max_total == yüksek nokta, max_static ve ses boş, min_static == alt nokta) ya da HEDEF durumda olmalı; başka hâlde HİÇBİRİ yazılmaz.
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`; yedek her modelin tam önceki `teknik` nesnesidir.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-seat50-tasima.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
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
export const TOPLAM = 'max_total_pressure_pa'
export const STATIK = 'max_static_pressure_pa'
export const ALT = 'min_static_pressure_pa'
export const SES = 'noise_lpa_3m_db'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-seat50-tasima.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))
/** sku → { yuksek_statik_pa, alt_statik_pa, ses_lpa_3m_db } */
export const paket = (veri = veriOku()) => new Map(Object.entries(veri.satirlar))
export const DILIM = 100

/** Dilim raporlarını tek rapora çevirir. */
export function raporBirlestir(parcalar, dilim = DILIM) {
  const ozet = {}
  for (const r of parcalar) for (const [k, v] of Object.entries(r.ozet ?? {})) ozet[k] = typeof v === 'number' ? (ozet[k] ?? 0) + v : (ozet[k] ?? v)
  const satirlar = parcalar.flatMap((r, i) => (r.satirlar ?? []).map((s) => (typeof s.sira === 'number' ? { ...s, sira: s.sira + i * dilim } : s)))
  return { ok: parcalar.every((r) => r.ok), ozet, satirlar }
}

const bos = (v) => v === undefined || v === null || v === ''
const nesne = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null)

/** SEAT 50: 51501000 (930 d/dk), 51502000 ve 51502003 (1450 d/dk). */
export const SEAT50 = ['SEA-51501000', 'SEA-51502000', 'SEA-51502003']

export function paketDenetle(veri = veriOku()) {
  const h = []
  const p = paket(veri)
  if (veri.is !== 'ops832f') h.push(`is "${veri.is}", ops832f beklenir`)
  if (p.size !== veri.model) h.push(`model sayısı ${p.size}, dosyada ${veri.model}`)
  if ([...p.keys()].sort().join() !== [...SEAT50].sort().join()) h.push('paket modelleri SEAT 50 üç modeliyle aynı değil')
  for (const [sku, d] of p) {
    if (Object.keys(d).sort().join() !== 'alt_statik_pa,ses_lpa_3m_db,yuksek_statik_pa') h.push(`${sku}: alanlar yuksek_statik_pa, alt_statik_pa, ses_lpa_3m_db olmalı`)
    if (!(d.yuksek_statik_pa > d.alt_statik_pa)) h.push(`${sku}: yüksek nokta (${d.yuksek_statik_pa}) alt noktadan (${d.alt_statik_pa}) büyük olmalı`)
    if (!Number.isFinite(d.ses_lpa_3m_db) || d.ses_lpa_3m_db < 40 || d.ses_lpa_3m_db > 90) h.push(`${sku}: ses ${JSON.stringify(d.ses_lpa_3m_db)} makul aralıkta değil`)
  }
  return h
}

const onceMi = (t, d) => nesne(t) !== null && jsonbEsit(t[TOPLAM], d.yuksek_statik_pa) && bos(t[STATIK]) && jsonbEsit(t[ALT], d.alt_statik_pa) && bos(t[SES])
const hedefMi = (t, d) => nesne(t) !== null && bos(t[TOPLAM]) && jsonbEsit(t[STATIK], d.yuksek_statik_pa) && jsonbEsit(t[ALT], d.alt_statik_pa) && jsonbEsit(t[SES], d.ses_lpa_3m_db)

/** Hedef teknik: toplam basınç anahtarı kalkar, yüksek nokta statik anahtarına gelir, ses eklenir; alt nokta ve geri kalan her anahtar birebir. */
export function hedefTeknik(teknik, d) {
  const t = { ...teknik }
  delete t[TOPLAM]
  t[STATIK] = d.yuksek_statik_pa
  t[SES] = d.ses_lpa_3m_db
  return t
}

/** Önceki değer kilidi (kısmen yazılmış hâl kabul: ÖNCE ya da HEDEF). */
export function kilit(modeller, p = paket()) {
  const h = []
  for (const [sku, d] of p) {
    const m = modeller.filter((x) => x.sku === sku)
    if (m.length !== 1) { h.push(`${sku}: canlıda ${m.length} satır (tam 1 beklenir)`); continue }
    if (m[0].durum !== 'yayinda') h.push(`${sku}: durum ${m[0].durum}, yayında olmalı`)
    const t = m[0][KOLON]
    if (nesne(t) === null) { h.push(`${sku}: teknik nesne değil`); continue }
    if (!onceMi(t, d) && !hedefMi(t, d)) h.push(`${sku}: teknik beklenen önceki ya da hedef durumda değil (${TOPLAM} "${t[TOPLAM]}", ${STATIK} "${t[STATIK]}", ${ALT} "${t[ALT]}", ${SES} "${t[SES]}"; değişmiş, yazılmaz)`)
  }
  return h
}

export function hedefSatirlar(modeller, yedek = undefined, p = paket()) {
  return [...p].map(([sku, d]) => {
    if (yedek) return { sku, [KOLON]: yedek.satirlar.find((s) => s.sku === sku)[KOLON] }
    return { sku, [KOLON]: hedefTeknik(modeller.find((m) => m.sku === sku)[KOLON], d) }
  })
}

export function yazilacaklar(hedefler, modeller) {
  return hedefler.filter((x) => !jsonbEsit(modeller.find((s) => s.sku === x.sku)[KOLON], x[KOLON]))
}

/** Geri alma kilidi: canlı teknik ya yedeğin aynısı (zaten geri alınmış) ya da yedeğin paket hedefi olmalı. */
export function geriAlmaKilidi(modeller, yedek, p = paket()) {
  const h = []
  for (const [sku, d] of p) {
    const y = yedek.satirlar.find((s) => s.sku === sku)
    const canli = modeller.find((s) => s.sku === sku)?.[KOLON]
    if (!y || canli === undefined) { h.push(`${sku}: yedekte ya da canlıda yok`); continue }
    if (!jsonbEsit(canli, y[KOLON]) && !jsonbEsit(canli, hedefTeknik(y[KOLON], d))) h.push(`${sku}: canlı teknik ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci, p = paket()) {
  const h = []
  if (yedek.is !== 'ops832f' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.sku).sort().join() !== [...p.keys()].sort().join()) h.push(`yedek modelleri paketin ${p.size} modeliyle aynı değil`)
  for (const x of s) {
    const d = p.get(x.sku)
    if (d === undefined) continue
    if (Object.keys(x).sort().join() !== 'sku,teknik') h.push(`${x.sku}: yedek satırında sku ve teknik dışında kolon var`)
    if (!onceMi(x[KOLON], d)) h.push(`${x.sku}: yedekteki teknik beklenen önceki durumda değil`)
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

/** Yazım sonrası: satır sayısı aynı; paket dışı her satır birebir aynı; paket satırlarında yalnız teknik (ve updated_at) değişti ve beklenen nesnede. */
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
  const oku = async () => {
    const hepsi = []
    for (let b = 0; ; b += 1000) {
      const s = await istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=sku`, {}, { Range: `${b}-${b + 999}` })
      hepsi.push(...s)
      if (s.length < 1000) return hepsi
    }
  }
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
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ops832f-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} model zaten hedef durumda ama ${cikti} dizininde ilk yedek (yedek-ops832f-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops832f-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops832f', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, [KOLON]: once.find((s) => s.sku === sku)[KOLON] })) }, null, 1))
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
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops832f-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız teknik (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
