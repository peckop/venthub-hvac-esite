import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { KART_SUTUN_KODLARI, type SutunKodu } from './kart-ozellikleri'
import { kartMetniDilden } from './metin'
import { egriMetni, sesDegerNotu } from './model-metin'
import { MODEL_SATIRI_ANAHTARLARI } from './model-satiri-metin'

/**
 * Seri sayfasının sözlük parçaları (TSR-150 SR, URN-221). SUNUCU tarafıdır; `'use client'` dosyası bunu içe almaz (INV-YENI-SITE-SOZLUK-3):
 * tam sözlük (~1 MB) istemciye taşınmaz (kural 4), istemci uçları yalnız ilgili DS bileşenlerinin kaynağındaki `M('...')` anahtarlarını
 * alır. Anahtar sözlükten kalkarsa bu dosya derlenmez.
 */

/** `ModelList`, `ModelRow`, `Pagination` ve satır düğmelerinin (teklif, kıyas) kullandığı anahtarlar. */
const MODEL_LISTESI_ANAHTARLARI = [
  'ds.aralik',
  'ds.aralik-temizle',
  'ds.en-az',
  'ds.en-cok',
  'ds.filtrele',
  'ds.filtrele-n',
  'ds.fiyat-icin-teklif',
  'ds.bul-kaldir',
  'ds.ihtiyac-hepsi',
  'ds.ihtiyac-yalniz-uyan',
  'ds.ihtiyaca-uyan',
  'ds.karsilastirmadan-cikar',
  'ds.kaydir-kiyasla',
  'ds.kaydir-kiyastan-cikar',
  'ds.kaydir-teklife',
  'ds.model-sutun',
  'ds.n-model',
  'ds.n-model-1',
  'ds.n-modeli-goster',
  'ds.onceki-sayfa',
  'ds.sayfa-n',
  'ds.secimle-model-yok',
  'ds.sepette',
  'ds.seri-gorseli',
  'ds.sirala-sutun',
  'ds.sonraki-sayfa',
  'ds.teklif-adet-et',
  'ds.teklif-ekle',
  'ds.teklif-listede',
  'ds.teklif-listesinde',
  't.adedi-artir',
  't.adedi-azalt',
  't.fiyat',
  't.karsilastir-2',
  't.modeller',
  't.sayfalar',
  't.sepete-ekle',
  't.teklif-listesine-ekle',
  't.temizle',
  't.tumu',
] as const satisfies readonly SozlukAnahtari[]

/** Üst bölüm: konum satırı (`SectionRail`), kapak (`PageCover`, `SeriesHeader`) ve "Modeller ↓" düğmesi. */
const UST_ANAHTARLARI = [
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
  'ds.n-fotograf',
  'ds.fotograflar',
  'ds.tam-ekran-ac',
  'ds.uygun-modeli-bul',
  'ds.sessiz-modelinizi-bulun',
  't.seri-2',
] as const satisfies readonly SozlukAnahtari[]

/** Sayfanın kendi başlıkları ve etiketleri (sunucuda çözülür, HTML'de metin olarak durur). */
export const SERI_SAYFA_ANAHTARLARI = {
  anasayfa: 'tx.e_anasayfa',
  urunler: 'tx.e_urunler',
  modeller: 't.modeller',
  aileModelleri: 'ds.aile-modelleri',
  nModel: 'ds.n-model',
  nModelTek: 'ds.n-model-1',
  nUrun: 'ds.n-seri',
  capAdi: 'ds.kanal-capi',
  korumaAdi: 'js.Koruma sınıfı',
  enDusukSes: 'ds.en-dusuk-ses',
  enYuksekDebi: 'ds.en-yuksek-debi',
  enYuksekBasinc: 'ds.en-yuksek-basinc',
  ailedenBaslik: 'ds.bu-seri-ailesi',
  oteki: 'ds.seri-oteki-urunler',
  siradaBaslik: 'ss.sirada',
  siradaBasaDon: 'ss.basa-don',
  siradaDurum: 'ss.durum',
  siradaOteki: 'ss.oteki-seriler',
  siradaNModel: 'ss.n-model',
  siradaTurTum: 'ss.tur-tum',
  siradaModelSec: 'ss.model-sec',
  siradaAltSeri: 'ss.alt-seri',
  siradaAltModeller: 'ss.alt-modeller',
  siradaAltTur: 'ss.alt-tur',
  bulunamadi: 'ds.seri-yok',
  bulunamadiBaslik: 'ds.seri-yok-h1',
  // URN-260: prototipteki her bölüm sayfada yerinde ve prototipin başlığıyla durur; verisi olmayan bölümün gövdesi `veriYok` (prototipin kendi boş metni).
  hangisi: 'ds.hangisi-bana-gore',
  yapi: 'ds.yapisi-ve-parcalari',
  ses: 't.ses',
  sesBaslik: 'ds.ses-fark-baslik',
  performans: 'ds.fan-performansi',
  olculer: 'ds.olculer',
  aksesuarlar: 'ds.aksesuarlar',
  ayrintilar: 'ds.seri-ayrinti',
  aileSss: 'ds.aile-sss',
  veriYok: 'ds.veri-yok',
  seriKutuAd: 'ds.seri-kutu-ad',
  siradaListeyeGit: 'ss.listeye-git',
  siradaAltTeklif: 'ss.alt-teklif',
  siradaAltKatalog: 'ss.alt-katalog',
  siradaKatalogAc: 'ss.katalog-ac',
  siradaKatalogIndir: 'ss.katalog-indir',
} as const satisfies Record<string, SozlukAnahtari>

