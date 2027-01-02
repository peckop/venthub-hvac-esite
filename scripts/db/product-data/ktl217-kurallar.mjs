/**
 * KTL-217 · 14 modelin hız kademesi satırları: SAF kurallar (ağ ve dosya yok; testli).
 * Kapsam: vortice-lineo 7 model + vortice-vort-commercial-in-line-circular 7 model. Değerler prototiple aynıdır ve üretici kataloğuyla
 * (Lineo 193047 s.28, In-Line 191875 s.43) hücre hücre karşılaştırılmıştır; kaynakta basılı hatası olan 4 hücre manifestte `bos_birakilan` olarak
 * boş bırakılır (Lineo ES emsali: tutarsız hücre yazılmaz, düzeltme kararı verilmez).
 * Eğri taşıması: canlıda tek eğri `kademe_no = 1` satırındadır ve en yüksek hıza aittir; son kademe satırına taşınır (Lineo ES emsali).
 */
import { createHash } from 'node:crypto'
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim }

export const MODELLER = [
  'VRT-17143', 'VRT-17144', 'VRT-17145', 'VRT-17146', 'VRT-17180', 'VRT-17181', 'VRT-17182',
  'VRT-16107', 'VRT-16108', 'VRT-16109', 'VRT-16153', 'VRT-16155', 'VRT-16156', 'VRT-16157',
]
const EGRI = ['egri_pq', 'egri_pw', 'basinc_turu', 'kalite']
const SAYISAL = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba']
const SHA = /^[0-9a-f]{64}$/

export const kanonik = (o) => {
  if (Array.isArray(o)) return `[${o.map(kanonik).join(',')}]`
  if (o && typeof o === 'object') return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${kanonik(o[k])}`).join(',')}}`
  return JSON.stringify(o)
}
export const ozet = (o) => createHash('sha256').update(kanonik(o)).digest('hex')

/**
 * Pakete girecek satırlar. `kimlik`: sku → katalog_model.id. `mevcut`: canlı kademe satırları (model_id, kademe_no, eğri kolonları, kaynak).
 * Kaynakta boş kalan alan pakette de yoktur (null yazılmaz, yeni satırda zaten boştur).
 */
export function satirlariKur(manifest, kimlik, mevcut = []) {
  const eksik = Object.keys(manifest.modeller).filter((sku) => !kimlik[sku])
  if (eksik.length) throw new Error(`canlıda olmayan model: ${eksik.join(', ')}`)
  const eskiEgri = new Map(mevcut.filter((s) => s.kademe_no === 1 && s.egri_pq).map((s) => [s.model_id, s]))
  return Object.entries(manifest.modeller).flatMap(([sku, m]) => {
    const id = kimlik[sku]
    const k0 = manifest.kaynaklar[m.kaynak]
    const kaynak = { tur: 'kitapcik_tablo', ref: k0.belge, pdf_hash: k0.pdf_hash }
    // Eğrisi hangi hıza ait olduğu kanıtlanamayan model (`egri: 'dokunma'`): kademe_no 1 eğri satırı olduğu gibi kalır (etiketsiz, sayfada "1. hız"),
    // ölçülen hızlar kademe_no 2'den başlar. Boş satır kademe tablosuna ve ses tablosuna girmez (okuyucu: egriKademeleri, kademeBilgisi).
    const kaydir = m.egri === 'dokunma' ? 1 : 0
    const son = m.kademe.length
    // Eğri satırı yalnız etiket alır (OPS-819 düzeltmesi): sayfada "1. hız" yerine "Fan eğrisi" yazar, yanındaki hız tablosuyla çelişmez; başka alanına dokunulmaz.
    const egriSatiri = kaydir ? [{ model_id: id, kademe_no: 1, etiket_tr: m.egri_etiket.tr, etiket_en: m.egri_etiket.en }] : []
    return [...egriSatiri, ...m.kademe.map((k) => {
      const s = { model_id: id, kademe_no: k.kademe_no + kaydir, etiket_tr: k.etiket_tr, etiket_en: k.etiket_en, kaynak, durum: 'yayinda' }
      for (const a of SAYISAL) if (k[a] !== undefined) s[a] = k[a]
      // Ses ölçüm mesafesi (m): kaynak başına bir değer; yalnız ses değeri olan satıra yazılır (KTL-227, OPS kararı: mesafesiz ses yazılmaz).
      if (k0.ses_mesafe_m !== undefined && s.ses_lp_dba !== undefined) s.ses_lp_mesafe_m = k0.ses_mesafe_m
      if (k.ses_lw) s.ses_lw = k.ses_lw
      if (k.ses_lp) s.ses_lp = k.ses_lp
      if (kaydir) return s
      const eski = eskiEgri.get(id)
      if (eski && k.kademe_no === 1) for (const a of EGRI) s[a] = null
      if (eski && k.kademe_no === son) {
        for (const a of EGRI) s[a] = eski[a] ?? null
        s.kaynak = { ...kaynak, egri_kaynak: eski.kaynak }
      }
      const yerlesik = mevcut.find((x) => x.model_id === id && x.kademe_no === son && x.egri_pq)
      if (!eski && yerlesik && k.kademe_no === son) s.kaynak = yerlesik.kaynak
      return s
    })]
  })
}

