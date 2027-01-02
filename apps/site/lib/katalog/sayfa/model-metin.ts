import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { KART_SUTUN_KODLARI } from './kart-ozellikleri'
import { MODEL_SATIRI_ANAHTARLARI } from './model-satiri-metin'
import { mesafeYaz } from './ses-mesafe'

/**
 * Model sayfasının istemci uçlarına giden sözlük parçaları (TSR-150 MD). SUNUCU tarafıdır; `'use client'` dosyası bunu içe almaz
 * (INV-YENI-SITE-SOZLUK-3). Tam sözlük istemciye taşınmaz (kural 4): yalnız ilgili DS bileşenlerinin `M('...')` anahtarları. Anahtar sözlükten
 * kalkarsa bu dosya derlenmez (`satisfies SozlukAnahtari`). Eksik anahtar DS'de ⟦anahtar⟧ olarak görünür; ayrı bir test dosyası yoktur, `model-govdesi.test.tsx` çizilen gövdede (masaüstü, telefon ve açık çap paneli) "⟦" bulunmadığını sınar.
 */

/** Kapak (`ProductCover`, `PageCover`, `ImageViewer`, `PhotoDots`, `QuoteRequestButton`, `CompareButton`, `QuantityStepper`, seviye etiketi). */
const KAPAK_ANAHTARLARI = [
  'ds.kdv-dahil-fiyat',
  'ds.kodu-kopyala',
  'ds.kopyalandi',
  'ds.secim-karsiliyor-mu',
  'ds.seri-gorseli',
  'ds.teknik-foy-indir',
  'ds.toplu-alim-teklif',
  'ds.urun-ulas',
  'qr.listeye-eklendi',
  'qr.sepete-eklendi',
  't.adet',
  'ds.n-fotograf',
  'ds.tam-ekran-ac',
  'ds.fotograflar',
  'ds.sepette',
  'ds.teklif-listesinde',
  't.sepete-ekle',
  't.teklif-listesine-ekle',
  'ds.karsilastirmadan-cikar',
  't.karsilastir-2',
  't.kapat',
  't.onceki-fotograf',
  't.sonraki-fotograf',
  't.adedi-artir',
  't.adedi-azalt',
  't.model-3',
  /* Telefon alt çubuğu (`MobileBuyBar`) ve çap paneli (`Panel`). */
  't.model-secin',
  't.vazgec',
] as const satisfies readonly SozlukAnahtari[]

/** Konum satırı ve bölüm sekmeleri (`SectionRail`). */
const KONUM_ANAHTARLARI = ['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'] as const satisfies readonly SozlukAnahtari[]

/** Fan eğrisi bölümü (`Performance`, `PqCurveNote`). */
const EGRI_ANAHTARLARI = [
  'ds.basinci-kabul-et',
  'ds.grafikten-okundu',
  'ds.hesaplanan',
  'ds.hidrolik-veri',
  'ds.kademe-yeter-gec',
  'ds.perf-aralik-disi',
  'ds.perf-buyuk',
  'ds.perf-gir',
  'ds.perf-not-gez',
  'ds.perf-not-gir',
  'ds.perf-sinirda',
  'ds.perf-yeter',
  'ds.perf-yetmez',
  'ds.pq-egrisi',
  'ds.seride-buyugu',
  'ds.seride-kucugu',
  'ds.seride-model-yok',
  'ds.yuksek-basinc-icin',
  'pf.adet',
  'pf.basinc-bilmiyorum',
  'pf.dirsek-sayisi',
  'pf.giris-aciklama',
  'pf.tahmin-aciklama',
  'pf.tahmin-kullan',
  'pf.tahmin-not',
  't.calisma-noktasi',
  't.debi',
  't.degerlendirilemedi',
  't.emilen-guc',
  't.kademe',
  't.kanal-uzunlugu',
  't.onerilen-2',
  't.sinirda',
  't.statik-basinc',
  't.temizle',
  't.yeter',
  't.yetmez',
  'ds.egri-grafikten',
  'ds.egri-yaklasik',
] as const satisfies readonly SozlukAnahtari[]

