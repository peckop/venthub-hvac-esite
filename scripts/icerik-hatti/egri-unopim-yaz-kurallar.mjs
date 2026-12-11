/**
 * KATALOG · egri-unopim-yaz.mjs'in saf yardımcıları (KTL-137/138). Ağa çıkmaz, dosyaya yazmaz.
 */
export const ETIKETLER = ['kitapcik_tablo', 'kitapcik_grafik', 'turetilmis']
export const ALANLAR = ['pq_curve', 'pq_curve_kaynak', 'pq_curve_kaynak_ref']

/** Kaynak metnini ≤250 karaktere, cümle sınırında keser (UnoPIM metin özniteliği sınırı). */
export function refMetni(kaynakMetni) {
  const m = String(kaynakMetni ?? '').trim()
  if (m.length <= 250) return m
  const kes = m.slice(0, 250)
  const nokta = kes.lastIndexOf('. ')
  return nokta > 60 ? kes.slice(0, nokta + 1) : `${kes.slice(0, 247)}...`
}

/** Yazımdan önce/sonra karşılaştırma: üç hedef alan ve updated_at dışında ürün aynı mı (string imzası). */
export function hedefDisi(u) {
  const c = JSON.parse(JSON.stringify(u))
  delete c.updated_at
  if (c.values?.common) for (const a of ALANLAR) delete c.values.common[a]
  return JSON.stringify(c)
}
