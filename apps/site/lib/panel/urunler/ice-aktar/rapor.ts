import { ICE_AKTAR_MAKS_BAYT, ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import { metinYaz } from './metin'
import type { OnizlemeOzeti, SatirHatasiKaydi } from './onizleme'
import type { DosyaRedSebebi, HataKaydi, IceAktarDili, Uyari } from './tipler'

/** Önizlemenin görünür metinleri (IA-8, IA-9, D2). Saf; bileşen yalnız bunları çizer. */

/** IA-9: listede en çok kaç hatalı satır yazılır. */
export const HATA_LISTESI_UST = 8

export function ozetMetni(ozet: OnizlemeOzeti, dil: IceAktarDili): string {
  return metinYaz(dil, 'ozet', { y: ozet.yeni, g: ozet.guncel, s: ozet.yeniSeri, h: ozet.hatali })
}

/** İstemci doğrulama hatasını ortak hata biçimine çevirir (sunucu red satırları aynı biçimi doğrudan üretir). */
export const hataKaydiYap = (h: SatirHatasiKaydi, dil: IceAktarDili): HataKaydi => ({ satirNo: h.satirNo, kod: h.kod, sebep: metinYaz(dil, `hata.${h.hata}`) })

export function hataSatiriMetni(h: HataKaydi, dil: IceAktarDili): string {
  return metinYaz(dil, 'hataSatir', { s: h.satirNo, k: h.kod === '' ? '–' : h.kod, n: h.sebep })
}

/** İlk 8 hatalı satır + (varsa) "… ve n hatalı satır daha". Satır numarasına göre sıralı. */
export function hataListesi(hatalar: readonly HataKaydi[], dil: IceAktarDili): { readonly satirlar: readonly string[]; readonly daha: string | null } {
  const sirali = [...hatalar].sort((a, b) => a.satirNo - b.satirNo)
  return {
    satirlar: sirali.slice(0, HATA_LISTESI_UST).map((h) => hataSatiriMetni(h, dil)),
    daha: sirali.length > HATA_LISTESI_UST ? metinYaz(dil, 'hataDaha', { n: sirali.length - HATA_LISTESI_UST }) : null,
  }
}

/** IA-10: benzersiz hatalı satır sayısı (satır başına tek hata üretildiği için hata sayısıyla aynıdır). */
export const hataIndirMetni = (hatalar: readonly HataKaydi[], dil: IceAktarDili): string =>
  metinYaz(dil, 'hataIndir', { n: new Set(hatalar.map((h) => h.satirNo)).size })

export function dosyaRedMetni(sebep: DosyaRedSebebi, dil: IceAktarDili, ayrinti?: string): string {
  switch (sebep) {
    case 'boyut':
      return metinYaz(dil, 'red.boyut', { n: ICE_AKTAR_MAKS_BAYT / (1024 * 1024) })
    case 'cokSatir':
      return metinYaz(dil, 'red.cokSatir', { n: ICE_AKTAR_MAKS_SATIR })
    case 'tekrarBaslik':
      return metinYaz(dil, 'red.tekrarBaslik', { ad: ayrinti ?? '' })
    case 'uzanti':
      return metinYaz(dil, 'red.uzanti')
    case 'bos':
      return metinYaz(dil, 'red.bos')
    case 'kapanmamisTirnak':
      return metinYaz(dil, 'red.kapanmamisTirnak')
    case 'kodSutunuYok':
      return metinYaz(dil, 'red.kodSutunuYok')
  }
}

export function uyariMetni(u: Uyari, dil: IceAktarDili): string {
  switch (u.tur) {
    case 'taninmayan-sutun':
      return metinYaz(dil, 'uyari.taninmayan-sutun', { ad: u.ad })
    case 'teknik-sayi':
      return metinYaz(dil, 'uyari.teknik-sayi', { s: u.satirNo, k: u.kod === '' ? '–' : u.kod, ad: u.alan })
    case 'teslim-sayi':
      return metinYaz(dil, 'uyari.teslim-sayi', { s: u.satirNo, k: u.kod === '' ? '–' : u.kod })
    case 'yazilmayan-sutun':
      return metinYaz(dil, 'uyari.yazilmayan-sutun', { ad: u.ad })
  }
}
