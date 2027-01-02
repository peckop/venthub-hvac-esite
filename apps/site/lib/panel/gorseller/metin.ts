/**
 * Panel › Mağaza › Görseller metni (URN-386). Saf modül: `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4); sayfanın sunucu bileşeni
 * bu anahtarları sözlükten seçip `metin` olarak verir (`app/[lang]/(panel)/panel/gorseller/metin-dilden.ts`).
 *
 * `GORSEL_ANAHTARLARI` bugün üretilmiş sözlükte VAR olan anahtarlardır. `EKSIK_ANAHTARLAR` sözlükte henüz YOKTUR (ekleme sözlük sahibinin işi, `site-ek.ts`'e
 * bu işte dokunulmaz): her birinin yedeği `YEDEK_METIN`dedir, sunucu bileşeni sözlükte yoksa yedeği verir. Sözlüğe girince metin.test.ts kırmızı olur ve satır
 * ikisinden de silinir (ölü yedek kalmaz).
 */

export const GORSEL_ANAHTARLARI = [
  // başlık, sütunlar, süzgeç
  'pn.gorseller', 'ic.b-gorsel', 'pu.model', 'pu.seri', 'pu.tur', 'pu.durum', 'gk.alt-tr', 'gk.alt-en', 'gk.alt-eksik', 'gk.kullanim', 'by.yok',
  'ic.d-yayinda', 'ic.d-taslak', 'pu.d-arsiv', 'gk.s-hepsi', 'gk.s-eksik', 'gk.sonuc-yok', 'ia.onizleme',
  // arka ucu olmayan her öğe: tek "Henüz açık değil" anahtarı; düğme adları
  'pu.henuz-acik-degil', 'gk.yukle', 'ic.dosya-sec', 'gk.sil', 'ak.h-degistir', 'ma.duzenle', 'ma.kaydet', 'tm.vazgec', 'pn.ac',
  // temizleme, yükleniyor
  'pu.temizle', 'liste.yukleniyor',
] as const

export const EKSIK_ANAHTARLAR = [
  'gr.alt', 'gr.kodda-not', 'gr.c-sira', 'gr.c-tarih', 'gr.kullanim-model', 'gr.urun-karti', 'gr.alt-metin', 'gr.s-var', 'gr.ara', 'gr.bos', 'gr.ozet',
  'gr.secili', 'gr.onizleme-yok', 'gr.dosya-adi',
] as const

export type EksikAnahtar = (typeof EKSIK_ANAHTARLAR)[number]

export const YEDEK_METIN: Readonly<Record<'tr' | 'en', Readonly<Record<EksikAnahtar, string>>>> = {
  tr: {
    'gr.alt': 'Ürün modellerine bağlı görseller, alt metinleri ve durumları.',
    'gr.kodda-not': 'Bu ekran kayıtta olanı gösterir: model görselleri, tür, sıra, alt metin, durum ve yükleme tarihi. Yükleme, silme, değiştirme ve alt metin düzenleme henüz açık değil.',
    'gr.c-sira': 'Sıra',
    'gr.c-tarih': 'Yükleme tarihi',
    'gr.kullanim-model': 'model: {ad}',
    'gr.urun-karti': 'Ürün kartı',
    'gr.alt-metin': 'Alt metin',
    'gr.s-var': 'Alt metni var',
    'gr.ara': 'Model adı, kodu ya da alt metin',
    'gr.bos': 'Henüz görsel kaydı yok.',
    'gr.ozet': '{n} görsel · alt metni eksik: {m}',
    'gr.secili': 'Seçili görsel',
    'gr.onizleme-yok': 'Önizleme yok',
    'gr.dosya-adi': 'Dosya adı',
  },
  en: {
    'gr.alt': 'Images attached to product models, with their alt text and status.',
    'gr.kodda-not': 'This screen shows what is on record: model images, type, order, alt text, status and upload date. Uploading, deleting, replacing and editing alt text are not available yet.',
    'gr.c-sira': 'Order',
    'gr.c-tarih': 'Uploaded',
    'gr.kullanim-model': 'model: {ad}',
    'gr.urun-karti': 'Product card',
    'gr.alt-metin': 'Alt text',
    'gr.s-var': 'Has alt text',
    'gr.ara': 'Model name, code or alt text',
    'gr.bos': 'No image records yet.',
    'gr.ozet': '{n} images · missing alt text: {m}',
    'gr.secili': 'Selected image',
    'gr.onizleme-yok': 'No preview',
    'gr.dosya-adi': 'File name',
  },
}

export type GorselMetni = Readonly<Record<string, string>>

/** `{ad}` yer tutucularını doldurur. */
export function metinDoldur(sablon: string, degerler: Readonly<Record<string, string | number>>): string {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}