/** Ses bölümünün `SoundTable` anahtarları (ölçek etiketleri, özet cümlesi, not, satır düğmeleri). */
const SES_ANAHTARLARI = [
  'ds.ses-en-sessiz',
  'ds.ses-gunluk-30',
  'ds.ses-gunluk-40',
  'ds.ses-gunluk-50',
  'ds.ses-gunluk-60',
  't.urun-sayfasi',
  'ds.karsilastirmadan-cikar',
  't.karsilastir-2',
  'ds.sepette',
  'ds.teklif-listesinde',
  't.sepete-ekle',
  't.teklif-listesine-ekle',
] as const satisfies readonly SozlukAnahtari[]

const sutunAnahtari = (kod: SutunKodu): SozlukAnahtari => `kol.${kod}`

const parca = (dil: Dil, anahtarlar: readonly SozlukAnahtari[]): Record<string, string> => {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

/** Model listesi için: liste anahtarları, sütun başlıkları (`kol.<kod>`). */
export function seriListeMetni(dil: Dil): Record<string, string> {
  return parca(dil, [...MODEL_LISTESI_ANAHTARLARI, ...MODEL_SATIRI_ANAHTARLARI, ...KART_SUTUN_KODLARI.map(sutunAnahtari)])
}

/** Üst bölüm için: konum satırı ve kapak. */
export function seriUstMetni(dil: Dil): Record<string, string> {
  return parca(dil, UST_ANAHTARLARI)
}

/** Kesit bölümünün (`CutawayView`, `ImageViewer`) arayüz sözcükleri. */
const KESIT_ANAHTARLARI = [
  'ds.icinde-ne-var',
  'ds.n-parca',
  'ds.tam-ekran-ac',
  't.kapat',
  't.onceki-fotograf',
  't.sonraki-fotograf',
] as const satisfies readonly SozlukAnahtari[]

export function seriKesitMetni(dil: Dil): Record<string, string> {
  return parca(dil, KESIT_ANAHTARLARI)
}

/**
 * Ses bölümü için (`SoundTable`). Değer notu (`ds.ses-deger-notu`) prototipteki sabit "3 m" notu değil, tablonun mesafesine göredir (URN-341): `mesafe` o tablodaki
 * kademelerin ortak ölçüm mesafesi (m); bilinmiyorsa `null` ve not uzaklık yazmaz. Her mesafe grubu kendi notunu alır (`seriSesGruplari`).
 */
export function seriSesMetni(dil: Dil, mesafe: number | null = null): Record<string, string> {
  return { ...parca(dil, SES_ANAHTARLARI), 'ds.ses-deger-notu': sesDegerNotu(dil, mesafe) }
}

/** Fan performansı bölümü için (`Performance`, `PqCurveNote`; URN-278): ürün sayfasındaki eğri bölümüyle AYNI anahtar paketi, tek yazım yeri. */
export function seriEgriMetni(dil: Dil): Record<string, string> {
  return egriMetni(dil)
}

/** Öteki seriler bölümü için: seri kartı metni (mevcut paket). */
export function seriKartMetni(dil: Dil): Record<string, string> {
  return kartMetniDilden(dil)
}

/** Sayfanın başlıkları: ad -> o dilin metni. */
export function seriSayfaMetni(dil: Dil): Record<keyof typeof SERI_SAYFA_ANAHTARLARI, string> {
  const kaynak = sozluk(dil)
  const sonuc = {} as Record<keyof typeof SERI_SAYFA_ANAHTARLARI, string>
  for (const ad of Object.keys(SERI_SAYFA_ANAHTARLARI) as Array<keyof typeof SERI_SAYFA_ANAHTARLARI>) sonuc[ad] = kaynak[SERI_SAYFA_ANAHTARLARI[ad]]
  return sonuc
}

/** `{ad}` biçimli yer tutucuları doldurur. */
/** `seriSayfasi` etiketleri (süzgeç başlıkları ve hız adı): seri ve aile sayfası aynı yerden alır, boş başlık ve "1" yerine "1. hız" çıkmaz. */
export function seriSuzgecEtiketleri(dil: Dil): { cap: string; koruma: string; hiz: (n: number) => string } {
  const s = sozluk(dil)
  return {
    cap: `${s['tur.kanal-capi-agiz']} (mm)`, // SR-33: prototipin alan adı "Kanal çapı / ağız (mm)"
    koruma: s['js.Koruma sınıfı'],
    hiz: (n) => seriMetniDoldur(s['ds.n-hiz'], { n: String(n) }),
  }
}

export function seriMetniDoldur(sablon: string, degerler: Record<string, string>): string {
  return Object.entries(degerler).reduce((metin, [ad, deger]) => metin.split(`{${ad}}`).join(deger), sablon)
}
