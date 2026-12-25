import { FIRMA_ANAHTARLARI, FIRMA_YENI_METIN, type FirmaMetni } from '@/components/panel/ayar/firma-metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * SUNUCU: istemciye giden sözlük parçası yalnız Firma bilgileri anahtarlarıdır, tam sözlük değil (kural 4). Sözlükte BULUNMAYAN anahtar için
 * `FIRMA_YENI_METIN` (geçici; bkz. firma-metin.ts) kullanılır; sözlükte varsa sözlük kazanır.
 */
export function firmaMetniDilden(dil: Dil): FirmaMetni {
  const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const yeni: Readonly<Record<string, string>> = FIRMA_YENI_METIN[dil]
  const metin: Record<string, string> = {}
  for (const anahtar of FIRMA_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(yeni)) metin[anahtar] = kaynak[anahtar] ?? deger
  return metin
}
