import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { SEPET_ANAHTARLARI, VAZGEC_ANAHTARLARI, type SepetMetni } from './metin'

/**
 * Sepet ekranları ile sözlük arasındaki köprü (URN-353). SUNUCU tarafıdır; hiçbir `'use client'` dosyası bunu (ya da `@/i18n`'i)
 * içe almaz (INV-YENI-SITE-SOZLUK-3). Dönen nesne yalnız ilgili anahtarların değerlerini taşır; tam sözlük istemciye gitmez.
 */
function sec(dil: Dil, anahtarlar: readonly (keyof ReturnType<typeof sozluk>)[]): SepetMetni {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

export function sepetMetniDilden(dil: Dil): SepetMetni {
  return sec(dil, SEPET_ANAHTARLARI)
}

export function vazgecMetniDilden(dil: Dil): SepetMetni {
  return sec(dil, VAZGEC_ANAHTARLARI)
}
