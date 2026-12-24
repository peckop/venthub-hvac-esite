/**
 * KTL-235 · Ses basıncı (Lp) ölçüm mesafesi: `ses_lp_dba` dolu, `ses_lp_mesafe_m` boş 127 kademe satırı (41 model, Lineo ve In-Line Circular): SAF kurallar (ağ ve dosya yok; testli).
 * Yalnız `ses_lp_mesafe_m` yazılır; mesafe kaynak sayfasından alıntıyla manifestte durur, varsayım yoktur. Kaynakta mesafe yoksa model manifeste girmez, satırı boş kalır.
 * Satır kurulumu: mevcut satırın bütün kolonları aynen taşınır, yalnız `ses_lp_mesafe_m` değişir (diğer kolonlar değişmez; son denetim bunu ölçer).
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim }

const SHA = /^[0-9a-f]{64}$/

/** Manifest tutarlılığı: her kaynakta belge, pdf özeti, sayfa, mesafe ve alıntı; her model tanımlı kaynağa bağlı; beklenen satır sayısı pozitif. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir <= 0) h.push('beklenen_satir pozitif tam sayı olmalı')
  const kaynaklar = Object.entries(m?.kaynaklar ?? {})
  if (!kaynaklar.length) h.push('kaynak yok')
  for (const [ad, k] of kaynaklar) {
    if (!k.belge || !SHA.test(k.pdf_hash ?? '')) h.push(`kaynak ${ad}: belge ya da pdf_hash (64 hane) eksik`)
    if (!Number.isInteger(k.sayfa) || k.sayfa <= 0) h.push(`kaynak ${ad}: sayfa yok`)
    if (!(k.ses_mesafe_m > 0)) h.push(`kaynak ${ad}: ses_mesafe_m (ölçüm mesafesi, m) eksik; mesafesiz değer yazılmaz`)
    if (!k.alinti || typeof k.alinti !== 'string') h.push(`kaynak ${ad}: sayfadan alıntı yok`)
  }
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  for (const [sku, kaynak] of modeller) {
    if (!/^VRT-\d+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    if (!m.kaynaklar?.[kaynak]) h.push(`${sku}: kaynak "${kaynak}" tanımsız`)
  }
  return h
}

/**
 * Hedef satırlar: manifestteki modellerin `ses_lp_dba` dolu ve `ses_lp_mesafe_m` boş satırları, tüm kolonlar aynen + mesafe.
 * `celiski`: mesafesi zaten dolu ama manifesttekinden farklı olan satırlar (bu satırlara DOKUNULMAZ, yazım durur).
 */
export function satirlariKur(manifest, modelKimlikleri, mevcut) {
  const kaynakMesafe = (sku) => manifest.kaynaklar[manifest.modeller[sku]].ses_mesafe_m
  const skuKimlik = new Map(Object.entries(modelKimlikleri).map(([sku, id]) => [id, sku]))
  const celiski = []
  const satirlar = []
  for (const s of mevcut) {
    const sku = skuKimlik.get(s.model_id)
    if (!sku || s.ses_lp_dba === null || s.ses_lp_dba === undefined) continue
    const mesafe = kaynakMesafe(sku)
    if (s.ses_lp_mesafe_m !== null && s.ses_lp_mesafe_m !== undefined) {
      if (Number(s.ses_lp_mesafe_m) !== mesafe) celiski.push(`${sku}#${s.kademe_no}: canlıda ${s.ses_lp_mesafe_m} m, kaynakta ${mesafe} m`)
      continue
    }
    satirlar.push({ model_id: s.model_id, kademe_no: s.kademe_no, ...Object.fromEntries(KOLONLAR.map((k) => [k, s[k] ?? null])), ses_lp_mesafe_m: mesafe })
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

export const rpcDenetle = raporDenetle
