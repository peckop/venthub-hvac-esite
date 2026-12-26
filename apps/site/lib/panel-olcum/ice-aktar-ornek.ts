import type { IceAktarIlkDurum } from '@/components/panel/urunler/ice-aktar-kutusu'
import { csvAyristir } from '@/lib/panel/urunler/ice-aktar/csv-ayristir'
import { yazimiYurut } from '@/lib/panel/urunler/ice-aktar/akis'
import { onizlemeHesapla, type MevcutModel, type OnizlemeBaglami, type SeriKaydi, type TurKaydi } from '@/lib/panel/urunler/ice-aktar/onizleme'
import { satirlariAyristir } from '@/lib/panel/urunler/ice-aktar/satirlari-ayristir'
import type { TeknikAlanlar } from '@/lib/panel/urunler/ice-aktar/tipler'
import { yazimSatirlari } from '@/lib/panel/urunler/ice-aktar/yaz'
import type { YazimRaporu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'

/**
 * Ürünler "İçe aktar" ölçüm yolu örnek verisi (URN-408 ekran dilimi). Veritabanı, ağ ve gerçek dosya YOK: her adım için dosya, bu dosyadan çıkan önizleme ve
 * (sonuç adımlarında) yazma sonucu burada üretilir; kutu aynı bileşenle çizer. Adımlar `?adim=` ile seçilir: onizleme, hata, bitti, temiz, ag. Adımsız: boş kutu
 * (gerçek bir CSV seçilirse aşağıdaki örnek katalog bağlamıyla önizlenir; yazma sahtedir). Sütun adları ve örnek model kodları prototipin şablonundandır.
 */

export const ADIMLAR = ['onizleme', 'hata', 'bitti', 'temiz', 'ag'] as const
export type Adim = (typeof ADIMLAR)[number]

export const adimOku = (ham: string | string[] | undefined): Adim | null => {
  const v = Array.isArray(ham) ? ham[0] : ham
  return ADIMLAR.find((a) => a === v) ?? null
}

export const ORNEK_DAMGA = '2026-12-24T22:15:03.123456+00:00'

export const ORNEK_TEKNIK: TeknikAlanlar = {
  debi: { tip: 'sayi', birim: 'm³/h' },
  motor: { tip: 'metin' },
}
export const ORNEK_SERILER: readonly SeriKaydi[] = [{ id: 'seri-kanal', ad: 'Kanal Fanı' }]
export const ORNEK_TURLER: readonly TurKaydi[] = [
  { id: 'tur-kanal', adTr: 'Kanal Tipi Fanlar', adEn: 'Duct Fans' },
  { id: 'tur-eksenel', adTr: 'Eksenel Fanlar', adEn: 'Axial Fans' },
]
/** SKU → kayıt; Map istemciye geçemez, düz çift dizisi olarak taşınır. */
export const ORNEK_MEVCUT: readonly (readonly [string, MevcutModel])[] = [
  ['VNT-160', { kaynak: 'panel', guncelleme: ORNEK_DAMGA }],
  ['VNT-200', { kaynak: 'panel', guncelleme: ORNEK_DAMGA }],
  ['UNO-100', { kaynak: 'unopim', guncelleme: ORNEK_DAMGA }],
]

export const ORNEK_BAGLAM: OnizlemeBaglami = { mevcut: new Map(ORNEK_MEVCUT), seriler: ORNEK_SERILER, turler: ORNEK_TURLER, teknik: ORNEK_TEKNIK }

const BASLIK = ['model_kodu', 'model_adi', 'seri', 'tur', 'marka', 'fiyat', 'para_birimi', 'kdv', 'sitede', 'debi'].join(';')
const satir = (...h: string[]): string => [...h, ...Array.from({ length: 10 - h.length }, () => '')].join(';')

/** Hatasız dosya: 3 güncel (biri UnoPIM), 3 yeni, 1 yeni seri; fiyat/KDV/para sütunları dolu (yazılmayan sütun uyarısı) ve bir teknik değer sayı değil (uyarı). */
const TEMIZ_SATIRLAR = [
  satir('VNT-160', 'Kanal Fanı 160', '', '', '', '1.250,00', 'TL', 'hariç', 'evet', '820'),
  satir('VNT-200', 'Kanal Fanı 200', '', '', '', '1.640,00', 'TL', 'hariç', 'evet', '1450'),
  satir('UNO-100', '', '', '', '', '', '', '', 'hayır'),
  satir('VNT-250', 'Kanal Fanı 250', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '2.100,00', 'TL', 'hariç', 'evet', '2100'),
  satir('VNT-315', 'Kanal Fanı 315', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '2.980,00', 'TL', 'hariç', 'evet', 'abc'),
  satir('EKS-300', 'Eksenel Fan 300', 'Eksenel Fan', 'Eksenel Fanlar', 'Vortice', '3.400,00', 'TL', 'hariç', 'hayır', '3100'),
]

/** Hatalı dosya: iki geçerli satır + 11 hatalı satır (liste 8 + "… ve 3 hatalı satır daha"; her hata türünden biri). */
const HATALI_SATIRLAR = [
  satir('VNT-160', 'Kanal Fanı 160', '', '', '', '1.250,00', 'TL', 'hariç', 'evet', '820'),
  satir('VNT-250', 'Kanal Fanı 250', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '2.100,00', 'TL', 'hariç', 'evet', '2100'),
  satir('', 'Adsız model'),
  satir('VNT-160', 'Kopya satır'),
  satir('VNT-300', 'Yeni', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '100', 'GBP'),
  satir('VNT-301', 'Yeni', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '100', 'TL', 'belki'),
  satir('VNT-302', 'Yeni', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', '100', 'TL', 'hariç', 'belki'),
  satir('VNT-303', 'Yeni', 'Kanal Fanı', 'Kanal Tipi Fanlar', '', 'yüz', 'TL', 'hariç', 'evet'),
  satir('VNT-304', '', 'Kanal Fanı', 'Kanal Tipi Fanlar'),
  satir('VNT-305', 'Yeni', '', 'Kanal Tipi Fanlar'),
  satir('VNT-306', 'Yeni', 'Yeni Seri', 'Bilinmeyen Tür'),
  satir('VNT-307', 'Yeni', 'Yeni Seri'),
  satir('VNT-308', 'Yeni'),
]

const dosyadanDurum = (dosyaAdi: string, satirlar: readonly string[]): IceAktarIlkDurum => {
  const csv = csvAyristir([BASLIK, ...satirlar].join('\r\n') + '\r\n')
  if (!csv.ok) throw new Error('örnek dosya okunamadı')
  const ayristirma = satirlariAyristir(csv, ORNEK_TEKNIK)
  if (!ayristirma.ok) throw new Error('örnek dosya ayrıştırılamadı')
  return { dosyaAdi, giris: csv, onizleme: onizlemeHesapla(ayristirma.satirlar, ORNEK_BAGLAM, ayristirma.uyarilar) }
}

/** Parça raporu: kısmi yazma (iki satır sunucuda reddedildi) ve üç görünür uyarı sınıfı birden. */
const KISMI_RAPOR: YazimRaporu = {
  eklenen: 2,
  guncellenen: 2,
  degismeyen: 0,
  hatalar: [
    { satirNo: 6, kod: 'VNT-315', hata: 'var' },
    { satirNo: 3, kod: 'VNT-200', hata: 'eski' },
  ],
  atlananTeknik: 4,
  yayinaAlinmayan: 1,
  arsivDurumuKorunan: 1,
  yazilanSatirlar: [2, 4, 5, 7],
}
const TEMIZ_RAPOR: YazimRaporu = { eklenen: 3, guncellenen: 3, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [2, 3, 4, 5, 6, 7] }

/** Adıma karşılık gelen kutu durumu; adım yoksa `undefined` (boş kutu). */
export async function ornekIlkDurum(adim: Adim | null): Promise<IceAktarIlkDurum | undefined> {
  switch (adim) {
    case null:
      return undefined
    case 'onizleme':
      return dosyadanDurum('urunler.csv', TEMIZ_SATIRLAR)
    case 'hata':
      return dosyadanDurum('urunler.csv', HATALI_SATIRLAR)
    case 'bitti':
      return { ...dosyadanDurum('urunler.csv', TEMIZ_SATIRLAR), sonuc: { rapor: KISMI_RAPOR, genel: null } }
    case 'temiz':
      return { ...dosyadanDurum('urunler.csv', TEMIZ_SATIRLAR), sonuc: { rapor: TEMIZ_RAPOR, genel: null } }
    case 'ag': {
      // Gerçek akış: yazıcı ağ hatasıyla düşer; toplam, kutunun kendi koduyla üretilir.
      const durum = dosyadanDurum('urunler.csv', TEMIZ_SATIRLAR)
      const sonuc = await yazimiYurut(yazimSatirlari(durum.onizleme), async () => {
        throw new TypeError('fetch failed')
      })
      return { ...durum, sonuc }
    }
  }
}
