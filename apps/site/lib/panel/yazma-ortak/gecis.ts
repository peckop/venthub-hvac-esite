export interface GecisSecenegi<T extends string> {
  hedef: T
  /** `false` = geçiş henüz açık değil: düğme çizilir ama devre dışıdır ("Henüz açık değil"). */
  acik: boolean
}

/**
 * Mevcut durumdan gidilebilecek durumlar (geçiş haritasının sırasıyla). Harita yalnız hangi düğmenin ÇİZİLECEĞİNİ söyler;
 * geçişin geçerliliğine veritabanı karar verir. Bilinmeyen durum boş döner. `kapali` kümesindeki hedefler `acik: false` olur.
 */
export function gecisSecenekleri<T extends string>(mevcut: string, harita: Readonly<Record<string, readonly T[]>>, kapali: ReadonlySet<string>): GecisSecenegi<T>[] {
  const sonraki = Object.hasOwn(harita, mevcut) ? (harita[mevcut] ?? []) : []
  return sonraki.map((hedef) => ({ hedef, acik: !kapali.has(hedef) }))
}
