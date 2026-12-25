import { KART_ANAHTARLARI, KART_YENI_METIN, type UrunKartiMetni } from '@/components/panel/urunler/kart-metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * SUNUCU: istemciye giden sözlük parçası yalnız kartın anahtarlarıdır, tam sözlük değil (kural 4). Sözlükte BULUNMAYAN anahtar için `KART_YENI_METIN`
 * (sözlük sahibi şeride verilene dek geçici; bkz. kart-metin.ts) kullanılır; sözlükte varsa sözlük kazanır.
 */
export function urunKartiMetniDilden(dil: Dil): UrunKartiMetni {
  const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const yeni: Readonly<Record<string, string>> = KART_YENI_METIN[dil]
  const metin: Record<string, string> = {}
  for (const anahtar of KART_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(yeni)) metin[anahtar] = kaynak[anahtar] ?? deger
  return metin
}
