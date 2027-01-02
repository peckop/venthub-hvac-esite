import type { Ihtiyac, HatSonucu } from '@/lib/hesaplayici/fan-secim'
import type { HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import type { HatSatiri, HesapVeri } from '@/lib/hesaplayici/hesap'
import type { Durum } from './hesapla-durum'
import type { HesaplaMetinFn, HesaplaUrun } from './hesapla-ortak'
import type { Bicim } from './hesapla-yazi'

/**
 * Hesapla aracı: gövdenin alt bileşenlerine verdiği ortak nesne (TSR-311 dilim 2b). Gövde (`hesapla-govdesi.tsx`) durumu ve türetmeleri bir kez kurar;
 * adım, sonuç, model, tablo ve formül bölümleri bunu okur. Saf tip dosyası.
 */
export type Koy = (o: Partial<Durum> | ((x: Durum) => Partial<Durum>)) => void

export interface HesapBaglam {
  A: HesaplaMetinFn
  dil: 'TR' | 'EN'
  f0: Bicim
  /** Kabuğun telefon bayrağı */
  mob: boolean
  s: Durum
  koy: Koy
  /** Hat satırını günceller (`satirYaz`): yazılan alan artık hesaplanmaz (HS2-66, HS2-125) */
  koyR: (id: number, o: Partial<HatSatiri>) => void
  /** Model bölümüne / sonuç kartına kaydırır */
  kayModel: () => void
  kaySonuc: () => void
  /** "Detaylı seçim" bölümünü açar ya da kapatır; durum ve adres (`detay=1`) birlikte güncellenir (TSR-325). */
  detayAc: (acik: boolean) => void
  /** Adım 2 bağlantısı: bölümü açar, açılan kartı görünür getirir (`bolumeKaydir`); klavyeyle basıldıysa odak kartın başlığına geçer. */
  detayGit: (klavye: boolean) => void
  I: Ihtiyac
  hat: readonly HatSatiri[]
  hs: HatSonucu
  /** Hat debisi (m³/h) ve hat direnci (Pa); debi yoksa null */
  Q: number | null
  P: number
  /** Kollu hat ağacı (menfez, kollar, çizim yerleri); duvardan çıkışta null (TSR-336) */
  agac: HatAgaci | null
  /** Ana hattın ilk kanal satırı (yoksa tanımsız) ve sırası */
  kan: HatSatiri | undefined
  kanI: number
  /** Kanal çapı (ana kanal yuvarlaksa), metin; yoksa null */
  hatCap: string | null
  /** Hızı sınırını aşan ilk satır; yoksa null. `cap`: hızı sınıra indiren ilk daha büyük çap */
  hizli: { satir: HatSatiri; hiz: number; sinir: number; cap: number | null } | null
  /** İhtiyaç girilmediyse gösterilecek metin (HS2-34) */
  ihtMetin: string
  /** Sözlük nesnesi (DS düğmeleri `metin` ister) */
  metin: Readonly<Record<string, string>>
  veri: HesapVeri | null
  urunler: Readonly<Record<string, HesaplaUrun>>
  teklifHref: string
}
