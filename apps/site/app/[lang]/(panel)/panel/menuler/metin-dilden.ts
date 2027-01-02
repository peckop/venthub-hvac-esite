import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { EKSIK_ANAHTARLAR, MENU_ANAHTARLARI, type MenuMetni, YEDEK_METIN } from '@/lib/panel/menuler/metin'
import { menuAdAnahtarlari } from '@/lib/panel/menuler/okuma'

/**
 * Panel › Menüler sayfasının metni (URN-385). Sunucu bileşeni; yalnız bu ekranın anahtarları ve menü öğesi adları okunur, tam sözlük taşınmaz.
 * Sözlükte olmayan anahtar (`EKSIK_ANAHTARLAR`) yedek metne düşer; o da yoksa boş döner (boş değer çizilmez, bkz. page.tsx).
 */
function sec(dil: Dil, anahtarlar: readonly string[]): MenuMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of anahtarlar) {
    const deger = kaynak[anahtar]
    metin[anahtar] = deger !== undefined && deger !== '' ? deger : (YEDEK_METIN[dil][anahtar] ?? '')
  }
  return metin
}

export interface MenuSayfaMetni {
  /** Etkin dilin ekran metni ve öğe adları. */
  M: MenuMetni
  /** Öğe adlarının Türkçe ve İngilizce karşılığı ("Ad (TR)" ve "Ad (EN)" alanlarının gri yer tutucusu). */
  adTr: MenuMetni
  adEn: MenuMetni
}

export function menuMetniDilden(dil: Dil): MenuSayfaMetni {
  const adlar = menuAdAnahtarlari()
  return { M: sec(dil, [...MENU_ANAHTARLARI, ...EKSIK_ANAHTARLAR, ...adlar]), adTr: sec('tr', adlar), adEn: sec('en', adlar) }
}
