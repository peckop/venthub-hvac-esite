#!/usr/bin/env node
'use strict'
/**
 * KTL-146: UnoPIM seri kategorilerine (s_*) adres_tr / adres_en kategori alanı ve değeri.
 * Kaynak: Vitrin-ERP VRP-39 seri adres tablosu (';' ayraçlı: seri;...;yeni_tr;yeni_en;...).
 *
 *   node unopim-seri-adres.cjs plan --csv <tablo.csv> --cikti <klasör>    yalnız okur
 *   node unopim-seri-adres.cjs yaz  --cikti <klasör>                      plan.json'ı yazar
 *   node unopim-seri-adres.cjs oku  --cikti <klasör>                      geri okuma
 *
 * Dolu alanın üstüne yazılmaz. Kategori PUT'u additional_data'yı tümden değiştirir:
 * güncel kayıt okunur, birleştirilir, tamamı gönderilir.
 */
const fs = require('node:fs')
const path = require('node:path')
// Gecikmeli yükleme: sır dosyası olmayan ortamda (CI) saf işlevler test edilebilsin.
const api = (...a) => require(process.env.UNOPIM_API || 'C:/tmp/pim-unopim/kurulum/api.cjs').api(...a)

const ALANLAR = {
  adres_tr: { tr_TR: 'Adres (TR)', en_US: 'URL path (TR)' },
  adres_en: { tr_TR: 'Adres (EN)', en_US: 'URL path (EN)' },
}
const KALIP = { adres_tr: /^\/tr\/urunler\/[a-z0-9-]+$/, adres_en: /^\/en\/products\/[a-z0-9-]+$/ }

const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
async function iste(method, yol, govde) {
  for (let i = 0; ; i++) {
    const r = await api(method, yol, govde)
    // UnoPIM hız sınırı dakikalık pencerede çalışır: kısa beklemeler yetmez (14 Aralık yazımında 429 ile durdu).
    if (r.durum !== 429 || i >= 12) return r
    await bekle(15000)
  }
}
async function tumKategoriler() {
  const hepsi = []
  for (let sayfa = 1; ; sayfa++) {
    const r = await iste('GET', `categories?limit=100&page=${sayfa}`)
    if (r.durum !== 200) throw new Error(`kategori listesi ${r.durum}`)
    hepsi.push(...r.json.data)
    if (sayfa >= r.json.last_page) return hepsi
  }
}
async function alanKodlari() {
  const r = await iste('GET', 'category-fields?limit=100')
  if (r.durum !== 200) throw new Error(`kategori alanları ${r.durum}`)
  return r.json.data.map((x) => x.code)
}
function csvAyir(metin) {
  const [bas, ...satirlar] = metin.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  const kolon = bas.split(';')
  return satirlar.map((s) => Object.fromEntries(s.split(';').map((v, i) => [kolon[i], v])))
}
const kodu = (seri) => 's_' + seri.replace(/-/g, '_')
const json = (d, ad, veri) => fs.writeFileSync(path.join(d, ad), JSON.stringify(veri, null, 1))

function planCikar(satirlar, kategoriler, alanlar) {
  const harita = new Map(kategoriler.map((k) => [k.code, k]))
  const yazilacak = []
  const atlanan = []
  const gorulen = new Map()
  for (const s of satirlar) {
    const code = kodu(s.seri)
    const deger = { adres_tr: s.yeni_tr, adres_en: s.yeni_en }
    const hatali = Object.keys(deger).filter((a) => !KALIP[a].test(deger[a] || ''))
    const tekrar = Object.values(deger).filter((v) => gorulen.has(v))
    for (const v of Object.values(deger)) gorulen.set(v, code)
    const k = harita.get(code)
    if (!k) { atlanan.push({ code, neden: 'UnoPIM kategorisi yok' }); continue }
    if (hatali.length) { atlanan.push({ code, neden: `kalıba uymuyor: ${hatali}` }); continue }
    if (tekrar.length) { atlanan.push({ code, neden: `adres tekrarı: ${tekrar}` }); continue }
    const mevcut = k.additional_data?.common || {}
    const dolu = Object.keys(deger).filter((a) => mevcut[a])
    if (dolu.length) { atlanan.push({ code, neden: `dolu alan: ${dolu}` }); continue }
    yazilacak.push({ code, deger })
  }
  const adresli = new Set(satirlar.map((s) => kodu(s.seri)))
  const tablodaYok = kategoriler.map((k) => k.code).filter((c) => c.startsWith('s_') && !adresli.has(c))
  const acilacakAlan = Object.keys(ALANLAR).filter((a) => !alanlar.includes(a))
  return { yazilacak, atlanan, tablodaYok, acilacakAlan }
}

