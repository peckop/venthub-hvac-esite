#!/usr/bin/env node
/**
 * KTL-129 · Design adres.json → { sku: { slug_tr, slug_en } } (unopim-donustur.mjs --adres girdisi).
 * Yalnız okur ve depo dışı bir dosyaya yazar; ağ, DB ve UnoPIM yok.
 *
 * Kullanım: node scripts/icerik-hatti/adres-haritasi-oku.mjs --girdi <adres.json> --cikti <harita.json>
 * Çıkış: 0 = hatasız; 1 = bazı kayıtlar reddedildi (hata listesi stderr'de, harita yine yazılır);
 *        2 = girdi okunamadı ya da biçim tanınmadı (ÖLÇÜLEMEDİ, çıktı yazılmaz).
 * Kurallar: adres-haritasi-kurallar.mjs.
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { adresHaritasi } from './adres-haritasi-kurallar.mjs'

function arguman(ad) {
  const i = process.argv.indexOf(`--${ad}`)
  return i > -1 ? process.argv[i + 1] : null
}

const girdi = arguman('girdi')
const cikti = arguman('cikti')
if (!girdi || !cikti) {
  console.error('ÖLÇÜLEMEDİ: --girdi ve --cikti zorunlu')
  process.exit(2)
}

let sonuc
try {
  sonuc = adresHaritasi(JSON.parse(readFileSync(girdi, 'utf8')))
} catch (hata) {
  console.error(`ÖLÇÜLEMEDİ: ${hata.message}`)
  process.exit(2)
}

writeFileSync(cikti, JSON.stringify(sonuc.harita, null, 1))
console.log(`model: ${Object.keys(sonuc.harita).length} · reddedilen: ${sonuc.hatalar.length}`)
for (const h of sonuc.hatalar) console.error(`RED ${h.sku ?? '-'}: ${h.ayrinti}`)
process.exit(sonuc.hatalar.length ? 1 : 0)