export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  for (const [ad, k] of Object.entries(m?.kaynaklar ?? {})) {
    if (!k.belge || !SHA.test(k.pdf_hash ?? '')) h.push(`kaynak ${ad}: belge ya da pdf_hash (64 hane) eksik`)
  }
  const skular = Object.keys(m?.modeller ?? {})
  if (skular.length !== MODELLER.length || skular.some((s) => !MODELLER.includes(s))) h.push('model kümesi izinli 14 model değil')
  for (const [sku, mo] of Object.entries(m?.modeller ?? {})) {
    if (!m.kaynaklar?.[mo.kaynak]) h.push(`${sku}: kaynak tanımsız`)
    if (!['tasi', 'dokunma'].includes(mo.egri)) h.push(`${sku}: egri "tasi" ya da "dokunma" olmalı`)
    if (mo.egri === 'dokunma' && (!mo.egri_etiket?.tr || !mo.egri_etiket?.en)) h.push(`${sku}: egri "dokunma" için egri_etiket {tr, en} gerekli`)
    if (!mo.egri_kanit) h.push(`${sku}: egri_kanit (eğrinin hızla eşleşme kanıtı ya da kanıtsızlık nedeni) yok`)
    const kn = (mo.kademe ?? []).map((k) => k.kademe_no)
    if (kn.length < 2 || kn.some((n, i) => n !== i + 1)) h.push(`${sku}: kademe numaraları 1..n sıralı olmalı`)
    let onceki = null
    for (const k of mo.kademe ?? []) {
      if (!k.etiket_tr || !k.etiket_en) h.push(`${sku}#${k.kademe_no}: etiket yok`)
      for (const a of SAYISAL) if (k[a] !== undefined && (typeof k[a] !== 'number' || !(k[a] > 0))) h.push(`${sku}#${k.kademe_no}: ${a} pozitif sayı değil`)
      if (onceki !== null && k.devir_dk !== undefined && !(k.devir_dk > onceki)) h.push(`${sku}#${k.kademe_no}: devir hız arttıkça artmıyor`)
      if (k.devir_dk !== undefined) onceki = k.devir_dk
      for (const alan of ['ses_lw', 'ses_lp']) {
        for (const [y, v] of Object.entries(k[alan] ?? {})) if (!['emis', 'ufleme', 'govde'].includes(y) || typeof v !== 'number') h.push(`${sku}#${k.kademe_no}: ${alan}.${y} geçersiz`)
      }
    }
  }
  return h
}

export const rpcDenetle = raporDenetle
