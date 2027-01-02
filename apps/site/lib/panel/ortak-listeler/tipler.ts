/**
 * Panel › Katalog › Ayarlar › Ölçü birimleri tipleri (URN-389; prototip Ortak listeler › Ölçü birimleri, `bolum=birim`). Saf: DOM, ağ ve React yok.
 * Kaynak tablo `birim_sozlugu(id, kod, ad_tr, ad_en, tam_sayi, pasif, tenant_id, ...)`; kullanım sayısı `birim_sozlugu_kullanim(kod, kullanim_sayisi, tenant_id)` görünümünden gelir.
 * Ölçü birimi ürünün SATIŞ birimidir (adet, kutu, metre); katalog alanlarının serbest metin `birim` kolonu (mm, Pa) bu sözlük değildir.
 */

/** Listedeki tek ölçü birimi. EN ad yoksa `adEn` null (görünen ad TR olur). `kullanim`: birimin kullanıldığı kayıt sayısı (görünümde satırı yoksa 0). */
export interface BirimSatiri {
  id: string
  kod: string
  adTr: string
  adEn: string | null
  /** Küsuratsız birim: miktar tam sayı olmalıdır (prototip "Tam sayı" işareti). */
  tamSayi: boolean
  pasif: boolean
  kullanim: number
}

/**
 * Okuma sonucu. "Kayıt yok" (`bos`), "okunamadı" (`olculemedi`) ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez.
 * `tamam` BÜTÜN birimleri taşır (arama, sıralama ve sayfalama `sorgu.ts`'te sunucuda yapılır).
 */
export type BirimOkuma = { durum: 'tamam'; satirlar: readonly BirimSatiri[] } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }
