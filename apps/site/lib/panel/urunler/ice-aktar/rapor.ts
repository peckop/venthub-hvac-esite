import { ICE_AKTAR_MAKS_BAYT, ICE_AKTAR_MAKS_SATIR } from './dosya-kapisi'
import { DOSYA_RED_ANAHTARI, ICE_AKTAR_ANAHTAR, SATIR_HATA_ANAHTARI, UYARI_ANAHTARI, YAZIM_HATA_ANAHTARI, type Metin } from './metin'
import type { OnizlemeOzeti, SatirHatasiKaydi } from './onizleme'
import type { DosyaRedSebebi, HataKaydi, Uyari } from './tipler'
import type { YazimHataKaydi, YazimRaporu } from './yaz-tipleri'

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
    case 'teslim-gun':
      return m(anahtar, { s: u.satirNo, k: kod(u.kod), d: u.deger })
  }
}

/** Dilim B (URN-409): sunucu red satırını ortak hata biçimine çevirir (hata listesi ve hata dosyası aynı biçimi okur). */
export const yazimHataKaydiYap = (h: YazimHataKaydi, m: Metin): HataKaydi => ({ satirNo: h.satirNo, kod: h.kod, sebep: m(YAZIM_HATA_ANAHTARI[h.hata]) })

/** Parça raporlarının toplamı (uzun aktarım parçalara bölünür; toplam bitti mesajını ve hata listesini besler). */
export function yazimRaporlariniTopla(raporlar: readonly YazimRaporu[]): YazimRaporu {
  return {
    eklenen: raporlar.reduce((t, r) => t + r.eklenen, 0),
    guncellenen: raporlar.reduce((t, r) => t + r.guncellenen, 0),
    degismeyen: raporlar.reduce((t, r) => t + r.degismeyen, 0),
    hatalar: raporlar.flatMap((r) => r.hatalar),
    atlananTeknik: raporlar.reduce((t, r) => t + r.atlananTeknik, 0),
    yayinaAlinmayan: raporlar.reduce((t, r) => t + r.yayinaAlinmayan, 0),
    arsivDurumuKorunan: raporlar.reduce((t, r) => t + r.arsivDurumuKorunan, 0),
    yazilanSatirlar: raporlar.flatMap((r) => r.yazilanSatirlar),
  }
}

/** Bitti mesajı: hata yoksa `pu.ak-bitti` (atlanan sayısı EKLENMEZ, F7); hata varsa kısmi mesaj, kutu kapanmaz ve hata listesi görünür kalır. */
export const yazimBittiMetni = (r: YazimRaporu, m: Metin): string =>
  r.hatalar.length === 0 ? m(ICE_AKTAR_ANAHTAR.bitti, { y: r.eklenen, g: r.guncellenen }) : m(ICE_AKTAR_ANAHTAR.yazimKismi, { y: r.eklenen, g: r.guncellenen, h: r.hatalar.length })

export const yazimTeknikUyarisi = (r: YazimRaporu, m: Metin): string | null => (r.atlananTeknik === 0 ? null : m(ICE_AKTAR_ANAHTAR.yazimTeknik, { n: r.atlananTeknik }))

/** "Sitede: evet" isteyen yeni satırlar taslak eklendi; yayın ürün kartından. Yalnız böyle satır varsa görünür. */
export const yazimYayinUyarisi = (r: YazimRaporu, m: Metin): string | null => (r.yayinaAlinmayan === 0 ? null : m(ICE_AKTAR_ANAHTAR.yazimYayin, { n: r.yayinaAlinmayan }))

/** Arşivdeki ürünün durumu değişmedi ama diğer alanları yazıldı (durum dışında değişiklik yoksa satır `arsiv` hatasıdır, bu uyarıya girmez). */
export const yazimArsivUyarisi = (r: YazimRaporu, m: Metin): string | null => (r.arsivDurumuKorunan === 0 ? null : m(ICE_AKTAR_ANAHTAR.yazimArsiv, { n: r.arsivDurumuKorunan }))