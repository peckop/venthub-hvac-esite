/**
 * Panel › Katalog › Ayarlar › Ürün ilişkileri tipleri (URN-383; şartname sartname-paneluruniliski UI-1..UI-8, IM-1..IM-5). Saf: DOM, ağ ve React yok.
 * Kaynak tablo `katalog_model_iliski(kaynak_model_id, hedef_model_id, tur, sira, ekleyen, zaman, tenant_id)` (ALTYAPI B1; PK kaynak+hedef+tur).
 */

/** IM-1: beş tür SABİT ve kapalıdır (tablo CHECK'i ile aynı küme); tanımsız tür olamaz, bu yüzden "aksesuar sayılır" kuralı yeni sitede yoktur. */
export const ILISKI_TURLERI = ['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'] as const
export type IliskiTuru = (typeof ILISKI_TURLERI)[number]

export const iliskiTuruMu = (deger: unknown): deger is IliskiTuru => typeof deger === 'string' && (ILISKI_TURLERI as readonly string[]).includes(deger)

/** Listedeki tek ilişki kaydı (IM-2). Aynı çift için birden çok tür olabilir; kimlik `kaynak:hedef:tur`. Ad yoksa alan `null` (görünen ad kod olur, IM-3). */
export interface IliskiSatiri {
  id: string
  kaynakKodu: string
  kaynakAdTr: string | null
  kaynakAdEn: string | null
  hedefKodu: string
  hedefAdTr: string | null
  hedefAdEn: string | null
  tur: IliskiTuru
  sira: number
}

/**
 * Okuma sonucu. "Kayıt yok" (`bos`), "okunamadı" (`olculemedi`) ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez.
 * Gerçek okuma bağlanınca `tamam` BÜTÜN ilişkileri taşır (sayfalama ve süzgeç `sorgu.ts`'te sunucuda yapılır).
 */
export type IliskiOkuma = { durum: 'tamam'; satirlar: readonly IliskiSatiri[] } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }
