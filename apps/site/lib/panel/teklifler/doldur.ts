/** `{ad}` yer tutucularını doldurur. Sözlük (`@/i18n`) içe almaz: istemci bileşenleri de kullanabilsin diye ayrı dosyadadır. */
export const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}
