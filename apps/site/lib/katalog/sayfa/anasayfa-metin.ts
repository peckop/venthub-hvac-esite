import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Ana sayfa (URN-212) metinleri: SUNUCU tarafıdır, `'use client'` dosyası bunu içe almaz (INV-YENI-SITE-SOZLUK-3). Tam sözlük
 * (~1 MB) istemciye taşınmaz (kural 4): istemci uçlarına yalnız kullandıkları anahtarlar gider (`metin.ts` `KART_ANAHTARLARI` /
 * `kartMetniDilden` ile aynı kalıp). Anahtarlar prototipteki karşılıklarıdır (AnaSayfa.dc.html satır 201, 208-212); prototipte karşılığı olan metin
 * yinelenmez, yeni anahtar açılmaz.
 */

/** "Nasıl teklif alınır" adımları, teklif kipi (prototip satır 201: `SAT ? siparis-adim-N : ...`; satış kipi bu dilimde yok). */
export const ADIM_ANAHTARLARI = [
  't.model-kartindaki-teklif-listesine-ekle-ile-ihtiy',
  't.listede-adet-ve-not-girin-proje-bilgisini-ekleyi',
  't.sitede-fiyat-gosterilmez-teklif-gonderdiginiz-li',
] as const satisfies readonly SozlukAnahtari[]

/** Sayfanın sunucuda çizdiği başlık ve bağlantı metinleri. */
export const ANASAYFA_ANAHTARLARI = {
  nasil: 't.nasil-teklif-alinir',
  markalar: 't.markalar',
  markaTumu: 'tx.markaTum',
  tumu: 'tx.e_tumu',
  agac: 'tx.e_agac',
  onceki: 't.onceki',
  sonraki: 't.sonraki',
  hedefli: 'ds.tumunu-gor-hedef',
  baslik: 'ds.kimlik-baslik',
} as const satisfies Record<string, SozlukAnahtari>

/**
 * `ProductCard` ve içindeki düğmelerin kullandığı anahtarlar (bileşen kaynağındaki `M('...')` çağrıları; teklif kipi: KDV ve
 * `kol.*` anahtarları fiyat ve ayrıntı satırı kipindedir, bu dilimde çizilmez).
 */
export const URUN_KARTI_ANAHTARLARI = [
  'ds.seri-gorseli',
  'ds.karsilastirmadan-cikar',
  'ds.sepette',
  'ds.teklif-adet-et',
  'ds.teklif-listesinde',
  'ds.tost-cikarildi',
  'ds.tost-eklendi',
  'ds.tost-sepete-eklendi',
  'ds.tost-sepetten-cikarildi',
  'qr.listeye-eklendi',
  'qr.sepete-eklendi',
  't.adedi-artir',
  't.adedi-azalt',
  't.karsilastir-2',
  't.listeden-cikar',
  't.sepete-ekle',
  't.sepetten-cikar',
  't.teklif-listesine-ekle',
] as const satisfies readonly SozlukAnahtari[]

/** Sağa bakan ok: prototip "Tümü →" ve "Tüm markalar →" bağlantılarını `A(...) + ' →'` ile kurar (satır 209-210). */
const OK_ISARETI = ' →'

export interface AnaSayfaMetni {
  nasil: string
  adimlar: string[]
  markalar: string
  /** "Tüm markalar →" ve bağlantı adı. */
  markaTumu: { metin: string; aria: string }
  /** Şeritlerin "Tümü →" metni; bağlantı adı hedefle (`tumuAria`) tamamlanır. */
  tumu: string
  /** Son şeridin devam bağlantısı ("Tüm ürün ağacı →"). */
  agac: string
  onceki: string
  sonraki: string
  /** Sayfanın ekran okuyucu başlığı (kimlik cümlesi; görünür hâli kimlik bandı gelince `WelcomeGuide`dedir). */
  baslik: string
  tumuAria(hedef: string): string
}

/** Ekran okuyucu bağlantı adı: "Tümü: Konut Havalandırma Ürünleri" (`ds.tumunu-gor-hedef`: `{etiket}: {hedef}`). */
function hedefli(sablon: string, etiket: string, hedef: string): string {
  return sablon.split('{etiket}').join(etiket).split('{hedef}').join(hedef)
}

export function anaSayfaMetni(dil: Dil): AnaSayfaMetni {
  const s = sozluk(dil)
  const markaTumu = s[ANASAYFA_ANAHTARLARI.markaTumu]
  return {
    nasil: s[ANASAYFA_ANAHTARLARI.nasil],
    adimlar: ADIM_ANAHTARLARI.map((anahtar) => s[anahtar]),
    markalar: s[ANASAYFA_ANAHTARLARI.markalar],
    markaTumu: { metin: `${markaTumu}${OK_ISARETI}`, aria: hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], markaTumu, s[ANASAYFA_ANAHTARLARI.markalar]) },
    tumu: `${s[ANASAYFA_ANAHTARLARI.tumu]}${OK_ISARETI}`,
    agac: s[ANASAYFA_ANAHTARLARI.agac],
    onceki: s[ANASAYFA_ANAHTARLARI.onceki],
    sonraki: s[ANASAYFA_ANAHTARLARI.sonraki],
    baslik: s[ANASAYFA_ANAHTARLARI.baslik],
    tumuAria: (hedef) => hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], s[ANASAYFA_ANAHTARLARI.tumu], hedef),
  }
}

/** Ürün kartının metin parçası: yalnız `URUN_KARTI_ANAHTARLARI`. Anahtar sözlükte yoksa derleme kırmızıdır. */
export function urunKartiMetniDilden(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(URUN_KARTI_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}
