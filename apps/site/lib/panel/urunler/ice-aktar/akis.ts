import { csvAyristir } from './csv-ayristir'
import { dosyaKapisi } from './dosya-kapisi'
import { onizlemeHesapla, type OnizlemeBaglami, type OnizlemeSonucu } from './onizleme'
import { HATA_LISTESI_UST, uyariMetni, yazimRaporlariniTopla } from './rapor'
import { ICE_AKTAR_ANAHTAR, type Metin } from './metin'
import { satirlariAyristir } from './satirlari-ayristir'
import type { DosyaRedSebebi, IceAktarGirisi, Uyari } from './tipler'
import { xlsxDosyasiniOku } from './xlsx-baglayici'
import type { XlsxDosyasi, XlsxOkumaSonucu } from './xlsx-oku'
import { YAZIM_PARCA_UST, type YazimHataKaydi, type YazimHatasi, type YazimRaporu, type YazimSatiri, type YazimSonucu } from './yaz-tipleri'

/**
 * İçe aktar kutusunun AKIŞI (URN-408 ekran dilimi): dosya → önizleme ve önizleme → parça parça yazma. Saf; DOM, Supabase ve sunucu eylemi yok:
 * dosya okuyucuları ve yazıcı (`onUygula`) parametredir, bu yüzden aynı akış üretimde gerçek eylemle, ölçüm yolunda sahte yazıcıyla koşar.
 * Görünür metin burada üretilmez (bileşen `rapor.ts` yardımcılarıyla çizer).
 */

export interface DosyaOkuyucular {
  /** CSV gövdesini metin olarak okur (tarayıcıda `Blob.text()`). */
  readonly metinOku: (dosya: Blob) => Promise<string>
  /** xlsx okuyucu (dinamik içe alınan paket `xlsx-baglayici.ts`'te). */
  readonly xlsxOku: (dosya: XlsxDosyasi) => Promise<XlsxOkumaSonucu>
}

export const VARSAYILAN_OKUYUCULAR: DosyaOkuyucular = {
  metinOku: (dosya) => dosya.text(),
  xlsxOku: xlsxDosyasiniOku,
}

export type DosyaOnizlemeSonucu =
  | { readonly ok: true; readonly giris: IceAktarGirisi; readonly onizleme: OnizlemeSonucu }
  /** `tur`: CSV okuma hatasını ("Excel dosyası okunamadı" değil) ayırt etmek için; kapıda reddedilen dosyada uzantıya göre. */
  | { readonly ok: false; readonly sebep: DosyaRedSebebi; readonly ayrinti?: string; readonly tur: 'csv' | 'xlsx' | null }

/** Dosya kapısı → okuma → başlık eşleme → önizleme hesabı. Hiçbir şey yazılmaz; her red dosyanın TAMAMINI reddeder (kısmi okuma yok). */
export async function dosyayiOnizle(dosya: XlsxDosyasi, baglam: OnizlemeBaglami, okuyucu: DosyaOkuyucular = VARSAYILAN_OKUYUCULAR): Promise<DosyaOnizlemeSonucu> {
  const kapi = dosyaKapisi({ ad: dosya.name, boyut: dosya.size })
  if (!kapi.ok) return { ok: false, sebep: kapi.sebep, tur: null }

  let giris: IceAktarGirisi
  if (kapi.tur === 'xlsx') {
    let sonuc: XlsxOkumaSonucu
    try {
      sonuc = await okuyucu.xlsxOku(dosya)
    } catch {
      return { ok: false, sebep: 'okunamadi', tur: 'xlsx' }
    }
    if (!sonuc.ok) return { ok: false, sebep: sonuc.sebep, tur: 'xlsx' }
    giris = sonuc.giris
  } else {
    let metin: string
    try {
      metin = await okuyucu.metinOku(dosya)
    } catch {
      return { ok: false, sebep: 'okunamadi', tur: 'csv' }
    }
    const csv = csvAyristir(metin)
    if (!csv.ok) return { ok: false, sebep: csv.sebep, tur: 'csv' }
    giris = csv
  }

  const ayristirma = satirlariAyristir(giris, baglam.teknik)
  if (!ayristirma.ok) return { ok: false, sebep: ayristirma.sebep, ayrinti: ayristirma.ayrinti, tur: kapi.tur }
  return { ok: true, giris, onizleme: onizlemeHesapla(ayristirma.satirlar, baglam, ayristirma.uyarilar) }
}

