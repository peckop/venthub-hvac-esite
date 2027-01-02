import type { Rol } from '@/lib/yetki/roller'

/**
 * Panel › Kullanıcılar (personel ve roller; STS-126) saf görünüm kuralları. Kullanıcılar = personel, Üyeler = müşteri (OPS kararı):
 * `user` rolü bu ekranda ÇİZİLMEZ ve yazılmaz. Bu sınıflama yalnız listeyi böler; yetki kararı değildir (karar sunucuda: `yazma.ts`).
 */

/** Ekranda çizilen roller: `user` (müşteri) hariç altı kod. Sıra: yetkiden yetkisize. */
export const PERSONEL_ROLLERI: readonly Rol[] = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer']

/**
 * Bu ekrandan ATANABİLEN roller. `super_admin` (firma sahibi) yoktur: firma sahibinin rolüne ekrandan dokunulmaz ve ekrandan geri alınamayacak bir
 * yetki verilmez (OPS kararı). Veritabanı yönetici rol atamasına devam eder; bu daraltma yalnız ekran ve sunucu eylemi içindir.
 */
export const ATANABILIR_ROLLER: readonly Rol[] = ['admin', 'moderator', 'warehouse', 'sales', 'viewer']

export function personelRoluMu(rol: unknown): rol is Rol {
  return typeof rol === 'string' && (PERSONEL_ROLLERI as readonly string[]).includes(rol)
}

export function atanabilirRolMu(rol: unknown): rol is Rol {
  return typeof rol === 'string' && (ATANABILIR_ROLLER as readonly string[]).includes(rol)
}

/** Rol kodu → sözlük anahtarı. Hepsi üretilmiş sözlükte hazırdır (prototip adları): Firma sahibi, Yönetici, İçerik, Depo, Satış, İzleyici. */
export const ROL_ANAHTARI = {
  super_admin: 'pn.rol-super_admin',
  admin: 'pn.rol-admin',
  moderator: 'pn.rol-moderator',
  warehouse: 'pn.rol-warehouse',
  sales: 'pn.rol-sales',
  viewer: 'pn.rol-viewer',
} as const satisfies Readonly<Partial<Record<Rol, string>>>

export const SUZGEC_KIMLIKLERI = ['hepsi', ...PERSONEL_ROLLERI] as const
export type Suzgec = (typeof SUZGEC_KIMLIKLERI)[number]

/** `?s=` değeri; tanınmayan ya da yok → `hepsi`. */
export function suzgecCoz(ham: string | string[] | undefined): Suzgec {
  const v = Array.isArray(ham) ? ham[0] : ham
  return SUZGEC_KIMLIKLERI.find((k) => k === v) ?? 'hepsi'
}

export function suzgecUyar(s: Suzgec, rol: string): boolean {
  return s === 'hepsi' || s === rol
}

export function sayaclar(liste: readonly { rol: string }[]): Record<Suzgec, number> {
  const sonuc = { hepsi: liste.length } as Record<Suzgec, number>
  for (const r of PERSONEL_ROLLERI) sonuc[r] = liste.filter((x) => x.rol === r).length
  return sonuc
}

/** Ada göre (tr sırası); adı olmayanlar sonda, eşitlikte kimliğe göre (kararlı sıra). */
export function adaGoreSirala<T extends { id: string; ad: string | null }>(liste: readonly T[]): T[] {
  return [...liste].sort((a, b) => {
    if ((a.ad === null) !== (b.ad === null)) return a.ad === null ? 1 : -1
    const ad = (a.ad ?? '').localeCompare(b.ad ?? '', 'tr')
    return ad !== 0 ? ad : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}
