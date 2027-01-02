#!/usr/bin/env node
/**
 * OPS-832 (OPS emri 23 Aralık, KTL-233): `katalog_ozellik` sözlüğüne 4 teknik anahtarın satırı: frequency_alt_hz (Hz), sec_kwh_m2_yil (kWh/(m²·yıl)), motor_life_h (saat),
 * mounting_height_text (m). Etiketler prototipten ve apps/site `teknik-alanlar.json` ile aynıdır; `birim` sütunu tek dillidir (EN için ayrı birim sütunu yok). Bu satırlar
 * olmadan kuru koşu `frequency_alt_hz` için "katalog_ozellik sözlüğünde olmayan teknik anahtar" hatası verir; sec/motor_life/mounting için de aynı kapı geçerlidir.
 * Yazılan tek tablo katalog_ozellik (4 yeni satır); mevcut satıra dokunulmaz. Veri: `veri/katalog-ozellik-sozluk-832.json`.
 *
 * OPS-ONAY-NO: 832
 * OPS-ONAY-MANIFEST-SHA256: b7286e678b007df65d541544bcf0ef536540bb8ba29162af458711fd67c3f0c9
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (p_tablo katalog_ozellik, anahtar `anahtar`). Varsayılan KURU KOŞU.
 * Yazım: `--yaz --beklenen-ozet <sha256>` + `_ops-onay.mjs` onayı (yalnız OPS penceresinde, Recep "yaz" dedikten sonra). Önceki değer kilidi: anahtar canlıda YOKSA ya da
 * paketle birebir aynıysa yazılır; canlıda farklı değerle varsa hiçbiri yazılmaz.
 * Geri alma: yeni satırlar olduğu için SQL ile (OPS koşar): delete from katalog_ozellik where tenant_id = '<kiracı>' and kaynak = 'design-ozellik-sozlugu' and anahtar in
 * ('frequency_alt_hz','sec_kwh_m2_yil','motor_life_h','mounting_height_text'); silmeden önce bu anahtarlar hiçbir modelde yazılı olmamalıdır (teknik jsonb ayrı).
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-ozellik-sozluk-832.mjs --kiraci <uuid> [--yaz --beklenen-ozet <sha256>]
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { betikIsNo, onayDurumu } from '../db/product-data/_ops-onay.mjs'
import { jsonbEsit } from './jsonb-esit.mjs'

/** Kuru koşu raporu: hata yok, tüm satırlar EKLENİYOR (yeni sözlük satırı), silme yok, mevcut satır güncellenmiyor. */
export function raporDenetle(rapor, beklenenEkle) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== beklenenEkle) h.push(`satır sayısı ${o.toplam}, beklenen ${beklenenEkle}`)
  if ((o.ekle ?? 0) !== beklenenEkle) h.push(`ekle ${o.ekle ?? 0}, beklenen ${beklenenEkle}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.guncelle) h.push(`${o.guncelle} mevcut satır güncelleniyor`)
  return h
}

export const TABLO = 'katalog_ozellik'
const BURASI = dirname(fileURLToPath(import.meta.url))
export const VERI_YOLU = join(BURASI, 'veri', 'katalog-ozellik-sozluk-832.json')
const BETIK = fileURLToPath(import.meta.url)
export const ALANLAR = ['anahtar', 'etiket_tr', 'etiket_en', 'grup', 'birim', 'sira', 'bicim', 'durum', 'kaynak']
const GRUPLAR = ['diger', 'elektrik', 'koruma', 'olcu', 'ortam', 'performans']
const BICIMLER = ['say', 'say1', 'metin']

export const sha = (s) => createHash('sha256').update(s).digest('hex')
export const ozet = (yol = VERI_YOLU) => sha(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
export const veriOku = (yol = VERI_YOLU) => JSON.parse(readFileSync(yol, 'utf8'))

export function paketDenetle(veri = veriOku()) {
  const h = []
  if (veri.is !== 'ops832c') h.push(`is "${veri.is}", ops832c beklenir`)
  const gorulen = new Set()
  for (const s of veri.satirlar) {
    if (Object.keys(s).sort().join() !== [...ALANLAR].sort().join()) h.push(`${s.anahtar}: alanlar ${ALANLAR.join(',')} olmalı`)
    if (gorulen.has(s.anahtar)) h.push(`${s.anahtar}: tekrar`)
    gorulen.add(s.anahtar)
    if (!/^[a-z][a-z0-9_]+$/.test(s.anahtar)) h.push(`${s.anahtar}: anahtar biçimi`)
    if (!GRUPLAR.includes(s.grup)) h.push(`${s.anahtar}: grup ${s.grup} canlı gruplarda yok`)
    if (!BICIMLER.includes(s.bicim)) h.push(`${s.anahtar}: bicim ${s.bicim}`)
    if (!s.etiket_tr || !s.etiket_en) h.push(`${s.anahtar}: etiket TR ve EN dolu olmalı`)
    if (!s.birim) h.push(`${s.anahtar}: birim dolu olmalı (vitrin birimsiz çıkmasın)`)
    if (!Number.isInteger(s.sira) || s.sira <= 0) h.push(`${s.anahtar}: sira`)
    if (s.durum !== 'yayinda') h.push(`${s.anahtar}: durum yayinda olmalı`)
  }
  return h
}

/** Kilit: anahtar canlıda yoksa ya da paketle birebir aynıysa yazılır; farklı değerle varsa durur. */
export function kilit(canli, p = veriOku().satirlar) {
  const h = []
  for (const s of p) {
    const m = canli.filter((x) => x.anahtar === s.anahtar)
    if (m.length > 1) { h.push(`${s.anahtar}: canlıda ${m.length} satır`); continue }
    if (m.length === 1) for (const k of ALANLAR) if (k !== 'anahtar' && !jsonbEsit(m[0][k], s[k])) h.push(`${s.anahtar}: canlıda ${k} "${m[0][k]}", pakette "${s[k]}" (değişmiş, yazılmaz)`)
  }
  return h
}
export const yazilacaklar = (canli, p = veriOku().satirlar) => p.filter((s) => !canli.some((x) => x.anahtar === s.anahtar))

export function yazimOnayi(a, env = process.env, betikYolu = BETIK) {
  if (!a.yaz) return
  const o = ozet()
  if (!a['beklenen-ozet']) throw new Error('YAZIM ONAYI YOK (--beklenen-ozet <sha256> zorunlu: OPS kartta onaylanan paket özetini verir)')
  if (a['beklenen-ozet'] !== o) throw new Error('YAZIM ONAYI YOK (verilen --beklenen-ozet bu paketin özetiyle eşleşmiyor: onaylanan paket değil)')
  const d = onayDurumu(['--apply'], env, undefined, { isNo: betikIsNo(betikYolu) })
  if (!d.izin) throw new Error(`YAZIM ONAYI YOK (${d.sebep}): canlı yazım yalnız OPS penceresinde, Recep "yaz" dedikten sonra koşulur`)
  if (d.yol === 'anahtar') return
  const baslik = /^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(readFileSync(betikYolu, 'utf8'))?.[1]
  if (!baslik || baslik !== o) throw new Error('YAZIM ONAYI YOK (paket onaylı değil: veri dosyası özeti başlıktaki OPS-ONAY-MANIFEST-SHA256 ile eşleşmiyor; yeni içerik yeni onay ister)')
}

const DEGERLI = ['kiraci', 'beklenen-ozet']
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

/** Yazım sonrası: paket satırları canlıda birebir; paket dışı satır sayısı değişmedi. */
export function sonDenetim(once, sonra, p = veriOku().satirlar) {
  const h = []
  const beklenen = once.length + yazilacaklar(once, p).length
  if (sonra.length !== beklenen) h.push(`tablo satır sayısı ${sonra.length}, beklenen ${beklenen}`)
  for (const s of p) {
    const m = sonra.find((x) => x.anahtar === s.anahtar)
    if (!m) { h.push(`${s.anahtar}: yazılmamış`); continue }
    for (const k of ALANLAR) if (!jsonbEsit(m[k], s[k])) h.push(`${s.anahtar}: ${k} beklenen değerde değil`)
  }
  for (const e of once) {
    const y = sonra.find((x) => x.id === e.id)
    if (!y) { h.push(`${e.anahtar}: satır yok`); continue }
    for (const k of Object.keys(e)) if (k !== 'updated_at' && !jsonbEsit(e[k], y[k])) h.push(`${e.anahtar}: beklenmeyen değişiklik (${k})`)
  }
  return h
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, yaz } = a
  if (!kiraci) throw new Error('Kullanım: --kiraci <uuid> [--yaz --beklenen-ozet <sha256>]')
  const ph = paketDenetle()
  if (ph.length) throw new Error(`PAKET TUTARSIZ\n  ${ph.join('\n  ')}`)
  yazimOnayi(a)
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''} ${g?.details ?? ''}`)
    return g
  }
  const oku = () => istek(`${TABLO}?select=*&tenant_id=eq.${encodeURIComponent(kiraci)}&order=anahtar&limit=1000`)
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', { method: 'POST', body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }) })

  const p = veriOku().satirlar
  const once = await oku()
  const k = kilit(once, p)
  if (k.length) throw new Error(`ÖNCEKİ DEĞER KİLİDİ (hiçbiri yazılmaz)\n  ${k.join('\n  ')}`)
  console.log(`Paket özeti (OPS-ONAY-MANIFEST-SHA256): ${ozet()}`)
  const yazilacak = yazilacaklar(once, p)
  console.log(`HEDEF: ${p.length} sözlük satırı (canlıda olmayan: ${yazilacak.length}) · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  if (!yazilacak.length) return console.log('Satırlar zaten canlıda; hiçbir şey yazılmadı.')
  const kuru = await yukle(yazilacak, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, yazilacak.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')
  let sonuc
  try {
    sonuc = await yukle(yazilacak, false)
    const sonra = await oku()
    const son = sonDenetim(once, sonra, p)
    if (son.length) throw new Error(`YAZILDI ama son denetim uyarıyor\n  ${son.join('\n  ')}`)
  } catch (e) {
    throw new Error(`${e.message}\nDİKKAT: satırlar YAZILMIŞ OLABİLİR. Önce --yaz olmadan yeniden koşup mevcut durumu okuyun.`)
  }
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(sonuc.ozet)} · yalnız yeni sözlük satırları eklendi.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
