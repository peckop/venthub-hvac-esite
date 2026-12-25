import type { UyeKaydi } from './okuma'

/**
 * Site kullanıcıları ekranının saf görünüm kuralları (şartname UY-1, UY-3; prototip suzS ve rozet). Süzgeç rol KODUNA bakar (gösterim): `user` Müşteri,
 * diğer her kod (tanınmayanlar dahil) Personel. Bu sınıflama yalnız listeyi bölmek içindir, yetki kararı değildir.
 */

export const SUZGEC_KIMLIKLERI = ['musteri', 'personel', 'hepsi'] as const
export type Suzgec = (typeof SUZGEC_KIMLIKLERI)[number]

/** `?s=` değeri; tanınmayan ya da yok → varsayılan `musteri`. */
export function suzgecCoz(ham: string | string[] | undefined): Suzgec {
  const v = Array.isArray(ham) ? ham[0] : ham
  return SUZGEC_KIMLIKLERI.find((k) => k === v) ?? 'musteri'
}

export const MUSTERI_ROLU = 'user'

export function suzgecUyar(s: Suzgec, rol: string): boolean {
  return s === 'hepsi' || (s === 'musteri' ? rol === MUSTERI_ROLU : rol !== MUSTERI_ROLU)
}

export function sayaclar(liste: readonly UyeKaydi[]): Record<Suzgec, number> {
  return {
    musteri: liste.filter((x) => suzgecUyar('musteri', x.rol)).length,
    personel: liste.filter((x) => suzgecUyar('personel', x.rol)).length,
    hepsi: liste.length,
  }
}

/** Ada göre (tr sırası); adı olmayanlar sonda, eşitlikte kimliğe göre (kararlı sıra). */
export function adaGoreSirala(liste: readonly UyeKaydi[]): UyeKaydi[] {
  return [...liste].sort((a, b) => {
    if ((a.ad === null) !== (b.ad === null)) return a.ad === null ? 1 : -1
    const ad = (a.ad ?? '').localeCompare(b.ad ?? '', 'tr')
    return ad !== 0 ? ad : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

export type RozetSinifi = 'nesnel' | 'hukum'

const PERSONEL_ROLLERI: readonly string[] = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer']

/** Prototip: müşteri nesnel, bilinen personel rolleri hüküm; tanınmayan kod nötr (nesnel). */
export function rozetSinifi(rol: string): RozetSinifi {
  return PERSONEL_ROLLERI.includes(rol) ? 'hukum' : 'nesnel'
}

/** Rol kodu → sözlük anahtarı (şartname UM-1, yedi rol). Üretilmiş sözlükte hazır karşılığı olanlar o anahtara bağlıdır. */
export const ROL_ANAHTARI = {
  super_admin: 'sy.rol-super_admin',
  admin: 'pn.rol-admin',
  moderator: 'sy.rol-moderator',
  warehouse: 'pn.rol-warehouse',
  sales: 'pn.rol-sales',
  viewer: 'sy.rol-viewer',
  user: 'ca.rol-musteri',
} as const
export type BilinenRol = keyof typeof ROL_ANAHTARI

export const ROL_KODLARI = Object.keys(ROL_ANAHTARI) as BilinenRol[]

export function bilinenRolMu(rol: string): rol is BilinenRol {
  return Object.hasOwn(ROL_ANAHTARI, rol)
}
