// Betik adından bağımsız ortak değer kuralları (KTL-336, OPS-910): sayiOku ve bosMu ktl236-kurallar.mjs'ten AYNEN taşındı, davranış değişmedi.
// ktl236-kurallar silinirken (vade 23 Ocak 2027) ops870/ops873/ops878-kurallar bu modülden okur.

/** Sayı karşılaştırması (metin "1100.0000", sayı 1100 ve ölçü nesnesi aynı kabul edilir; küçük kayan nokta toleransı yok: tam eşitlik). */
export function sayiOku(v) {
  if (v === undefined || v === null) return null
  if (typeof v === 'object') return sayiOku(v.amount)
  if (typeof v === 'string') {
    if (!v.trim()) return null
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/**
 * Alan boş mu (KATI; apply ve yazılı-onay rollback kapısı AYNI yüklemi kullanır, ARC-432): yok, null, boş/boşluk metni ya da
 * miktarı boş ÖLÇÜ nesnesi (anahtarlar yalnız amount/unit/family/base_data/base_unit/symbol). 0 DOLU sayılır.
 * Çözümlenemeyen DOLU değerler ("abc", "230/400", true, [], {foo:1}, {amount:"abc"}) DOLUDUR: ezilmez ('dolu-farkli'),
 * eskiden sayısal okuma null verince "boş" sayılıp ezilebiliyordu.
 */
const OLCU_ANAHTARLARI = new Set(['amount', 'unit', 'family', 'base_data', 'base_unit', 'symbol'])
const bosDize = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
export function bosMu(v) {
  if (bosDize(v)) return true
  if (typeof v !== 'object' || Array.isArray(v)) return false
  return Object.keys(v).every((a) => OLCU_ANAHTARLARI.has(a)) && bosDize(v.amount) && (v.base_data === undefined || bosDize(v.base_data))
}
