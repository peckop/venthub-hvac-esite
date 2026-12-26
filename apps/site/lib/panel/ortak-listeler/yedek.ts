import type { Rol } from '@/lib/yetki/roller'

/**
 * Ayar yedeği kartının rol koşulu (URN-413 B; şartname OL-22, OPS düzeltmeleri 2 ve 3). Rol yalnız doğrulanmış belirteçten gelir (`cagiranBilgisi`, kural 12).
 * Kart `admin` ve `super_admin`'e çizilir; yedeği YAZMAK yalnız firma sahibinindir (`super_admin`), `admin` kartı görür ve `ol.yd-yetki` metni çıkar.
 * Başka rolde ya da rolsüz çağrıda kart çizilmez (fail-closed). Yazma yolu henüz yok: yetkili rol için de bütün kontroller devre dışıdır.
 */
export interface YedekGorunumu {
  /** Kart çizilir mi. */
  cizilir: boolean
  /** "Yedeği yalnız Firma sahibi yazabilir" metni çıkar mı. */
  yetkiMetni: boolean
}

export function yedekGorunumu(rol: Rol | null): YedekGorunumu {
  if (rol === 'super_admin') return { cizilir: true, yetkiMetni: false }
  if (rol === 'admin') return { cizilir: true, yetkiMetni: true }
  return { cizilir: false, yetkiMetni: false }
}
