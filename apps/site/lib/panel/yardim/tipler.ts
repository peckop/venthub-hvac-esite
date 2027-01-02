/** Panel yardımının ekrana giden biçimi (`ModuleShell` `yardim` prop'u ile aynı şekil). Yer tutucular çözülmüştür; istemci bu tipi içe alabilir. */
export interface YardimBolumu {
  baslik: string
  adimlar: string[]
}

/** "Bütün konular" satırı: bir yardım sayfası (açık ekranlardan biri). `bu` bulunulan sayfadır. */
export interface YardimKonusu {
  id: string
  baslik: string
  bu: boolean
  bolumler: YardimBolumu[]
}

export interface YardimIcerigi {
  /** Bulunulan sayfanın bölümleri; sayfanın yardımı yoksa boş (ekranda `yd.bos`). */
  bolumler: YardimBolumu[]
  /** Yalnız AÇIK ekranların yardımı (plan ve yakında satırları yok), menü sırasıyla; aynı yardım sayfası bir kez. */
  tum: YardimKonusu[]
}

/** Ham yardım sözlüğü: sayfa anahtarı → bölümler (`i18n/sozluk/panel-yardim.<dil>.json`). */
export type YardimSozlugu = Readonly<Record<string, readonly YardimBolumu[]>>
