import type { YazmaHatasi } from './yazma-tipleri'

/**
 * Panel › Ürün kartı › "+ Yeni seri" sözleşmesi (URN-409; Katalog `katalog_seri_ekle`, 20261229120500). Sunucu eylemi ile istemci formu bu tiplerde buluşur.
 * Bu dosya yalnız tip taşır (`'use server'` dosyası tip dışında değer dışa açamaz).
 *
 * SIZINTI KURALI (`yazma-tipleri.ts` ile aynı): istemciye yalnız sabit `kod` ve alan adı gider; RPC mesajı, SQLSTATE metni ve kiracı kimliği sonuçta ASLA yoktur.
 * Kiracı kimliği HİÇBİR girdide yoktur: yalnız oturum belirtecinden okunur.
 */

/** İstemcinin gönderdiği tek şey: seri adı, tür (kategori kimliği) ve marka kimliği. Seri açıklaması, kapak ve yeni marka şimdilik kapalıdır ("Henüz açık değil"). */
export interface YeniSeriGirdisi {
  ad_tr: string
  kategori_id: string
  /** Mevcut marka. Yeni marka açılıyorsa `null`: `katalog_seri_ekle` ikisini birlikte kabul etmez (22023). */
  marka_id: string | null
  /** Yeni marka adı (aynı adlı marka varsa RPC onu kullanır, `markaIslem: 'var'`); mevcut marka seçiliyse `null`. */
  marka_ad: string | null
  /** Seri tanıtımı (`aciklama_tr`, en çok 4000 karakter); boşsa `null`. */
  aciklama_tr: string | null
}

/** `katalog_seri_ekle` dönüşündeki `marka_islem`: seçili marka kullanıldı, aynı adlı marka vardı (kullanıldı) ya da yeni marka (taslak) açıldı. */
export type MarkaIslemi = 'secili' | 'var' | 'ekle'

/** `islem`: `ekle` = yeni taslak seri açıldı; `var` = aynı marka ve ad zaten var, MEVCUT seri döndü ve gönderilen ek bilgi YAZILMADI (Katalog davranışı 1). */
export type SeriIslemi = 'ekle' | 'var'

export type SeriYazmaSonucu =
  | { ok: true; islem: SeriIslemi; id: string; kod: string; ad: string; kategoriId: string; durum: string; guncelleme: string; markaId: string | null; markaIslem: MarkaIslemi | null }
  | { ok: false; hata: YazmaHatasi }

/** Eylemin istemciye verdiği imza (`govde.tsx` sunucu eylemini prop olarak verir; testte sahtesi verilir). */
export type SeriEkleEylemi = (girdi: unknown) => Promise<SeriYazmaSonucu>

/** Tür seçeneği: canlıda YAYINDA olan YAPRAK kategori. `kod` prototipteki dal anahtarıdır (`katalog_kategori.kod`). */
export interface TurSecenegi {
  deger: string
  kod: string
  ad: string
  adEn: string | null
}

export interface MarkaSecenegi {
  deger: string
  ad: string
}

/** Okuma durumu: okunamadı ≠ boş. Okunamayan listeden seçim sunulmaz ve ekranda neden yazılır (kayıt "yok" denmez). */
export type TurOkuma = { durum: 'tamam'; turler: readonly TurSecenegi[] } | { durum: 'olculemedi' }
export type MarkaOkuma = { durum: 'tamam'; markalar: readonly MarkaSecenegi[] } | { durum: 'olculemedi' }

/** Yeni seri bloğunun veri bağlamı (`govde.tsx` yeni ürün kabuğunda okur). */
export interface YeniSeriSecenekleri {
  turler: TurOkuma
  markalar: MarkaOkuma
  /** OPS-988: firmanın "Yeni seri açarken marka zorunlu" ayarı (`magaza.seri_marka_zorunlu`). Yok ya da okunamadı = zorunlu (veritabanı da fail-closed). Verilmezse zorunlu sayılır. */
  markaZorunlu?: boolean
}

/** Serinin türü ve markası (kimlik; ad `YeniSeriSecenekleri` listelerinden çözülür). `null` = seride tanımsız. URN-430: kayıtlı ürünün seri değişimi özeti. */
export interface SeriBagi {
  kategoriId: string | null
  markaId: string | null
}

export type SeriBagOkuma = { durum: 'tamam'; baglar: Readonly<Record<string, SeriBagi>> } | { durum: 'olculemedi' }