async function plan(csv, dizin) {
  const satirlar = csvAyir(fs.readFileSync(csv, 'utf8'))
  const kategoriler = await tumKategoriler()
  const { yazilacak, atlanan, tablodaYok, acilacakAlan } = planCikar(satirlar, kategoriler, await alanKodlari())
  fs.mkdirSync(dizin, { recursive: true })
  json(dizin, 'yedek-kategoriler.json', kategoriler)
  json(dizin, 'plan.json', { yazilacak, atlanan, tablodaYok, acilacakAlan })
  console.log(`kategori ${kategoriler.length} · seri kategorisi ${kategoriler.filter((k) => k.code.startsWith('s_')).length} · tablo satırı ${satirlar.length}`)
  console.log(`açılacak kategori alanı: ${acilacakAlan.join(', ') || 'yok'}`)
  console.log(`yazılacak ${yazilacak.length} · atlanan ${atlanan.length} · tabloda adresi olmayan seri: ${tablodaYok.join(', ') || 'yok'}`)
  for (const a of atlanan) console.log(`  atlandı ${a.code}: ${a.neden}`)
}

async function yaz(dizin) {
  const p = JSON.parse(fs.readFileSync(path.join(dizin, 'plan.json'), 'utf8'))
  const alanlar = await alanKodlari()
  let konum = 3
  for (const [code, labels] of Object.entries(ALANLAR)) {
    if (alanlar.includes(code)) continue
    const r = await iste('POST', 'category-fields', {
      code, type: 'text', status: 1, position: konum++, section: 'left',
      value_per_locale: 0, is_required: 0, is_unique: 1, labels,
    })
    if (r.durum >= 300) throw new Error(`alan ${code}: ${r.durum} ${JSON.stringify(r.json || r.metin)}`)
    console.log(`alan açıldı: ${code}`)
  }
  let n = 0
  for (const { code, deger } of p.yazilacak) {
    const g = await iste('GET', `categories/${code}`)
    if (g.durum !== 200) throw new Error(`${code} okunamadı ${g.durum}; ${n} yazıldı, durdu`)
    const ad = g.json.additional_data || {}
    const mevcut = ad.common || {}
    if (Object.keys(deger).every((a) => mevcut[a] === deger[a])) continue
    if (Object.keys(deger).some((a) => mevcut[a])) throw new Error(`${code} plandan sonra dolmuş; ${n} yazıldı, durdu`)
    const r = await iste('PUT', `categories/${code}`, {
      code, parent: g.json.parent, additional_data: { ...ad, common: { ...mevcut, ...deger } },
    })
    if (r.durum >= 300) throw new Error(`${code}: ${r.durum} ${JSON.stringify(r.json || r.metin)}; ${n} yazıldı, durdu`)
    // Geri okuma isteğin kendisi düşebilir (hız sınırı ya da geçici hata): yalnız 200 dönen yanıt kıyaslanır.
    let geri
    for (let i = 0; i < 6; i++) {
      geri = await iste('GET', `categories/${code}`)
      if (geri.durum === 200) break
      await bekle(10000)
    }
    if (geri.durum !== 200) throw new Error(`${code}: geri okunamadı (${geri.durum}); ${n + 1} yazıldı, durdu`)
    const tamam = Object.keys(deger).every((a) => geri.json.additional_data?.common?.[a] === deger[a])
      && JSON.stringify(geri.json.additional_data?.locale_specific) === JSON.stringify(ad.locale_specific)
      && geri.json.parent === g.json.parent
    if (!tamam) throw new Error(`${code}: geri okuma farklı; ${n + 1} yazıldı, durdu`)
    n++
  }
  console.log(`yazıldı ${n}/${p.yazilacak.length}`)
}

async function oku(dizin) {
  const p = JSON.parse(fs.readFileSync(path.join(dizin, 'plan.json'), 'utf8'))
  const once = new Map(JSON.parse(fs.readFileSync(path.join(dizin, 'yedek-kategoriler.json'), 'utf8')).map((k) => [k.code, k]))
  const hedef = new Map(p.yazilacak.map((y) => [y.code, y.deger]))
  let uyan = 0
  const fark = []
  for (const k of await tumKategoriler()) {
    const o = once.get(k.code)
    const d = hedef.get(k.code)
    const beklenen = d ? { ...o.additional_data, common: { ...(o.additional_data?.common || {}), ...d } } : o?.additional_data
    const esit = o && k.parent === o.parent
      && JSON.stringify(k.additional_data?.locale_specific) === JSON.stringify(beklenen?.locale_specific)
      && JSON.stringify(k.additional_data?.common?.adres_tr) === JSON.stringify(beklenen?.common?.adres_tr)
      && JSON.stringify(k.additional_data?.common?.adres_en) === JSON.stringify(beklenen?.common?.adres_en)
    if (!esit) fark.push(k.code)
    else if (d) uyan++
  }
  console.log(`geri okuma ${uyan}/${hedef.size} · beklenmeyen fark ${fark.length}${fark.length ? ': ' + fark.join(', ') : ''}`)
  if (fark.length) process.exitCode = 1
}

async function main() {
  const [komut, ...kalan] = process.argv.slice(2)
  const al = (ad) => kalan[kalan.indexOf(ad) + 1]
  const dizin = kalan.includes('--cikti') ? al('--cikti') : null
  if (!dizin) throw new Error('--cikti <klasör> gerekli')
  if (komut === 'plan') return plan(al('--csv'), dizin)
  if (komut === 'yaz') return yaz(dizin)
  if (komut === 'oku') return oku(dizin)
  throw new Error('komut: plan | yaz | oku')
}

module.exports = { csvAyir, planCikar, kodu }

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
