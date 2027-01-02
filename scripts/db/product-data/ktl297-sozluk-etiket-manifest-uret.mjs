#!/usr/bin/env node
/**
 * KTL-297 (onay 903) · Sözlük etiket paketi manifest üreticisi. Canlıyı yalnız OKUR (katalog_ozellik, katalog_ozellik_grup); yazmaz.
 * Kaynak: prototip `assets/veri/teknik-alanlar-2026-11-03.json`. Yalnız onaylı çakışmasız anahtarlar (IZINLI_ANAHTAR) ve "olcu" grubu.
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl297-sozluk-etiket-manifest-uret.mjs --prototip <teknik-alanlar json>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { IZINLI_ANAHTAR, ONAYLI_KIRACI, manifestIhlalleri } from './ktl297-sozluk-etiket-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const PROTO = argv[argv.indexOf('--prototip') + 1]
if (argv.indexOf('--prototip') < 0 || !PROTO) { console.error('Kullanım: --prototip <teknik-alanlar-2026-11-03.json>'); process.exit(2) }
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !anahtar) { console.error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli'); process.exit(2) }
const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}` }
const oku = async (q) => { const r = await fetch(`${url}/rest/v1/${q}&tenant_id=eq.${ONAYLI_KIRACI}`, { headers: baslik }); if (!r.ok) throw new Error(`${q}: HTTP ${r.status}`); return r.json() }

const proto = JSON.parse(readFileSync(PROTO, 'utf8'))
const ozellik = await oku('katalog_ozellik?select=anahtar,etiket_tr,etiket_en&limit=1000')
const grup = await oku('katalog_ozellik_grup?select=kod,etiket_tr,etiket_en&limit=100')
const degisiklikler = []
const kaynakAd = 'prototip teknik-alanlar-2026-11-03.json (Recep 11-03 HVAC teknik alan sözlüğü)'
for (const k of IZINLI_ANAHTAR) {
  const a = Object.entries(proto.alanlar).find(([, v]) => [...(v.db ?? []), ...(v.dbEs ?? [])].includes(k))
  if (!a) throw new Error(`${k}: prototip sözlüğünde yok`)
  const paylasan = [...(a[1].db ?? []), ...(a[1].dbEs ?? [])]
  if (paylasan.length !== 1) throw new Error(`${k}: prototip alanı ${a[0]} birden çok anahtara bağlı (${paylasan.join(', ')}); çakışmasız küme değil`)
  const c = ozellik.find((x) => x.anahtar === k)
  if (!c) throw new Error(`${k}: canlı sözlükte yok`)
  for (const [alan, deger] of [['etiket_tr', a[1].tr], ['etiket_en', a[1].en]]) if (c[alan] !== deger) degisiklikler.push({ tablo: 'katalog_ozellik', anahtar: k, alan, onceki: c[alan], deger, kaynak: `${kaynakAd}, alan "${a[0]}"` })
}
const olcu = grup.find((g) => g.kod === 'olcu')
const [pTr, pEn] = proto.gruplar.boyut
for (const [alan, deger] of [['etiket_tr', pTr], ['etiket_en', pEn]]) if (olcu[alan] !== deger) degisiklikler.push({ tablo: 'katalog_ozellik_grup', anahtar: 'olcu', alan, onceki: olcu[alan], deger, kaynak: `${kaynakAd}, grup "boyut"` })
// çakışma: yeni adlar sözlükteki (değişmeyen dahil) başka bir anahtarın adıyla aynı olmamalı
const sonrasi = new Map(ozellik.map((o) => [o.anahtar, { ...o }]))
for (const d of degisiklikler.filter((x) => x.tablo === 'katalog_ozellik')) sonrasi.get(d.anahtar)[d.alan] = d.deger
for (const alan of ['etiket_tr', 'etiket_en']) {
  const g = new Map()
  for (const o of sonrasi.values()) (g.get(o[alan].trim().toLowerCase()) ?? g.set(o[alan].trim().toLowerCase(), []).get(o[alan].trim().toLowerCase())).push(o.anahtar)
  const cakisan = [...g].filter(([, ks]) => ks.length > 1 && ks.some((x) => degisiklikler.some((d) => d.anahtar === x && d.alan === alan)))
  if (cakisan.length) throw new Error(`ÇAKIŞMA (${alan}): ${cakisan.map(([ad, ks]) => `"${ad}" ← ${ks.join(' + ')}`).join('; ')}`)
}
const manifest = {
  paket: 'ktl297-sozluk-etiket',
  kart: 'KTL-297',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip assets/veri/teknik-alanlar-2026-11-03.json (Recep 11-03 HVAC teknik alan sözlüğü). Yalnız prototipte tek anahtara bağlı alanlar; çok anahtarlı etiketler sözlükte değişmez (birleştirme kuralı Ürün kodunda). Yalnız etiket_tr / etiket_en değişir.',
  kaynak_dosyalar: [{ yol: PROTO.replace(/\\/g, '/'), sha256: dosyaOzeti(PROTO) }],
  beklenen: { ozellik: degisiklikler.filter((d) => d.tablo === 'katalog_ozellik').length, grup: degisiklikler.filter((d) => d.tablo === 'katalog_ozellik_grup').length },
  degisiklikler,
}
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl297-sozluk-etiket-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
console.log(`manifest yazıldı: ${manifest.beklenen.ozellik} özellik etiketi (${new Set(degisiklikler.filter((d) => d.tablo === 'katalog_ozellik').map((d) => d.anahtar)).size} anahtar), ${manifest.beklenen.grup} grup etiketi`)
