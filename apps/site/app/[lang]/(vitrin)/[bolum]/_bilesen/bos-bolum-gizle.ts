/**
 * Verisi olmayan bölüm çizilmez (OPS 24 Aralık: prototip kuralı, önizleme ve canlıda AYNI; 22 Aralık "—" yer tutucu kararı geçersiz). Gövde (`BolumYerTutucu`
 * `bosGizle`) ve bölüm şeridi (`bosBolumleriSuz`) aynı "verisi yok" kümesinden okunur: gizlenen bölüme giden bağlantı kalmaz. Eskiden URN-313 geçiş günü şalteri
 * (`VENTHUB_YAYIN=canli`) önizlemede yer tutucuyu bırakıyordu; şalter bu iş için kaldırıldı (dizine açma şalteri `next.config.ts`te başka işler için durur).
 * Prototip bir bölümün boş hâlini açıkça çiziyorsa o bölüm kümeye GİRMEZ (örn. model sayfasında Aksesuarlar ve Belgeler boş durum metniyle durur).
 */

/** Şerit çiplerini aynı kurala göre süzer: `gizle` açıkken verisi olmayan bölümlerin bağlantısı düşer, kalan sıra korunur; kapalıyken liste aynen kalır. */
export function bosBolumleriSuz<T extends { id: string }>(bolumler: readonly T[], verisiYok: ReadonlySet<string>, gizle: boolean): T[] {
  return gizle ? bolumler.filter((b) => !verisiYok.has(b.id)) : [...bolumler]
}
