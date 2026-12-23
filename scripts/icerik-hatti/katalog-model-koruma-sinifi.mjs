#!/usr/bin/env node
/**
 * OPS-826 (OPS emri 23 Aralık): `katalog_model.teknik.insulation_class` değeri Roma rakamı olan 82 yayındaki modelde (66 "Class II", 16 "Class I") değer
 * `electrical_protection_class` alanına taşınır (IEC 61140 elektrik koruma sınıfı), `insulation_class` bu modellerden kalkar. Harf değerli (B, F) 149 model dokunulmaz.
 * Kural: docs/standards/product-schema-standard.md (Roma rakamı = koruma sınıfı, harf = ısıl sınıf), scripts/icerik-hatti/alan-etiket-sozlugu.json.
 * Veri: `veri/katalog-model-koruma-sinifi.json` (sınıf → SKU listesi; ölçüm 23 Aralık 2026). Yazılan tek kolon `teknik` (jsonb); canlı teknik nesnesinin geri kalanı birebir korunur.
 * ⚠ Vitrin: apps/site teknik-alanlar.json "yalitim" satırı yalnız insulation_class okur; `electrical_protection_class` için satır yoktur (ÜRÜN). Yazımdan önce ÜRÜN satırı eklemezse
 * bu 82 modelde sınıf satırı sitede görünmez olur (OPS'a bildirildi).
 * UnoPIM'e yazım YOK (canlı değer UnoPIM'den gelmiş, kaynak sütunu "unopim"; UnoPIM tarafı ayrı karar).
 *
 * OPS-ONAY-NO: 826
 * OPS-ONAY-MANIFEST-SHA256: 0994a74bb0f0e58b98e16434005f3ca9737b699ba41d1029782dbf8aa19ff64c
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_model, anahtar sku, P kolonu teknik). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: model canlıda yok / yayında değil / teknik ne "önceki" (insulation_class beklenen sınıf, electrical_protection_class yok) ne "hedef" ise HİÇBİRİ yazılmaz.
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`; yedek her modelin tam önceki `teknik` nesnesidir; geri alma kilidi: canlı teknik yedek ya da hedef olmalı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-model-koruma-sinifi.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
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
export const ESKI = 'insulation_class'
export const YENI = 'electrical_protection_class'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-model-koruma-sinifi.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))
/** sku → "Class II" | "Class I" */
export function paket(veri = veriOku()) {
  return new Map([...veri.II.map((s) => [s, 'Class II']), ...veri.I.map((s) => [s, 'Class I'])])
}

/** Paket iç tutarlılığı: 66 + 16 = 82 benzersiz SKU, iki liste kesişmez, SKU biçimi. */
export function paketDenetle(veri = veriOku()) {
  const h = []
  if (veri.II.length !== 66) h.push(`Class II listesi ${veri.II.length} (66 beklenir)`)
  if (veri.I.length !== 16) h.push(`Class I listesi ${veri.I.length} (16 beklenir)`)
  const hepsi = [...veri.II, ...veri.I]
  if (new Set(hepsi).size !== hepsi.length) h.push('tekrarlı ya da iki listede birden olan SKU var')
  for (const s of hepsi) if (!/^VRT-\d{5}$/.test(s)) h.push(`SKU biçimi: ${s}`)
  return h
}

const nesne = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null)

/** Hedef teknik: insulation_class kalkar, electrical_protection_class eklenir; geri kalan her anahtar birebir. */
export function hedefTeknik(teknik, sinif) {
  const t = { ...teknik }
  delete t[ESKI]
  t[YENI] = sinif
  return t
}
/** Geri alma teknik: yedekteki önceki nesne aynen. */
const onceMi = (t, sinif) => nesne(t) !== null && t[ESKI] === sinif && !(YENI in t)
const hedefMi = (t, sinif) => nesne(t) !== null && !(ESKI in t) && t[YENI] === sinif

/** Önceki değer kilidi (kısmen yazılmış hâl kabul: teknik hedefte olabilir). */
export function kilit(modeller, p = paket()) {
  const h = []
  for (const [sku, sinif] of p) {
    const m = modeller.filter((x) => x.sku === sku)
    if (m.length !== 1) { h.push(`${sku}: canlıda ${m.length} satır (tam 1 beklenir)`); continue }
    if (m[0].durum !== 'yayinda') h.push(`${sku}: durum ${m[0].durum}, yayında olmalı`)
    const t = m[0][KOLON]
    if (!onceMi(t, sinif) && !hedefMi(t, sinif)) h.push(`${sku}: teknik beklenen önceki ya da hedef durumda değil (insulation_class "${nesne(t)?.[ESKI]}", electrical_protection_class "${nesne(t)?.[YENI]}", beklenen ${sinif}; değişmiş, yazılmaz)`)
  }
  return h
}

/** RPC'ye giden satırlar: anahtar (sku) ve teknik. İleri: canlı teknikten türetilir; geri alma: yedekteki tam önceki nesne. */
export function hedefSatirlar(modeller, yedek = undefined, p = paket()) {
  return [...p].map(([sku, sinif]) => {
    if (yedek) return { sku, [KOLON]: yedek.satirlar.find((s) => s.sku === sku)[KOLON] }
    return { sku, [KOLON]: hedefTeknik(modeller.find((m) => m.sku === sku)[KOLON], sinif) }
  })
}

export function yazilacaklar(hedefler, modeller) {
  return hedefler.filter((x) => !jsonbEsit(modeller.find((s) => s.sku === x.sku)[KOLON], x[KOLON]))
}

/** Geri alma kilidi: canlı teknik ya yedeğin aynısı (zaten geri alınmış) ya da paket hedefi olmalı; başka değerse (biri değiştirmiş) HİÇBİRİ yazılmaz. */
export function geriAlmaKilidi(modeller, yedek, p = paket()) {
  const h = []
  for (const [sku, sinif] of p) {
    const y = yedek.satirlar.find((s) => s.sku === sku)
    const canli = modeller.find((s) => s.sku === sku)?.[KOLON]
    if (!y || canli === undefined) { h.push(`${sku}: yedekte ya da canlıda yok`); continue }
    if (!jsonbEsit(canli, y[KOLON]) && !jsonbEsit(canli, hedefTeknik(y[KOLON], sinif))) h.push(`${sku}: canlı teknik ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci, p = paket()) {
  const h = []
  if (yedek.is !== 'ops826' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.sku).sort().join() !== [...p.keys()].sort().join()) h.push(`yedek modelleri paketin ${p.size} modeliyle aynı değil`)
  for (const x of s) {
    const sinif = p.get(x.sku)
    if (!sinif) continue
    if (Object.keys(x).sort().join() !== 'sku,teknik') h.push(`${x.sku}: yedek satırında sku ve teknik dışında kolon var`)
    if (!onceMi(x[KOLON], sinif)) h.push(`${x.sku}: yedekteki teknik beklenen önceki durumda değil (insulation_class ${sinif}, electrical_protection_class yok)`)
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
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })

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
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ops826-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} model zaten hedef durumda ama ${cikti} dizininde ilk yedek (yedek-ops826-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops826-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops826', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, [KOLON]: once.find((s) => s.sku === sku)[KOLON] })) }, null, 1))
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
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops826-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız teknik (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
