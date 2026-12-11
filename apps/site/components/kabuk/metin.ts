/**
 * Kabuğun görünen/erişilebilir metin anahtarları (ALT-261 Dalga 0, parça F).
 *
 * Kabuk düz Türkçe sabit YAZMAZ. Her kabuk bir `metin` sözlük parçası alır (anahtar → çeviri). Verilmeyen ya da boş
 * anahtarda anahtarın kendisi görünür: eksik çeviri sessiz kalmaz, gözle ve testle yakalanır. Rota düzenleri
 * `metin={...}` verir (`dilden-metin.ts`: dili doğrular, yalnız bu anahtarları sözlükten alır); kabuğun içi değişmez.
 *
 * Değerler SÖZLÜK anahtarlarıdır. Prototipte karşılığı olan beş terim üretilmiş sözlükteki mevcut anahtara bağlıdır
 * (aynı metni ikinci kez yazmak yok; prototip terimi değişirse kabuk onunla değişir): `pn.icerige-gec`, `pn.menu-kisa`,
 * `pn.menu`, `tx.e_konumN`, `f.dil`. Prototipte karşılığı olmayan iki terim (`vitrinGezinme`, `panelAraclar`) elle yazılan
 * `i18n/sozluk/site-ek.ts`'tedir (`kabuk.` önekli). Her değerin iki dilde sözlükte dolu olduğunu, site-ek'te prototipte
 * var olan bir metnin yinelenmediğini `i18n/site-ek.test.ts` ölçer; üretilmiş sözlükten bir anahtar kalkarsa tsc kırmızıdır
 * (`dilden-metin.ts` anahtarı `Sozluk` türüyle okur).
 */
export const KABUK_ANAHTARLARI = {
  icerigeAtla: 'pn.icerige-gec',
  menu: 'pn.menu-kisa',
  vitrinGezinme: 'kabuk.vitrinGezinme',
  dilSecici: 'f.dil',
  panelGezinme: 'pn.menu',
  panelKirinti: 'tx.e_konumN',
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
