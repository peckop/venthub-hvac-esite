/**
 * Yeni sitenin dilleri (ALT-261, Dalga 0). Rota öneki ve sözlük seçimi bu listeden üretilir;
 * elle `/tr/` yazmak yasak (CLAUDE.md kural 7). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.7-2.8.
 */
export const DILLER = ['tr', 'en'] as const

export type Dil = (typeof DILLER)[number]

export const VARSAYILAN_DIL: Dil = 'tr'

export function dilMi(deger: string): deger is Dil {
  return (DILLER as readonly string[]).includes(deger)
}
