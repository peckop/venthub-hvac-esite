import type { IadeKaydi } from './okuma'

/**
 * İadeler ekranının saf görünüm kuralları (şartname IA-1, IA-5, IM-1; prototip GR ve iadeSonraki). Geçiş haritası yalnız hangi düğmenin
 * ÇİZİLECEĞİNİ söylemek için okunur, hiçbir geçiş uygulanmaz (yazma dilimi ayrı). Durum kodları prototipinkiyle aynıdır; canlıda görülen kod: `approved`.
 */

export const IADE_SONRAKI: Readonly<Record<string, readonly string[]>> = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['in_transit', 'cancelled'],
  in_transit: ['received', 'cancelled'],
  received: ['refunded'],
  rejected: [],
  refunded: [],
  cancelled: [],
}

/** Panelden YAZILAMAYAN hedefler (STS-115): para iadesi (`received -> refunded`) ayrı akıştır; düğme çizilir ama devre dışıdır ("Henüz açık değil"). */
export const IADE_KAPALI_HEDEFLER: ReadonlySet<string> = new Set(['refunded'])

export function sonrakiDurumlar(durum: string): readonly string[] {
  return Object.hasOwn(IADE_SONRAKI, durum) ? (IADE_SONRAKI[durum] ?? []) : []
}

export const SUZGEC_KIMLIKLERI = ['acik', 'kapanan', 'hepsi'] as const
export type Suzgec = (typeof SUZGEC_KIMLIKLERI)[number]

const GRUP: Readonly<Record<Exclude<Suzgec, 'hepsi'>, readonly string[]>> = {
  acik: ['requested', 'approved', 'in_transit', 'received'],
  kapanan: ['refunded', 'rejected', 'cancelled'],
}

/** `?s=` değeri; tanınmayan ya da yok → varsayılan `acik`. */
export function suzgecCoz(ham: string | string[] | undefined): Suzgec {
  const v = Array.isArray(ham) ? ham[0] : ham
  return SUZGEC_KIMLIKLERI.find((k) => k === v) ?? 'acik'
}

/** Bilinmeyen durum kodu Açık'ta da Kapanan'da da sayılmaz; yalnız Hepsi'nde görünür (ham kodla, nötr rozetle). */
export function suzgecUyar(s: Suzgec, durum: string): boolean {
  return s === 'hepsi' || GRUP[s].includes(durum)
}

export function sayaclar(liste: readonly IadeKaydi[]): Record<Suzgec, number> {
  return {
    acik: liste.filter((x) => suzgecUyar('acik', x.durum)).length,
    kapanan: liste.filter((x) => suzgecUyar('kapanan', x.durum)).length,
    hepsi: liste.length,
  }
}

/** Yeni → eski (talep zamanı). */
export function yeniyiUsteAl(liste: readonly IadeKaydi[]): IadeKaydi[] {
  return [...liste].sort((a, b) => (a.talepTarihi < b.talepTarihi ? 1 : a.talepTarihi > b.talepTarihi ? -1 : 0))
}

export type RozetSinifi = 'hukum' | 'soluk' | 'nesnel'

/** Prototip: refunded hüküm, rejected ve cancelled soluk, diğerleri (bilinmeyen dahil) nesnel. */
export function rozetSinifi(kod: string): RozetSinifi {
  if (kod === 'refunded') return 'hukum'
  if (kod === 'rejected' || kod === 'cancelled') return 'soluk'
  return 'nesnel'
}
