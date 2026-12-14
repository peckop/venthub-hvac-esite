/** Tahsilat ve faturadaki "yalnız" cümlesi (VUK 230): bitişik küçük harf, baş harf büyük. Yalnız Türkçe belgede basılır. */
import { EKSIK, yaziylaTutar } from './hesap'
import type { BelgeAnahtar, BelgeM } from './metin'

const PARA: ReadonlyMap<string, readonly [BelgeAnahtar, BelgeAnahtar]> = new Map([
  ['TRY', ['bg.th-birim-TRY', 'bg.th-alt-birim-TRY']],
  ['USD', ['bg.th-birim-USD', 'bg.th-alt-birim-USD']],
  ['EUR', ['bg.th-birim-EUR', 'bg.th-alt-birim-EUR']],
  ['GBP', ['bg.th-birim-GBP', 'bg.th-alt-birim-GBP']],
])

export function yaziCumlesi(kurusTutar: number, para: string, M: BelgeM): string {
  if (!Number.isFinite(kurusTutar)) return EKSIK
  const { lira, kurus } = yaziylaTutar(kurusTutar)
  const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR')
  const adlar = PARA.get(para)
  // Tanınmayan para biriminde alt birim adı bilinmez, yazılmaz.
  const alt = adlar ? ', ' + (kurus ? kucuk(kurus) : M('bg.th-sifir')) + ' ' + M(adlar[1]) : ''
  const s = kucuk(lira) + ' ' + (adlar ? M(adlar[0]) : para) + alt
  return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) + '.'
}
