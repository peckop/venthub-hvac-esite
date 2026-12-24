/**
 * KTL-275 (OPS-891) · Yangın dayanımı: prototip `teknik-degerler-2026-11-03.json` `d[sku].yangin` ("F400/120", "F300/120") → canlı `katalog_model.teknik.fire_rating`.
 * SAF kurallar (ağ yok, dosya yok; testli). Yazıcı `ktl275-yangin-yaz.mjs`, veri `ktl275-yangin-manifest.json`. Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238'in kurallarıdır (aynen içe aktarılır). `fire_rating` sözlükte vardır; sözlük satırı yok.
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
/** Bu pakette sözlük satırı eklenmez; yazıcıdaki sözlük adımı boş kalır. */
export const SOZLUK_ALANLARI = ['anahtar', 'etiket_tr', 'etiket_en', 'grup', 'birim', 'sira', 'bicim', 'durum', 'kaynak']
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** Yazılabilen anahtar ve biçim: "F" + 3 hane (sıcaklık °C) + "/" + dakika (24 Aralık ölçümü: F400/120 ve F300/120). */
export const ALAN = 'fire_rating'
export const BICIM = /^F\d{3}\/\d{2,3}$/
export const BEKLENEN_DEGER = 37
export const BEKLENEN_DAGILIM = { 'F400/120': 27, 'F300/120': 10 }
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (Array.isArray(m?.ozellik_sozluk) && m.ozellik_sozluk.length) h.push('bu pakette sözlük satırı olmamalı (fire_rating sözlükte vardır)')
  const gorulen = new Set()
  const dagilim = {}
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    if (t?.alan !== ALAN) { h.push(`${ad}: bu pakette yazılabilen anahtar değil`); continue }
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(t?.sku))) h.push(`${ad}: sku biçimi`)
    if (typeof t.deger !== 'string' || !BICIM.test(t.deger)) h.push(`${ad}: biçim geçersiz (${JSON.stringify(t.deger)})`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    dagilim[t.deger] = (dagilim[t.deger] ?? 0) + 1
  }
  if (gorulen.size !== BEKLENEN_DEGER) h.push(`değer sayısı ${gorulen.size}, onaylı ${BEKLENEN_DEGER}`)
  for (const [d, n] of Object.entries(BEKLENEN_DAGILIM)) if ((dagilim[d] ?? 0) !== n) h.push(`${d}: ${dagilim[d] ?? 0} değer, onaylı ${n}`)
  return h
}
