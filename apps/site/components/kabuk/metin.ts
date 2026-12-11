/**
 * Kabuğun görünen/erişilebilir metin anahtarları (ALT-261 Dalga 0, parça F).
 *
 * Kabuk düz Türkçe sabit YAZMAZ. Her kabuk bir `metin` sözlük parçası alır (anahtar → çeviri). Verilmeyen ya da boş
 * anahtarda anahtarın kendisi görünür: eksik çeviri sessiz kalmaz, gözle ve testle yakalanır. Rota düzenleri
 * `metin={...}` verir (`dilden-metin.ts`: dili doğrular, yalnız bu anahtarları sözlükten alır); kabuğun içi değişmez.
 *
 * Bu nesnenin değerleri sözlükte vardır: TR ve EN çevirileri `i18n/sozluk/site-ek.ts`'te (üretilmiş `tr.ts`/`en.ts`
 * prototipten üretildiği için bu anahtarları taşımaz). Her değerin iki dilde dolu olduğunu `i18n/site-ek.test.ts` ölçer;
 * yeni anahtar buraya eklenince çevirisi site-ek'e de eklenmeden kapı kırmızıdır.
 */
export const KABUK_ANAHTARLARI = {
  icerigeAtla: 'kabuk.icerigeAtla',
  menu: 'kabuk.menu',
  vitrinGezinme: 'kabuk.vitrinGezinme',
  dilSecici: 'kabuk.dilSecici',
  panelGezinme: 'kabuk.panelGezinme',
  panelKirinti: 'kabuk.panelKirinti',
  panelAraclar: 'kabuk.panelAraclar',
} as const

export type KabukAnahtari = (typeof KABUK_ANAHTARLARI)[keyof typeof KABUK_ANAHTARLARI]

/** Sözlük parçası: yalnız kabuğun anahtarları, hepsi isteğe bağlı. */
export type KabukMetni = Partial<Record<KabukAnahtari, string>>

/** Anahtarın çevirisi; yoksa ya da boşsa anahtarın kendisi (bkz. dosya başı). */
export function kabukMetni(metin: KabukMetni | undefined, anahtar: KabukAnahtari): string {
  const deger = metin?.[anahtar]
  return deger && deger.trim() !== '' ? deger : anahtar
}
