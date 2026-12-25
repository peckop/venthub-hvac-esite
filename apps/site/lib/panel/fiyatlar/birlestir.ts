import { fiyatYaz, kdvYaz } from '@/lib/panel/urunler/bicim'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'

import type { FiyatListesi, FiyatSatiri, ModelFiyati, SatirFiyati } from './tipler'

/**
 * Model satırı + fiyat kayıtları + liste başlıkları → tablo satırı (URN-376). Saf; HESAP YOK: tutarlar kayıttaki net / kdv_orani / brut'tür.
 * Bir modelin birden çok listede ve birden çok para biriminde fiyatı olabilir; hepsi taşınır, hiçbiri elenmez ya da toplanmaz.
 * Sıra deterministiktir: liste kodu (artan, kodsuz sona), sonra geçerlilik başlangıcı (yeni önce), sonra para birimi.
 */
export function satirlariBirlestir(modeller: readonly UrunSatiri[], fiyatlar: readonly ModelFiyati[], listeler: readonly FiyatListesi[]): FiyatSatiri[] {
  const kod = new Map(listeler.map((l) => [l.id, l.kod] as const))
  const grup = new Map<string, SatirFiyati[]>()
  for (const f of fiyatlar) {
    const kayit: SatirFiyati = { listeKodu: kod.get(f.listeId) ?? null, paraBirimi: f.paraBirimi, net: f.net, kdvOrani: f.kdvOrani, brut: f.brut, gecerliBas: f.gecerliBas, gecerliBit: f.gecerliBit, turetilmis: f.turetilmis, durum: f.durum }
    const onceki = grup.get(f.modelId)
    if (onceki === undefined) grup.set(f.modelId, [kayit])
    else onceki.push(kayit)
  }
  return modeller.map((m) => ({
    id: m.id,
    sku: m.sku,
    modelKodu: m.modelKodu,
    adTr: m.adTr,
    adEn: m.adEn,
    aileAdTr: m.aileAdTr,
    markaAd: m.markaAd,
    durum: m.durum,
    teklifModu: m.teklifModu,
    fiyatlar: (grup.get(m.id) ?? []).slice().sort(fiyatSirasi),
  }))
}

function fiyatSirasi(a: SatirFiyati, b: SatirFiyati): number {
  if (a.listeKodu !== b.listeKodu) {
    if (a.listeKodu === null) return 1
    if (b.listeKodu === null) return -1
    return a.listeKodu < b.listeKodu ? -1 : 1
  }
  if (a.gecerliBas !== b.gecerliBas) return a.gecerliBas > b.gecerliBas ? -1 : 1
  return a.paraBirimi < b.paraBirimi ? -1 : a.paraBirimi > b.paraBirimi ? 1 : 0
}

/** Bir fiyat kaydının hücre metinleri; sembol kaydın kendi para biriminden gelir. `brut` yoksa null (uydurulmaz, hesaplanmaz). */
export interface FiyatMetinleri {
  net: string
  kdv: string
  brut: string | null
}

const tek = (deger: number, para: string, dil: 'tr' | 'en'): string | null => fiyatYaz({ min: deger, max: deger, paraBirimi: para }, dil)

export function fiyatMetinleri(f: SatirFiyati, dil: 'tr' | 'en'): FiyatMetinleri {
  return {
    net: tek(f.net, f.paraBirimi, dil) ?? '',
    kdv: kdvYaz(f.kdvOrani, dil) ?? '',
    brut: f.brut === null ? null : tek(f.brut, f.paraBirimi, dil),
  }
}
