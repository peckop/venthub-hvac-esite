/**
 * Panel liste kalıbının saf tipleri (TSR-258; şartname LK-5, LM-6). DOM, `window`, React yok.
 * Kalıbın iki kipi vardır: İSTEMCİ (veri dizisi bellekte süzülür) ve SUNUCU (durum adreste, veri sayfa başına gelir).
 * İkisi aynı `ListeDurumu`'nu kullanır.
 */

export type SiraYonu = 'artan' | 'azalan'

export interface Sira {
  id: string
  yon: SiraYonu
}

/** Özet tablo (LK-8) durumu: satır sütunu, isteğe bağlı sütun sütunu, ölçü (`OLCU_KAYIT_SAYISI` ya da sayı sütunu kimliği). */
export interface OzetDurumu {
  satir: string | null
  sutun: string | null
  olcu: string
}

/** Ölçü olarak "kayıt sayısı" (LK-8 `__n`); adrese yazılmaz. */
export const OLCU_KAYIT_SAYISI = '__n'

/** Liste durumunun tamamı (adreste `lk-` önekli parametreler; LK-5). */
export interface ListeDurumu {
  arama: string
  /** Sütun kimliği → seçili değer. Boş değer anahtarı yoktur (süzgeç yok). */
  suzgec: Readonly<Record<string, string>>
  sira: Sira | null
  /** 1 tabanlı. */
  sayfa: number
  grup: string | null
  /** null: özet kapalı (Liste görünümü). */
  ozet: OzetDurumu | null
}

export const BOS_DURUM: ListeDurumu = { arama: '', suzgec: {}, sira: null, sayfa: 1, grup: null, ozet: null }

/** Sayfa başına satır (LK-13, LK-14). */
export const SAYFA_BOYUTU = 50

/**
 * Motorun bir sütun hakkında bilmesi gereken her şey. Hücre çizimi (React) burada YOKTUR: motor yalnız düz metin ve sıralama
 * anahtarı görür (LM-1).
 */
export interface MotorSutunu<T> {
  id: string
  ad: string
  hiza?: 'sol' | 'sag'
  /** İşlem sütunu: gruplanmaz, Excel'e yazılmaz (CSV'ye yazılır; LK-9). */
  eylem?: boolean
  /** Hücrenin düz metni (LM-1): arama, süzgeç, sıralama, gruplama ve dışa aktarma bunu kullanır. */
  metin: (kayit: T) => string
  /** Süzgeç değeri (kod): verilmezse `metin`. Görünen metin kodlardan farklıysa (sözlükten etiket) süzgeç kodla çalışır, adrese ve depoya kod yazılır. */
  suzgecDeger?: (kayit: T) => string
  /** Sıralama anahtarı (LK-12 `siraAnahtar`): sayı ya da metin; verilmezse düz metin, Türkçe, sayısal doğal sıra. */
  siraAnahtar?: (kayit: T) => number | string | null
}

/**
 * Sunucu kipinde "Süzgece uyan N satırın hepsini seç" (URN-435): sunucu eylemi yalnız KİMLİK döner (satır verisi çekilmez). Kiracı ve yetki sunucuda çözülür;
 * istemci kiracı vermez. `kesildi`: süzgece uyan satır sayısı üst sınırı aştı, dönen kimlikler yalnız ilk `kimlikler.length` satırdır (ekran bunu açıkça söyler).
 */
export type KimlikSonucu =
  | { readonly ok: true; readonly kimlikler: readonly string[]; readonly kesildi?: boolean }
  | { readonly ok: false; readonly hata: 'yetkisiz' | 'okunamadi' | 'cok-istek' }

/** Sunucu kipinde sayfa verisi: çağıran (sunucu bileşeni) verir; `katalog_panel_model_liste` dönüşüyle aynı şekil (M0b). */
export interface SunucuSayfasi<T> {
  satirlar: readonly T[]
  /** Süzgeç ve aramadan sonra TÜM sayfalardaki satır sayısı. */
  toplam: number
  /** Sunucunun uyguladığı sayfa; adresteki sayfa taşmışsa sunucu kıstırır. */
  sayfa: number
  boyut: number
}
