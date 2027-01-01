#!/usr/bin/env node
/**
 * KTL-398 / OPS-1018: yedi CA MD modelini (VRT-16107, 16108, 16109, 16153, 16155, 16156, 16157) yeni sitede TASLAĞA çeker
 * (Mevzuat MVZ-46: Vortice "yalnız AB dışı pazar" ibaresi; Türkiye'de satış yolu kapatılır, geri açma yazılı beyana bağlı).
 * `katalog_model.durum` yayinda → taslak. `--aile` ile serinin kendisi de (vortice-vort-commercial-in-line-circular) taslağa çekilir:
 * seri yalnız bu yedi modelden oluşur. Başka kolon ve satır DEĞİŞMEZ; silme, ekleme yok. Eski sitenin `products.status` değişimi
 * ayrı SQL'dir (`scripts/db/product-data/ktl398-ca-md-taslaga-cek.sql`).
 * Sıra: taslağa çekerken önce modeller, sonra aile; geri alırken önce aile, sonra modeller (yayında model yayında ebeveyn ister).
 *
 * Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413). Varsayılan KURU KOŞU; `--yaz` yalnız OPS'ta, Recep "yaz" dedikten sonra ve
 * REHBER bağı çözüldükten sonra (eski sitede yazilar.ts:881 ve yeni sitede kanal-tipi-fan-nedir-nerede-kullanilir yazısı seriyi anıyor).
 * Geri alma: `--yaz` koşusu yedek-taslaga-cek-<damga>.json üretir; `--geri-al <yedek.json>` önceki durumu aynen geri yazar ve okuyup doğrular.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-taslaga-cek.mjs --kiraci <uuid> --cikti <dizin> [--aile] [--yaz] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const AILE_KODU = 'vortice-vort-commercial-in-line-circular'
export const SKULAR = ['VRT-16107', 'VRT-16108', 'VRT-16109', 'VRT-16153', 'VRT-16155', 'VRT-16156', 'VRT-16157']
export const HEDEF = 'taslak'

/** Saf: canlı durumdan adım planı. Yedi modelin tamamı ve aile canlıda olmalı ve yayında olmalı; yoksa hata listesi döner. */
export function planKur(modeller, aile, { aileDahil = false } = {}) {
  const hatalar = []
  for (const s of SKULAR) {
    const m = modeller.find((x) => x.sku === s)
    if (!m) hatalar.push(`${s}: canlıda yok`)
    else if (m.durum !== 'yayinda') hatalar.push(`${s}: durum ${m.durum}, beklenen yayinda`)
  }
  if (modeller.some((m) => !SKULAR.includes(m.sku))) hatalar.push('beklenmeyen model listeye girdi')
  if (aileDahil) {
    if (!aile) hatalar.push(`${AILE_KODU}: canlıda yok`)
    else if (aile.durum !== 'yayinda') hatalar.push(`${AILE_KODU}: durum ${aile.durum}, beklenen yayinda`)
  }
  const adimlar = [{ ad: 'model', tablo: 'katalog_model', satirlar: SKULAR.map((sku) => ({ sku, durum: HEDEF })) }]
  if (aileDahil) adimlar.push({ ad: 'aile', tablo: 'katalog_aile', satirlar: [{ kod: AILE_KODU, durum: HEDEF }] })
  return { hatalar, adimlar }
}

/** Saf: yedekten geri alma adımları (ters sıra: önce aile, sonra modeller). */
export function geriAlmaPlani(yedek) {
  const adimlar = []
  if (yedek.aile) adimlar.push({ ad: 'aile', tablo: 'katalog_aile', satirlar: [{ kod: yedek.aile.kod, durum: yedek.aile.durum }] })
  adimlar.push({ ad: 'model', tablo: 'katalog_model', satirlar: yedek.modeller.map((m) => ({ sku: m.sku, durum: m.durum })) })
  return adimlar
}

/** Kuru koşu raporu: yalnız güncelleme, silme/ekleme yok, yalnız `durum` kolonu değişir. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !['durum', 'kod', 'sku'].includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: durum dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al']
export function argumanlar(argv) {
  const a = { yaz: false, aile: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz' || ad === 'aile') { a[ad] = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  const { kiraci, cikti, yaz } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--aile] [--yaz] [--geri-al <yedek.json>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(30000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (tablo, satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: tablo, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  const k = encodeURIComponent(kiraci)
  const aile = (await istek(`katalog_aile?select=id,kod,durum&tenant_id=eq.${k}&kod=eq.${AILE_KODU}`))[0]
  const modeller = await istek(`katalog_model?select=sku,durum&tenant_id=eq.${k}&sku=in.(${SKULAR.join(',')})&order=sku`)
  const geriAl = a['geri-al']
  let adimlar
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.kiraci !== kiraci || !Array.isArray(y.modeller)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    adimlar = geriAlmaPlani(y)
  } else {
    const p = planKur(modeller, aile, { aileDahil: a.aile })
    if (p.hatalar.length) throw new Error(`ÖN KOŞUL REDDEDİLDİ\n  ${p.hatalar.join('\n  ')}`)
    adimlar = p.adimlar
  }
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${adimlar.map((d) => `${d.ad} ${d.satirlar.length}`).join(' + ')} · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const hata = []
  for (const d of adimlar) {
    const r = await yukle(d.tablo, d.satirlar, true)
    console.log(`RPC kuru koşu ${d.ad}: ${JSON.stringify(r.ozet)}`)
    hata.push(...raporDenetle(r, d.satirlar.length))
  }
  if (hata.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${hata.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-taslaga-cek-${damga}.json`)
  if (!geriAl) writeFileSync(yedek, JSON.stringify({ kiraci, aile: a.aile ? { kod: aile.kod, durum: aile.durum } : null, modeller }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const sonuc = []
  for (const d of adimlar) sonuc.push(await yukle(d.tablo, d.satirlar, false))
  writeFileSync(join(cikti, `yazim-taslaga-cek-${damga}.json`), JSON.stringify(sonuc, null, 1))
  const sonraM = await istek(`katalog_model?select=sku,durum&tenant_id=eq.${k}&sku=in.(${SKULAR.join(',')})`)
  const sonraA = (await istek(`katalog_aile?select=kod,durum&tenant_id=eq.${k}&kod=eq.${AILE_KODU}`))[0]
  const beklM = Object.fromEntries((adimlar.find((d) => d.ad === 'model')?.satirlar ?? []).map((s) => [s.sku, s.durum]))
  const beklA = adimlar.find((d) => d.ad === 'aile')?.satirlar[0]?.durum
  const yanlis = sonraM.filter((m) => beklM[m.sku] !== m.durum).map((m) => m.sku)
  if (beklA && sonraA?.durum !== beklA) yanlis.push(AILE_KODU)
  if (yanlis.length) throw new Error(`YAZILDI ama istenen durumda değil: ${yanlis.join(', ')} (yedek: ${yedek})`)
  console.log(`YAZILDI ve doğrulandı: ${adimlar.map((d) => d.ad).join(' + ')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
