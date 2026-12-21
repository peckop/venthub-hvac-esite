import type { SozlukAnahtari } from '@/i18n'

/**
 * Destek sayfasının verisi (URN-241). Prototip `templates/destek/Destek.dc.html`: dört konu, konuya göre ek alanlar, sağda
 * "Önce bunlara bakın" kısa yolları. Gönderim ucu (destek talebi kuyruğu) henüz yok; form arayüzü hazırdır, gönderme düğmesi uç
 * bağlanana kadar çizilmez (uç bağlanınca `DestekFormu`ya `ileri` verilir). Taşınmayan prototip parçaları PR gövdesinde yazılıdır.
 */
export type DestekKonusu = 'secim' | 'montaj' | 'ariza' | 'belge'

export interface DestekEkAlani {
  id: string
  etiket: SozlukAnahtari
  yerTutucu?: SozlukAnahtari
  birim?: string
}

export interface DestekKonuTanimi {
  id: DestekKonusu
  ad: SozlukAnahtari
  alt: SozlukAnahtari
  /** Sorunun yer tutucusu (konuya göre). */
  soruYerTutucu: SozlukAnahtari
  ek: readonly DestekEkAlani[]
}

/** Prototipin KONU, KAD, KALT, PH ve EKA tabloları (aynı sıra). Belge talebinin ek alanı modele bağlıdır; model arama yok, çizilmez. */
export const DESTEK_KONULARI: readonly DestekKonuTanimi[] = [
  {
    id: 'secim',
    ad: 'ds.destek-k-secim',
    alt: 'ds.destek-ka-secim',
    soruYerTutucu: 'js.Örn. bu fan 15 m kanal ve filtreyle yeter mi?',
    ek: [
      { id: 'debi', etiket: 'ds.teklif-gereken-debi', birim: 'm³/h' },
      { id: 'basinc', etiket: 'ds.teklif-statik-basinc', birim: 'Pa' },
    ],
  },
  {
    id: 'montaj',
    ad: 'js.Montaj',
    alt: 'ds.destek-ka-montaj',
    soruYerTutucu: 'js.Örn. dikey kanala monte edilebilir mi?',
    ek: [{ id: 'yer', etiket: 'ds.destek-e-yer', yerTutucu: 'ds.destek-e-yer-ph' }],
  },
  {
    id: 'ariza',
    ad: 'js.Arıza',
    alt: 'ds.destek-ka-ariza',
    soruYerTutucu: 'js.Model, kurulum tarihi ve belirti…',
    ek: [
      { id: 'serino', etiket: 'ds.destek-e-serino' },
      { id: 'kurulum', etiket: 'ds.destek-e-kurulum', yerTutucu: 'ds.teklif-tarih-ph' },
    ],
  },
  {
    id: 'belge',
    ad: 'js.Belge talebi',
    alt: 'ds.destek-ka-belge',
    soruYerTutucu: 'js.Hangi model için hangi belge (föy, CAD, CE)?',
    ek: [],
  },
]

/** "Önce bunlara bakın" yolları (prototip `kisa`). SSS bu sayfada ayrı bölüm olmadığı için çizilmez (bağlantısı kendine dönerdi). */
export interface KisaYol {
  ad: SozlukAnahtari
  ne: SozlukAnahtari
  hedef: 'belgeler' | 'yasal-garanti' | 'yasal-teslimat'
  /** Hedef sayfa yayında mı. Rota tablosunda kayıt olması sayfa olduğu anlamına gelmez; false satır çizilmez (404 olmasın). Sayfa yayına girince true yapılır. */
  hazir: boolean
}
export const DESTEK_KISA_YOLLARI: readonly KisaYol[] = [
  { ad: 'js.Belgeler', ne: 't.katalog-teknik-foy-debi-basinc-egrisi', hedef: 'belgeler', hazir: false }, // URN-205 bekliyor
  { ad: 't.garanti-ve-servis', ne: 't.kosullar', hedef: 'yasal-garanti', hazir: false }, // yasal sayfa yok (yalnız satış kipinde)
  { ad: 't.teslimat-ve-kargo', ne: 't.kosullar', hedef: 'yasal-teslimat', hazir: false },
]
