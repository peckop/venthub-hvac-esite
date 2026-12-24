import type { Dil } from '../dil'
import { adresParcala } from './kural'
import { SITE_EKI_KAYITLARI } from './site-eki'
import adresTohumu from './tohum/adres.json'
import { tohumSemasi, tohumdanTablo } from './tohum'
import type { RotaKaydi } from './tipler'

export type { AdresKaydi, Parametreler, RotaHedefi, RotaKaydi, RotaTuru } from './tipler'

/**
 * Rota tablosu (plan §2.8). Sayfa ve bağlantı adresleri yalnız buradan (ve `kural.ts`) üretilir; elle `/tr/` yazmak
 * yasak (kural 7). DALGA 0: tablo `tohum/adres.json`'dan üretilir, veritabanı yok; rota çözümünün veritabanından
 * (`katalog_*` slug kolonları) gelmesi sonraki dalgadır.
 */
export const ROTA_TABLOSU: readonly RotaKaydi[] = [...tohumdanTablo(tohumSemasi.parse(adresTohumu)), ...SITE_EKI_KAYITLARI]

/** Çakışma anahtarı: (dil, bölüm, ad). Ayrışmayan adres (dil önekli değil) tam dizgesiyle anahtarlanır. */
function cakismaAnahtari(adres: string): string {
  const parca = adresParcala(adres)
  return parca === null ? `?|${adres}` : `${parca.dil}|${parca.bolum}|${parca.ad}`
}

/**
 * Çakışma kapısı, K3 kuralı (Recep kararı, OPS-698, 11 Aralık 2026): AYNI bölümde aynı ad YASAK, FARKLI bölümde aynı
 * son parça İZİNLİ. Bölüm = dil önekiyle son parça arasındaki yol (`adresParcala`); iki ayrı kayıt aynı (dil, bölüm,
 * ad) üçlüsünü üretirse o adres döner (boş = sağlam, sonuç sıralı ve tekil). Aynı kaydın kendi adresini tekrar
 * taşıması ve sayfası olmayan dilin boş adresi çakışma değildir.
 */
export function adresCakismalari(tablo: readonly RotaKaydi[]): string[] {
  const gorulen = new Map<string, string>()
  const cakisan = new Set<string>()
  for (const kayit of tablo) {
    const sahip = `${kayit.tur}:${kayit.kimlik}`
    for (const adres of Object.values(kayit.adres)) {
      if (adres === '') continue
      const anahtar = cakismaAnahtari(adres)
      const onceki = gorulen.get(anahtar)
      if (onceki !== undefined && onceki !== sahip) cakisan.add(adres)
      else gorulen.set(anahtar, sahip)
    }
  }
  return [...cakisan].sort()
}

export interface OrtakSonParca {
  dil: Dil
  ad: string
  /** Bu son parçayı taşıyan bölümler (sıralı; öneksiz bölüm ''). */
  bolumler: string[]
}

/** K3'ün İZİNLİ tarafının ölçümü (kapı değil, rapor): farklı bölümlerde aynı son parçayı taşıyan adresler. */
export function ortakSonParcalar(tablo: readonly RotaKaydi[]): OrtakSonParca[] {
  const gruplar = new Map<string, { dil: Dil; ad: string; bolumler: Set<string> }>()
  for (const kayit of tablo) {
    for (const adres of Object.values(kayit.adres)) {
      const parca = adresParcala(adres)
      if (parca === null) continue
      const anahtar = `${parca.dil}|${parca.ad}`
      const grup = gruplar.get(anahtar) ?? { dil: parca.dil, ad: parca.ad, bolumler: new Set<string>() }
      grup.bolumler.add(parca.bolum)
      gruplar.set(anahtar, grup)
    }
  }
  return [...gruplar.values()]
    .filter((grup) => grup.bolumler.size > 1)
    .map((grup) => ({ dil: grup.dil, ad: grup.ad, bolumler: [...grup.bolumler].sort() }))
    .sort((a, b) => (a.dil === b.dil ? a.ad.localeCompare(b.ad, 'en') : a.dil.localeCompare(b.dil, 'en')))
}
