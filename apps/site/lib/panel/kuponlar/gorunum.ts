import type { KuponKaydi } from './okuma'

/**
 * Kuponlar ekranının saf görünüm kuralları (şartname KP-1, KP-3; prototip suzS ve rozet). Süzgeç `is_active` bayrağına bakar
 * (süresi dolmuş ama bayrağı açık kupon "Etkin" kalır, Deneme bölümü süreyi ayrıca söyler).
 */

export const SUZGEC_KIMLIKLERI = ['acik', 'pasif', 'hepsi'] as const
export type Suzgec = (typeof SUZGEC_KIMLIKLERI)[number]

/** `?s=` değeri; tanınmayan ya da yok → varsayılan `acik` (Etkin). */
export function suzgecCoz(ham: string | string[] | undefined): Suzgec {
  const v = Array.isArray(ham) ? ham[0] : ham
  return SUZGEC_KIMLIKLERI.find((k) => k === v) ?? 'acik'
}

export function suzgecUyar(s: Suzgec, aktif: boolean): boolean {
  return s === 'hepsi' || (s === 'acik' ? aktif : !aktif)
}

export function sayaclar(liste: readonly KuponKaydi[]): Record<Suzgec, number> {
  return {
    acik: liste.filter((x) => suzgecUyar('acik', x.aktif)).length,
    pasif: liste.filter((x) => suzgecUyar('pasif', x.aktif)).length,
    hepsi: liste.length,
  }
}

/** Yeni → eski (oluşturma zamanı). */
export function yeniyiUsteAl(liste: readonly KuponKaydi[]): KuponKaydi[] {
  return [...liste].sort((a, b) => (a.olusturma < b.olusturma ? 1 : a.olusturma > b.olusturma ? -1 : 0))
}

export type RozetSinifi = 'hukum' | 'soluk'

/** Prototip: etkin hüküm, durdurulmuş soluk. */
export function rozetSinifi(aktif: boolean): RozetSinifi {
  return aktif ? 'hukum' : 'soluk'
}

export type GecerlilikGorunumu = { tur: 'suresiz' } | { tur: 'aralik'; baslangic: string | null; bitis: string | null }

/** İkisi de boşsa "Süresiz"; yalnız biri boşsa o yan "—" (çağıran `null` yerine "—" yazar). */
export function gecerlilik(k: Pick<KuponKaydi, 'baslangic' | 'bitis'>): GecerlilikGorunumu {
  return k.baslangic === null && k.bitis === null ? { tur: 'suresiz' } : { tur: 'aralik', baslangic: k.baslangic, bitis: k.bitis }
}
