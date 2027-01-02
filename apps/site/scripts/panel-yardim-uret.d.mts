/** panel-yardim-uret.mjs için tip bildirimi (kapı testi). Betikle birlikte güncellenir. */

export interface YardimBolumu {
  baslik: string
  adimlar: string[]
}

/** Sayfa anahtarı ("panel-teklifler", "panel-teklif:fatura") → bölümler. */
export type YardimDili = Record<string, YardimBolumu[]>

export const KAYNAK_DOSYASI: string
export const CIKTI_KLASORU: string
export function dilTemizle(nesne: unknown, etiket: string): YardimDili
export function jsonMetni(nesne: unknown): string
export function uret(kaynakMetni: string): {
  tr: YardimDili
  en: YardimDili
  trMetin: string
  enMetin: string
  ozet: {
    kaynak: { dosya: string; sha256: string }
    sayim: { trSayfa: number; enSayfa: number; trBolum: number; trAdim: number }
    enEksikSayfalar: string[]
    cikti: Record<string, { sha256: string }>
  }
  ozetMetin: string
}
