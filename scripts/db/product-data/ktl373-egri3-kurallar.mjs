/**
 * KTL-373 · OPS-959: Lineo ES 17168 ve 17169 kademe 1-3 egri_pq paketi: SAF kurallar (ağ ve dosya yok; testli).
 * Yalnız BOŞ egri_pq hücresini doldurur; dolu hücrede (farklıysa) durur. Tablo kolonlarına, egri_pw'ye, 4. kademeye dokunmaz.
 * Kaynak: prototip vortice-lineo-es.json, egri["17168"|"17169"], ilk üç öğenin pq dizisi. Kaynak alanına egri_kaynak (prototip + OPS-959) eklenir, mevcut kaynak anahtarları korunur.
 * Eğri ile tablo arasındaki fark (ör. 17168 6 V: tablo 995, eğri 934 m³/h) bilinen farktır ve bu pakette düzeltilmez.
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'
import { egriBicimiHatalari, geriHedefi } from './ktl244-egri-kurallar.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim, geriHedefi }

export const MODELLER = ['VRT-17168', 'VRT-17169']
export const KADEMELER = ['1', '2', '3']
const SHA = /^[0-9a-f]{64}$/

const bos = (x) => x === null || x === undefined
const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Manifest tutarlılığı. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (m?.onay_karti !== 'OPS-959') h.push('onay_karti OPS-959 olmalı')
  const k = m?.kaynak
  if (!k || !k.dosya || !SHA.test(k.dosya_sha256 ?? '')) h.push('kaynak: dosya ya da dosya_sha256 eksik')
  const ek = m?.egri_kaynak
  if (!ek || ek.tur !== 'prototip' || !/OPS-959/.test(ek.ref ?? '') || !/prototip/i.test(ek.ref ?? '')) h.push('egri_kaynak: tur "prototip" ve ref "prototip" + "OPS-959" içermeli')
  const modeller = Object.keys(m?.modeller ?? {})
  if (!esit([...modeller].sort(), MODELLER)) h.push(`modeller ${MODELLER.join(', ')} olmalı`)
  let adet = 0
  for (const [sku, mod] of Object.entries(m?.modeller ?? {})) {
    if (!esit(Object.keys(mod.kademeler ?? {}).sort(), KADEMELER)) h.push(`${sku}: yalnız kademe 1, 2, 3 olmalı (4. kademe dokunulmaz)`)
    for (const [no, kad] of Object.entries(mod.kademeler ?? {})) {
      adet++
      const e = `${sku}#${no}`
      if (kad.islem !== 'doldur') h.push(`${e}: islem doldur olmalı`)
      for (const x of egriBicimiHatalari(kad.pq)) h.push(`${e}: ${x}`)
      const ekstra = Object.keys(kad).filter((a) => !['etiket_tr', 'islem', 'pq'].includes(a))
      if (ekstra.length) h.push(`${e}: izinli olmayan alan: ${ekstra.join(', ')} (tablo ve egri_pw yazılmaz)`)
    }
  }
  if (m?.beklenen_satir !== 6 || adet !== 6) h.push(`beklenen_satir ${m?.beklenen_satir}, manifestteki kademe ${adet}; 6 olmalı`)
  return h
}

/**
 * Hedef satırlar: her (model, kademe) için canlı satır aynen, yalnız egri_pq (ve kaynak.egri_kaynak) eklenir.
 * Çelişki: satır yok / etiket farklı / canlıda dolu ve manifestten farklı (dolu hücrede durur).
 * Satır zaten hedefteyse listeye girmez.
 */
export function satirlariKur(manifest, modelKimlikleri, mevcut) {
  const celiski = []
  const satirlar = []
  const harita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const id = modelKimlikleri[sku]
    if (!id) { celiski.push(`${sku}: model canlıda yok`); continue }
    for (const [no, k] of Object.entries(mod.kademeler)) {
      const e = `${sku}#${no}`
      const s = harita.get(`${id}#${Number(no)}`)
      if (!s) { celiski.push(`${e}: kademe satırı canlıda yok`); continue }
      if (k.etiket_tr && s.etiket_tr !== k.etiket_tr) { celiski.push(`${e}: etiket canlıda "${s.etiket_tr}", manifest "${k.etiket_tr}"`); continue }
      const yeniKaynak = { ...(s.kaynak ?? {}), egri_kaynak: manifest.egri_kaynak }
      if (!bos(s.egri_pq)) {
        if (!esit(s.egri_pq, k.pq)) celiski.push(`${e}: egri_pq canlıda dolu ve manifestten farklı (dolu hücrede durulur)`)
        continue
      }
      satirlar.push({ model_id: id, kademe_no: Number(no), ...Object.fromEntries(KOLONLAR.map((c) => [c, s[c] ?? null])), egri_pq: k.pq, kaynak: yeniKaynak })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

export const rpcDenetle = raporDenetle
