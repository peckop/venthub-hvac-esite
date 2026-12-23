/**
 * KTL-229 · Vortice CA In-Line (7), CA In-Line QUIET (7) ve QUIET ES (5) = 19 model hız kademesi satırları: SAF kurallar (ağ ve dosya yok; testli).
 * Kapsam: In-Line Fans Range 191875 (Ocak 2026) s.92-94 (CA-IL), s.98-100 (QUIET), s.104-105 (QUIET ES).
 * Satır kurulumu ve denetimleri KTL-217 ile aynıdır (`ktl217-kurallar.mjs`): eğri hızı kanıtsız olduğundan hepsi `egri: 'dokunma'`,
 * yani kademe_no 1 eğri satırı olduğu gibi kalır (yalnız etiket "Fan eğrisi"), ölçülen hızlar kademe_no 2den başlar.
 * Yalnız model kümesi (19) ve kaynak ölçüt kuralları bu dosyadadır.
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, satirlariKur, sonDenetim } from './ktl217-kurallar.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, satirlariKur, sonDenetim }
export { kanonik, ozet } from './ktl217-kurallar.mjs'

export const CA = ['VRT-16250', 'VRT-16251', 'VRT-16252', 'VRT-16253', 'VRT-16254', 'VRT-16255', 'VRT-16256']
export const QUIET = ['VRT-16260', 'VRT-16261', 'VRT-16262', 'VRT-16263', 'VRT-16264', 'VRT-16265', 'VRT-16266']
export const ES = ['VRT-16270', 'VRT-16271', 'VRT-16274', 'VRT-16275', 'VRT-16276']
export const MODELLER = [...CA, ...QUIET, ...ES]
const KAYNAK_ANAHTAR = { ca: CA, quiet: QUIET, es: ES }
const SAYISAL = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba']
const SHA = /^[0-9a-f]{64}$/

/** Manifest tutarlılığı: model kümesi, kaynak ataması, kademe sırası, değer türleri, hız arttıkça artan debi ve devir. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  for (const [ad, k] of Object.entries(m?.kaynaklar ?? {})) {
    if (!k.belge || !SHA.test(k.pdf_hash ?? '')) h.push(`kaynak ${ad}: belge ya da pdf_hash (64 hane) eksik`)
    if (!(k.ses_mesafe_m > 0)) h.push(`kaynak ${ad}: ses_mesafe_m (ölçüm mesafesi, m) eksik; mesafesiz ses yazılmaz`)
  }
  const skular = Object.keys(m?.modeller ?? {})
  if (skular.length !== MODELLER.length || skular.some((s) => !MODELLER.includes(s))) h.push('model kümesi izinli 19 model değil')
  for (const [sku, mo] of Object.entries(m?.modeller ?? {})) {
    if (!m.kaynaklar?.[mo.kaynak]) h.push(`${sku}: kaynak tanımsız`)
    else if (KAYNAK_ANAHTAR[mo.kaynak] && !KAYNAK_ANAHTAR[mo.kaynak].includes(sku)) h.push(`${sku}: kaynak "${mo.kaynak}" bu modelin kaynağı değil`)
    if (mo.egri !== 'dokunma') h.push(`${sku}: bu pakette eğri hızı kanıtsız, egri "dokunma" olmalı`)
    if (!mo.egri_etiket?.tr || !mo.egri_etiket?.en) h.push(`${sku}: egri_etiket {tr, en} gerekli`)
    if (!mo.egri_kanit) h.push(`${sku}: egri_kanit yok`)
    const kn = (mo.kademe ?? []).map((k) => k.kademe_no)
    if (kn.length < 2 || kn.some((n, i) => n !== i + 1)) h.push(`${sku}: kademe numaraları 1..n sıralı ve en az 2 kademe olmalı`)
    let oncekiDevir = null
    let oncekiDebi = null
    for (const k of mo.kademe ?? []) {
      if (!k.etiket_tr || !k.etiket_en) h.push(`${sku}#${k.kademe_no}: etiket yok`)
      for (const a of SAYISAL) if (k[a] !== undefined && (typeof k[a] !== 'number' || !(k[a] > 0))) h.push(`${sku}#${k.kademe_no}: ${a} pozitif sayı değil`)
      if (oncekiDevir !== null && k.devir_dk !== undefined && !(k.devir_dk > oncekiDevir)) h.push(`${sku}#${k.kademe_no}: devir hız arttıkça artmıyor`)
      if (k.devir_dk !== undefined) oncekiDevir = k.devir_dk
      if (oncekiDebi !== null && k.debi_m3h !== undefined && !(k.debi_m3h > oncekiDebi)) h.push(`${sku}#${k.kademe_no}: debi hız arttıkça artmıyor`)
      if (k.debi_m3h !== undefined) oncekiDebi = k.debi_m3h
    }
  }
  return h
}

export const rpcDenetle = raporDenetle
