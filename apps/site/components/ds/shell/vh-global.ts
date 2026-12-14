/**
 * Kabuk dosyalarının okuduğu ana sayfa globalleri (Yol A arşivinde `__vh*` ve `VH*` adlı pencere globalleri).
 * Arşivde bunlar tipsizdi; burada yalnız kabuğun kullandığı biçim yazıldı. Hepsi isteğe bağlıdır: ana sayfa
 * (önizleme ya da canlı kabuk) tanımlamadıysa kabuk eski davranışını sürdürür. Tek yer: bu dosya.
 */
export type VhIslev = (...a: unknown[]) => unknown

export interface VhBelge {
  al?: (id: string) => unknown
  [ad: string]: unknown
}

export interface VhKatalog {
  git?: (sayfa: unknown) => void
  eskiAdres?: () => string | null | undefined
  panel?: (o: { metin: Record<string, string | null>; dil: string; git?: VhKatalog['git'] }) => VhKatalogPanel | null | undefined
  ekran?: { dar?: () => boolean }
  katalog?: () => { urun?: Record<string, unknown> } | null | undefined
  oturum?: { oner: () => { tel?: string } | null | undefined; hatirla?: (...a: unknown[]) => unknown }
  ara?: (kod: string, dil: string) => { model?: unknown[] } | null | undefined
  bul?: (sku: string) => unknown
  esle?: (...a: unknown[]) => unknown
  kaydir?: (...a: unknown[]) => unknown
  [ad: string]: unknown
}

export interface VhKatalogOge {
  id?: string
  ad?: string
  secili?: boolean
  href?: string
  sayfa?: unknown
  onClick?: () => void
  onSec?: () => void
  alti?: VhKatalogOge[]
  alt?: VhKatalogOge[]
}

export interface VhKatalogPanel {
  uygulama?: { liste?: VhKatalogOge[] }
  menu?: VhKatalogOge[]
}

export interface VhModul {
  ayarAra?: (q: string, M: (k: string) => string) => Array<{ id: string; ad: string; alt?: string; sayfa?: unknown }>
}

export interface VhGlobal {
  __vhSimgeKok?: string | null
  __vhOnayKabuk?: number
  __vhCanliVar?: boolean
  __vhOnizleYan?: boolean
  __vhSayfaAd?: string
  __vhDegisti?: boolean
  __vhDegistiMetin?: string
  __vhSor?: (devam: () => void) => void
  __vhOtoKaydet?: () => boolean | void
  __vhSagMenu?: Record<string, (kimlik: string, el: Element) => unknown[] | null | undefined>
  VHKatalog?: VhKatalog
  VHModul?: VhModul
  VHBelge?: VhBelge
  VHBolumeKaydir?: (el: Element, ek?: { pay?: number; ani?: boolean; odak?: boolean | HTMLElement }) => void
  SpeechRecognition?: new () => VhKonusma
  webkitSpeechRecognition?: new () => VhKonusma
}

/** Tarayıcının konuşma tanıma nesnesinin kabuğun kullandığı kısmı. */
export interface VhKonusma {
  lang: string
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}

/** Pencere nesnesi üstünde ana sayfa globalleri. Kullanım: `const VW = globalThis as VhPencere`. */
export type VhPencere = Window & typeof globalThis & VhGlobal
