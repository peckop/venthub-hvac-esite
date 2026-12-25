/**
 * Rol değişimi ön kapısı (STS-126; saf). Veritabanı tetiği (`enforce_role_change`, ALT-445) asıl kapıdır; bu kapı OPS kuralını ekran ve sunucu eylemi
 * katmanında uygular ve veritabanına GİTMEDEN reddeder:
 *  - `kendi`: kişi kendi satırında rolü değiştiremez (veritabanında yalnız yönetici için kapalı; firma sahibi için ekran kuralıdır).
 *  - `sahip`: firma sahibinin (`super_admin`) rolüne ekrandan dokunulmaz. Bu, son firma sahibinin düşürülmesini de ekrandan imkânsız kılar
 *    (sahip satırı hiç değişmez); nihai sayım kuralı (en az bir sahip kalır) veritabanı tetiğindedir.
 *  - `yok`: hedefin personel profili bu kiracıda bulunamadı (profil yok, başka kiracı ya da müşteri rolü).
 */
export type DegisimEngeli = 'kendi' | 'sahip' | 'yok'

export interface DegisimHedefi {
  readonly id: string
  /** Profilden okunan rol; profil yoksa `null`. */
  readonly rol: string | null
}

export function degisimEngeli(hedef: DegisimHedefi, benimId: string): DegisimEngeli | null {
  if (hedef.id === benimId) return 'kendi'
  if (hedef.rol === null || hedef.rol === 'user') return 'yok'
  if (hedef.rol === 'super_admin') return 'sahip'
  return null
}
