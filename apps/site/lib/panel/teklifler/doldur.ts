/** `{ad}` yer tutucularını doldurur. Sözlük (`@/i18n`) içe almaz: istemci bileşenleri de kullanabilsin diye ayrı dosyadadır. */
export const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/**
 * Sayıya bağlı tekil/çoğul (İngilizcede "1 line", "2 lines"): `n` 1 iken `tekilAnahtar` (yerel `tkl.*` kaydı) doluysa o, değilse `anahtar` (genel/çoğul) kullanılır.
 * `M` eksik anahtar için boş metin döndürür (ekranın `metin[a] ?? ''` kuralı); tekil kaydı yazılmayan dilde davranış değişmez. `n` yer tutucusu her zaman doldurulur.
 */
export const doldurSayili = (M: (anahtar: string) => string, anahtar: string, tekilAnahtar: string, n: number, degerler: Readonly<Record<string, string | number>> = {}): string => {
  const tekil = n === 1 ? M(tekilAnahtar) : ''
  return doldur(tekil !== '' ? tekil : M(anahtar), { ...degerler, n })
}
