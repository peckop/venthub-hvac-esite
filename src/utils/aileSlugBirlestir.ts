/**
 * RPC slug'ları + seri slug'ları (tekil, sıra korunur). Seri landing slug'ları liste RPC'sinde görünmez (tavan
 * kontrolü RPC toplamına aittir; bu yüzden birleştirme kontrolden SONRA yapılır, aksi halde eşitlik sahte kırmızı
 * verirdi). Saf: istemci almaz (servis `getAllFamilySlugs` ve önbellekli `getCachedAileSlugListesi` paylaşır).
 */
export function aileSlugBirlestir(
  aileler: ReadonlyArray<{ slug: string }>,
  seriler: ReadonlyArray<{ slug: string }>
): { slug: string }[] {
  const slugs = aileler.map((f) => ({ slug: f.slug }))
  const gorulen = new Set(slugs.map((s) => s.slug))
  for (const s of seriler) {
    if (!gorulen.has(s.slug)) {
      gorulen.add(s.slug)
      slugs.push({ slug: s.slug })
    }
  }
  return slugs
}
