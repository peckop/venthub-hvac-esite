'use client'

import type { ReactNode } from 'react'

import { IstemciListe, type ListeSutunu } from '@/components/panel/liste'
import { DILLER, type Dil } from '@/lib/dil'
import { SEO_TURLERI, type SeoDurumu, type SeoSayfasi } from '@/lib/panel/site-seo/tipler'

import type { SeoMetni } from './metin'

/**
 * Panel › Arama motoru tablosu (URN-390; şartname SS-4..SS-9, SS-15). SALT OKUNUR: ortak panel liste kalıbının İSTEMCİ kipiyle çizilir (`components/panel/liste`);
 * arama, süzgeç (Sayfa türü, Durum), sıralama, sayfalama ve hızlı bakış istemcidedir, durum adreste `lk-` parametreleridir. Başlık ve açıklama sütunları sayfanın
 * BUGÜN ürettiği değerlerdir (kayıt tablosu yok). Düzenleme düğmeleri çizilir ama devre dışıdır (arka ucu olmayan eylem; "Henüz açık değil" sayfa başlığında söylenir).
 * Seçim kapalıdır: toplu eylem yok.
 */

const SECIM_KAPALI = 'Arama motoru listesi salt okunur ve toplu eylemi yoktur (URN-390); seçilecek bir işlem yok.'

const dilEtiketi = (dil: Dil): string => dil.toUpperCase()

const durumSinifi = (durum: SeoDurumu): 'nesnel' | 'tehlike' => (durum === 'uzun' ? 'tehlike' : 'nesnel')

export interface SeoListeProps {
  sayfalar: readonly SeoSayfasi[]
  dil: Dil
  metin: SeoMetni
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu (LK-5). */
  sorgu?: string
}

export function SeoListe({ sayfalar, dil, metin, sorgu }: SeoListeProps) {
  const M = (anahtar: string): string => metin[anahtar] ?? ''
  const diger: Dil = dil === 'tr' ? 'en' : 'tr'
  /** Satırın görünen adı: panel dilindeki ad; o dilde yoksa öbür dilin adı (yalnız satırı tanıtmak için, sayfa başlığı değildir). */
  const adAl = (s: SeoSayfasi): string => s.ad[dil] ?? s.ad[diger] ?? ''

  const sutunlar: ListeSutunu<SeoSayfasi>[] = [
    {
      id: 'ad',
      ad: M('seo.c-sayfa'),
      esnek: true,
      metin: adAl,
      hucre: (s) => ({ ana: adAl(s), alt: M(`seo.t-${s.tur}`) }),
    },
    {
      id: 'adres',
      ad: M('seo.c-adres'),
      siralanir: false,
      metin: (s) => [s.adres.tr, s.adres.en].filter((a): a is string => a !== null).join(' '),
      hucre: (s) => ({ ana: s.adres.tr ?? '', alt: s.adres.en ?? M('seo.en-yok') }),
    },
    {
      id: 'baslik',
      ad: M('seo.c-baslik'),
      metin: (s) => s.baslik[dil] ?? '',
      hucre: (s) => {
        const b = s.baslik[dil]
        return b === null ? { tanimsiz: true } : b
      },
    },
    {
      id: 'durum',
      ad: M('seo.c-durum'),
      siralanir: false,
      metin: (s) => M(`seo.d-${s.durum}`),
      suzgecDeger: (s) => s.durum,
      suzgec: { baslik: M('seo.c-durum'), etiket: (kod) => M(`seo.d-${kod}`), degerler: ['varsayilan', 'uzun'] },
      hucre: (s) => ({ rozetler: [{ ad: M(`seo.d-${s.durum}`), sinif: durumSinifi(s.durum) }] }),
    },
    {
      id: 'tur',
      ad: M('seo.c-tur'),
      yalnizSuzgec: true,
      metin: (s) => M(`seo.t-${s.tur}`),
      suzgecDeger: (s) => s.tur,
      suzgec: { baslik: M('seo.c-tur'), etiket: (kod) => M(`seo.t-${kod}`), degerler: SEO_TURLERI },
      hucre: (s) => M(`seo.t-${s.tur}`),
    },
  ]

  /** Aranabilir metin (SS-4): ad, TR ve EN adres, sayfanın başlıkları (iki dil). */
  const aramaMetni = (s: SeoSayfasi): string =>
    [...DILLER.map((d) => s.ad[d]), s.adres.tr, s.adres.en, s.baslik.tr, s.baslik.en].filter((p): p is string => p !== null && p !== '').join(' ')

  const duzenle = [{ ad: M('seo.duzenle'), disabled: true }]

  /** Hızlı bakış: boş değer yazılmaz (RecordPeek). Her dilin adresi, sayfanın ürettiği başlık ve açıklama; açıklama üretmeyen sayfa bunu söyler. */
  const ozet = (s: SeoSayfasi): Array<[string, ReactNode]> => [
    ...DILLER.map((d): [string, ReactNode] => [`${M('seo.c-adres')} · ${dilEtiketi(d)}`, s.adres[d] ?? (d === 'en' ? M('seo.en-yok') : '')]),
    ...DILLER.map((d): [string, ReactNode] => [`${M('seo.f-baslik')} · ${dilEtiketi(d)}`, s.baslik[d] ?? '']),
    ...DILLER.map((d): [string, ReactNode] => [`${M('seo.f-aciklama')} · ${dilEtiketi(d)}`, s.aciklama[d] ?? (s.adres[d] === null ? '' : M('seo.aciklama-yok'))]),
    [M('seo.c-durum'), M(`seo.d-${s.durum}`)],
  ]

  return (
    <IstemciListe<SeoSayfasi>
      // Seçim bu listede kapalı (kapat.secim); kural etkisizdir, prototip kaynağı ölçülemedi: ortak liste-kalip.js ('kal').
      secimKurali="kal"
      ad="arama-motoru"
      etiket={M('pn.site-seo')}
      sutunAnahtar="vh-arama-motoru"
      sutunlar={sutunlar}
      kayitlar={sayfalar}
      kimlik={(s) => s.id}
      metin={metin}
      dil={dil}
      sorgu={sorgu}
      suzgecSutunlari={['tur', 'durum']}
      aramaMetni={aramaMetni}
      aramaYerTutucu={M('seo.ara-ipucu')}
      bos={M('seo.bos')}
      bosSuzgec={M('seo.bos-ara')}
      temizleAd={M('bl.suzgec-temizle')}
      kapat={{ secim: SECIM_KAPALI }}
      satirEylemleri={() => duzenle}
      bakis={(s) => ({ baslik: adAl(s), alt: M(`seo.t-${s.tur}`), ozet: ozet(s), eylemler: duzenle })}
    />
  )
}
