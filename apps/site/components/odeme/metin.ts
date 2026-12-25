/**
 * Ödeme ve ödeme başarısız ekranlarının sözlük anahtarları (URN-353, şartname OD-1..OD-34, OB-0..OB-9).
 *
 * Bileşenler düz Türkçe sabit YAZMAZ ve tam sözlüğü (~1 MB) içe almaz (INV-YENI-SITE-SOZLUK-3): sayfa (sunucu) dili doğrular,
 * `dilden-metin.ts` ile YALNIZ bu anahtarların değerlerini alır ve `metin` prop'u olarak verir. Eksik ya da boş anahtarda ekranda
 * `⟦anahtar⟧` görünür: çeviri eksikliği sessiz kalmaz.
 *
 * Kaynak: `ck.*`, `hf.*`, `hs.*`, `mo.*`, `tx.*` üretilmiş (prototip) sözlükte hazırdır, yeniden yazılmaz. `sp.fiyat-sorulur`,
 * `sp.fiyatsiz-1`, `sp.fiyatsiz-n` prototipin 22 Aralık sözlük ekidir (TASARIM kararı, OD-26); `i18n/sozluk/site-ek.ts`'te durur.
 * `odeme.henuz-acik-degil` vitrinin tek "Henüz açık değil" anahtarıdır (site-ek; STS-76 A-18): gönderim düğmesi, kart yeri ve kupon alanı (HAD yüzeyleri).
 * Kupon yalnız HAD yüzeyidir (`ck.kupon`, `ck.kupon-uygula`: alan ve düğme pasif); sonuç notları (`ck.kupon-*`) ulaşılamaz olduğundan listede YOK.
 *
 * Bilerek yok (kapsam dışı, bkz. `odeme-govdesi.tsx` başı): kupon sonuç notları, stok uyarısı (`ck.stok-yetmez*`), bayi/cari (`ck.o-cari*`,
 * `ck.limit*`, `ck.en-az`, `ck.bk`), oturumlu adres, hatırlatma rızası (`hs.izin-sepet`, `ck.rz-*`), sipariş sonucu (`ck.oldu*`, `ck.d-*`).
 */

/** Ret kartının (OD-33, OB-3..OB-8) yedi anahtarı: hem ödeme ekranında hem ödeme başarısız ekranında kullanılır. */
const RED_KARTI_ANAHTARLARI = ['ck.r-baslik', 'ck.r-alt', 'ck.r-korunur', 'ck.r-yeniden', 'ck.r-baska', 'ck.r-destek-a', 'ck.r-destek'] as const

/** Ödeme ekranı: başlık, adımlar, alanlar, doğrulama, özet ve (aynı sayfada gösterilen) ret kartı. */
export const ODEME_ANAHTARLARI = [
  'ck.baslik',
  'ck.alt',
  'ck.kip-teklif',
  'ck.urunler',
  'ck.bos',
  'ck.adimlar',
  'ck.a1',
  'ck.a2',
  'ck.a3',
  'ck.a4',
  'ck.eposta',
  'ck.giris',
  'tx.e_uyeGerekmez',
  'ck.yontem',
  'ck.y-kargo',
  'ck.y-kargo-alt',
  'ck.y-magaza',
  'ck.y-nakliye',
  'ck.y-nakliye-alt',
  'ck.magaza',
  'ck.adres',
  'ck.ad',
  'ck.tel',
  'ck.il',
  'ck.ilce',
  'ck.adres-satir',
  'hf.istege',
  'ck.ileri',
  'ck.geri',
  'hf.tur',
  'hf.bireysel',
  'hf.firma',
  'hf.ad',
  'hf.tckn',
  'hf.unvan',
  'hf.vkn',
  'hf.vd',
  'ck.fat-ayni',
  'ck.fat-adres',
  'ck.odeme',
  'ck.o-kart',
  'ck.o-kart-alt',
  'ck.o-havale',
  'ck.o-havale-alt',
  'ck.o-taksit',
  'ck.kart-yer',
  'ck.alici',
  'ck.iban',
  'ck.kontrol',
  'ck.oku',
  'ck.ob',
  'ck.ms',
  'mo.cayma',
  'ck.ode',
  'ck.ver',
  'ck.kalan',
  'ck.h-baslik',
  'ck.h-eposta',
  'ck.h-yontem',
  'ck.h-adres',
  'ck.h-fadres',
  'ck.h-odeme',
  'ck.h-onay',
  'hf.h-firma',
  'hf.h-ad',
  'hf.h-tckn',
  'ds.teklif-eposta-hata',
  'ck.ozet',
  'ck.ara',
  'ck.kdv',
  'ck.kargo',
  'ck.kargo-yok',
  'ck.toplam',
  'ck.duzenle',
  'sp.fiyat-sorulur',
  'sp.fiyatsiz-1',
  'sp.fiyatsiz-n',
  'tx.e_adetKN',
  'odeme.henuz-acik-degil',
  'odeme.gonderim-hata-baslik',
  'odeme.gonderim-hata',
  'odeme.gonderim-belirsiz-baslik',
  'odeme.gonderim-belirsiz',
  'ck.kupon',
  'ck.kupon-uygula',
  'tx.e_anasayfa',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
  ...RED_KARTI_ANAHTARLARI,
] as const

/** Ödeme başarısız ekranı (OB): sayfa başlığı + ORTAK ret kartı. */
export const RED_ANAHTARLARI = [
  'ck.baslik',
  'ck.alt',
  ...RED_KARTI_ANAHTARLARI,
] as const

/** Sunucunun hazırladığı düz metin: anahtar → değer. Tam sözlük istemciye gitmez. */
export type OdemeMetni = Readonly<Record<string, string>>

/** `{n}` gibi yer tutucuları doldurur; eksik ya da boş anahtarda `⟦anahtar⟧` döner (sessiz boş metin yok). */
export function odemeMetni(metin: OdemeMetni, anahtar: string, degerler?: Readonly<Record<string, string | number>>): string {
  const ham = metin[anahtar]
  if (ham === undefined || ham.trim() === '') return `⟦${anahtar}⟧`
  if (degerler === undefined) return ham
  return Object.entries(degerler).reduce((m, [ad, deger]) => m.split(`{${ad}}`).join(String(deger)), ham)
}

/** SectionRail'in dört sözcüğü (konum şeridi): aynı metin nesnesinden süzülür. */
export function seritMetni(metin: OdemeMetni): Record<string, string> {
  return Object.fromEntries(['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'].map((a) => [a, odemeMetni(metin, a)]))
}
