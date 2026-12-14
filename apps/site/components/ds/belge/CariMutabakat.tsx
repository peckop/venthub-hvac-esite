/** Cari Mutabakat v1: bakiye mutabakatı ve isteğe bağlı hesap özeti (Ba/Bs kipi kaynakta kaldırıldı). */
import React from 'react'
import type { Sayisal } from '@/lib/alan/belge'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, kisaTarihYaz, kurusOku, kurusYaz, tarihYaz, vergiSatiri, yerelSec } from './hesap'
import { belgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu } from './parcalar'
import type { BelgeAlicisi, BelgeSaticisi } from './tipler'

export interface EkstreSatiri {
  tarih?: string
  belge?: string
  vade?: string
  borc?: Sayisal
  alacak?: Sayisal
}

export interface CariMutabakatVeri {
  no: string
  tarih: string
  para: string
  donem?: { bas?: string; bit?: string }
  /** Açılış bakiyesi (+ borç, − alacak; satıcı gözünden). */
  devir?: Sayisal
  /** Verilirse yürüyen toplam yerine bu basılır. */
  bakiye?: Sayisal
  ekstre?: readonly EkstreSatiri[]
  /** Gün; verilmezse "en kısa sürede". */
  cevapSuresi?: number
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  imza?: { ad?: string; unvan?: string }
  kapali?: boolean
}

export interface CariMutabakatProps {
  veri: CariMutabakatVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function CariMutabakat({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: CariMutabakatProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const al = v.alici
  const d = v.donem ?? {}
  const E = v.ekstre ?? []
  const devir = kurusOku(v.devir)
  const devirVar = devir !== 0
  // Yürüyen bakiye: her satır kendisinden öncekilerin toplamını taşır.
  const yuruyenler = E.reduce<number[]>((birikim, e) => [...birikim, (birikim.at(-1) ?? devir) + kurusOku(e.borc) - kurusOku(e.alacak)], [])
  const ekstreSatirlari = [
    ...(devirVar ? [{ anahtar: 'devir', hucreler: [kisaTarihYaz(d.bas, yerel), M('bg.cm-devir'), '', '', '', kurusYaz(devir, yerel)] }] : []),
    ...E.map((e, i) => {
      const yuruyen = yuruyenler[i]!
      const sonek = yuruyen > 0 ? ' ' + M('bg.cm-b') : yuruyen < 0 ? ' ' + M('bg.cm-a') : ''
      return {
        anahtar: String(i),
        hucreler: [
          kisaTarihYaz(e.tarih, yerel),
          e.belge ?? '',
          kisaTarihYaz(e.vade, yerel),
          e.borc ? kurusYaz(kurusOku(e.borc), yerel) : '',
          e.alacak ? kurusYaz(kurusOku(e.alacak), yerel) : '',
          Number.isFinite(yuruyen) ? kurusYaz(Math.abs(yuruyen), yerel) + sonek : EKSIK,
        ],
      }
    }),
  ]
  const bakiye = v.bakiye != null ? kurusOku(v.bakiye) : (yuruyenler.at(-1) ?? devir)
  const sure = v.cevapSuresi ? M('bg.cm-sure-gun', { n: v.cevapSuresi }) : M('bg.cm-sure-en-kisa')
  const bitis = tarihYaz(d.bit, yerel)
  const yon = !Number.isFinite(bakiye) ? EKSIK : M(bakiye > 0 ? 'bg.cm-yon-borc' : bakiye < 0 ? 'bg.cm-yon-alacak' : 'bg.cm-yon-yok')

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.cm-ref', { no: v.no })} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M('bg.cm-baslik')} altBaslik={M('bg.cm-alt')} kapali={v.kapali} M={M} />
      <BilgiSeridi
        hucreler={[
          { ad: M('bg.cm-no'), deger: v.no || '—', sinif: 'orta' },
          { ad: M('bg.cm-duzenleme'), deger: tarihYaz(v.tarih, yerel) },
          { ad: M('bg.cm-donem'), deger: [d.bas, d.bit].filter(Boolean).map((x) => kisaTarihYaz(x, yerel)).join('–') },
          { ad: M('bg.para-birimi'), deger: v.para },
        ]}
      />
      <div className="vh-bc-taraf-tek">
        <Blok baslik={M('bg.cm-sayin')}>
          <div className="vh-bc-kalin">{al.unvan || '—'}</div>
          <div className="vh-bc-soluk">{vergiSatiri(al, M)}</div>
          <div className="vh-bc-soluk">{al.adres}</div>
        </Blok>
      </div>
      <div className="vh-bc-giris">{M('bg.cm-giris', { tarih: bitis, sure })}</div>
      <div className="vh-bc-tutar-kart vh-bc-bakiye-kart">
        <div className="vh-bc-sutun">
          <div className="vh-bc-et">{M('bg.cm-itibariyla', { tarih: bitis })}</div>
          <div className="vh-bc-deger vh-bc-kalin">{yon}</div>
        </div>
        <div className="vh-bc-tutar-buyuk">{(Number.isFinite(bakiye) ? kurusYaz(Math.abs(bakiye), yerel) : EKSIK) + ' ' + v.para}</div>
      </div>
      {ekstreSatirlari.length ? (
        <>
          <BolumBasligi baslik={M('bg.cm-hesap-ozeti')} sag={M('bg.cm-ozet', { n: E.length })} />
          <KalemTablosu
            kolonlar={[
              { ad: M('bg.tarih'), genislik: '15%' },
              { ad: M('bg.belge') },
              { ad: M('bg.vade-ad'), genislik: '14%', sinif: 'vh-bc-soluk' },
              { ad: M('bg.cm-borc'), genislik: '14%', sag: true, sinif: 'vh-bc-nowrap' },
              { ad: M('bg.cm-alacak'), genislik: '14%', sag: true, sinif: 'vh-bc-nowrap' },
              { ad: M('bg.cm-bakiye'), genislik: '15%', sag: true, sinif: 'vh-bc-toplam-hucre' },
            ]}
            satirlar={ekstreSatirlari}
          />
        </>
      ) : null}
      <div className="vh-bc-cevap">
        <div className="vh-bc-et">{M('bg.cm-cevap', { sure })}</div>
        <div className="vh-bc-cevap-govde">
          <div className="vh-bc-secenek">
            <span className="vh-bc-kutucuk" aria-hidden="true" />
            <div>{M('bg.cm-mutabik')}</div>
          </div>
          <div className="vh-bc-secenek vh-bc-secenek-ust">
            <span className="vh-bc-kutucuk" aria-hidden="true" />
            <div className="vh-bc-cevap-alan">
              <div>{M('bg.cm-mutabik-degil', { tarih: bitis })}</div>
              <div className="vh-bc-bos-satirlar">
                <div>{M('bg.cm-tutar-yon')}</div>
                <div className="vh-bc-cizgi-bos" />
                <div>{M('bg.cm-fark')}</div>
                <div className="vh-bc-cizgi-bos" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <ImzaKutulari
        kutular={[
          { baslik: M('bg.cm-gonderen'), aciklama: [v.imza?.ad, v.imza?.unvan].filter(Boolean).join(' · ') || '—', cizgi: M('bg.imza-kase') },
          { baslik: M('bg.cm-cevaplayan'), cizgi: M('bg.ad-tarih-kase-imza') },
        ]}
      />
    </BelgeSayfa>
  )
}