/** Sırayı bozmadan en çok `ust` elemanlık parçalar. */
export function parcala<T>(liste: readonly T[], ust: number = YAZIM_PARCA_UST): T[][] {
  const parcalar: T[][] = []
  for (let i = 0; i < liste.length; i += ust) parcalar.push(liste.slice(i, i + ust))
  return parcalar
}

/** Bütün parçaya yayılan hata: ağ yok/yanıt okunamadı, sunucu girdiyi reddetti, oturum ya da yetki yok. */
export type GenelYazimHatasi = 'ag' | 'girdi' | 'yetkisiz'

export interface YazimToplami {
  readonly rapor: YazimRaporu
  readonly genel: GenelYazimHatasi | null
}

const bosRapor = (hatalar: readonly YazimHataKaydi[]): YazimRaporu => ({
  eklenen: 0,
  guncellenen: 0,
  degismeyen: 0,
  hatalar,
  atlananTeknik: 0,
  yayinaAlinmayan: 0,
  arsivDurumuKorunan: 0,
  yazilanSatirlar: [],
})

/**
 * Satırları `YAZIM_PARCA_UST`'luk parçalarla SIRAYLA yazar ve raporları toplar. Durma kuralları (her durumda hiçbir satır sessiz kalmaz, denenmeyen satır `yazilmadi` olur):
 *  - `onUygula` fırlatırsa (ağ yok) ya da `{ ok: false }` dönerse o parçanın satırları hata kaydı alır (`ag`, `dogrulama` ya da `yetkisiz`), aktarım DURUR;
 *  - parça raporunda `yetkisiz` ya da `yazilmadi` varsa sunucu kendi durmuştur: sonraki parça denenmez.
 * Parça içindeki tek satırın reddi aktarımı durdurmaz (satır satır yazma, F7).
 */
export async function yazimiYurut(satirlar: readonly YazimSatiri[], onUygula: (parca: readonly YazimSatiri[]) => Promise<YazimSonucu>, parcaUst: number = YAZIM_PARCA_UST): Promise<YazimToplami> {
  const parcalar = parcala(satirlar, parcaUst)
  const kayit = (s: YazimSatiri, hata: YazimHatasi): YazimHataKaydi => ({ satirNo: s.satirNo, kod: s.kod, hata })
  const raporlar: YazimRaporu[] = []
  let genel: GenelYazimHatasi | null = null
  let denenen = 0
  for (const parca of parcalar) {
    denenen += 1
    let sonuc: YazimSonucu
    try {
      sonuc = await onUygula(parca)
    } catch {
      genel = 'ag'
      raporlar.push(bosRapor(parca.map((s) => kayit(s, 'ag'))))
      break
    }
    if (!sonuc.ok) {
      genel = sonuc.hata
      raporlar.push(bosRapor(parca.map((s) => kayit(s, sonuc.hata === 'yetkisiz' ? 'yetkisiz' : 'dogrulama'))))
      break
    }
    raporlar.push(sonuc.rapor)
    if (sonuc.rapor.hatalar.some((h) => h.hata === 'yetkisiz')) {
      genel = 'yetkisiz'
      break
    }
    if (sonuc.rapor.hatalar.some((h) => h.hata === 'yazilmadi')) break
  }
  const denenmeyen = parcalar.slice(denenen).flat()
  if (denenmeyen.length > 0) raporlar.push(bosRapor(denenmeyen.map((s) => kayit(s, 'yazilmadi'))))
  return { rapor: yazimRaporlariniTopla(raporlar), genel }
}

/** Önizleme uyarıları: ilk `HATA_LISTESI_UST` satır + (varsa) "… ve n uyarı daha" (binlerce satırlık dosya listeyi şişirmez). */
export function uyariListesi(uyarilar: readonly Uyari[], m: Metin): { readonly satirlar: readonly string[]; readonly daha: string | null } {
  return {
    satirlar: uyarilar.slice(0, HATA_LISTESI_UST).map((u) => uyariMetni(u, m)),
    daha: uyarilar.length > HATA_LISTESI_UST ? m(ICE_AKTAR_ANAHTAR.uyariDaha, { n: uyarilar.length - HATA_LISTESI_UST }) : null,
  }
}