/** Seri içi model listesi (`ModelList`, `ModelRow`, `Pagination`, satır düğmeleri). */
const LISTE_ANAHTARLARI = [
  'ds.aralik',
  'ds.aralik-temizle',
  'ds.en-az',
  'ds.en-cok',
  'ds.filtrele',
  'ds.filtrele-n',
  'ds.fiyat-icin-teklif',
  'ds.ihtiyac-hepsi',
  'ds.ihtiyac-yalniz-uyan',
  'ds.ihtiyaca-uyan',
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
  'ds.sirala-sutun',
  'ds.sonraki-sayfa',
  'ds.teklif-adet-et',
  'ds.teklif-ekle',
  'ds.teklif-listede',
  't.fiyat',
  't.modeller',
  't.sayfalar',
  't.tumu',
  /* Satır düğmeleri (URN-266, yayın ölçümü: ham ⟦anahtar⟧ sızıntısı): teklif, kıyas ve sepet durumları, seri görseli etiketi. */
  'ds.karsilastirmadan-cikar',
  'ds.sepette',
  'ds.seri-gorseli',
  'ds.teklif-listesinde',
  'qr.listeye-eklendi',
  'qr.sepete-eklendi',
  't.karsilastir-2',
  't.sepete-ekle',
  't.teklif-listesine-ekle',
  't.temizle',
] as const satisfies readonly SozlukAnahtari[]

/**
 * Ses bölümü (`SoundTable`, MD-40..44, URN-260): en sessiz cümlesi, günlük ses ölçeği (fısıltı, buzdolabı, sessiz ofis, konuşma), değer notu ve
 * açılan satırın teklif ve kıyas düğmeleri. Tablo başlıkları ve satır adları sunucu gövdesindedir (`model-govdesi.tsx`), buraya girmez.
 */
const SES_ANAHTARLARI = [
  'ds.ses-en-sessiz',
  'ds.ses-gunluk-30',
  'ds.ses-gunluk-40',
  'ds.ses-gunluk-50',
  'ds.ses-gunluk-60',
  'ds.karsilastirmadan-cikar',
  'ds.sepette',
  'ds.teklif-listesinde',
  'qr.listeye-eklendi',
  'qr.sepete-eklendi',
  't.karsilastir-2',
  't.sepete-ekle',
  't.teklif-listesine-ekle',
] as const satisfies readonly SozlukAnahtari[]

const sutunAnahtari = (kod: (typeof KART_SUTUN_KODLARI)[number]): SozlukAnahtari => `kol.${kod}`

const parca = (dil: Dil, anahtarlar: readonly SozlukAnahtari[]): Record<string, string> => {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

export const kapakMetni = (dil: Dil): Record<string, string> => parca(dil, [...KAPAK_ANAHTARLARI, ...KONUM_ANAHTARLARI])
export const egriMetni = (dil: Dil): Record<string, string> => parca(dil, EGRI_ANAHTARLARI)
/**
 * `SoundTable` notu: `ds.ses-deger-notu` her modele "3 m" yazar (prototip), burada kullanılmaz. Mesafe kademe satırından bilinir ve ORTAKSA (`mesafe`)
 * not onu yazar ("… {m} m uzaklıkta verilmiştir", URN-341); bilinmiyorsa ya da karışıksa (`null`) uzaklık söylemeyen katalog notu: ölçülmemiş uzaklık yazılmaz.
 */
export function sesDegerNotu(dil: Dil, mesafe: number | null): string {
  const s = sozluk(dil)
  return mesafe === null ? s['ses.deger-notu-katalog'] : s['ses.deger-notu-mesafe'].split('{m}').join(mesafeYaz(mesafe, dil))
}
export const sesMetni = (dil: Dil, mesafe: number | null = null): Record<string, string> => ({ ...parca(dil, SES_ANAHTARLARI), 'ds.ses-deger-notu': sesDegerNotu(dil, mesafe) })
export const listeMetni = (dil: Dil): Record<string, string> => parca(dil, [...LISTE_ANAHTARLARI, ...MODEL_SATIRI_ANAHTARLARI, ...KART_SUTUN_KODLARI.map(sutunAnahtari)])
export const konumMetni = (dil: Dil): Record<string, string> => parca(dil, KONUM_ANAHTARLARI)
