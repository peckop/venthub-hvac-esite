import type { DosyaRedSebebi, SatirHatasi, Uyari } from './tipler'

/**
 * Kutunun görünen metni sözlükten gelir (kural 7: `apps/site/i18n/sozluk/{tr,en,site-ek}.ts`). Bu dosya metin TAŞIMAZ; yalnız
 * mantıksal ad → sözlük anahtarı tablosudur. Çekirdek sözlüğü içe almaz: saf işlevler metni `Metin` parametresiyle alır,
 * ekran `metinFonksiyonu(sozluk(dil))` ile üretir. Anahtarların iki dilde var olduğunu `metin.test.ts` ölçer.
 */
export type MetinDegiskenleri = Readonly<Record<string, string | number>>
export type Metin = (anahtar: string, degiskenler?: MetinDegiskenleri) => string

export const ICE_AKTAR_ANAHTAR = {
  baslik: 'pu.ak-baslik',
  alt: 'pu.ak-alt',
  sablon: 'pu.ak-sablon',
  dosya: 'pu.ak-dosya',
  dugme: 'pu.ak-dugme',
  dosyaAc: 'pu.ak-dosya-ac',
  ozet: 'pu.ak-ozet',
  uygula: 'pu.ak-uygula',
  uygulaKapali: 'pu.henuz-acik-degil',
  vazgec: 'tm.vazgec',
  hataSatir: 'pu.ak-h-satir',
  hataDaha: 'pu.ak-hata-daha',
  hataIndir: 'ia.hata-indir',
  hdSatir: 'ia.hd-satir',
  hdHata: 'ia.hd-hata',
} as const

export const SATIR_HATA_ANAHTARI: Readonly<Record<SatirHatasi, string>> = {
  'kod-yok': 'pu.h-kod-yok',
  'kod-tekrar': 'pu.h-kod-tekrar',
  para: 'pu.h-para',
  kdv: 'pu.h-kdv',
  sitede: 'pu.h-sitede',
  fiyat: 'pu.h-fiyat',
  'ad-yok': 'pu.h-ad-yok',
  'seri-yok': 'pu.h-seri-yok',
  tur: 'pu.h-tur',
}

export const DOSYA_RED_ANAHTARI: Readonly<Record<DosyaRedSebebi, string>> = {
  uzanti: 'ia.red-uzanti',
  bos: 'ia.red-bos',
  boyut: 'ia.red-boyut',
  cokSatir: 'ia.red-cok-satir',
  kapanmamisTirnak: 'ia.red-tirnak',
  tekrarBaslik: 'ia.red-tekrar-baslik',
  kodSutunuYok: 'ia.red-kod-sutunu',
  okunamadi: 'ia.red-okunamadi',
}

export const UYARI_ANAHTARI: Readonly<Record<Uyari['tur'], string>> = {
  'taninmayan-sutun': 'ia.uy-taninmayan',
  'teknik-sayi': 'ia.uy-teknik-sayi',
  'teknik-secim': 'ia.uy-teknik-secim',
  'yazilmayan-sutun': 'ia.uy-yazilmayan',
}

/** Bu tablolardaki her anahtar (test: iki dilde sözlükte dolu olmalı). */
export const TUM_ANAHTARLAR: readonly string[] = [
  ...Object.values(ICE_AKTAR_ANAHTAR),
  ...Object.values(SATIR_HATA_ANAHTARI),
  ...Object.values(DOSYA_RED_ANAHTARI),
  ...Object.values(UYARI_ANAHTARI),
]

/**
 * Sözlük nesnesinden `Metin` üretir; `{n}` yer tutucuları doldurur. Sözlükte olmayan anahtar ham haliyle döner (görünür hata;
 * `metin.test.ts` hiçbir anahtarın eksik olmadığını ölçer).
 */
export function metinFonksiyonu(sozluk: Readonly<Record<string, string>>): Metin {
  return (anahtar, degiskenler = {}) => {
    const sablon = sozluk[anahtar] ?? anahtar
    return sablon.replace(/\{(\w+)\}/g, (parca, ad: string) => {
      const d = degiskenler[ad]
      return d === undefined ? parca : String(d)
    })
  }
}
