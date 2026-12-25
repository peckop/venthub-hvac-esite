/**
 * Sepet ve sepetten vazgeç ekranlarının sözlük anahtarları (URN-353, şartname SE-1..SE-22, SV-1..SV-11).
 *
 * Bileşenler düz Türkçe sabit YAZMAZ ve tam sözlüğü (~1 MB) içe almaz (INV-YENI-SITE-SOZLUK-3): sayfa (sunucu) dili doğrular,
 * `dilden-metin.ts` ile YALNIZ bu anahtarların değerlerini alır ve `metin` prop'u olarak verir. Eksik ya da boş anahtarda ekranda
 * `⟦anahtar⟧` görünür: çeviri eksikliği sessiz kalmaz.
 *
 * İki kaynak: `sp.*`, `svz.*`, `ck.*`, `hs.*`, `ss.*`, `tx.*` üretilmiş (prototip) sözlükte hazırdır, yeniden yazılmaz.
 * `sp.fiyat-sorulur`, `sp.fiyatsiz-1`, `sp.fiyatsiz-n` prototipin 22 Aralık sözlük ekindedir (TASARIM kararı, SE-10); üretilmiş
 * sözlük henüz o tarihten eski olduğu için `i18n/sozluk/site-ek.ts`'te durur (yeniden üretimde çakışma testi kırmızı olur, ek silinir).
 */

/** Sepet ekranı: başlık, satır, özet, boş durum ve konum şeridi. */
export const SEPET_ANAHTARLARI = [
  'sp.baslik',
  'sp.baslik-teklif',
  'sp.alt',
  'sp.bos',
  'sp.kaldir',
  'sp.kargo-not',
  'sp.tamamla',
  'sp.fiyat-sorulur',
  'sp.fiyatsiz-1',
  'sp.fiyatsiz-n',
  'sp.teklif-not',
  'odeme.henuz-acik-degil',
  'hs.gruplara',
  'tx.e_adetKN',
  'ck.ozet',
  'ck.ara',
  'ck.kip-teklif',
  'ck.devam',
  'ss.teklif-iste',
  'tx.e_anasayfa',
  't.adedi-azalt',
  't.adedi-artir',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
] as const

/** Sepetten vazgeç ekranı: başlık, dört durum ve iki eylem. */
export const VAZGEC_ANAHTARLARI = [
  'svz.baslik',
  'svz.alt',
  'svz.s-yok',
  'svz.a-yok',
  'svz.s-tamam',
  'svz.a-tamam',
  'svz.s-zaten',
  'svz.a-zaten',
  'svz.s-bekliyor',
  'svz.a-bekliyor',
  'svz.magaza',
  'svz.hesap',
  'odeme.henuz-acik-degil',
  'tx.e_anasayfa',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
] as const

/** Sunucunun hazırladığı düz metin: anahtar → değer. Tam sözlük istemciye gitmez. */
export type SepetMetni = Readonly<Record<string, string>>

/** `{n}` gibi yer tutucuları doldurur; eksik ya da boş anahtarda `⟦anahtar⟧` döner (sessiz boş metin yok). */
export function sepetMetni(metin: SepetMetni, anahtar: string, degerler?: Readonly<Record<string, string | number>>): string {
  const ham = metin[anahtar]
  if (ham === undefined || ham.trim() === '') return `⟦${anahtar}⟧`
  if (degerler === undefined) return ham
  return Object.entries(degerler).reduce((m, [ad, deger]) => m.split(`{${ad}}`).join(String(deger)), ham)
}

/** SectionRail'in dört sözcüğü (konum şeridi): aynı metin nesnesinden süzülür. */
export function seritMetni(metin: SepetMetni): Record<string, string> {
  return Object.fromEntries(['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'].map((a) => [a, sepetMetni(metin, a)]))
}
