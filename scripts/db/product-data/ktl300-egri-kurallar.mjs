/**
 * KTL-300 · Eğri paketi kuralları (saf işlevler; ağ ve disk yok). KTL-296 kurallarını (satır, doldurma, dilimleme, son denetim) yeniden kullanır; ek işlem: `egriDoldur`
 * = canlıda var olan kademe satırının BOŞ `egri_pq` hücresini prototip eğrisiyle doldurmak (satırın başka hiçbir kolonu değişmez, dolu eğri ezilmez).
 */
import { isDeepStrictEqual } from 'node:util'
import { ONAYLI_KIRACI, egriBicimiHatalari, manifestIhlalleri as manifestIhlalleri296 } from './ktl296-kademe-bos-kurallar.mjs'

export * from './ktl296-kademe-bos-kurallar.mjs'

const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)
const SKU = /^[A-Z]{3}-[0-9A-Z-]+$/

/** Tablodaki (debi, basınç) noktasında eğrinin verdiği basınç (doğrusal aradeğer); nokta eğrinin debi aralığı dışındaysa null. */
export function egriBasinci(pq, q) {
  const nok = [...pq].sort((a, b) => a[0] - b[0])
  if (!(q >= nok[0][0]) || !(q <= nok.at(-1)[0])) return null
  for (let i = 1; i < nok.length; i++) {
    if (q <= nok[i][0]) {
      const [q0, p0] = nok[i - 1]
      const [q1, p1] = nok[i]
      return q1 === q0 ? p0 : p0 + ((p1 - p0) * (q - q0)) / (q1 - q0)
    }
  }
  return null
}

/**
 * Tablo noktası sınaması (OPS 904): tablodaki debide eğrinin verdiği basınç tablodaki basınca ±%5 içinde mi.
 * 'tutar' | 'tutmaz' | 'nokta-disi' (tablo debisi eğrinin aralığı dışında) | 'tablo-yok' (canlıda debi ya da basınç boş).
 */
export function noktaSinamasi(pq, q, p) {
  const Q = Number(q)
  const P = Number(p)
  if (!(Q > 0) || !(P > 0)) return { durum: 'tablo-yok' }
  const pe = egriBasinci(pq, Q)
  if (pe === null) return { durum: 'nokta-disi' }
  const fark = Math.abs(pe - P) / P
  return { durum: fark <= 0.05 ? 'tutar' : 'tutmaz', egri_p: +pe.toFixed(1), fark: +fark.toFixed(3) }
}

/** Uç sınaması (KTL-296/244 ölçütü): son debi ve ilk basınç tablodakiyle ≤%2 (ya da ikisi ≤%5 ve basınç farkı ≤5 Pa). */
export function ucSinamasi(pq, q, p) {
  const Q = Number(q)
  const P = Number(p)
  if (!(Q > 0) || !(P > 0)) return { durum: 'tablo-yok' }
  const dd = Math.abs(pq.at(-1)[0] - Q) / Q
  const pp = Math.abs(pq[0][1] - P) / P
  const gecer = (dd <= 0.02 && pp <= 0.02) || (dd <= 0.05 && pp <= 0.05 && Math.abs(pq[0][1] - P) <= 5)
  return { durum: gecer ? 'tutar' : 'tutmaz', dd: +dd.toFixed(3), pp: +pp.toFixed(3) }
}

/** egriDoldur kararı: satır yok → 'satir-yok'; eğri boşsa 'yazilacak'; aynıysa 'zaten-yeni'; başka eğri doluysa 'dolu-farkli' (yazım DURUR); eğrinin eşlik alanı doluysa 'esli-alan-dolu'. */
export function egriDoldurKarari(satir, e) {
  if (!satir) return { durum: 'satir-yok' }
  if (bos(satir.egri_pq)) {
    if (!bos(satir.egri_pw) || !bos(satir.basinc_turu) || !bos(satir.kalite)) return { durum: 'esli-alan-dolu' }
    return { durum: 'yazilacak' }
  }
  return isDeepStrictEqual(satir.egri_pq, e.egri_pq) ? { durum: 'zaten-yeni' } : { durum: 'dolu-farkli', onceki: satir.egri_pq }
}

/** Geri alma: yazılan eğri yerindeyse 'geri' (boşalır); sonradan değişene dokunulmaz. */
export function egriDoldurGeriAl(satir, e) {
  return satir && !bos(satir.egri_pq) && isDeepStrictEqual(satir.egri_pq, e.egri_pq) ? { durum: 'geri' } : { durum: 'atla' }
}

/**
 * Manifest kapısı: yeni satırlar (kademe satırı olmayan model) KTL-296 kuralıyla denetlenir; egriDoldur satırları burada. Sayımlar `beklenen`dedir
 * (satir, satir_model, satir_alanlari, egri_satir, egri_doldur, egri_doldur_model); onaylı sayım dışı hiçbir şey yazılmaz.
 */
export function manifestIhlalleri(m) {
  const h = []
  const bk = m?.beklenen ?? {}
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if ((m?.satirlar ?? []).length) {
    const alt = {
      kiraci: m.kiraci,
      beklenen: { alanlar: {}, model: 0, satir: bk.satir, satir_model: bk.satir_model, satir_alanlari: bk.satir_alanlari, egri_satir: bk.egri_satir, egri_tasi: 0, egri_kimden: 0, doldur: 0, doldur_alanlari: {} },
      hucreler: [], satirlar: m.satirlar, doldur: [], egriTasi: [],
    }
    h.push(...manifestIhlalleri296(alt))
  } else if ((bk.satir ?? 0) !== 0) h.push(`yeni satır sayısı 0, onaylı ${bk.satir}`)
  const gorulen = new Set()
  const modeller = new Set()
  for (const e of m?.egriDoldur ?? []) {
    const ad = `${e?.sku}.egriDoldur.k${e?.kademe_no}`
    if (!SKU.test(String(e?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(e?.kademe_no) || e.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    modeller.add(e?.sku)
    for (const x of egriBicimiHatalari(e?.egri_pq)) h.push(`${ad}.egri_pq: ${x}`)
    if (e?.kaynak?.tur !== 'prototip' || bos(e?.kaynak?.ref) || String(e.kaynak.ref).length < 10) h.push(`${ad}: kaynak {tur:'prototip', ref} yazılmamış`)
    if ((m?.satirlar ?? []).some((s) => s.sku === e?.sku && s.kademe_no === e?.kademe_no)) h.push(`${ad}: aynı satır yeni satırlarda da var`)
  }
  if ((m?.egriDoldur ?? []).length !== (bk.egri_doldur ?? 0)) h.push(`egriDoldur sayısı ${(m?.egriDoldur ?? []).length}, onaylı ${bk.egri_doldur ?? 0}`)
  if (modeller.size !== (bk.egri_doldur_model ?? 0)) h.push(`egriDoldur model sayısı ${modeller.size}, onaylı ${bk.egri_doldur_model ?? 0}`)
  if (!(m?.egriDoldur ?? []).length && !(m?.satirlar ?? []).length) h.push('paket boş')
  return h
}
