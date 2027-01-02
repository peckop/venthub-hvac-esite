/**
 * Tür kartının ve "Tümü →" bağlantısının hedefi (prototip `KT.turAdres`, GR-36…; OPS 22 Aralık "prototip esastır"): yayındaki (modelli) seri TEK ve o
 * serinin birden çok modeli varsa SERİ sayfası; tek seride tek model varsa (Şömine ve Baca Fanları: tür sayfası ürünü kartla gösterir), çok seri varsa
 * ya da seri adresi yoksa TÜR sayfası. SAF: grup sayfası ("Ürün türleri", "İlgili ürün türleri") ve ileride menü aynı kuralı kullanır.
 */
export function turKartiAdresi(tur: { href?: string; seriler: ReadonlyArray<{ modelSayisi: number; href?: string }> }): string | undefined {
  const modelli = tur.seriler.filter((s) => s.modelSayisi > 0)
  const tek = modelli.length === 1 ? modelli[0] : undefined
  if (tek !== undefined && tek.modelSayisi > 1 && tek.href !== undefined) return tek.href
  return tur.href
}
