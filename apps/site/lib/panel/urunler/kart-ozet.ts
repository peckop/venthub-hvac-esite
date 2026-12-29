import type { Json } from '@db/database.types'

import type { Dil } from '@/lib/dil'
import { kartDegerleri, sutunAnahtarlari, sutunSec } from '@/lib/katalog/sayfa/kart-ozellikleri'
import teknikAlanlari from '@/lib/katalog/sayfa/teknik-alanlar.json'

import type { TeknikSatiri } from './kart-tipleri'

/** Genel sekmesi "Temel bilgiler" özetine eklenen teknik satır (şablon `ozetSatir` = Seri, Tür, Marka + `KT.degerler`). */
export interface OzetDegeri {
  /** Vitrin sütun kodu (`debi`, `isitma`, `uyumlu` ...). */
  kod: string
  ad: string
  deger: string
}

/** Prototip `kolA` (urun-mantik.js:28): satır adı önce teknik alan sözlüğündeki `alanlar[kod]` adı (Debi, Isıtma gücü, Uyumlu seriler), yoksa `kol.<kod>` metni. */
function satirAdi(kod: string, dil: Dil, yedek: (anahtar: string) => string): string {
  const alanlar: Readonly<Record<string, { tr?: string; en?: string } | undefined>> = teknikAlanlari.alanlar
  const alan = alanlar[kod]
  const ad = dil === 'en' ? (alan?.en ?? alan?.tr) : alan?.tr
  return ad !== undefined && ad !== '' ? ad : yedek(`kol.${kod}`)
}

/** Isıtma sütununda vitrin anahtarı (`heating_capacity_kw`) yoksa panel özeti bu anahtarı kW olarak yazar (OPS 28 Aralık; vitrinin anahtar listesi DEĞİŞMEZ). */
const ISITMA_YEDEGI = 'heating_power_w'

/**
 * Şablon `ozetSatir` (urun-mantik.js:75, katalog.js:427): vitrin kartının sütun seçimiyle (`sutunSec`: türün kategori kodu, `TUR_SUTUNLARI`; canlı `kart_kolonlari` boş olabilir)
 * seçilen sütunların dolu olanları, vitrinle AYNI biçimde (`kartDegerleri`: binlik ayraç, "4.000 m³/h"). Satır adı prototipteki gibi önce `teknik-alanlar.json` `alanlar[kod]` adı, yoksa vitrinin `kol.<kod>` metni (`etiket`).
 * Değerin kendi birimi varsa o yazılır. Değeri olmayan sütunun satırı yoktur; tür çözülemediyse (`turKodu` null) satır yoktur.
 */
export function ozetDegerleri(
  teknik: readonly TeknikSatiri[],
  turKodu: string | null,
  dil: Dil,
  etiket: (anahtar: string) => string,
  isitmaYedegi: (satir: TeknikSatiri) => string,
): readonly OzetDegeri[] {
  if (turKodu === null || teknik.length === 0) return []
  const satirlar = new Map(teknik.map((s) => [s.anahtar, s] as const))
  const nesne: Record<string, Json> = {}
  for (const s of teknik) {
    if (s.deger.tur === 'sayi') nesne[s.anahtar] = s.deger.sayi
    else if (s.deger.tur === 'metin') nesne[s.anahtar] = s.deger.metin
  }
  const sonuc: OzetDegeri[] = []
  for (const kod of sutunSec(turKodu, '', [])) {
    const ad = satirAdi(kod, dil, etiket)
    const v = kartDegerleri(nesne, [kod], dil)[0]
    if (v !== undefined) {
      const ilk = sutunAnahtarlari(kod).find((x) => nesne[x] !== undefined)
      const satir = ilk === undefined ? undefined : satirlar.get(ilk)
      const kendi = satir !== undefined && satir.deger.tur === 'sayi' && satir.deger.birim !== null && satir.deger.birim !== '' ? satir.deger.birim : null
      const birim = kendi ?? v.birim ?? ''
      sonuc.push({ kod, ad, deger: `${v.v} ${birim}`.trim() })
      continue
    }
    const yedek = kod === 'isitma' ? satirlar.get(ISITMA_YEDEGI) : undefined
    if (yedek !== undefined && yedek.deger.tur === 'sayi') sonuc.push({ kod, ad, deger: isitmaYedegi(yedek) })
  }
  return sonuc
}
