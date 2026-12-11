import type { Dil } from '@/lib/dil'

/**
 * Rota türleri. Tohumdaki bölüm adlarıyla eşleme (`tohum.ts`): `model` -> `urun`, `aile` (seri, 104) -> `aile`,
 * `aileSayfa` -> `aileSayfa`, `uygulama.mekan` + `uygulama.bina` -> `uygulama`; `kok` = bölüm kök sayfaları
 * (`/tr/urunler`, `/tr/uygulama-alanlari` ve marka, rehber liste sayfaları).
 * `urun` iskeletteki addır ve ürün sayfası = model (SKU) anlamındadır; ayrıca `model` türü yoktur.
 */
export type RotaTuru = 'urun' | 'aile' | 'aileSayfa' | 'kategori' | 'uygulama' | 'marka' | 'rehber' | 'sabit' | 'kok'

export interface RotaKaydi {
  tur: RotaTuru
  /** Kanonik kimlik (EN slug, kural 7; model için SKU). */
  kimlik: string
  /**
   * Dile göre görünen adres, dil öneki dahil (ör. `/tr/urunler/x`). O dilde sayfa çizilmeyen kayıtta (EN slug kararı
   * bekleyen rehber yazısı) o dilin değeri BOŞ dizgedir; okuyan `kayitAdresi()` ya da `rotaAdresi()` kullanır.
   * Şablon adreslerde (`/tr/teklif/{no}`) `{param}` yer tutucusu durur.
   */
  adres: Readonly<Record<Dil, string>>
  /**
   * Bu adres ayrı sayfa çizmez, başka bir kayda yönlenir (ör. sığınak mekânı -> sığınak ürün grubu). Yönlendirmeyi
   * çizen taraf (sayfa, parça E) bu alana bakar; rota tablosu yönlendirme uygulamaz.
   */
  yonlenir?: Readonly<{ tur: RotaTuru; kimlik: string }>
}

/**
 * Adres kuralının girdisi: kayıt kimliği ve dil başına slug (adresin dil önekinden sonraki parçası; kök için boş).
 * Dalga 0'da tohumdan, sonraki dalgada `katalog_*` slug kolonlarından gelir; kural aynı kalır.
 */
export interface AdresKaydi {
  tur: RotaTuru
  kimlik: string
  /** `null`: o dilde sayfa çizilmez. */
  slug: Readonly<Record<Dil, string | null>>
  yonlenir?: Readonly<{ tur: RotaTuru; kimlik: string }>
}

/** `adresCoz` sonucu. `parametreler` yalnız şablon adreste (`/tr/teklif/{no}`) dolu değerle çözülünce vardır. */
export interface RotaHedefi {
  tur: RotaTuru
  kimlik: string
  dil: Dil
  parametreler?: Readonly<Record<string, string>>
}

export type Parametreler = Readonly<Record<string, string>>
