#!/usr/bin/env node
/**
 * KATALOG · İçerik eğrisi → YEREL UnoPIM yazımı (KTL-137/KTL-138). Hedef: localhost:8000 (canlı siteye ve canlı veritabanına ÇIKMAZ).
 * Girdi: egri-aktar.mjs'in plan.json'u; yalnız durum="hazir" satırlar yazılır (8 şüpheli ve çift kayıt "bekliyor/cift-kayit": yazılmaz).
 *
 * Alanlar (values.common): pq_curve (metin), pq_curve_kaynak (kitapcik_grafik), pq_curve_kaynak_ref (dosya + sayfa metni, ≤250 karakter).
 * GÜVENCE (ders: UnoPIM PUT values.common'ı TAMAMEN değiştirir):
 *   1. GET ile tam ürün okunur ve yedek dosyasına yazılır (yazımdan ÖNCE).
 *   2. Tüm values klonlanır, yalnız üç alan birleştirilir, tamamı PUT edilir.
 *   3. Yazımdan sonra GET: üç alan hedefle birebir VE ürün (üç alan + updated_at dışında) yazımdan öncekiyle BİREBİR aynı olmalı;
 *      değilse DUR (ilk hatada durur, kalanı yazılmaz).
 *   4. 429'da bekler ve yeniden dener; yalnız 404 "yok" sayılır.
 * Kullanım: node egri-unopim-yaz.mjs --plan <plan.json> --yedek <yedek.json> [--sadece VRT-1] [--uygula]   (--uygula yoksa KURU KOŞU:
 *   yalnız okur ve yedekler, hiçbir şey yazmaz). Çıkış: 0 temiz · 1 doğrulama/yazım hatası · 2 girdi hatası.
 * Sır: API anahtarı C:/tmp/pim-unopim/.sirlar/api-anahtari.json'dan okunur (UNOPIM_SIR ile değişir), ASLA basılmaz.
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

import { ALANLAR, ETIKETLER, hedefDisi, refMetni } from './egri-unopim-yaz-kurallar.mjs'

const require = createRequire(import.meta.url)
const KOK = process.env.UNOPIM_KOK || 'http://localhost:8000'
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(KOK)) {
  console.error(`DUR: UNOPIM_KOK yalnız yerel adres olabilir (${KOK}).`)
  process.exit(2)
}
const arg = (a) => process.argv.includes(a)
const val = (a) => { const i = process.argv.indexOf(a); return i > -1 ? process.argv[i + 1] : null }
const PLAN = val('--plan')
const YEDEK = val('--yedek')
const SADECE = val('--sadece')
const UYGULA = arg('--uygula')
if (!PLAN || !YEDEK) { console.error('--plan ve --yedek zorunlu'); process.exit(2) }

const bekle = (ms) => new Promise((r) => setTimeout(r, ms))

let jeton = null
async function token() {
  if (jeton) return jeton
  const sir = require(process.env.UNOPIM_SIR || 'C:/tmp/pim-unopim/.sirlar/api-anahtari.json')
  const r = await fetch(`${KOK}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ grant_type: 'password', ...sir }) })
  if (!r.ok) throw new Error(`token ${r.status}`)
  jeton = (await r.json()).access_token
  return jeton
}
async function api(method, yol, govde) {
  for (let d = 0; d < 12; d++) {
    await bekle(400)
    const r = await fetch(`${KOK}${yol}`, { method, headers: { authorization: `Bearer ${await token()}`, accept: 'application/json', ...(govde ? { 'content-type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined })
    if (r.status !== 429) return r
    await bekle(5000 * (d + 1))
  }
  throw new Error('429 aşılamadı')
}

async function main() {
  const plan = JSON.parse(fs.readFileSync(PLAN, 'utf8'))
  const satirlar = (Array.isArray(plan) ? plan : plan.satirlar).filter((s) => s.durum === 'hazir' && (!SADECE || s.sku === SADECE))
  if (!satirlar.length) { console.error('hazır satır yok'); process.exit(2) }
  for (const s of satirlar) if (!ETIKETLER.includes(s.pq_curve_kaynak) || !s.pq_curve) { console.error(`girdi hatası: ${s.sku} etiket/eğri geçersiz`); process.exit(2) }
  fs.mkdirSync(path.dirname(path.resolve(YEDEK)), { recursive: true })
  const yedek = fs.existsSync(YEDEK) ? JSON.parse(fs.readFileSync(YEDEK, 'utf8')) : { tarih: new Date().toISOString(), not: 'Yazım ÖNCESİ tam ürün temsili (GET products/<sku>). Geri alma: values.common içindeki üç eğri alanını yedektekine çevir (yoksa sil).', urunler: {} }
  const rapor = []
  for (const s of satirlar) {
    const g = await api('GET', `/api/v1/rest/products/${encodeURIComponent(s.sku)}`)
    if (g.status === 404) { rapor.push({ sku: s.sku, durum: 'unopimde-yok' }); continue }
    if (!g.ok) { rapor.push({ sku: s.sku, durum: 'okunamadi', http: g.status }); console.log(s.sku, 'okunamadı', g.status, 'DUR'); break }
    const once = await g.json()
    if (!yedek.urunler[s.sku]) yedek.urunler[s.sku] = once
    const hedef = { pq_curve: s.pq_curve, pq_curve_kaynak: s.pq_curve_kaynak, pq_curve_kaynak_ref: refMetni(s.kaynak_metni) }
    const mevcut = once.values?.common ?? {}
    const zatenHedef = ALANLAR.every((a) => mevcut[a] === hedef[a])
    if (!UYGULA) { rapor.push({ sku: s.sku, durum: zatenHedef ? 'kuru-degisiklik-yok' : 'kuru-yazilacak', yazim_turu: mevcut.pq_curve ? 'uzerine-yaz' : 'bos-doldur', ailede_alan_var: true }); continue }
    if (zatenHedef) { rapor.push({ sku: s.sku, durum: 'degisiklik-yok' }); continue }
    fs.writeFileSync(YEDEK, JSON.stringify(yedek))
    const v = JSON.parse(JSON.stringify(once.values))
    v.common = { ...(v.common || {}), ...hedef }
    const govde = { sku: s.sku, parent: once.parent ?? null, family: once.family, additional: once.additional ?? null, status: once.status, values: v }
    const p = await api('PUT', `/api/v1/rest/products/${encodeURIComponent(s.sku)}`, govde)
    if (!p.ok) { rapor.push({ sku: s.sku, durum: 'yazim-hatasi', http: p.status, govde: (await p.text()).slice(0, 300) }); console.log(s.sku, 'yazım hatası', p.status, 'DUR'); break }
    const sonra = await (await api('GET', `/api/v1/rest/products/${encodeURIComponent(s.sku)}`)).json()
    const geri = ALANLAR.every((a) => sonra.values?.common?.[a] === hedef[a])
    const temiz = hedefDisi(once) === hedefDisi(sonra)
    rapor.push({ sku: s.sku, durum: 'yazildi', geriOkumaEslesti: geri, hedefDisiDegismedi: temiz })
    if (!geri || !temiz) { console.log(s.sku, 'DOĞRULAMA BAŞARISIZ (geri okuma ya da hedef dışı alan), DUR'); break }
  }
  fs.writeFileSync(YEDEK, JSON.stringify(yedek))
  const sayim = rapor.reduce((a, r) => { a[r.durum] = (a[r.durum] || 0) + 1; return a }, {})
  const yazimTuru = rapor.reduce((a, r) => { if (r.yazim_turu) a[r.yazim_turu] = (a[r.yazim_turu] || 0) + 1; return a }, {})
  fs.writeFileSync(YEDEK.replace(/\.json$/, '') + (UYGULA ? '-rapor.json' : '-kuru-rapor.json'), JSON.stringify({ tarih: new Date().toISOString(), rapor }, null, 1))
  console.log(UYGULA ? 'YAZIM' : 'KURU KOŞU', '| hedef', satirlar.length, '|', JSON.stringify(sayim), JSON.stringify(yazimTuru))
  const kotu = rapor.some((r) => ['yazim-hatasi', 'okunamadi'].includes(r.durum) || r.geriOkumaEslesti === false || r.hedefDisiDegismedi === false)
  process.exit(kotu ? 1 : 0)
}

main().catch((e) => { console.error(String(e)); process.exit(1) })
