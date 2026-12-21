/**
 * Ürün türü sayfasının süzgeç kuralı. İSTEMCİ paketine de girer (model listesi ve kart ızgarası aynı kuralı kullanır): bu yüzden hiçbir
 * ağır modülü (rota tablosu, sözlük, servis) içe almaz; yalnız saf veri ve tip.
 */

/** Süzgeç grup kimlikleri; `TurModeli.suz` anahtarlarıyla aynıdır (DS `ModelList` `suz` sözleşmesi). */
export const SUZGEC = { seri: 'seri', marka: 'marka', motor: 'motor', cap: 'cap', koruma: 'koruma' } as const

/** Değeri olmayan modelin süzgeç değeri (DS `suzD`: boş değer "—" seçeneğine düşer). */
export const BELIRTILMEMIS = '\u2014'

export type TurSecili = Record<string, ReadonlyArray<string | number>>

/** Modelin bir gruptaki süzgeç değeri; değer yoksa "—" (DS `suzD` ile aynı kural). */
function suzDegeri(m: { suz: Readonly<Record<string, string | number>> }, grup: string): string | number {
  const v = m.suz[grup]
  return v === undefined || v === '' ? BELIRTILMEMIS : v
}

/**
 * Seçili süzgeçlere uyan modeller. Liste ve Kart görünümü AYNI işlevi kullanır (bulgu: prototipte Kart görünümü Motor, Kanal çapı ve
 * Koruma süzgecini uygulamıyordu, kartlar yalnız seriye göre süzülüyordu). Boş grup süzmez; gruplar arası VE, grup içi VEYA.
 */
export function turSuz<M extends { suz: Readonly<Record<string, string | number>> }>(modeller: readonly M[], secili: TurSecili): M[] {
  const gruplar = Object.keys(secili).filter((g) => (secili[g] ?? []).length > 0)
  return modeller.filter((m) => gruplar.every((g) => (secili[g] ?? []).includes(suzDegeri(m, g))))
}

/** Seçili tek seri (Ürün grubunda tam bir değer); yoksa `null`. */
export function tekSeri(secili: TurSecili): string | null {
  const s = secili[SUZGEC.seri] ?? []
  return s.length === 1 ? String(s[0]) : null
}
