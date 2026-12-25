import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { EKSIK_ANAHTARLAR, GORSEL_ANAHTARLARI, type GorselMetni, YEDEK_METIN } from '@/lib/panel/gorseller/metin'

/**
 * SUNUCU: istemciye giden sözlük parçası yalnız Görseller ve liste kalıbı anahtarları ile DS önekleridir, tam sözlük değil (kural 4).
 * Sözlükte olmayan anahtarlar (`EKSIK_ANAHTARLAR`) için yedek metin verilir; sözlükte dolu değer varsa o kazanır.
 */
export function gorselMetniDilden(dil: Dil): GorselMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of [...LISTE_ANAHTARLARI, ...GORSEL_ANAHTARLARI]) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (LISTE_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  const yedek = YEDEK_METIN[dil === 'en' ? 'en' : 'tr']
  for (const anahtar of EKSIK_ANAHTARLAR) {
    const deger = kaynak[anahtar]
    metin[anahtar] = typeof deger === 'string' && deger.trim() !== '' ? deger : yedek[anahtar]
  }
  return metin
}
