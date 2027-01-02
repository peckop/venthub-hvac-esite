import type { SiparisKaydi } from './okuma'

/**
 * Site siparişleri ekranının saf görünüm kuralları (STS-107). Durum geçiş haritası veritabanı kuralının (monoton tetik
 * `venthub_orders_monoton_durum`, `siparis_gecis.ts`) aynısıdır; burada yalnız hangi düğmenin ÇİZİLECEĞİNİ söylemek için okunur,
 * hiçbir geçiş uygulanmaz (yazma dilimi ayrı).
 */

export const SIPARIS_SONRAKI: Readonly<Record<string, readonly string[]>> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}

/** Teslim edilmiş sipariş iptal edilemez (D2 kararı 3): `delivered` için harita boştur, `İptal et` hiç çizilmez. */
export function sonrakiDurumlar(durum: string): readonly string[] {
  return Object.hasOwn(SIPARIS_SONRAKI, durum) ? (SIPARIS_SONRAKI[durum] ?? []) : []
}

/**
 * Panelden YAZILAMAYAN geçişler (STS-115): düğme çizilir ama devre dışıdır ("Henüz açık değil"). Kapalı kalanlar: `confirmed` (elle Ödendi), `shipped` (kargoya verildi).
 * Açık üç geçiş ön koşul tutmuyorsa yine kapalı çizilir (UI izni DB izninin ötesine geçmez; karar yine veritabanındadır):
 * `processing` yalnız ödenmiş siparişte, `delivered` yalnız takip numarası ve taşıyıcı doluyken, `cancelled` yalnız bekleyen ve ödenmemiş (bekleyen ya da başarısız ödeme) siparişte.
 */
export function kapaliGecisler(s: Pick<SiparisKaydi, 'durum' | 'odemeDurumu' | 'tasiyici' | 'takipNo'>): ReadonlySet<string> {
  const kapali = new Set<string>(['confirmed', 'shipped'])
  if (s.odemeDurumu !== 'paid') kapali.add('processing')
  if (s.tasiyici === null || s.takipNo === null) kapali.add('delivered')
  const odenmemis = s.odemeDurumu === null || s.odemeDurumu === 'pending' || s.odemeDurumu === 'failed'
  if (s.durum !== 'pending' || !odenmemis) kapali.add('cancelled')
  return kapali
}

export const SUZGEC_KIMLIKLERI =['acik', 'kargoda', 'kapanan', 'hepsi'] as const
export type Suzgec = (typeof SUZGEC_KIMLIKLERI)[number]

const GRUP: Readonly<Record<Exclude<Suzgec, 'hepsi'>, readonly string[]>> = {
  acik: ['pending', 'confirmed', 'processing'],
  kargoda: ['shipped'],
  kapanan: ['delivered', 'cancelled'],
}

/** `?s=` değeri; tanınmayan ya da yok → varsayılan `acik`. */
export function suzgecCoz(ham: string | string[] | undefined): Suzgec {
  const v = Array.isArray(ham) ? ham[0] : ham
  return SUZGEC_KIMLIKLERI.find((k) => k === v) ?? 'acik'
}

export function suzgecUyar(s: Suzgec, durum: string): boolean {
  return s === 'hepsi' || GRUP[s].includes(durum)
}

export function sayaclar(liste: readonly SiparisKaydi[]): Record<Suzgec, number> {
  return {
    acik: liste.filter((x) => suzgecUyar('acik', x.durum)).length,
    kargoda: liste.filter((x) => suzgecUyar('kargoda', x.durum)).length,
    kapanan: liste.filter((x) => suzgecUyar('kapanan', x.durum)).length,
    hepsi: liste.length,
  }
}

/** Yeni → eski (oluşturma zamanı). Okuma zaten böyle sıralar; süzgeç sonrası sırayı ekran da güvenceye alır. */
export function yeniyiUsteAl(liste: readonly SiparisKaydi[]): SiparisKaydi[] {
  return [...liste].sort((a, b) => (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0))
}

export type RozetSinifi = 'hukum' | 'soluk' | 'nesnel'

/** Prototip js:56: hukum (delivered, refunded, paid, aktif), soluk (cancelled, rejected, failed, askida, pasif), diğer nesnel. */
export function rozetSinifi(kod: string): RozetSinifi {
  if (['delivered', 'refunded', 'paid', 'aktif'].includes(kod)) return 'hukum'
  if (['cancelled', 'rejected', 'failed', 'askida', 'pasif'].includes(kod)) return 'soluk'
  return 'nesnel'
}
