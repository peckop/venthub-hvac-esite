import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi, type Dil } from '@/lib/dil'
import { BANT_ANAHTARLARI } from './bant-menu'
import { KABUK_ANAHTARLARI, type KabukAnahtari, type KabukMetni } from './metin'

/**
 * Rota düzenleri ile kabuk arasındaki sözlük köprüsü (ALT-261 Dalga 0, TSR-104). SUNUCU tarafıdır.
 *
 * Kabuk `metin` prop'unu kendisi dilden üretmez (kabuk dilsizdir, `metin.ts` başı); düzen dili doğrular, bu modülden
 * kabuğun anahtarlarını alır ve `metin={...}` olarak verir. Tam sözlük (~1 MB, iki dil) kabuğa ve istemci paketine
 * taşınmaz: dönen nesne yalnız `KABUK_ANAHTARLARI` değerlerini (yedi dizgi) taşır; etkileşimli uç (`menu-dugmesi.tsx`)
 * zaten yalnız tek bir erişilebilir ad dizgisi alır. Bu modül istemci bileşeninden içe alınmaz.
 */

/** Dilin kabuk metni: yalnız kabuğun anahtarları, hepsi dolu. Anahtar kümesi sözlükte yoksa derleme ve test kırmızıdır. */
export function kabukMetniDilden(dil: Dil): KabukMetni {
  const kaynak = sozluk(dil)
  const metin: Partial<Record<KabukAnahtari, string>> = {}
  for (const anahtar of Object.values(KABUK_ANAHTARLARI)) metin[anahtar] = kaynak[anahtar]
  return metin
}

/**
 * Vitrin bandının metni (`bant.metin`): yalnız `BANT_ANAHTARLARI` (yüzden az dizgi), tam sözlük değil (kural 4). Eksik
 * anahtar anahtarın kendisi olur; her anahtarın iki dilde dolu olduğunu `bant.test.tsx` ölçer.
 */
export function bantMetniDilden(dil: Dil): Record<string, string> {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  return Object.fromEntries(BANT_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar] ?? anahtar]))
}

/**
 * Rota düzeni için: `params`'tan `lang`ı alır, `dilMi` ile doğrular (geçersizse 404, kökteki düzenle aynı karar; Next iç
 * içe düzenleri paralel çizdiği için her düzen kendi doğrulamasını yapar) ve kabuk metnini döner.
 */
export async function kabukMetniParametreden(params: Promise<{ lang: string }>): Promise<KabukMetni> {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return kabukMetniDilden(lang)
}
