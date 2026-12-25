/**
 * Panel › Ürün ilişkileri metni (URN-383). Saf modül: `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4); sayfanın sunucu bileşeni
 * bu anahtarları sözlükten seçip `metin` olarak verir (`app/[lang]/(panel)/panel/urun-iliskileri/metin-dilden.ts`).
 *
 * `ILISKI_ANAHTARLARI` bugün üretilmiş sözlükte VAR olan anahtarlardır (`pn.k-iliski`, `pk.il-*`: tür adları ve "İlişki"). `EKSIK_ANAHTARLAR` sözlükte henüz YOKTUR
 * (`pi.*`; ekleme sözlük sahibinin işi, `i18n/sozluk/**`'e bu işte dokunulmaz): her birinin yedeği `YEDEK_METIN`dedir, sunucu bileşeni sözlükte yoksa yedeği verir.
 * Sözlüğe girince metin.test.ts kırmızı olur ve satır ikisinden de silinir (ölü yedek kalmaz). Anahtar adları prototip kalıbıdır (`pi.e-*` şartname UI-6).
 * Şartname UI-1 alt metni aynen alındı: "satıra basınca o sekme açılır" çift tık / Enter için doğrudur (tek tık hızlı bakışı açar, UI-5).
 */

import type { IliskiTuru } from './tipler'

export const ILISKI_ANAHTARLARI = [
  // başlık, tür adları, "İlişki" sütunu ve süzgeci
  'pn.k-iliski', 'pk.il-aksesuar', 'pk.il-zorunlu', 'pk.il-alternatif', 'pk.il-yedek', 'pk.il-uyumsuz', 'pk.il-tur',
  // arka ucu / verisi olmayan öğe, temizleme, yükleniyor, durumlar
  'pu.henuz-acik-degil', 'pu.temizle', 'liste.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz',
] as const

export const EKSIK_ANAHTARLAR = [
  'pi.alt', 'pi.durum', 'pi.turler', 'pi.n',
  'pi.e-aksesuar', 'pi.e-zorunlu', 'pi.e-alternatif', 'pi.e-yedek', 'pi.e-uyumsuz',
  'pi.ara', 'pi.c-urun', 'pi.c-iliskili', 'pi.bos', 'pi.sonuc-yok', 'pi.ac-kaynak', 'pi.ac-hedef',
] as const

/** Tür → tür adı anahtarı (sözlükte var) ve etki anahtarı (UI-6; `pi.e-*`, yedekte). */
export const TUR_AD_ANAHTARI: Readonly<Record<IliskiTuru, string>> = {
  aksesuar: 'pk.il-aksesuar',
  zorunlu: 'pk.il-zorunlu',
  alternatif: 'pk.il-alternatif',
  yedek: 'pk.il-yedek',
  uyumsuz: 'pk.il-uyumsuz',
}
export const TUR_ETKI_ANAHTARI: Readonly<Record<IliskiTuru, string>> = {
  aksesuar: 'pi.e-aksesuar',
  zorunlu: 'pi.e-zorunlu',
  alternatif: 'pi.e-alternatif',
  yedek: 'pi.e-yedek',
  uyumsuz: 'pi.e-uyumsuz',
}

export type EksikAnahtar = (typeof EKSIK_ANAHTARLAR)[number]

export const YEDEK_METIN: Readonly<Record<'tr' | 'en', Readonly<Record<EksikAnahtar, string>>>> = {
  tr: {
    'pi.alt': 'Ürünler arasındaki aksesuar, zorunlu aksesuar, alternatif, yedek parça ve uyumsuzluk ilişkileri. İlişki ürün kartı › İlişkiler sekmesinde eklenir ve değiştirilir; satıra basınca o sekme açılır.',
    'pi.durum': '{n} ilişki · {u} ürün',
    'pi.turler': 'İlişki türleri',
    'pi.n': '{n} ilişki',
    'pi.e-aksesuar': 'Ürün kartında birlikte kullanılan ürünler arasında stok ve fiyatıyla görünür.',
    'pi.e-zorunlu': 'Teklifte bu ürün varken aksesuar yoksa uyarı çıkar; uyarıdan tek tıkla eklenir.',
    'pi.e-alternatif': 'Ürün kartında yerine önerilebilecek ürün olarak görünür.',
    'pi.e-yedek': 'Ürün kartında yedek parça olarak stok ve fiyatıyla görünür.',
    'pi.e-uyumsuz': 'Teklifte iki ürün birlikte varsa "birlikte kullanılamaz" uyarısı çıkar.',
    'pi.ara': 'Ürün kodu, ad ya da ilişki türü',
    'pi.c-urun': 'Ürün',
    'pi.c-iliskili': 'İlişkili ürün',
    'pi.bos': 'Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.',
    'pi.sonuc-yok': 'Bu arama ya da süzgeçle ilişki bulunamadı.',
    'pi.ac-kaynak': "Ürün kartında İlişkiler'i aç",
    'pi.ac-hedef': 'İlişkili ürünün kartını aç',
  },
  en: {
    'pi.alt': 'Accessory, required accessory, alternative, spare part and incompatibility relations between products. A relation is added and changed on the product card › Relations tab; pressing a row opens that tab.',
    'pi.durum': '{n} relations · {u} products',
    'pi.turler': 'Relation types',
    'pi.n': '{n} relations',
    'pi.e-aksesuar': 'Shown on the product card among products used together, with stock and price.',
    'pi.e-zorunlu': 'On a quote that has this product without the accessory, a warning appears; the accessory can be added from the warning in one click.',
    'pi.e-alternatif': 'Shown on the product card as a product that can be suggested instead.',
    'pi.e-yedek': 'Shown on the product card as a spare part, with stock and price.',
    'pi.e-uyumsuz': 'If both products are on a quote, a "cannot be used together" warning appears.',
    'pi.ara': 'Product code, name or relation type',
    'pi.c-urun': 'Product',
    'pi.c-iliskili': 'Related product',
    'pi.bos': 'No product relations yet. Add them from the product card › Relations tab.',
    'pi.sonuc-yok': 'No relations found for this search or filter.',
    'pi.ac-kaynak': 'Open Relations on the product card',
    'pi.ac-hedef': "Open the related product's card",
  },
}

export type IliskiMetni = Readonly<Record<string, string>>
