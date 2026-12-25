/**
 * Onaylı düzeltme kapısı (KTL-282 dersi): bir düzeltme paketinin hedefi, canlıya DAHA ÖNCE onaylı bir düzeltmeyle bilerek yazılmış değeri geri çeviremez.
 * Kural: hedef hücrenin canlıdaki değeri (`eski`) önceki bir onaylı düzeltmenin yazdığı değerse VE yeni hedef o değerden farklıysa hücre ENGELLİDİR.
 * Önceki düzeltmeler üç yerden okunur (hepsi bu klasördedir; yeni düzeltme manifesti eklenince kendiliğinden kapsanır):
 *   1) `*manifest*.json` içindeki `satirlar` ve `model_teknik` dizileri: {sku, alan, yeni|deger};
 *   2) `../../icerik-hatti/veri/katalog-model-ip-lineo.json` (KTL-230/OPS-827: anahtar `IPxx` = sku listesi, alan ip_rating);
 *   3) EK_KAYITLAR: manifesti olmayan SQL/betik düzeltmeleri (KTL-71 H AD voltajı).
 * SAF kısım (`onayliKayitlar`, `hedefEngeli`) ağa ve dosyaya çıkmaz; dosya okuyan `klasordenOku` ayrıdır.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { degerEsit } from './hucre-kurallari.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const IP_DOSYASI = join(BURASI, '..', '..', 'icerik-hatti', 'veri', 'katalog-model-ip-lineo.json')

/** Manifesti olmayan onaylı düzeltmeler. KTL-71: Air Door H AD T üç modelde voltage_v 400 → 380 (iki föy baskısı 380 V). */
export const EK_KAYITLAR = [
  ...['VRT-65156', 'VRT-65157', 'VRT-65158'].map((sku) => ({ sku, alan: 'voltage_v', deger: 380, kaynak: 'ktl71-h-ad-voltaj-duzelt.sql (KTL-71, föy 189461 s.6)' })),
]

const satirlar = (m) => [...(Array.isArray(m?.satirlar) ? m.satirlar : []), ...(Array.isArray(m?.model_teknik) ? m.model_teknik : [])]

/** manifestler: [{ad, json}] · ipJson: katalog-model-ip-lineo.json içeriği ya da null · dönüş: [{sku, alan, deger, kaynak}] */
export function onayliKayitlar(manifestler, ipJson = null) {
  const o = [...EK_KAYITLAR]
  for (const { ad, json } of manifestler) {
    for (const s of satirlar(json)) {
      const deger = s && 'yeni' in s ? s.yeni : s?.deger
      if (typeof s?.sku === 'string' && typeof s?.alan === 'string' && deger !== undefined && deger !== null) o.push({ sku: s.sku, alan: s.alan, deger, kaynak: ad })
    }
  }
  if (ipJson && typeof ipJson === 'object') {
    for (const [anahtar, liste] of Object.entries(ipJson)) {
      if (/^IP[0-9X]{2}$/.test(anahtar) && Array.isArray(liste)) for (const sku of liste) o.push({ sku, alan: 'ip_rating', deger: anahtar, kaynak: 'katalog-model-ip-lineo.json (KTL-230, OPS-827)' })
    }
  }
  return o
}

/** hedef: {sku, alan, eski (canlıdaki değer), deger (yazılmak istenen)} · dönüş: {engelli, sebep} */
export function hedefEngeli(kayitlar, hedef) {
  for (const k of kayitlar) {
    if (k.sku !== hedef.sku || k.alan !== hedef.alan) continue
    if (degerEsit(k.deger, hedef.eski) && !degerEsit(k.deger, hedef.deger)) {
      return { engelli: true, sebep: `${hedef.sku}.${hedef.alan}: canlı ${JSON.stringify(hedef.eski)} daha önce onaylı düzeltmeyle yazılmış (${k.kaynak}); hedef ${JSON.stringify(hedef.deger)} bunu geri çevirir` }
    }
  }
  return { engelli: false, sebep: null }
}

/** Paketin tüm hedeflerini denetler. Dönüş: ihlal metinleri (boş dizi = temiz). */
export function onayliDuzeltmeIhlalleri(kayitlar, hedefler) {
  return hedefler.map((h) => hedefEngeli(kayitlar, h)).filter((r) => r.engelli).map((r) => r.sebep)
}

/** Dosya okuyan kısım: product-data klasöründeki tüm `*manifest*.json` + ip dosyası. */
export function klasordenOku(klasor = BURASI, ipDosyasi = IP_DOSYASI) {
  const manifestler = readdirSync(klasor)
    .filter((f) => /manifest/.test(f) && f.endsWith('.json'))
    .map((ad) => ({ ad, json: JSON.parse(readFileSync(join(klasor, ad), 'utf8')) }))
  let ipJson = null
  try { ipJson = JSON.parse(readFileSync(ipDosyasi, 'utf8')) } catch { ipJson = null }
  return onayliKayitlar(manifestler, ipJson)
}
