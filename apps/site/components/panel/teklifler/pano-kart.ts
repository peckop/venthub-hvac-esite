import type { DataTablePanoKart } from '@/components/ds/data/DataTable'
import { durumAnahtari, durumAsamasi, durumSinifi, GECERLILIK_ISLEYEN } from '@/lib/panel/teklifler/durum'
import { doldur } from '@/lib/panel/teklifler/doldur'
import { CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'

import { karYazisi, siradakiYazisi, type TabloBaglami } from './tablo'

/**
 * Teklif kartı (STS-141; prototip teklifler-mantik.js `PanoKart`): TEK eşleme, iki yerde kullanılır: Pano sütunlarındaki kart (`kip: 'pano'`, varsayılan) ve Kart görünümü / telefon kartı
 * (`kip: 'kart'`; kalıp yuvası `panoKart`, TSR-307). Tablodaki hesaplarla aynı kaynak: durum sınıfı (`durumSinifi`), gün çipi (`gunFarki`, `DOLACAK_GUN`), gecikme (`gecikmeNedeni`),
 * "Sıradaki" (`siradakiYazisi`), tutar (`tutarYazisi`).
 *
 * İki kip farkı (prototip kart.json / pano.json): "Sıradaki: …" satırı yalnız Pano kartındadır, Kart'ta YOKTUR; beş noktalı aşama zinciri (`durumAsamasi`) yalnız Kart'tadır
 * (pano.json'da zincir yoktur). `asama` alanını `DataTablePanoKart` tipi henüz bilmez (DS dosyası bu şeritte değil): kalıp çizimi bağlanana dek taşıyıcı alandır, bkz. `TeklifKarti`.
 *
 * Kâr/maliyet: `kar` alanı YALNIZ maliyet yetkisinde ve kâr ölçülebiliyorsa verilir; yetkisizde ya da veri yoksa anahtar hiç yoktur (kayıtta değer sunucuda zaten süzülür).
 * Tutar yoksa "—" yazılır (uydurma tutar ya da ₺0,00 yok). Sorumlu: kayıtta yoksa avatar YERİ yine çizilir, içinde "–" (22 px daire, aria-label "Sorumlu: –"); okumada teklif
 * sorumlusu alanı yoktur (eksik okuma: `venthub_quotes.user_id` müşteri hesabıdır), bu yüzden gerçek veride hep "–".
 */
export type TeklifKartKipi = 'pano' | 'kart'

/** Beş noktalı zincir: `dolu` nokta sayısı (prototip `i < aşama`), `ipucu` "Aşama n/5" (prototip `title`). */
export interface TeklifKartAsamasi {
  readonly dolu: number
  readonly toplam: number
  readonly ipucu: string
}
export type TeklifKarti = DataTablePanoKart & { readonly asama?: TeklifKartAsamasi }

export function teklifPanoKarti(t: TeklifKaydi, baglam: TabloBaglami, kip: TeklifKartKipi = 'pano'): TeklifKarti {
  const { M, dil, bugun } = baglam
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const g = GECERLILIK_ISLEYEN.includes(t.durum) ? gunFarki(t.gecerlilik, bugun) : null
  const neden = gecikmeNedeni(t, bugun)
  const kar = baglam.maliyetYetkisi === true ? karOrani(t) : null
  const adim = kip === 'pano' ? siradakiYazisi(t.durum, M) : ''
  const asama = durumAsamasi(t.durum)
  return {
    no: t.no ?? M('bl.d-taslak'),
    noYok: t.no === null,
    // Revizyon etiketi yalnız 2. ve sonraki revizyonda (prototip `b.revizyon ? ... : ''`, tablodaki "Rev. n" ile aynı kural).
    ...(t.revizyon > 1 ? { rev: revizyonEtiketi(t.revizyon) } : {}),
    kalan: g === null ? null : { yazi: g < 0 ? M('tk.pano-gecti') : doldur(M('tk.pano-gun'), { n: g }), ton: g < 0 ? 'tehlike' : g <= DOLACAK_GUN ? 'uyari' : 'nesnel', ipucu: M('ta.gecerlilik_t') },
    durum: { ad: M(durumAnahtari(t.durum)), sinif: durumSinifi(t.durum) },
    musteri: t.musteri === '' ? M('tk.pano-musterisiz') : t.musteri,
    meta: t.kalemler.length === 0 ? [] : [{ yazi: doldur(M('tk.pano-kalem'), { n: t.kalemler.length }) }],
    gecikti: neden === null ? null : { yazi: M('tk.pano-gecikti'), ipucu: doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN }) },
    // Pano kartının "Sıradaki: …" satırı (prototip `adim: B.siradaki`): yalnız ad, yazan iş açılmaz; ana işi olmayan durumda ve Kart kipinde alan verilmez.
    ...(adim === '' ? {} : { adim }),
    ...(kip === 'kart' ? { asama: { dolu: asama.dolu, toplam: asama.toplam, ipucu: `${M('ds.teklif-asama')} ${asama.dolu}/${asama.toplam}` } } : {}),
    tutar: t.genel === null ? '—' : tutarYazisi(t.genel, t.para, yerel),
    // Kâr ÖLÇÜLEMİYORSA alan hiç verilmez (prototip `kar != null ? {...} : null`: "–" ve boş çubuk çizilmez).
    ...(kar === null ? {} : { kar: { yazi: karYazisi(kar, dil), yuzde: Math.min(100, Math.abs(kar)), eksi: kar < 0, ipucu: M('tk.k-oran') } }),
    // Avatar yeri her zaman çizilir; sorumlu yoksa "–" (prototip `sorumlu ? sahip : '—'`, gri daire, title "Sorumlu yok").
    kisi: t.sorumlu === null ? { ad: '–', etiket: M('pj.t-sorumlu') } : { ad: t.sorumlu.ad, ben: t.sorumlu.ben },
  }
}
