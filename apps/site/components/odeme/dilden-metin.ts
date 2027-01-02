import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { ODEME_ANAHTARLARI, RED_ANAHTARLARI, type OdemeMetni } from './metin'

/**
 * Ödeme ekranları ile sözlük arasındaki köprü (URN-353). SUNUCU tarafıdır; hiçbir `'use client'` dosyası bunu (ya da `@/i18n`'i)
 * içe almaz (INV-YENI-SITE-SOZLUK-3). Dönen nesne yalnız ilgili anahtarların değerlerini taşır; tam sözlük istemciye gitmez.
 */
function sec(dil: Dil, anahtarlar: readonly (keyof ReturnType<typeof sozluk>)[]): OdemeMetni {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

export function odemeMetniDilden(dil: Dil): OdemeMetni {
  return sec(dil, ODEME_ANAHTARLARI)
}

export function redMetniDilden(dil: Dil): OdemeMetni {
  return sec(dil, RED_ANAHTARLARI)
}
