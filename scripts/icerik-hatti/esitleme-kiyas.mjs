#!/usr/bin/env node
/**
 * EŞİTLEME KIYASI — Design İçerik ↔ UnoPIM karşılaştırmasının nereden yeniden başlayacağını söyler (KTL-114).
 *
 * Girdi:
 *   1. Design İçerik'in güncel dosya listesi (JSON dizi: [{ path, size, sha256 }]); OPS taşınan projeden üretir.
 *   2. docs/defter/katalog-unopim-icerik.md içindeki "Eşitleme kaydı" tablosu (ESITLEME işaretleri arası).
 * Çıktı: yeniden ölçülecek seriler. Bir seri yeniden ölçülür, eğer:
 *   - Design veri dosyasının sha256'sı tablodakinden farklıysa ya da dosya listede yoksa,
 *   - durumu kapalı değilse (AÇIK, YAZIM BEKLİYOR, ÖLÇÜLMEDİ),
 *   - listede tabloda olmayan yeni bir seri veri dosyası (project/<ad>-veri-<tarih>.json) varsa.
 * Kapalı durum: EŞİT ya da KARARLA KAPALI (fark var ama OPS kararıyla yazım/düzeltme gerekmiyor; KTL-119).
 * Kapalı ve sha'sı değişmemiş seri yeniden ölçülmez; sha değişirse karar da yeniden ölçülür.
 *
 * Salt okur; ağa, UnoPIM'e, veritabanına çıkmaz.
 * Kullanım: node scripts/icerik-hatti/esitleme-kiyas.mjs <dosya-listesi.json> [defter.md]
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const ISARET_BASLA = '<!-- ESITLEME:BASLA -->'
export const ISARET_BITIS = '<!-- ESITLEME:BITIS -->'
const VERI_DOSYASI = /^project\/([^/]+-veri-\d{4}-\d{2}-\d{2}\.json)$/
/** Yeniden ölçüm gerektirmeyen durumlar (satırın başı). */
export const KAPALI_DURUMLAR = ['EŞİT', 'KARARLA KAPALI']
export const kapali = (durum) => KAPALI_DURUMLAR.some((k) => durum.startsWith(k))

/** Dosya listesi iki biçimde gelir: düz dizi ya da { surum, dosya, files: [...] } (OPS i-3 listesi). */
export function listeOku(ham) {
  const liste = Array.isArray(ham) ? ham : ham?.files
  if (!Array.isArray(liste)) throw new Error('dosya listesi dizi ya da { files: [...] } olmalı')
  return liste
}

/** Defter metninden eşitleme tablosunu okur: [{ seri, dosya, sha, durum }] */
export function tabloOku(defter) {
  const a = defter.indexOf(ISARET_BASLA)
  const b = defter.indexOf(ISARET_BITIS)
  if (a < 0 || b < a) throw new Error('eşitleme tablosu işaretleri bulunamadı')
  return defter.slice(a + ISARET_BASLA.length, b).split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*(Seri|-)/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((h) => h.trim()))
    .map((h) => ({ seri: h[0], dosya: h[1], sha: h[2], durum: h[7] ?? '' }))
}

/** Yeniden ölçülecek serileri sebebiyle döner. */
export function yenidenOlculecek(tablo, dosyaListesi) {
  const sha = new Map()
  for (const x of dosyaListesi) {
    const m = VERI_DOSYASI.exec(x.path)
    if (m) sha.set(m[1], x.sha256)
  }
  const sonuc = []
  const bilinen = new Set()
  for (const r of tablo) {
    if (r.dosya && r.dosya !== '—') bilinen.add(r.dosya)
    if (!kapali(r.durum)) { sonuc.push({ seri: r.seri, sebep: 'durum: ' + r.durum }); continue }
    const guncel = sha.get(r.dosya)
    if (!guncel) sonuc.push({ seri: r.seri, sebep: 'Design veri dosyası listede yok: ' + r.dosya })
    else if (!guncel.startsWith(r.sha)) sonuc.push({ seri: r.seri, sebep: 'sha değişti: ' + r.sha + ' → ' + guncel.slice(0, r.sha.length) })
  }
  for (const f of [...sha.keys()].sort()) if (!bilinen.has(f)) sonuc.push({ seri: '(yeni)', sebep: 'tabloda olmayan veri dosyası: ' + f })
  return sonuc
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [liste, defterYolu = 'docs/defter/katalog-unopim-icerik.md'] = process.argv.slice(2)
  if (!liste) { console.error('kullanım: node scripts/icerik-hatti/esitleme-kiyas.mjs <dosya-listesi.json> [defter.md]'); process.exit(2) }
  const tablo = tabloOku(readFileSync(defterYolu, 'utf8'))
  const s = yenidenOlculecek(tablo, listeOku(JSON.parse(readFileSync(liste, 'utf8'))))
  for (const x of s) console.log(x.seri + '\t' + x.sebep)
  console.log(`tabloda ${tablo.length} seri; yeniden ölçülecek ${s.length}; ölçülmeyecek (EŞİT ya da KARARLA KAPALI, sha aynı) ${tablo.length - s.filter((x) => x.seri !== '(yeni)').length}`)
}
