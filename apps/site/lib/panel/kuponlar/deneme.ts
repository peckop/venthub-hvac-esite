/**
 * Panel › Site › Kuponlar "Sepet tutarıyla dene" hesabı (şartname KP-4, KM-4). SAF fonksiyon: ağ yok, yazma yok, `Date.now()` çağırmaz
 * (zaman çağıranın verdiği `simdi`). Kural `supabase/functions/apply-coupon/index.ts` ile BİREBİR aynıdır (25 Aralık 2026 okundu):
 *  - başlangıç: `valid_from` boşsa ya da `<= şimdi`; bitiş: boşsa ya da `> şimdi` (bitiş anı DAHİL DEĞİL); etkin; `kullanılan < sınır` (sınır boşsa sınırsız);
 *    sepet >= en az tutar (boşsa şart yok); geçersiz tarih metni `NaN` olur ve koşulu SAĞLAMAZ (sunucudaki gibi);
 *  - indirim: `percentage` → sepet * değer / 100; DİĞER HER TÜR → sabit değer (sunucudaki `else` dalı);
 *  - sonlu değil ya da <= 0 → sıfır indirim; sepeti geçemez; indirim iki ondalığa yuvarlanır, ödenecek tutar YUVARLANMAMIŞ indirimden hesaplanıp
 *    iki ondalığa yuvarlanır (sunucu `final_total` ile aynı sıra).
 * Sunucu bu üç durumu dışarıdan ayırt ettirmez (tek "uygulanamaz"); panel yöneticisine ayrımı göstermek şartnamede vardır: "uygulanmaz"
 * ile "indirim sıfır" ayrı iki neden olarak döner. Sepet tutarı sonlu ve > 0 değilse `gecersiz_tutar` (sunucudaki `invalid_subtotal`).
 */

export interface KuponKurali {
  /** `percentage` ya da `fixed_amount`; başka kod sunucuda sabit tutar sayılır. */
  tur: string
  deger: number
  enAzTutar: number | null
  baslangic: string | null
  bitis: string | null
  aktif: boolean
  kullanilan: number
  kullanimSiniri: number | null
}

export type DenemeSonucu =
  | { gecerli: true; indirim: number; son: number }
  | { gecerli: false; neden: 'not_applicable' | 'zero_discount' | 'gecersiz_tutar' }

const yuvarla2 = (x: number): number => Number(x.toFixed(2))

export function kuponDene(k: KuponKurali, sepet: number, simdi: number): DenemeSonucu {
  if (!Number.isFinite(sepet) || sepet <= 0) return { gecerli: false, neden: 'gecersiz_tutar' }

  const basladi = k.baslangic === null || new Date(k.baslangic).getTime() <= simdi
  const bitmedi = k.bitis === null || new Date(k.bitis).getTime() > simdi
  const limitUygun = k.kullanimSiniri === null || k.kullanilan < k.kullanimSiniri
  const enAzUygun = k.enAzTutar === null || sepet >= k.enAzTutar
  if (!(basladi && bitmedi && k.aktif && limitUygun && enAzUygun)) return { gecerli: false, neden: 'not_applicable' }

  let indirim = k.tur === 'percentage' ? (sepet * k.deger) / 100 : k.deger
  if (!Number.isFinite(indirim) || indirim <= 0) return { gecerli: false, neden: 'zero_discount' }
  if (indirim > sepet) indirim = sepet
  return { gecerli: true, indirim: yuvarla2(indirim), son: yuvarla2(sepet - indirim) }
}

/**
 * Yazılan sepet tutarını sayıya çevirir: boş → `null` (alan boş); `1250,50` ve `1.250,50` (virgül varsa noktalar binlik ayracıdır) ve `1250.50` kabul edilir;
 * harf, çift ayraç, eksi ve üstel gösterim `NaN` (geçersiz tutar) olur.
 */
export function tutarCoz(ham: string): number | null {
  const t = ham.trim()
  if (t === '') return null
  // Türkçe yazım: virgül ondalık, nokta binliktir. Virgül yoksa ve her noktadan sonra tam üç hane geliyorsa nokta binliktir
  // ("1.250" → 1250, "1.250.000" → 1250000); "1250.50" ve "0.500" gibi başı sıfır olanlar ondalık okunur.
  const binlikNokta = !t.includes(',') && /^[1-9]\d{0,2}(\.\d{3})+$/.test(t)
  const duz = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : binlikNokta ? t.replace(/\./g, '') : t
  return /^\d+(\.\d+)?$/.test(duz) ? Number(duz) : Number.NaN
}
