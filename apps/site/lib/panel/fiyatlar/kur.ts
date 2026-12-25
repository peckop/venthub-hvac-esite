import { KUR_PARALARI, type KurDegeri, type KurKaynagi } from './tipler'

/**
 * Kur kartı mantığı (URN-376; şartname FY-2, pricing-standard §4). Saf; ağ yok.
 *
 * Kaydın yönü: prodda `currency_rates` satırları `base_ccy = TRY`, `quote_ccy = USD | EUR` ve `rate` ≈ 48 (16 Aralık 2026 ölçümü:
 * USD 47,84–51,58; EUR 54,95–56,50): yani `rate`, 1 birim yabancı paranın TL karşılığıdır ve olduğu gibi gösterilir (çevrim yok).
 *
 * BAYATLIK: şartnamede ve pricing-standard'da gün sayısı YAZILI DEĞİL (§4: TCMB kuru iş günü ~15:30'dan sonra yayınlanır, hafta sonu ve
 * tatilde son kur taşınır; "N saatten bayat satır uyarı üretir" der ama N vermez). Burada seçilen eşik KUR_BAYAT_GUN = 3 gündür:
 * cuma kuru pazartesi gösterilir (3 gün) ve bayat SAYILMAZ; 3 günü aşan fark bayattır. Uzun resmî tatilde yanlış alarm verebilir;
 * değer sahibi (Muhasebe/OPS) yazılı karar verene dek bu sabit tek yerdedir.
 */
export const KUR_BAYAT_GUN = 3

const GUN = /^(\d{4})-(\d{2})-(\d{2})$/

function gunSayisi(gun: string): number | null {
  const m = GUN.exec(gun)
  if (m === null) return null
  const y = Number(m[1])
  const a = Number(m[2])
  const g = Number(m[3])
  const t = Date.UTC(y, a - 1, g)
  const d = new Date(t)
  // 2026-13-40 gibi taşan günler başka bir güne kayar; yalnız gerçek takvim günü kabul edilir.
  return d.getUTCFullYear() === y && d.getUTCMonth() === a - 1 && d.getUTCDate() === g ? Math.floor(t / 86_400_000) : null
}

/** `a` ve `b` YYYY-MM-DD günleri arasındaki tam gün farkı (b − a); biçim bozuksa null. */
export function gunFarki(a: string, b: string): number | null {
  const x = gunSayisi(a)
  const y = gunSayisi(b)
  return x === null || y === null ? null : y - x
}

/** İstanbul takvim günü (YYYY-MM-DD): sunucu saat dilimi ne olursa olsun kuru gören kullanıcının günü. */
export function istanbulGunu(simdi: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(simdi)
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'

/** PostgREST `numeric` değerini sayı ya da metin olarak verebilir. */
export function sayiVeyaNull(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null
  if (metinMi(x) && x.trim() !== '' && Number.isFinite(Number(x))) return Number(x)
  return null
}

function kaynakCoz(ham: string): KurKaynagi {
  const k = ham.trim().toLowerCase()
  if (k === 'tcmb') return 'tcmb'
  if (k === 'manual' || k === 'elle') return 'elle'
  return 'diger'
}

interface KurSatiri {
  taban: string
  hedef: string
  kur: number
  spreadYuzde: number
  kaynak: KurKaynagi
  gun: string
  alinma: string
}

function satirCoz(ham: unknown): KurSatiri | null {
  if (!nesneMi(ham)) return null
  const { base_ccy: taban, quote_ccy: hedef, source, effective_date: gun, fetched_at: alinma } = ham
  if (!metinMi(taban) || taban === '' || !metinMi(hedef) || hedef === '' || !metinMi(source) || !metinMi(gun) || !metinMi(alinma)) return null
  const kur = sayiVeyaNull(ham.rate)
  const spread = sayiVeyaNull(ham.spread_pct)
  if (kur === null || kur <= 0 || spread === null || gunSayisi(gun) === null) return null
  return { taban, hedef, kur, spreadYuzde: spread, kaynak: kaynakCoz(source), gun, alinma }
}

/** Aynı gün iki kayıt varsa elle ezilmiş (manual) önceliklidir (pricing-standard §4: "daha yüksek öncelik"), sonra en geç alınan. */
function daha(a: KurSatiri, b: KurSatiri): boolean {
  if (a.gun !== b.gun) return a.gun > b.gun
  if ((a.kaynak === 'elle') !== (b.kaynak === 'elle')) return a.kaynak === 'elle'
  return a.alinma > b.alinma
}

/**
 * Ham satırlardan her yabancı para için EN YENİ kuru seçer. Ayrıştırılamayan satır bütün sonucu null yapar (yarım kur gösterilmez).
 * Hiç satır yoksa boş dizi: "kayıt yok" (okunamadıdan ayrı). Sıra: USD, EUR.
 */
export function kurlariCoz(ham: unknown, bugun: string): readonly KurDegeri[] | null {
  if (!Array.isArray(ham)) return null
  const satirlar: KurSatiri[] = []
  for (const h of ham as unknown[]) {
    const s = satirCoz(h)
    if (s === null) return null
    satirlar.push(s)
  }
  const sonuc: KurDegeri[] = []
  for (const para of KUR_PARALARI) {
    let en: KurSatiri | null = null
    for (const s of satirlar) if (s.hedef === para && (en === null || daha(s, en))) en = s
    if (en === null) continue
    const fark = Math.max(0, gunFarki(en.gun, bugun) ?? 0)
    sonuc.push({ para, taban: en.taban, kur: en.kur, spreadYuzde: en.spreadYuzde, kaynak: en.kaynak, gun: en.gun, gunFarki: fark, bayat: fark > KUR_BAYAT_GUN })
  }
  return sonuc
}

const yerel = (dil: 'tr' | 'en'): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

/** Kurun taban para birimi simgesi VERİDEN (taban kodu); tanınmayan kod olduğu gibi yazılır. */
const TABAN_SIMGESI: Readonly<Record<string, string>> = { TRY: '₺', TL: '₺' }

/** "48,1234 ₺" (EN: "48.1234 ₺"): iki ile dört ondalık arası, sondaki gereksiz sıfır yazılmaz. */
export function kurYaz(kur: number, taban: string, dil: 'tr' | 'en'): string {
  const sayi = new Intl.NumberFormat(yerel(dil), { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(kur)
  return `${sayi} ${Object.hasOwn(TABAN_SIMGESI, taban) ? TABAN_SIMGESI[taban] : taban}`
}

/** "+%1,5" (kur farkı payı); 0 ise null. */
export function spreadYaz(yuzde: number, dil: 'tr' | 'en'): string | null {
  if (!(yuzde > 0)) return null
  return `+%${new Intl.NumberFormat(yerel(dil), { maximumFractionDigits: 2 }).format(yuzde)}`
}

/** YYYY-MM-DD günü yerel biçimde yazar (saat dilimi kayması olmaz: gün UTC öğlesi olarak okunur); bozuksa girdiyi döner. */
export function gunYaz(gun: string, dil: 'tr' | 'en'): string {
  const n = gunSayisi(gun)
  if (n === null) return gun
  return new Intl.DateTimeFormat(yerel(dil), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(n * 86_400_000 + 43_200_000))
}
