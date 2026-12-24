/**
 * KTL-244 · Kademe eğrisi (egri_pq) paketi: canlıda `egri_pq` boş kademe satırları (Lineo, Lineo ES, Lineo Quiet, Quiet ES, In-Line Circular): SAF kurallar (ağ ve dosya yok; testli).
 * Yalnız `egri_pq` yazılır (`egri_pw` yazılmaz: site okumuyor, güç eğrisi sınaması kesin hüküm vermedi). Diğer kolonlar aynen taşınır, son denetim ölçer.
 * Eğri kaynağı: Design İçerik prototipi (üretici baskısı grafiğinden vektör okuma). Her eğri aynı kademenin üretici tablosuyla sınanır:
 *   debi (eğrinin son noktası) ve basınç (eğrinin ilk noktası) tablo değerinden ≤%2 sapar; ya da ikisi de ≤%5 ve basınç farkı ≤5 Pa (okuma payı). Bu OPS kuralıdır (23 Aralık).
 * Paket birimi MODEL: bir modelin eksik kademelerinin hepsi kuralı geçmeden model manifeste girmez (sayfada yarım eğri takımı görünmesin).
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim }

const SHA = /^[0-9a-f]{64}$/
const ESIK_DAR = 0.02
const ESIK_GENIS = 0.05
const ESIK_PA = 5

/** OPS eşik kuralı: 'gecti' | 'gecti-okuma-payi' | 'kaldi'. Tablo değeri yoksa 'olcemedi'. */
export function sinamaKarari(pq, tabloDebi, tabloBasinc) {
  if (!Array.isArray(pq) || pq.length < 2 || !(tabloDebi > 0) || !(tabloBasinc > 0)) return 'olcemedi'
  const q = pq[pq.length - 1][0]
  const p = pq[0][1]
  const eq = Math.abs((q - tabloDebi) / tabloDebi)
  const ep = Math.abs((p - tabloBasinc) / tabloBasinc)
  const dPa = Math.abs(p - tabloBasinc)
  if (eq <= ESIK_DAR && ep <= ESIK_DAR) return 'gecti'
  if (eq <= ESIK_GENIS && ep <= ESIK_GENIS && dPa <= ESIK_PA) return 'gecti-okuma-payi'
  return 'kaldi'
}

/** Eğri biçimi: en az 8 nokta, q sıfırdan başlar ve artar, p sonlu ve ≥ 0. */
export function egriBicimiHatalari(pq) {
  const h = []
  if (!Array.isArray(pq) || pq.length < 8) return ['eğri en az 8 nokta olmalı']
  if (!pq.every((n) => Array.isArray(n) && n.length === 2 && Number.isFinite(n[0]) && Number.isFinite(n[1]))) return ['eğri noktaları [q, p] sayı çifti olmalı']
  if (pq[0][0] !== 0) h.push('eğri q=0 noktasından başlamalı')
  for (let i = 1; i < pq.length; i++) if (!(pq[i][0] > pq[i - 1][0])) { h.push(`q artmıyor (nokta ${i})`); break }
  if (pq.some((n) => n[1] < 0)) h.push('negatif basınç noktası var')
  return h
}

