/**
 * OPS-875: 9 serideki 49 modelin kısa açıklaması (katalog_model.kisa_aciklama_tr / kisa_aciklama_en), UnoPIM short_description'dan (HTML etiketi sıyrılmış düz metin).
 * SAF kurallar. Her satır "eski null": alan canlıda BOŞ değilse hiçbir şey yazılmaz; farklı dolu değer DURDURUR. Yedek/geri alma kuralları ortak modülde (`yedek-denetim-kurallari.mjs`).
 */
import { bos } from './yedek-denetim-kurallari.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^[A-Z]{3}-[A-Za-z0-9]+$/
export const ALANLAR = ['kisa_aciklama_tr', 'kisa_aciklama_en']

/**
 * Manifest iç tutarlılığı.
 * @param {any} m
 * @param {{ beklenenSayim: Record<string, number> }} kural alan → beklenen satır sayısı
 * @returns {string[]}
 */
export function manifestIhlalleri(m, kural) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const satirlar = m?.satirlar
  if (!Array.isArray(satirlar) || !satirlar.length) return [...h, 'satırlar boş ya da dizi değil']
  const gorulen = new Set()
  const sayim = {}
  for (const s of satirlar) {
    const ad = `${s?.sku}/${s?.alan}`
    if (s?.hedef !== 'canli') h.push(`${ad}: hedef yalnız canli`)
    if (!SKU.test(s?.sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    if (!ALANLAR.includes(s?.alan)) h.push(`${ad}: alan bu pakette yazılamaz`)
    if (s?.eski !== null) h.push(`${ad}: bu pakette yalnız boş alana yazılır (eski null olmalı)`)
    if (typeof s?.yeni !== 'string' || !s.yeni.trim() || s.yeni.trim() !== s.yeni || /[<>]/.test(s.yeni)) h.push(`${ad}: yeni değer boş olmayan, etiketsiz, kenar boşluksuz düz metin olmalı`)
    if (!['birebir', 'cevrim', 'yok'].includes(s?.dizin)) h.push(`${ad}: dizin sınıfı yazılmamış`)
    if (typeof s?.kaynak !== 'string' || s.kaynak.length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (typeof s?.alinti !== 'string' || !s.alinti.trim()) h.push(`${ad}: UnoPIM ham metni (alıntı) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
  }
  for (const [k, n] of Object.entries(kural.beklenenSayim)) if (sayim[k] !== n) h.push(`${k}: ${sayim[k] ?? 0} satır, beklenen ${n}`)
  return h
}

/**
 * Karar: 'zaten-yeni' · 'yazilacak' (alan boş) · 'beklenmeyen' (başka değer: DURDURUR).
 * @param {unknown} onceki
 * @param {{ yeni: string }} satir
 */
export function hedefKarari(onceki, satir) {
  if (String(onceki ?? '').trim() === satir.yeni) return { durum: 'zaten-yeni', onceki }
  return bos(onceki) ? { durum: 'yazilacak', onceki: onceki ?? null } : { durum: 'beklenmeyen', onceki: onceki ?? null }
}
