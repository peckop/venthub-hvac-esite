/**
 * OPS-868: CA-IL ve CA-IL Quiet 14 modelin boş kademe `ses_lw` hücreleri (gövde/breakout ses gücü): SAF kurallar (ağ ve dosya yok; testli).
 * Yalnız BOŞ alana yazılır: `ses_lw` canlıda null ise {govde} yazılır; dolu ve aynıysa dokunulmaz; dolu ve farklıysa ÇELİŞKİ (hiç yazılmaz).
 * Eşleme kilidi: kademenin canlı `ses_lp_dba` değeri manifestteki o hızın baskı Lp3m değerine eşit olmalı (yanlış hıza yazımı engeller). `ses_lp` yazılmaz.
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
  if (m?.onay_karti !== 'OPS-868') h.push('onay_karti OPS-868 olmalı')
  const k = m?.kaynak
  if (!k || !k.belge || !SHA.test(k.pdf_hash ?? '') || !Number.isInteger(k.sayfa) || !k.alinti) h.push('kaynak (belge, pdf_hash, sayfa, alıntı) eksik')
  let adet = 0
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  for (const [sku, mod] of modeller) {
    if (!/^VRT-\d+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    if (typeof mod.kaynak !== 'string' || mod.kaynak.length < 10) h.push(`${sku}: kaynak yazılı değil`)
    const kad = Object.entries(mod.kademeler ?? {})
    if (!kad.length) h.push(`${sku}: kademe yok`)
    const lw = []
    for (const [no, c] of kad) {
      adet++
      const e = `${sku}#${no}`
      if (!['2', '3', '4'].includes(no)) h.push(`${e}: yalnız kademe 2 (Min), 3 (Orta), 4 (Maks) pakete girer`)
      if (!(c.lp3m > 0) || !(c.ses_lw_govde > 0)) h.push(`${e}: lp3m ya da ses_lw_govde geçersiz`)
      if (typeof c.alinti !== 'string' || !c.alinti.trim()) h.push(`${e}: sayfa alıntısı yok`)
      lw.push([Number(no), c.ses_lw_govde, c.lp3m])
    }
    // hızlar arttıkça hem gövde Lw hem Lp3m azalmaz
    lw.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < lw.length; i++) if (lw[i][1] < lw[i - 1][1] || lw[i][2] < lw[i - 1][2]) h.push(`${sku}: hız arttıkça ses azalıyor (kademe sırası ya da okuma hatalı)`)
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir !== adet) h.push(`beklenen_satir ${m?.beklenen_satir}, manifestteki kademe ${adet}`)
  return h
}

/**
 * Hedef satırlar: canlıda `ses_lw` boş kademeler; tek değişen kolon ses_lw = {govde}. Diğer kolonlar aynen.
 * Çelişki: model/satır yok; canlı ses_lp_dba baskı Lp3m ile uyuşmuyor; ses_lw canlıda dolu ve farklı. Dolu ve aynı satır listeye girmez.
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
      if (Number(s.ses_lp_dba) !== c.lp3m) { celiski.push(`${e}: canlı ses_lp_dba ${s.ses_lp_dba}, baskı Lp3m ${c.lp3m} (eşleme kilidi)`); continue }
      const hedef = { govde: c.ses_lw_govde }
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
