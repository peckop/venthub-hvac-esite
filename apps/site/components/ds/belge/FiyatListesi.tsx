/**
 * Fiyat Listesi v1: bayiye indirdiği günün fiyatı. Aynı grup › tür › seri yolu tek tabloda toplanır; yol başlığı tablonun
 * thead'indedir, tablo sayfaya taşınca başlık tekrar eder.
 */
import React from 'react'
import type { Sayisal } from '@/lib/alan/belge'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, fiyatYaz, tarihYaz, tutarYaz, yerelSec, yuzdeYaz } from './hesap'
import { belgeM, type BelgeMetni } from './metin'
import { BolumBasligi, KalemTablosu, KosulListesi } from './parcalar'
import type { BelgeAlicisi, BelgeSaticisi, Kosul } from './tipler'

export interface FiyatSatiri {
  grup?: string
  tur?: string
  seri?: string
  kod?: string
  ad?: string
  kisaAd?: string
  birim?: string
  listeFiyati?: Sayisal
  iskontoOrani?: Sayisal
  bayiFiyati?: Sayisal
  /** Liste para biriminden farklıysa fiyatın ardına yazılır. */
  para?: string
}

export interface FiyatListesiVeri {
  no?: string
  tarih: string
  gecerlilik?: string
  para: string
  kdv?: 'haric' | 'dahil'
  fiyatGrubu?: string
  kapsam?: string
  kur?: { USD?: number; EUR?: number; kaynak?: string; tarih?: string }
  satici: BelgeSaticisi
  alici: Pick<BelgeAlicisi, 'unvan' | 'vkn'> & { kod?: string }
  satirlar: readonly FiyatSatiri[]
  kosullar?: readonly Kosul[]
  kapali?: boolean
}

export interface FiyatListesiProps {
  veri: FiyatListesiVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function FiyatListesi({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: FiyatListesiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const al = v.alici
  const kur = v.kur ?? {}
  const kdvAd = M(v.kdv === 'dahil' ? 'bg.fl-kdv-dahil' : 'bg.fl-kdv-haric')

  const gruplar = new Map<string, FiyatSatiri[]>()
  for (const s of v.satirlar) {
    const yol = [s.grup, s.tur, s.seri].filter(Boolean).join(' › ') || M('bg.fl-urunler')
    const liste = gruplar.get(yol)
    if (liste) liste.push(s)
    else gruplar.set(yol, [s])
  }

  const fiyat = (n: Sayisal, para: string | undefined): string => {
    const yazi = fiyatYaz(n, yerel)
    return yazi !== EKSIK && para && para !== v.para ? yazi + ' ' + para : yazi
  }
  const iskonto = (n: Sayisal): string => (Number(n) ? yuzdeYaz(String(n).replace('.', yerel.startsWith('tr') ? ',' : '.'), yerel) : EKSIK)

  const kurMetni = [kur.USD ? 'USD ' + tutarYaz(kur.USD, yerel) : '', kur.EUR ? 'EUR ' + tutarYaz(kur.EUR, yerel) : ''].filter(Boolean).join(' · ')
  const kurAlt = [kur.kaynak, kur.tarih ? tarihYaz(kur.tarih, yerel) : ''].filter(Boolean).join(' · ')
  const kunye = [
    { ad: M('bg.fl-no'), deger: v.no || '—' },
    { ad: M('bg.fl-grup'), deger: v.fiyatGrubu || '—' },
    { ad: M('bg.tarih'), deger: tarihYaz(v.tarih, yerel) },
    { ad: M('bg.fl-kapsam'), deger: v.kapsam || M('bg.fl-kapsam-tum') },
    { ad: M('bg.fl-fiyatlar'), deger: v.para + ' · ' + kdvAd },
    ...(v.gecerlilik ? [{ ad: M('bg.gecerlilik'), deger: M('bg.fl-gecerlilik', { tarih: tarihYaz(v.gecerlilik, yerel) }) }] : []),
    ...(kurMetni ? [{ ad: M('bg.fl-kur'), deger: kurMetni + (kurAlt ? ' (' + kurAlt + ')' : '') }] : []),
  ]
  const belgeRef = [v.no ? M('bg.fl-ref', { no: v.no }) : M('bg.fl-ref-numarasiz'), v.fiyatGrubu, v.tarih ? tarihYaz(v.tarih, yerel) : ''].filter(Boolean).join(' · ')
  const kosullar = (v.kosullar ?? []).filter((k) => k.metin.trim())

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={belgeRef} M={M} />}>
      <div className="vh-bc-fiyat-listesi">
        <BelgeBaslik satici={v.satici} baslik={M('bg.fl-baslik')} altBaslik={[v.fiyatGrubu, kdvAd].filter(Boolean).join(' · ')} kapali={v.kapali} M={M} />
        <div className="vh-bc-liste-kunye">
          <div className="vh-bc-blok">
            <div className="vh-bc-et">{M('bg.fl-bayi')}</div>
            <div className="vh-bc-blok-govde">
              <div className="vh-bc-kalin">{al.unvan || '—'}</div>
              <div className="vh-bc-soluk">
                {[al.kod ? M('bg.fl-cari', { kod: al.kod }) : '', al.vkn ? M(al.vkn.length === 11 ? 'bg.tckn' : 'bg.vkn', { no: al.vkn }) : ''].filter(Boolean).join(' · ')}
              </div>
            </div>
          </div>
          <div className="vh-bc-liste-ozet">
            {kunye.map((k) => (
              <div key={k.ad} className="vh-bc-sutun">
                <div className="vh-bc-et">{k.ad}</div>
                <div className="vh-bc-deger vh-bc-kir">{k.deger}</div>
              </div>
            ))}
          </div>
        </div>
        <BolumBasligi baslik={M('bg.fl-fiyatlar')} sag={M('bg.fl-ozet', { n: v.satirlar.length, s: gruplar.size })} />
        {[...gruplar].map(([yol, satirlar]) => (
          <KalemTablosu
            key={yol}
            sik
            ustBaslik={yol}
            kolonlar={[
              { ad: M('bg.kod'), genislik: '17%', sinif: 'vh-bc-kod-sar' },
              { ad: M('bg.urun'), sinif: 'vh-bc-ad-sar' },
              { ad: M('bg.birim'), genislik: '7%', sinif: 'vh-bc-soluk' },
              { ad: M('bg.fl-liste-fiyati'), genislik: '13%', sag: true, sinif: 'vh-bc-nowrap vh-bc-soluk' },
              { ad: M('bg.iskonto'), genislik: '8%', sag: true, sinif: 'vh-bc-nowrap vh-bc-soluk' },
              { ad: M('bg.fl-bayi-fiyati'), genislik: '13%', sag: true, sinif: 'vh-bc-toplam-hucre' },
            ]}
            satirlar={satirlar.map((s, i) => ({
              anahtar: (s.kod ?? '') + i,
              hucreler: [s.kod ?? '', s.kisaAd || s.ad || '—', s.birim || M('bg.fl-adet'), fiyat(s.listeFiyati, s.para), iskonto(s.iskontoOrani), fiyat(s.bayiFiyati, s.para)],
            }))}
          />
        ))}
        <KosulListesi baslik={M('bg.kosullar')} satirlar={kosullar} />
        <div className="vh-bc-mali-not">{M('bg.fl-not')}</div>
      </div>
    </BelgeSayfa>
  )
}
