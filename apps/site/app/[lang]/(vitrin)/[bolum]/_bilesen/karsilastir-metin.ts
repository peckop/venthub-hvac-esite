/**
 * Karşılaştırma tablosunun, ölçü bölümünün ve eğri bölümünün metni (URN-447). Aynı sunum iki yerde çizilir: karşılaştır sayfası (metin sunucudan, tam sözlükten) ve
 * kabuğun kıyas paneli (metin `bant.metin`den). Anahtar listesi TEK yerdedir, ikisi de buradan kurar; biri eksik kalamaz. Bu modül sözlüğe dokunmaz (INV-YENI-SITE-SOZLUK-3).
 */
const ANAHTAR = {
  ozellik: 'pk.oz-ad',
  kaldirAd: 'karsilastir.kaldir-ad',
  fark: 'mt.bk-fark',
  farkAciklama: 'karsilastir.fark-aciklama',
  degerYok: 'karsilastir.deger-yok',
  // Ölçü bölümü
  olculer: 'ds.olculer',
  olcuCok: 'karsilastir.olcu-cok',
  olcuSayi: 'karsilastir.olcu-sayi',
  olcuFarkli: 'karsilastir.olcu-farkli',
  olcuAyni: 'karsilastir.olcu-ayni',
  cizimOrtak: 'karsilastir.cizim-ortak',
  cizimAlt: 'karsilastir.cizim-alt',
  harf: 'karsilastir.harf',
  harfSec: 'karsilastir.harf-sec',
  seciliHarf: 'karsilastir.secili-harf',
  seciliYerler: 'karsilastir.secili-yerler',
  seciliYok: 'karsilastir.secili-yok',
  ipucu: 'karsilastir.ipucu',
  ipucuDar: 'karsilastir.ipucu-dar',
  harfGoster: 'karsilastir.harf-goster',
  harfGosterilmiyor: 'karsilastir.harf-gosterilmiyor',
  harfListede: 'karsilastir.harf-listede',
  cizimdeYok: 'karsilastir.cizimde-yok',
  buyukAc: 'karsilastir.buyuk-ac',
  buyukBaslik: 'karsilastir.buyuk-baslik',
  yeniSekme: 'karsilastir.yeni-sekme',
  cizimHata: 'karsilastir.cizim-hata',
  kapat: 'js.Kapat',
  notYer: 'karsilastir.not-yer',
  notDegerYokTek: 'karsilastir.not-deger-yok-tek',
  notDegerYokCok: 'karsilastir.not-deger-yok-cok',
  notEksik: 'karsilastir.not-eksik',
  notCizgi: 'karsilastir.not-cizgi',
  notAyni: 'karsilastir.not-ayni',
  kaynak: 'karsilastir.kaynak',
  kaynakSayfasiz: 'karsilastir.kaynak-sayfasiz',
  konumYok: 'ds.olcu-konum-yok-2',
  degerCizimde: 'ds.olcu-notu-cizimde',
  cizimFarkli: 'karsilastir.cizim-farkli',
  cizimKayitsiz: 'karsilastir.cizim-kayitsiz',
  seriCizimYok: 'karsilastir.seri-cizim-yok',
  modellerCizimYok: 'karsilastir.modeller-cizim-yok',
  // Eğri bölümü
  egriBaslik: 't.debi-basinc-egrileri',
  egriNot: 'karsilastir.egri-not',
  egriYukleniyor: 'karsilastir.egri-yukleniyor',
  egriHata: 'karsilastir.egri-hata',
  tekrar: 'tx.tekrar',
  debi: 't.debi',
  basinc: 't.statik-basinc',
  kaydirici: 'karsilastir.kaydirici',
  gecersiz: 'karsilastir.gecersiz',
  temizle: 'js.Temizle',
  girin: 'karsilastir.girin',
  girinAlt: 'karsilastir.girin-alt',
  yeten: 'karsilastir.yeten',
  yetenYok: 'karsilastir.yeten-yok',
  sinirdaListe: 'karsilastir.sinirda-liste',
  yetmeyenListe: 'karsilastir.yetmeyen-liste',
  aralikDisiListe: 'karsilastir.aralik-disi-liste',
  egrisizListe: 'karsilastir.egrisiz-liste',
  yeter: 't.yeter',
  sinirda: 't.sinirda',
  yetmez: 't.yetmez',
  degerlendirilemedi: 't.degerlendirilemedi',
  egrisiYok: 'karsilastir.egrisi-yok',
  egriYokMetin: 'karsilastir.egri-yok-metin',
  hkEgriYok: 'karsilastir.hk-egri-yok',
  hkKademe: 'karsilastir.hk-kademe',
  hkAralik: 'karsilastir.hk-aralik',
  hkSonuc: 'karsilastir.hk-sonuc',
  hkHiz: 'karsilastir.hk-hiz',
  hkBuyuk: 'karsilastir.hk-buyuk',
  hkSinir: 'karsilastir.hk-sinir',
  grafikAd: 'karsilastir.grafik-ad',
  okuma: 'karsilastir.okuma',
  okumaGirdi: 'karsilastir.okuma-girdi',
  okumaDusuk: 'karsilastir.okuma-dusuk',
  aralikDisi: 'karsilastir.aralik-disi',
  grafikten: 'karsilastir.grafikten',
} as const

export type KarsilastirTabloMetni = Record<keyof typeof ANAHTAR, string>

/** Metnin okuduğu bütün sözlük anahtarları (kabuk bunları `bant.metin`e ekler). */
export const KARSILASTIR_TABLO_ANAHTARLARI: readonly string[] = Object.values(ANAHTAR)

/** Metni verilen okuyucuyla kurar: sayfada tam sözlük, panelde `bant.metin`. */
export function karsilastirTabloMetni(al: (anahtar: string) => string): KarsilastirTabloMetni {
  return Object.fromEntries(Object.entries(ANAHTAR).map(([alan, anahtar]) => [alan, al(anahtar)])) as KarsilastirTabloMetni
}

/** `{ad}` yer tutucularını doldurur. */
export const doldur = (sablon: string, deger: Readonly<Record<string, string>>): string =>
  Object.entries(deger).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)
