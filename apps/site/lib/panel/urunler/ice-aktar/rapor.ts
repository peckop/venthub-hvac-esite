import { ICE_AKTAR_MAKS_BAYT, ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import { DOSYA_RED_ANAHTARI, ICE_AKTAR_ANAHTAR, SATIR_HATA_ANAHTARI, UYARI_ANAHTARI, type Metin } from './metin'
import type { OnizlemeOzeti, SatirHatasiKaydi } from './onizleme'
import type { DosyaRedSebebi, HataKaydi, Uyari } from './tipler'

/**
 * Önizlemenin görünür metinleri (IA-8, IA-9, D2). Saf; metin `Metin` parametresiyle (sözlükten) gelir, bileşen yalnız bunları çizer.
 */

/** IA-9: listede en çok kaç hatalı satır yazılır. */
export const HATA_LISTESI_UST = 8

export function ozetMetni(ozet: OnizlemeOzeti, m: Metin): string {
  return m(ICE_AKTAR_ANAHTAR.ozet, { y: ozet.yeni, g: ozet.guncel, s: ozet.yeniSeri, h: ozet.hatali })
}

/** İstemci doğrulama hatasını ortak hata biçimine çevirir (sunucu red satırları aynı biçimi doğrudan üretir). */
export const hataKaydiYap = (h: SatirHatasiKaydi, m: Metin): HataKaydi => ({ satirNo: h.satirNo, kod: h.kod, sebep: m(SATIR_HATA_ANAHTARI[h.hata]) })

export function hataSatiriMetni(h: HataKaydi, m: Metin): string {
  return m(ICE_AKTAR_ANAHTAR.hataSatir, { s: h.satirNo, k: h.kod === '' ? '–' : h.kod, n: h.sebep })
}

/** İlk 8 hatalı satır + (varsa) "… ve n hatalı satır daha". Satır numarasına göre sıralı. */
export function hataListesi(hatalar: readonly HataKaydi[], m: Metin): { readonly satirlar: readonly string[]; readonly daha: string | null } {
  const sirali = [...hatalar].sort((a, b) => a.satirNo - b.satirNo)
  return {
    satirlar: sirali.slice(0, HATA_LISTESI_UST).map((h) => hataSatiriMetni(h, m)),
    daha: sirali.length > HATA_LISTESI_UST ? m(ICE_AKTAR_ANAHTAR.hataDaha, { n: sirali.length - HATA_LISTESI_UST }) : null,
  }
}

/** IA-10: benzersiz hatalı satır sayısı. */
export const hataIndirMetni = (hatalar: readonly HataKaydi[], m: Metin): string =>
  m(ICE_AKTAR_ANAHTAR.hataIndir, { n: new Set(hatalar.map((h) => h.satirNo)).size })

export function dosyaRedMetni(sebep: DosyaRedSebebi, m: Metin, ayrinti?: string): string {
  const anahtar = DOSYA_RED_ANAHTARI[sebep]
  if (sebep === 'boyut') return m(anahtar, { n: ICE_AKTAR_MAKS_BAYT / (1024 * 1024) })
  if (sebep === 'cokSatir') return m(anahtar, { n: ICE_AKTAR_MAKS_SATIR })
  if (sebep === 'tekrarBaslik') return m(anahtar, { ad: ayrinti ?? '' })
  return m(anahtar)
}

export function uyariMetni(u: Uyari, m: Metin): string {
  const anahtar = UYARI_ANAHTARI[u.tur]
  const kod = (k: string): string => (k === '' ? '–' : k)
  switch (u.tur) {
    case 'taninmayan-sutun':
    case 'yazilmayan-sutun':
      return m(anahtar, { ad: u.ad })
    case 'teknik-sayi':
      return m(anahtar, { s: u.satirNo, k: kod(u.kod), ad: u.alan })
    case 'teknik-secim':
      return m(anahtar, { s: u.satirNo, k: kod(u.kod), ad: u.alan, d: u.deger })
  }
}
