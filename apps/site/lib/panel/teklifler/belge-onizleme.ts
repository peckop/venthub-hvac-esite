import type { TeklifV4Veri } from '@/components/ds/belge/TeklifV4'
import type { BelgeSaticisi } from '@/components/ds/belge/tipler'
import type { FirmaAyari } from '@/lib/panel/ayar/firma-okuma'

import { type EkranBasligi, type EkranKalemi, ekranHatalari, gecerlilikGunu, hataVar, sayiOku } from './belge-taslagi'

/**
 * Panel › Teklifler › Yeni teklif: Önizle ve "Kaydet ve yazdır" (STS-172). SAF ve çerezsiz. Belge ekrandaki durumdan kurulur (kayıttan ÖNCE de önizlenir: panel kabuğunun belge penceresi
 * kaydedilmemiş veriyi postMessage ile gömme sayfasına yollar, `components/ds/shell/BelgePencere.tsx`); numara taslakta yoktur ("numarasız" yazılır, numara yayımda tetikle gelir).
 * Hesap YENİDEN YAZILMAZ: belge bileşeni `lib/alan/belge.ts` kuralıyla kendisi hesaplar. Alış fiyatı, maliyet ve iç not belgeye GİRMEZ (EkranKalemi'nde zaten yoktur).
 * Satıcı künyesi kiracının firma ayarından gelir; eksikse belge kendi "künye eksik" şeridini basar, uydurma değer yazılmaz.
 */

/** Belge penceresine giden olayın adı (panel kabuğu `useBelgePencere` bunu dinler). */
export const BELGE_OLAYI = 'vh-belge-onizle'

export interface BelgePenceresiIstegi {
  readonly ad: string
  readonly href: string
  readonly tur: 'teklif'
  readonly veri: TeklifV4Veri
}

/** Firma ayarı → belge satıcı künyesi. Boş alan atlanır; VKN tüzel kişide, T.C. kimlik no şahısta basılır. */
export function saticiKunyesi(a: FirmaAyari): BelgeSaticisi {
  const dolu = (x: string): string | undefined => (x.trim() === '' ? undefined : x.trim())
  const vkn = a.firmaTuru === 'sahis' ? dolu(a.tckn) : dolu(a.vkn)
  const unvan = dolu(a.ticaretUnvani) ?? dolu(a.firmaAdi)
  const marka = dolu(a.firmaAdi)
  const adres = dolu(a.adres)
  const vergiDairesi = dolu(a.vergiDairesi)
  const mersis = dolu(a.mersisNo)
  const sicilNo = dolu(a.ticaretSicilNo)
  const tel = dolu(a.telefon)
  const eposta = dolu(a.eposta)
  return {
    ...(unvan === undefined ? {} : { unvan }),
    ...(marka === undefined ? {} : { marka }),
    ...(adres === undefined ? {} : { adres }),
    ...(vergiDairesi === undefined ? {} : { vergiDairesi }),
    ...(vkn === undefined ? {} : { vkn }),
    ...(mersis === undefined ? {} : { mersis }),
    ...(sicilNo === undefined ? {} : { sicilNo }),
    ...(tel === undefined ? {} : { tel }),
    ...(eposta === undefined ? {} : { eposta }),
  }
}

export interface OnizlemeGirdisi {
  readonly baslik: EkranBasligi
  readonly kalemler: readonly EkranKalemi[]
  readonly bugun: string
  readonly cariUnvan: string
  readonly sorumluAd: string
  readonly satici: BelgeSaticisi
}

/**
 * Ekran durumu → teklif belgesi verisi. Ekranda hata varsa (cari yok, kalem yok, geçersiz sayı, iskonto) `null`: yarım belge çizilmez, çağıran alan hatalarını gösterir.
 * İskonto taslağa yazılamadığı için belgede de yoktur (hata olmayan her kalemde 0).
 */
export function onizlemeBelgesi(g: OnizlemeGirdisi): TeklifV4Veri | null {
  if (hataVar(ekranHatalari(g.baslik, g.kalemler, g.bugun)) || g.cariUnvan.trim() === '') return null
  const { iso } = gecerlilikGunu(g.baslik.gecerlilik, g.bugun)
  if (iso === null) return null
  const kalemler: TeklifV4Veri['kalemler'][number][] = []
  for (const k of g.kalemler) {
    const miktar = sayiOku(k.miktar)
    const fiyat = sayiOku(k.fiyat)
    const kdv = sayiOku(k.kdv)
    if (miktar === null || fiyat === null || kdv === null) return null
    kalemler.push({ ad: k.ad, miktar, fiyat, kdv, isk: [], ...(k.kod === '' ? {} : { kod: k.kod }) })
  }
  return {
    durum: 'taslak',
    tarih: g.bugun,
    gecerlilik: iso,
    para: g.baslik.para,
    satici: g.satici,
    alici: { unvan: g.cariUnvan },
    kalemler,
    ...(g.sorumluAd.trim() === '' ? {} : { imza: { ad: g.sorumluAd.trim() } }),
  }
}

/** Belge penceresi adresi: gömme kipi ve teklifin yeni (kalıp 9) görünümü; `yazdir` açılışta bir kez yazdırır. Adreste veri YOKTUR (veri postMessage ile gider). */
export function belgeAdresi(taban: string, yazdir: boolean): string {
  return `${taban}?tur=teklif&surum=4&gom=1${yazdir ? '&yazdir=1' : ''}`
}

/** Panel kabuğunun belge penceresini açar (olay kabuk yoksa dinlenmez; çağrı sessizce hiçbir şey yapmaz). */
export function belgePenceresiniAc(istek: BelgePenceresiIstegi): void {
  window.dispatchEvent(new CustomEvent<BelgePenceresiIstegi>(BELGE_OLAYI, { detail: istek }))
}
