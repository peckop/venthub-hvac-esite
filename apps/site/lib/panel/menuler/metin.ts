import type { Dil } from '@/lib/dil'

/**
 * Panel › Mağaza › Menüler sayfasının sözlük anahtarları (URN-385; şartname sartname-panelmenu MN-1..MN-12). Bu dosya `@/i18n` içe ALMAZ:
 * sunucu sayfasının `metin-dilden.ts`'i bu anahtarları sözlükten seçer. Öğe adları (menünün kendi anahtarları) `okuma.ts`'ten gelir.
 * Şartnamedeki bütün ekran metinleri sözlükte VAR (`mn.*`, 25 Aralık ölçümü), bu yüzden `EKSIK_ANAHTARLAR` boştur.
 */
export const MENU_ANAHTARLARI = [
  // başlık, yer seçici, notlar
  'pn.menuler',
  'mn.alt-baslik',
  'mn.yer',
  'mn.ust',
  'mn.alt',
  'mn.ust-not',
  'mn.alt-not',
  'mn.varsayilanda',
  'mn.bos',
  // öğe kartı
  'mn.oge-no',
  'mn.alt-no',
  'kt.yukari',
  'kt.asagi',
  'mn.alt-ekle',
  'kt.kaldir',
  'mn.ad-tr',
  'mn.ad-en',
  'mn.hedef-tur',
  'mn.t-site',
  'mn.hedef',
  // alt çubuk
  'mn.ekle',
  'mn.sayac',
  'mn.sifirla',
  // kayıt çubuğu ve "henüz açık değil"
  'ma.kaydet',
  'tm.vazgec',
  'pu.henuz-acik-degil',
  // "Ürün ağacı" varsayılan öğesinin ekran adı (kabuğun anahtarı "Tüm ürün ağacı →" bağlantı metnidir)
  'mn.urun-agaci',
  'mn.ad-varsayilan',
] as const

/**
 * Bu ekranın istediği ama sözlükte BUGÜN bulunmayan anahtarlar. Şu an yok: her anahtar sözlükte dolu (metin.test.ts bunu ölçer).
 * Bir anahtar eksik kalırsa buraya yazılır ve `YEDEK_METIN`'e TR ve EN metni konur; sözlüğe girince test kırmızı olur ve satır silinir.
 */
export const EKSIK_ANAHTARLAR: readonly string[] = []

/** `EKSIK_ANAHTARLAR` için sunucuda kullanılan yedek metin (sözlükte yoksa). */
export const YEDEK_METIN: Readonly<Record<Dil, Readonly<Record<string, string>>>> = { tr: {}, en: {} }

export type MenuMetni = Readonly<Record<string, string>>
