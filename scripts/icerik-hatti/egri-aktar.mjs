#!/usr/bin/env node
/**
 * İÇERİK EĞRİSİ → UNOPIM AKTARIM PLANI (KTL-137) — YALNIZ KURU KOŞU. Bu betikte yazma modu YOKTUR.
 * NİÇİN: bkz. `egri-aktar-kurallar.mjs` başlığı. Yazım; UnoPIM'e `pq_curve_kaynak` özniteliği (ve tam nokta
 * dizisi için alan) eklenince, Recep'in "yaz" sözüyle ve OPS penceresinde ayrı bir betikle yapılır.
 *
 * KULLANIM:
 *   node scripts/icerik-hatti/egri-aktar.mjs --icerik <icerik-veri klasörü> --unopim-skular <skular.json>
 *        [--unopim-egri <egri.json>] [--yeniden-okuma <a.json,b.json>] [--cikti <klasör>]
 *   --unopim-skular : { "VRT-12436": {...}, ... } (UnoPIM yedeğindeki products tablosundan)
 *   --unopim-egri   : { "VRT-12436": { "pq_curve": "[[0, 120], ...]" } } (mevcut 3 noktalı değerler; isteğe bağlı)
 *   --cikti         : plan.json + ozet.json yazılır (varsayılan: yazılmaz, yalnız özet basılır)
 * CIKIS: 0 plan üretildi · 2 önkoşul (dizin/dosya yok, JSON bozuk).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ciftKayitlariBirlestir, ozet, planSatirlari } from './egri-aktar-kurallar.mjs'

const argv = process.argv.slice(2)
const deger = (ad) => {
  const i = argv.indexOf(ad)
  return i >= 0 ? argv[i + 1] : undefined
}
const dur = (mesaj) => {
  console.error(`HATA: ${mesaj}`)
  process.exit(2)
}

const icerikDizin = deger('--icerik')
const skularYol = deger('--unopim-skular')
const egriYol = deger('--unopim-egri')
const cikti = deger('--cikti')
const yenidenYol = deger('--yeniden-okuma')
if (!icerikDizin || !skularYol) dur('--icerik ve --unopim-skular zorunlu')

const oku = (yol, ne) => {
  try {
    return JSON.parse(readFileSync(yol, 'utf8'))
  } catch (e) {
    return dur(`${ne} okunamadı/bozuk: ${yol} (${e.message})`)
  }
}

const skular = oku(skularYol, 'UnoPIM SKU listesi')
const eskiEgri = egriYol ? oku(egriYol, 'UnoPIM mevcut eğri') : {}
/** Virgülle ayrılmış yeniden okuma dosyaları: { aile, kaynak, urunler: { "<anahtar>": { kademe, pq, guven, not } } }. */
const yenidenOkumalar = yenidenYol ? yenidenYol.split(',').map((y) => oku(y, 'yeniden okuma')) : []
for (const y of yenidenOkumalar) {
  if (!y?.aile || typeof y.urunler !== 'object') dur('yeniden okuma dosyasında "aile" ve "urunler" zorunlu')
}

/** İçerik anahtarı → UnoPIM SKU (VRT-, AVE- ya da öneksiz). */
const unopimBul = (anahtar) => {
  for (const onek of ['VRT-', 'AVE-', '']) {
    const sku = onek + anahtar
    if (skular[sku]) return { sku, onceki: eskiEgri[sku]?.pq_curve }
  }
  return undefined
}

let dosyalar
try {
  dosyalar = readdirSync(icerikDizin).filter((d) => d.endsWith('.json')).sort()
} catch (e) {
  dur(`İçerik klasörü okunamadı: ${icerikDizin} (${e.message})`)
}

const bozuk = []
let satirlar = []
for (const d of dosyalar) {
  let veri
  try {
    veri = JSON.parse(readFileSync(join(icerikDizin, d), 'utf8'))
  } catch (e) {
    bozuk.push({ dosya: d, hata: e.message })
    continue
  }
  satirlar.push(...planSatirlari(d, veri, unopimBul, yenidenOkumalar))
}
const birlesik = ciftKayitlariBirlestir(satirlar)
satirlar = birlesik.satirlar
const o = { ...ozet(satirlar), cift_kayitli_sku: birlesik.ciftSkular, bozuk_dosya: bozuk }

if (cikti) {
  mkdirSync(cikti, { recursive: true })
  writeFileSync(join(cikti, 'plan.json'), JSON.stringify(satirlar, null, 1) + '\n')
  writeFileSync(join(cikti, 'ozet.json'), JSON.stringify(o, null, 1) + '\n')
}
console.log(JSON.stringify({ durum: o.durum, toplam: o.toplam, degisecek_mevcut_3_nokta: o.degisecek_mevcut_3_nokta, mevcut_ucu_5yuzden_fazla_degisen: o.mevcut_ucu_5yuzden_fazla_degisen, cift_kayitli_sku: o.cift_kayitli_sku, bozuk_dosya: o.bozuk_dosya.length }, null, 1))
