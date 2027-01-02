/**
 * Panel liste kalıbının istemci metni (TSR-258). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4):
 * sayfanın sunucu bileşeni, bu anahtarları ve öneklerini sözlükten seçip `metin` olarak verir.
 * `liste.*` anahtarları `i18n/sozluk/site-ek.ts`'tedir; ötekiler üretilmiş sözlükte vardır.
 */

/** Kalıbın kendi kullandığı tek tek anahtarlar. */
export const LISTE_ANAHTARLARI = [
  // kalıba özgü (site-ek)
  'liste.excel', 'liste.excel-secili', 'liste.ozet-tablo', 'liste.ozet-sutun', 'liste.ozet-n', 'liste.bos-deger',
  'liste.ozet-yok', 't.diger-2', 'liste.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz', 'liste.toplu-kismen', 'liste.indir-iz-yazilamadi', 'liste.indir-yapilamadi', 'liste.indir-cok-secim', 'liste.indir-eksik', 'liste.cok-istek', 'liste.tumu-okunamadi', 'liste.tumu-kesildi', 'liste.toplu-eksik',
  // mevcut anahtarların yeniden kullanımı
  'ia.hl-satir', 'tk.h-hedef',
  'ds.tablo', 't.liste', 't.kart', 't.gorunum', 't.grupla', 't.gruplama-yok', 'ds.bk-k-olcu', 'ds.belge-indir', 'kh.csv', 'dt.disa-aktar',
  'tx.tekrar', 'lk.suzgec', 'isv.s-hepsi', 'ms.p-kayit-n', 't.ara-2', 'bl.suzgec-temizle',
  // DS bileşenlerinin kendi anahtarları (Pagination, RecordPeek, Panel)
  'ds.onceki-sayfa', 'ds.sayfa-n', 'ds.sonraki-sayfa', 't.sayfalar', 't.kapat', 't.vazgec', 't.sutunlar', 'pn.ac', 'pn.bagli', 'pn.onceki',
] as const

/** DataTable (`dt.*`), ListToolbar (`lt.*`) ve Panel (`pnl.*`) sözlüklerini bütün olarak ister. */
export const LISTE_ONEKLERI = ['dt.', 'lt.', 'pnl.'] as const

export type ListeMetni = Readonly<Record<string, string>>

/** `{ad}` yer tutucularını doldurur (sözlük metni için tek yer). */
export function metinDoldur(sablon: string, degerler: Readonly<Record<string, string | number>>): string {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}
