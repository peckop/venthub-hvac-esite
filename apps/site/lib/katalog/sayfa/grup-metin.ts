import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { KART_SUTUN_KODLARI, type SutunKodu } from './kart-ozellikleri'
import { MODEL_SATIRI_ANAHTARLARI } from './model-satiri-metin'
import { kartMetniDilden } from './metin'

/**
 * Ürün grubu sayfasının istemci uçlarına giden sözlük parçaları (TSR-150 GR). SUNUCU tarafıdır; `'use client'` dosyası bunu içe almaz
 * (INV-YENI-SITE-SOZLUK-3). Tam sözlük istemciye taşınmaz (kural 4): yalnız ilgili DS bileşenlerinin `M('...')` anahtarları.
 * Anahtar sözlükten kalkarsa bu dosya derlenmez.
 */

/** `ModelList`, `ModelRow`, `Pagination` ve satır düğmelerinin (teklif, kıyas) kullandığı anahtarlar. */
const MODEL_LISTESI_ANAHTARLARI = [
  'ds.aralik',
  'ds.aralik-temizle',
  'ds.en-az',
  'ds.en-yuksek',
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
  'ds.kanal-capi',
  'tur.kanal-capi-agiz',
  'tur.belirtilmemis',
  'js.Koruma sınıfı',
  't.motor-3',
  't.faz',
  't.tek-faz',
  't.uc-faz',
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

/** Görünüm anahtarı (`ViewToggle`) ve "Tümü →" bağlantısı (kart paneli, liste satırı). */
const GORUNUM_ANAHTARLARI = ['t.gorunum', 't.liste', 't.kart', 'tx.e_tumu', 'ds.tumunu-gor-hedef'] as const satisfies readonly SozlukAnahtari[]

/** Konum satırı (`SectionRail`) ve telefon kapağı (`PageCover`: seviye etiketi, fotoğraf sayacı, tam ekran). */
const UST_ANAHTARLARI = ['tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n', 't.urun-grubu-2', 'ds.n-fotograf', 'ds.tam-ekran-ac'] as const satisfies readonly SozlukAnahtari[]

const sutunAnahtari = (kod: SutunKodu): SozlukAnahtari => `kol.${kod}`

const parca = (dil: Dil, anahtarlar: readonly SozlukAnahtari[]): Record<string, string> => {
  const kaynak = sozluk(dil)
  return Object.fromEntries(anahtarlar.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

/** Model listesi için: liste anahtarları, görünen sütun başlıkları (`kol.<kod>`). */
export function modelListesiMetni(dil: Dil): Record<string, string> {
  return parca(dil, [...MODEL_LISTESI_ANAHTARLARI, ...MODEL_SATIRI_ANAHTARLARI, ...KART_SUTUN_KODLARI.map(sutunAnahtari)])
}

/** Tür bölümü için: kart ve seri kartı metni (mevcut paket) ile görünüm anahtarı. */
export function turBolumuMetni(dil: Dil): Record<string, string> {
  return { ...kartMetniDilden(dil), ...parca(dil, GORUNUM_ANAHTARLARI) }
}

const BULUCU_EK_ANAHTARLAR = ['t.onceki', 't.sonraki', 't.temizle', 't.kapat', 't.vazgec', 'pnl.kirli', 'pnl.kirli-kal', 'pnl.kirli-kapat'] as const satisfies readonly SozlukAnahtari[]

/**
 * Ürün bulucu (`ProductFinder`) ve koşul tablosu için (URN-258): bulucu `ds.bul-*` ve `ds.kosul-*` ailesini, seçenek açıklamalarını
 * (`ds.bul-is-<iş>-alt`) ve okları/paneli kullanır; anahtar adları dinamik okunduğu için ön ek süzgeciyle alınır.
 */
export function bulucuMetni(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (anahtar.startsWith('ds.bul-') || anahtar.startsWith('ds.kosul-') || anahtar.startsWith('ds.grup-tablo-')) sonuc[anahtar] = deger
  }
  return { ...sonuc, ...parca(dil, BULUCU_EK_ANAHTARLAR) }
}

/** Üst bölüm için: konum satırı ve telefon kapağı. */
export function ustMetni(dil: Dil): Record<string, string> {
  return parca(dil, UST_ANAHTARLARI)
}
