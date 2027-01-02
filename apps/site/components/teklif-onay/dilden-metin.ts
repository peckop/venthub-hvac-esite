import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { TEKLIF_ONAY_ANAHTARLARI, type TeklifOnayMetni } from './metin'

/**
 * Teklif onay ekranı ile sözlük arasındaki köprü (STS-52). SUNUCU tarafıdır; hiçbir `'use client'` dosyası bunu (ya da `@/i18n`'i)
 * içe almaz (INV-YENI-SITE-SOZLUK-3). Dönen nesne yalnız `TEKLIF_ONAY_ANAHTARLARI` değerlerini taşır; tam sözlük istemciye gitmez.
 */
export function teklifOnayMetniDilden(dil: Dil): TeklifOnayMetni {
  const kaynak = sozluk(dil)
  return Object.fromEntries(TEKLIF_ONAY_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}
