import type { Dil } from '@/lib/dil'

import { BIRIM_AD_ONEKI, type OrtakMetni } from './metin'
import type { BirimOkuma, BirimSatiri } from './tipler'
import { ODEME_KODLARI, PARA_KODLARI, PROJE_TURLERI, TESLIM_KODLARI, YEREL_PARA } from './varsayilan'

/**
 * Panel › Ortak listeler kart modeli (URN-413 B; şartname OL-7, OL-10..OL-12, OL-17..OL-21). Saf: DOM, ağ ve React yok. Beş kart bu SIRAYLA çizilir:
 * ödeme (5), teslim (11), ölçü birimleri (`birim_sozlugu`), para (3), proje türleri (15). Satır alanları prototipteki gibidir: kod, ad, (yalnız birimde) tam sayı,
 * kullanım, Pasif, Sil. Yazma yolu yoktur; kontrollerin devre dışı olduğu bileşende sabittir, burada yalnız VERİ vardır.
 * Ad ALAN olarak yalnız ölçü biriminde çizilir (prototipte yalnız eklenen ve birim satırları yazılabilir); öteki dört listede temel değerler metindir ("ad · temel değer").
 * Kullanım sayısı yalnız veri kaynağı olan kartta bilinir (birim: `birim_sozlugu_kullanim`); sabit listelerde ölçülmüş kaynak yoktur, `null` (satır "Kullanılmıyor" demez; kartta "Henüz açık değil" yazar).
 */

export const KART_SIRASI = ['odeme', 'teslim', 'birim', 'para', 'proje'] as const
export type KartTuru = (typeof KART_SIRASI)[number]

export type AdAlani =
  /** Yazılabilir alan (yazma kapalıyken devre dışı): içinde görünen ad, boşsa yer tutucu. */
  | { tur: 'alan'; deger: string; yerTutucu: string }
  /** Temel değer: "ad · temel değer" metni. */
  | { tur: 'sabit'; ad: string; not: string }

export interface SatirModeli {
  kod: string
  ad: AdAlani
  /** Tam sayı işareti; yalnız ölçü biriminde (öbür kartlarda `null`: kutu çizilmez). */
  tamSayi: boolean | null
  /** Kullanıldığı kayıt sayısı; kaynağı olmayan listede `null`. */
  kullanim: number | null
  pasif: boolean
  /** Yerel para (TRY): silinmez, pasife alınmaz; Pasif kutusu ve Sil yerine rozet çizilir. */
  yerel: boolean
}

export type KartDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface KartModeli {
  tur: KartTuru
  baslik: string
  aciklama: string
  /** Yalnız ölçü birimi kartı `tamam` dışında olabilir; sabit listeler hep `tamam`. */
  durum: KartDurumu
  satirlar: readonly SatirModeli[]
}

const M = (metin: OrtakMetni, anahtar: string): string => metin[anahtar] ?? ''

/** Görünen ad: dile göre (EN yoksa TR); boşsa `pk.b2-<kod>` sözlük adı, o da yoksa kod. */
export function birimAdi(s: Pick<BirimSatiri, 'kod' | 'adTr' | 'adEn'>, dil: Dil, metin: OrtakMetni): string {
  const secilen = dil === 'en' && s.adEn !== null ? s.adEn : s.adTr
  return secilen.trim() !== '' ? secilen : yedekBirimAdi(s.kod, metin)
}

function yedekBirimAdi(kod: string, metin: OrtakMetni): string {
  const ad = metin[`${BIRIM_AD_ONEKI}${kod}`]
  return ad !== undefined && ad !== '' ? ad : kod
}

function sabitSatir(kod: string, ad: string, metin: OrtakMetni, yerel = false): SatirModeli {
  return { kod, ad: { tur: 'sabit', ad, not: M(metin, 'ol.sabit') }, tamSayi: null, kullanim: null, pasif: false, yerel }
}

function birimSatiri(s: BirimSatiri, dil: Dil, metin: OrtakMetni): SatirModeli {
  return { kod: s.kod, ad: { tur: 'alan', deger: birimAdi(s, dil, metin), yerTutucu: yedekBirimAdi(s.kod, metin) }, tamSayi: s.tamSayi, kullanim: s.kullanim, pasif: s.pasif, yerel: false }
}

/** Kod artan (şartname OL-19); eşit kodda kimlik. Girdi değiştirilmez. */
function koduGoreSirala(satirlar: readonly BirimSatiri[], dil: Dil): readonly BirimSatiri[] {
  const toplayici = new Intl.Collator(dil === 'en' ? 'en-GB' : 'tr-TR', { numeric: true, sensitivity: 'base' })
  return [...satirlar].sort((a, b) => toplayici.compare(a.kod, b.kod) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Ad sözlükte yoksa kod gösterilir (ham anahtar sızmaz). */
const adBul = (metin: OrtakMetni, anahtar: string, kod: string): string => {
  const ad = metin[anahtar]
  return ad !== undefined && ad !== '' ? ad : kod
}

export interface KartGirdisi {
  metin: OrtakMetni
  dil: Dil
  /** Ölçü birimi okuması (`olcuBirimleriniOku`): kart durumunu ve satırlarını verir. */
  birim: BirimOkuma
}

/** Beş kartın modeli, sabit sırayla. Girdi değiştirilmez. */
export function ortakKartlari({ metin, dil, birim }: KartGirdisi): readonly KartModeli[] {
  const baslik = (t: KartTuru): { baslik: string; aciklama: string } => ({ baslik: M(metin, `ol.${t}`), aciklama: M(metin, `ol.${t}-ac`) })
  return [
    { tur: 'odeme', ...baslik('odeme'), durum: 'tamam', satirlar: ODEME_KODLARI.map((k) => sabitSatir(k, adBul(metin, `ca.odeme-${k}`, k), metin)) },
    { tur: 'teslim', ...baslik('teslim'), durum: 'tamam', satirlar: TESLIM_KODLARI.map((k) => sabitSatir(k, k, metin)) },
    { tur: 'birim', ...baslik('birim'), durum: birim.durum, satirlar: birim.durum === 'tamam' ? koduGoreSirala(birim.satirlar, dil).map((s) => birimSatiri(s, dil, metin)) : [] },
    { tur: 'para', ...baslik('para'), durum: 'tamam', satirlar: PARA_KODLARI.map((k) => sabitSatir(k, adBul(metin, `pf.p-${k}`, k), metin, k === YEREL_PARA)) },
    { tur: 'proje', ...baslik('proje'), durum: 'tamam', satirlar: PROJE_TURLERI.map((p) => sabitSatir(p.kod, adBul(metin, p.anahtar, p.kod), metin)) },
  ]
}
