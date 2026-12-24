import type { KarsilastirUcMetin } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir-ucu'

/**
 * Kıyas panelinin (URN-327, KP-8…KP-19) metni. Panel kabukta, her sayfada ve istemcide açılır; sunucu sayfası metni prop verecek yerde değildir.
 * Bu yüzden anahtarlar kabuğun `bant.metin`ine eklenir (`bant-menu.ts` bu listeyi `BANT_ANAHTARLARI`na katar) ve panel metni oradan kurar:
 * kıyas sayfasıyla (`_bilesen/karsilastir.tsx`) AYNI sözlük anahtarları, tam sözlük istemciye taşınmaz (INV-YENI-SITE-SOZLUK-3).
 * Bu modül i18n'e dokunmaz; yalnız anahtar listesi ve düz metin kurar.
 */

/** Panel başlığı, alt çubuk ve gövdenin okuduğu bütün anahtarlar (`KarsilastirUcMetin` ile birebir). */
export const KIYAS_PANELI_ANAHTARLARI: readonly string[] = [
  'ds.kars-n-model',
  't.karsilastirma',
  't.en-cok-4-model-ayni-kategoriden',
  't.geri-don',
  't.secimi-temizle',
  'ds.kars-yalniz-fark',
  'ds.kars-tum-satir',
  't.secilen-modellerin-kayitli-degerleri-ayni',
  't.bir-model-daha-secin',
  't.karsilastirilacak-model-secilmedi',
  't.model-satirlarindaki-kutuyu-isaretleyin-en-cok-4',
  't.debi-basinc-egrileri',
  't.egriler-uretici-verisidir-yalniz-kayitli-egrisi-',
  't.debi-m-h-2',
  't.basinc-pa',
  'tx.e_anasayfa',
  'js.Yükleniyor',
  'karsilastir.hata',
  'tx.tekrar',
  't.kaldir',
  'ss.seri-git',
  'ss.kiyas-oneri',
  't.teklif-listesine-ekle',
  'tx.e_listedeKN',
  'ss.sirada',
  'ss.basa-don',
  'ss.listeye-ekle',
  'ss.secilenleri-ekle',
  'ss.alt-ekle',
  'ss.urunler',
  'ss.alt-urunler',
  't.urun-gruplarina-goz-atin',
  // Panelin alt çubuğu (telefon, KP-19).
  'js.Temizle',
  'js.Kapat',
]

export function kiyasPaneliMetni(metin: Readonly<Record<string, string>>): KarsilastirUcMetin {
  const m = (anahtar: string): string => metin[anahtar] ?? anahtar
  return {
    govde: {
      baslikN: m('ds.kars-n-model'),
      baslik: m('t.karsilastirma'),
      alt: m('t.en-cok-4-model-ayni-kategoriden'),
      geriDon: m('t.geri-don'),
      secimiTemizle: m('t.secimi-temizle'),
      yalnizFark: m('ds.kars-yalniz-fark'),
      tumSatir: m('ds.kars-tum-satir'),
      farkYok: m('t.secilen-modellerin-kayitli-degerleri-ayni'),
      birModelDahaSecin: m('t.bir-model-daha-secin'),
      modelSecilmedi: m('t.karsilastirilacak-model-secilmedi'),
      bosMetin: m('t.model-satirlarindaki-kutuyu-isaretleyin-en-cok-4'),
      egriBaslik: m('t.debi-basinc-egrileri'),
      egriNot: m('t.egriler-uretici-verisidir-yalniz-kayitli-egrisi-'),
      egriXAd: m('t.debi-m-h-2'),
      egriYAd: m('t.basinc-pa'),
      anasayfa: m('tx.e_anasayfa'),
      // Panelde konum şeridi çizilmez (başlık `Panel`de).
      serit: {},
    },
    yukleniyor: m('js.Yükleniyor'),
    hata: m('karsilastir.hata'),
    tekrar: m('tx.tekrar'),
    kaldir: m('t.kaldir'),
    seriGit: m('ss.seri-git'),
    oneriBaslik: m('ss.kiyas-oneri'),
    ekle: m('t.teklif-listesine-ekle'),
    listede: m('tx.e_listedeKN'),
    sirada: {
      baslik: m('ss.sirada'),
      basaDon: m('ss.basa-don'),
      ekleTekil: m('ss.listeye-ekle'),
      ekleCogul: m('ss.secilenleri-ekle'),
      altEkle: m('ss.alt-ekle'),
      urunler: m('ss.urunler'),
      altUrunler: m('ss.alt-urunler'),
    },
  }
}
