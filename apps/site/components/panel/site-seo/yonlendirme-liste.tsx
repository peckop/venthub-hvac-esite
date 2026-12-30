'use client'

import { IstemciListe, type ListeSutunu } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { YONLENDIRME_TURLERI, type YonlendirmeSatiri } from '@/lib/panel/site-seo/tipler'

import type { SeoMetni } from './metin'

/**
 * Panel › Yönlendirmeler tablosu (URN-390; şartname SS-4, SS-5, SS-14, SS-15). SALT OKUNUR: sitenin kullandığı 308 haritası ve 410 kümesi, ortak panel liste
 * kalıbının İSTEMCİ kipiyle çizilir (arama: eski ve yeni adres; süzgeç: Tür; sayfalama ortak). "Kaldır" satır eylemi çizilir ama devre dışıdır (yazma yolu yok);
 * "Yönlendirme ekle" sayfa başlığındadır. Ziyaret sayısı ve tarih verisi yoktur, sütun çizilmez. Seçim ve hızlı bakış kapalıdır (seçilecek toplu eylem yok; satırda
 * üç alandan fazlası yok).
 */

const SECIM_KAPALI = 'Yönlendirme listesi salt okunur ve toplu eylemi yoktur (URN-390); seçilecek bir işlem yok.'
const BAKIS_KAPALI = 'Satırın üç alanı da tabloda görünür; hızlı bakışta gösterilecek ek veri yok (URN-390).'

export interface YonlendirmeListeProps {
  satirlar: readonly YonlendirmeSatiri[]
  dil: Dil
  metin: SeoMetni
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu (LK-5). */
  sorgu?: string
}

export function YonlendirmeListe({ satirlar, dil, metin, sorgu }: YonlendirmeListeProps) {
  const M = (anahtar: string): string => metin[anahtar] ?? ''

  const sutunlar: ListeSutunu<YonlendirmeSatiri>[] = [
    { id: 'eski', ad: M('yon.c-kaynak'), esnek: true, metin: (s) => s.eski, hucre: (s) => s.eski },
    {
      id: 'yeni',
      ad: M('yon.c-hedef'),
      esnek: true,
      metin: (s) => s.yeni ?? '',
      hucre: (s) => (s.yeni === null ? { tanimsiz: true } : s.yeni),
    },
    {
      id: 'tur',
      ad: M('yon.c-tur'),
      metin: (s) => M(`yon.t-${s.tur}`),
      suzgecDeger: (s) => s.tur,
      suzgec: { baslik: M('yon.c-tur'), etiket: (kod) => M(`yon.t-${kod}`), degerler: YONLENDIRME_TURLERI },
      hucre: (s) => M(`yon.t-${s.tur}`),
    },
  ]

  return (
    <IstemciListe<YonlendirmeSatiri>
      // Seçim bu listede kapalı (kapat.secim); kural etkisizdir, prototip kaynağı ölçülemedi: ortak liste-kalip.js ('kal').
      secimKurali="kal"
      ad="yonlendirmeler"
      etiket={M('pn.site-yonlendirme')}
      sutunAnahtar="vh-yonlendirmeler"
      sutunlar={sutunlar}
      kayitlar={satirlar}
      kimlik={(s) => s.eski}
      metin={metin}
      dil={dil}
      sorgu={sorgu}
      suzgecSutunlari={['tur']}
      aramaYerTutucu={M('yon.ara-ipucu')}
      bos={M('yon.bos')}
      bosSuzgec={M('yon.bos-ara')}
      temizleAd={M('bl.suzgec-temizle')}
      kapat={{ secim: SECIM_KAPALI, bakis: BAKIS_KAPALI }}
      satirEylemleri={() => [{ ad: M('yon.kaldir'), tehlike: true, disabled: true }]}
    />
  )
}
