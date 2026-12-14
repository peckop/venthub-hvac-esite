/** Satınalma belgelerinin (mal kabul, sipariş, teklif isteği, uygunsuzluk) ortak girdileri. */
import { EKSIK } from './hesap'
import type { BelgeAnahtar, BelgeM } from './metin'
import type { BelgeAlicisi } from './tipler'

/** Tedarikçi: alıcı tipinin aynısı, yönü terstir. */
export type Tedarikci = BelgeAlicisi

/** "Vergi dairesi V.D. · 0000000000" (kaynakta VKN etiketi basılmaz). */
export const tedarikciVergi = (t: { vergiDairesi?: string; vkn?: string }, M: BelgeM): string =>
  [t.vergiDairesi ? M('bg.vd', { ad: t.vergiDairesi }) : '', t.vkn ?? ''].filter(Boolean).join(' · ')

const BIRIM: ReadonlyMap<string, BelgeAnahtar> = new Map([
  ['adet', 'bg.br-adet'],
  ['paket', 'bg.br-paket'],
  ['koli', 'bg.br-koli'],
])

/** Birim kodu dile çevrilir; tanınmayan birim olduğu gibi basılır; boşsa adet. */
export function birimAdi(birim: string | undefined, M: BelgeM): string {
  const anahtar = BIRIM.get(birim || 'adet')
  return anahtar ? M(anahtar) : birim || EKSIK
}
