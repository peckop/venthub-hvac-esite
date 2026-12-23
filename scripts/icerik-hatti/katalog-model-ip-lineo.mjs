#!/usr/bin/env node
/**
 * OPS-827 (OPS emri 23 Aralık): `katalog_model.teknik.ip_rating` canlıda "IP44" olan 15 yayındaki Lineo modeli üretici kataloğundaki koruma sınıfına çekilir:
 *   IP45  (9 model): VRT-17160, 17161, 17162 (Quiet, s.18); VRT-17170, 17171, 17172, 17174, 17175, 17176 (Quiet ES, s.12)
 *   IPX5  (6 model): VRT-17164, 17165, 17166 (Quiet, s.18); VRT-17180, 17181, 17182 (Lineo, s.28)
 * Kaynak: Vortice LINEO kataloğu 193047 (Mayıs 2026), Doc_Pubblicita_Lineo_Range_193047.pdf. Dipnot (s.12, s.18 ve s.28: "protection grade refered to ducted units"): değer kanala bağlı ünite içindir; sitedeki ibare ayrı iş.
 * Doğru olanlar dokunulmaz (VRT-17143..17146 IP44; 17163, 17173, 17190..17193 IP45). Veri: `veri/katalog-model-ip-lineo.json`. Yazılan tek kolon `teknik` (jsonb), yalnız `ip_rating` anahtarı;
 * canlı teknik nesnesinin geri kalanı birebir korunur. UnoPIM'e yazım YOK (canlı değer UnoPIM'den gelmiş, kaynak sütunu "unopim"; UnoPIM tarafı ayrı karar, OPS-630/634/636 listesi).
 *
 * OPS-ONAY-NO: 827
 * OPS-ONAY-MANIFEST-SHA256: 3489dd75f14e397df1a4d3844ebda7a214d62cb0a88e709f08e5a39f825f1d02
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_model, anahtar sku, P kolonu teknik). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Özet, veri dosyasının (LF'ye normalize) sha256'sıdır.
 * Önceki değer kilidi: model canlıda yok / yayında değil / ip_rating ne "IP44" (önceki) ne hedef ise HİÇBİRİ yazılmaz.
 * Geri alma: `--geri-al <yedek.json> --yaz --beklenen-ozet <sha256>`; yedek her modelin tam önceki `teknik` nesnesidir; geri alma kilidi: canlı teknik yedek ya da hedef olmalı.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-model-ip-lineo.mjs --kiraci <uuid> --cikti <dizin> [--yaz --beklenen-ozet <sha256>] [--geri-al <yedek.json>]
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
export const ALAN = 'ip_rating'
export const ONCEKI = 'IP44'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-model-ip-lineo.json')
const BETIK = fileURLToPath(import.meta.url)

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))
/** sku → hedef ip_rating ("IP45" | "IPX5") */
export function paket(veri = veriOku()) {
  return new Map([...veri.IP45.map((s) => [s, 'IP45']), ...veri.IPX5.map((s) => [s, 'IPX5'])])
}

/** Paket iç tutarlılığı: 9 + 6 = 15 benzersiz SKU, iki liste kesişmez, SKU biçimi, önceki değer IP44. */
export function paketDenetle(veri = veriOku()) {
  const h = []
  if (veri.IP45.length !== 9) h.push(`IP45 listesi ${veri.IP45.length} (9 beklenir)`)
  if (veri.IPX5.length !== 6) h.push(`IPX5 listesi ${veri.IPX5.length} (6 beklenir)`)
  if (veri.onceki !== ONCEKI) h.push(`önceki değer ${veri.onceki}, ${ONCEKI} beklenir`)
  const hepsi = [...veri.IP45, ...veri.IPX5]
  if (new Set(hepsi).size !== hepsi.length) h.push('tekrarlı ya da iki listede birden olan SKU var')
  for (const s of hepsi) if (!/^VRT-17\d{3}$/.test(s)) h.push(`SKU biçimi (Lineo VRT-17xxx): ${s}`)
  return h
}

const nesne = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null)

/** Hedef teknik: yalnız ip_rating değişir; geri kalan her anahtar birebir. */
export function hedefTeknik(teknik, deger) {
  return { ...teknik, [ALAN]: deger }
}
const onceMi = (t) => nesne(t) !== null && t[ALAN] === ONCEKI
const hedefMi = (t, deger) => nesne(t) !== null && t[ALAN] === deger

