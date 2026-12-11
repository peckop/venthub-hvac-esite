import type { ESLint, Rule } from 'eslint'

/** Tek sınıf belirtecindeki ihlal: `deger` = gövdede köşeli parantez, `varyant` = değer taşıyan arbitrary varyant. */
export interface Ihlal {
  readonly belirtec: string
  readonly tur: 'deger' | 'varyant'
}

/** Boşlukla ayrılmış sınıf listesindeki ihlaller (saf işlev; ESLint'ten bağımsız). */
export function ihlaller(metin: string): readonly Ihlal[]

export const tailwindKeyfiDeger: Rule.RuleModule

/** `venthub` adıyla kaydedilir; kural `venthub/tailwind-keyfi-deger`. */
export const yerelEklenti: ESLint.Plugin
