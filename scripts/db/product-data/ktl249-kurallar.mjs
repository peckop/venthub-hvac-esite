/**
 * KTL-249 · OPS-862: 13 Quadro Evo modelin boş `ses_lw` (ses gücü) hücreleri: SAF kurallar (ağ ve dosya yok; testli).
 * Yalnız BOŞ alana yazılır: `ses_lw` canlıda null ise yazılır; dolu ve aynıysa dokunulmaz; dolu ve farklıysa ÇELİŞKİ (hiç yazılmaz).
 * `ses_lp` yazılmaz (OPS kararı): site `ses_lp` boşken kademenin `ses_lp_dba` değerini "oda" satırı olarak çizer.
 * Anahtar `oda`, değer duvar montajı Lw'si (kademe `ses_lp_dba` da duvar montajı Lp'si; ses basıncı ve gücü aynı satırda durur). Gömme farkı manifestte not.
 */
import { KOLONLAR, TABLO, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'
import { geriHedefi } from './ktl244-egri-kurallar.mjs'

export { KOLONLAR, TABLO, raporDenetle, sonDenetim, geriHedefi }

const SHA = /^[0-9a-f]{64}$/
const bos = (x) => x === null || x === undefined
const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Manifest tutarlılığı. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (m?.onay_karti !== 'OPS-862') h.push('onay_karti OPS-862 olmalı')
  const k = m?.kaynak
  if (!k || !k.belge || !SHA.test(k.pdf_hash ?? '') || !Number.isInteger(k.sayfa) || !k.alinti) h.push('kaynak (belge, pdf_hash, sayfa, alıntı) eksik')
  if (!m?.debi_lw || !Object.keys(m.debi_lw).length) h.push('debi_lw (debi → Lw) tablosu yok')
  for (const [d, v] of Object.entries(m?.debi_lw ?? {})) if (!(Number(d) > 0) || !(Number.isFinite(v) && v > 0)) h.push(`debi_lw ${d}: geçersiz`)
  let adet = 0
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  for (const [sku, mod] of modeller) {
    if (!/^VRT-\d+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    const kad = Object.entries(mod.kademeler ?? {})
    if (!kad.length) h.push(`${sku}: kademe yok`)
    for (const [no, c] of kad) {
      adet++
      const e = `${sku}#${no}`
      if (!(Number(no) >= 2)) h.push(`${e}: kademe 1 (fan eğrisi) pakete girmez`)
      if (!(c.debi_m3h > 0) || !(c.ses_lw_oda > 0)) h.push(`${e}: debi ya da ses_lw_oda geçersiz`)
      else if (m.debi_lw?.[String(c.debi_m3h)] !== c.ses_lw_oda) h.push(`${e}: ses_lw_oda ${c.ses_lw_oda} kaynak tablosundaki ${c.debi_m3h} m³/h değeriyle (${m.debi_lw?.[String(c.debi_m3h)]}) uyuşmuyor`)
    }
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir !== adet) h.push(`beklenen_satir ${m?.beklenen_satir}, manifestteki kademe ${adet}`)
  return h
}

/**
 * Hedef satırlar: canlıda `ses_lw` boş kademeler; tek değişen kolon ses_lw = {oda}. Diğer kolonlar aynen.
 * Çelişki: model/satır yok; kademe debisi manifestle uyuşmuyor; ses_lw canlıda dolu ve farklı. Dolu ve aynı satır listeye girmez.
 */
export function satirlariKur(manifest, modelKimlikleri, mevcut) {
  const celiski = []
  const satirlar = []
  const harita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const id = modelKimlikleri[sku]
    if (!id) { celiski.push(`${sku}: model canlıda yok`); continue }
    for (const [no, c] of Object.entries(mod.kademeler)) {
      const e = `${sku}#${no}`
      const s = harita.get(`${id}#${Number(no)}`)
      if (!s) { celiski.push(`${e}: kademe satırı canlıda yok`); continue }
      if (Number(s.debi_m3h) !== c.debi_m3h) { celiski.push(`${e}: canlı debi ${s.debi_m3h}, manifest ${c.debi_m3h}`); continue }
      const hedef = { oda: c.ses_lw_oda }
      if (!bos(s.ses_lw)) {
        if (!esit(s.ses_lw, hedef)) celiski.push(`${e}: ses_lw canlıda dolu ve farklı (${JSON.stringify(s.ses_lw)}); yalnız boş alana yazılır`)
        continue
      }
      const yeni = Object.fromEntries(KOLONLAR.map((k) => [k, s[k] ?? null]))
      yeni.ses_lw = hedef
      satirlar.push({ model_id: id, kademe_no: Number(no), ...yeni })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

export const rpcDenetle = raporDenetle