/** Önceki değer kilidi (kısmen yazılmış hâl kabul: ip_rating hedefte olabilir). */
export function kilit(modeller, p = paket()) {
  const h = []
  for (const [sku, deger] of p) {
    const m = modeller.filter((x) => x.sku === sku)
    if (m.length !== 1) { h.push(`${sku}: canlıda ${m.length} satır (tam 1 beklenir)`); continue }
    if (m[0].durum !== 'yayinda') h.push(`${sku}: durum ${m[0].durum}, yayında olmalı`)
    const t = m[0][KOLON]
    if (!onceMi(t) && !hedefMi(t, deger)) h.push(`${sku}: ip_rating "${nesne(t)?.[ALAN]}", beklenen "${ONCEKI}" ya da "${deger}" (değişmiş, yazılmaz)`)
  }
  return h
}

/** RPC'ye giden satırlar: anahtar (sku) ve teknik. İleri: canlı teknikten türetilir; geri alma: yedekteki tam önceki nesne. */
export function hedefSatirlar(modeller, yedek = undefined, p = paket()) {
  return [...p].map(([sku, deger]) => {
    if (yedek) return { sku, [KOLON]: yedek.satirlar.find((s) => s.sku === sku)[KOLON] }
    return { sku, [KOLON]: hedefTeknik(modeller.find((m) => m.sku === sku)[KOLON], deger) }
  })
}

export function yazilacaklar(hedefler, modeller) {
  return hedefler.filter((x) => !jsonbEsit(modeller.find((s) => s.sku === x.sku)[KOLON], x[KOLON]))
}

/** Geri alma kilidi: canlı teknik ya yedeğin aynısı (zaten geri alınmış) ya da paket hedefi olmalı; başka değerse (biri değiştirmiş) HİÇBİRİ yazılmaz. */
export function geriAlmaKilidi(modeller, yedek, p = paket()) {
  const h = []
  for (const [sku, deger] of p) {
    const y = yedek.satirlar.find((s) => s.sku === sku)
    const canli = modeller.find((s) => s.sku === sku)?.[KOLON]
    if (!y || canli === undefined) { h.push(`${sku}: yedekte ya da canlıda yok`); continue }
    if (!jsonbEsit(canli, y[KOLON]) && !jsonbEsit(canli, hedefTeknik(y[KOLON], deger))) h.push(`${sku}: canlı teknik ne yedek ne paket hedefi (paketten sonra değişmiş; geri alma yazılmaz)`)
  }
  return h
}

export function yedekDenetle(yedek, kiraci, p = paket()) {
  const h = []
  if (yedek.is !== 'ops827' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek.satirlar ?? []
  if (s.map((x) => x.sku).sort().join() !== [...p.keys()].sort().join()) h.push(`yedek modelleri paketin ${p.size} modeliyle aynı değil`)
  for (const x of s) {
    if (!p.has(x.sku)) continue
    if (Object.keys(x).sort().join() !== 'sku,teknik') h.push(`${x.sku}: yedek satırında sku ve teknik dışında kolon var`)
    if (!onceMi(x[KOLON])) h.push(`${x.sku}: yedekteki teknik beklenen önceki durumda değil (ip_rating ${ONCEKI})`)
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
    const ilk = readdirSync(cikti).filter((f) => /^yedek-ops827-.*\.json$/.test(f)).sort()[0]
    if (!ilk) throw new Error(`KISMİ YAZIM: ${hedefler.length - yazilacak.length} model zaten hedef durumda ama ${cikti} dizininde ilk yedek (yedek-ops827-*.json) yok; yeni koşunun durumu yedek sayılmaz, yazılmadı.`)
    yedekDosyasi = join(cikti, ilk)
    console.log(`KISMİ YAZIM TAMAMLANIYOR: yazılacak ${yazilacak.length}/${hedefler.length}; geri alma için İLK yedek kullanılır: ${yedekDosyasi}`)
  } else {
    yedekDosyasi = join(cikti, `yedek-ops827-${damga}.json`)
    writeFileSync(yedekDosyasi, JSON.stringify({ is: 'ops827', kiraci, satirlar: [...p.keys()].map((sku) => ({ sku, [KOLON]: once.find((s) => s.sku === sku)[KOLON] })) }, null, 1))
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
  writeFileSync(join(cikti, `${geriAl ? 'geri-alma' : 'yazim'}-ops827-${damga}.json`), JSON.stringify(sonuc, null, 1))
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız teknik.ip_rating (ve updated_at) değişti.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