/** Manifest tutarlılığı: kaynak sayfa ve özet, her eğrinin biçimi ve tablo sınaması (kayıtlı sonuç hesaplananla aynı ve geçen), model bütünlüğü, beklenen satır. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  const kaynaklar = Object.entries(m?.kaynaklar ?? {})
  if (!kaynaklar.length) h.push('kaynak yok')
  for (const [ad, k] of kaynaklar) {
    if (!k.belge || !SHA.test(k.pdf_hash ?? '')) h.push(`kaynak ${ad}: belge ya da pdf_hash (64 hane) eksik`)
    if (!Number.isInteger(k.tablo_sayfa) || k.tablo_sayfa <= 0) h.push(`kaynak ${ad}: tablo_sayfa yok`)
    if (!Number.isInteger(k.grafik_sayfa) || k.grafik_sayfa <= 0) h.push(`kaynak ${ad}: grafik_sayfa yok`)
    if (!k.alinti || typeof k.alinti !== 'string') h.push(`kaynak ${ad}: sayfadan alıntı yok`)
  }
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  let adet = 0
  for (const [sku, mod] of modeller) {
    if (!/^VRT-\d+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    if (!m.kaynaklar?.[mod.kaynak]) h.push(`${sku}: kaynak "${mod.kaynak}" tanımsız`)
    if (mod.grafik_sayfa !== undefined && !(Number.isInteger(mod.grafik_sayfa) && mod.grafik_sayfa > 0)) h.push(`${sku}: grafik_sayfa geçersiz`)
    const kad = Object.entries(mod.kademeler ?? {})
    if (!kad.length) h.push(`${sku}: kademe yok`)
    for (const [no, k] of kad) {
      adet++
      const e = `${sku}#${no}`
      if (!/^\d+$/.test(no)) h.push(`${e}: kademe_no sayı olmalı`)
      for (const x of egriBicimiHatalari(k.pq)) h.push(`${e}: ${x}`)
      const karar = sinamaKarari(k.pq, k.tablo_debi_m3h, k.tablo_basinc_pa)
      if (karar !== 'gecti' && karar !== 'gecti-okuma-payi') h.push(`${e}: tablo sınamasından geçmiyor (${karar})`)
      else if (k.sinama !== karar) h.push(`${e}: kayıtlı sınama "${k.sinama}", hesaplanan "${karar}"`)
    }
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir <= 0) h.push('beklenen_satir pozitif tam sayı olmalı')
  else if (m.beklenen_satir !== adet) h.push(`beklenen_satir ${m.beklenen_satir}, manifestteki kademe ${adet}`)
  return h
}

const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Hedef satırlar: manifestteki her (model, kademe) için canlı satır; tüm kolonlar aynen + egri_pq.
 * `celiski`: satır yok / canlı tablo değeri manifesttekinden farklı (sınama bayat) / egri_pq zaten dolu ve farklı. Çelişkide yazım durur.
 * Canlıda egri_pq zaten manifestteki değerse satır hedefe girmez (değişmez).
 */
export function satirlariKur(manifest, modelKimlikleri, mevcut) {
  const celiski = []
  const satirlar = []
  const mevcutHarita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const id = modelKimlikleri[sku]
    if (!id) { celiski.push(`${sku}: model canlıda yok`); continue }
    for (const [no, k] of Object.entries(mod.kademeler)) {
      const s = mevcutHarita.get(`${id}#${Number(no)}`)
      if (!s) { celiski.push(`${sku}#${no}: kademe satırı canlıda yok`); continue }
      if (Number(s.debi_m3h) !== k.tablo_debi_m3h || Number(s.basinc_pa) !== k.tablo_basinc_pa) {
        celiski.push(`${sku}#${no}: canlı tablo ${s.debi_m3h} m³/h · ${s.basinc_pa} Pa, sınama ${k.tablo_debi_m3h} · ${k.tablo_basinc_pa} (tablo değişmiş, yeni onay)`)
        continue
      }
      if (s.egri_pq !== null && s.egri_pq !== undefined) {
        if (!esit(s.egri_pq, k.pq)) celiski.push(`${sku}#${no}: egri_pq canlıda dolu ve manifestten farklı`)
        continue
      }
      satirlar.push({ model_id: id, kademe_no: Number(no), ...Object.fromEntries(KOLONLAR.map((c) => [c, s[c] ?? null])), egri_pq: k.pq })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

/**
 * Geri alma hedefi: manifestteki her (model, kademe) için YEDEKTEKİ (yazım öncesi) satır, tüm kolonlar yedekteki değerde (egri_pq boşa döner).
 * Yedekte olmayan (model, kademe) varsa `eksik` döner ve geri alma durur.
 */
export function geriHedefi(manifest, modelKimlikleri, yedekSatirlar) {
  const yedek = new Map(yedekSatirlar.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  const eksik = []
  const satirlar = []
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const id = modelKimlikleri[sku]
    for (const no of Object.keys(mod.kademeler)) {
      const e = id ? yedek.get(`${id}#${Number(no)}`) : undefined
      if (!e) { eksik.push(`${sku}#${no}`); continue }
      satirlar.push({ model_id: id, kademe_no: Number(no), ...Object.fromEntries(KOLONLAR.map((c) => [c, e[c] ?? null])) })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, eksik }
}

export const rpcDenetle = raporDenetle
