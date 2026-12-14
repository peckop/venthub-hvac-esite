/** Fiyat Teklifi İsteği (Request for Quotation v1). Fiyat, termin ve asgari miktar sütunları boş basılır: tedarikçi doldurur. */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, miktarSayi, tarihYaz, yerelSec } from './hesap'
import { belgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu, SatirIzgara } from './parcalar'
import { birimAdi, type Tedarikci } from './satinalma'
import type { BelgeSaticisi } from './tipler'

export interface TeklifIstekVeri {
  no: string
  tarih: string
  sonCevap?: string
  para: string
  satici: BelgeSaticisi
  isteyen?: { ad?: string; unvan?: string; eposta?: string }
  tedarikci: Pick<Tedarikci, 'unvan' | 'yetkili' | 'eposta'>
  satirlar: ReadonlyArray<{ no?: number; kod?: string; ad?: string; miktar: number; birim?: string }>
  not?: string
  kapali?: boolean
}

export interface FiyatTeklifiIstegiProps {
  veri: TeklifIstekVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

const ISTEKLER = [1, 2, 3, 4, 5, 6] as const

export function FiyatTeklifiIstegi({ veri: v, metin, dil = 'en', yerel: verilenYerel }: FiyatTeklifiIstegiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const st = v.satici
  const td = v.tedarikci
  const is = v.isteyen ?? {}
  const yetkili = [is.ad, is.unvan].filter(Boolean).join(' · ') || EKSIK
  const marka = st.marka || st.unvan

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={st} belgeRef={M('bg.rf-ref', { no: v.no })} M={M} />}>
      <div className="vh-bc-satinalma">
        <BelgeBaslik satici={st} baslik={M('bg.rf-baslik')} altBaslik={M('bg.rf-alt')} kapali={v.kapali} M={M} />
        <BilgiSeridi
          hucreler={[
            { ad: M('bg.rf-no'), deger: v.no || EKSIK, sinif: 'orta' },
            { ad: M('bg.rf-tarih'), deger: tarihYaz(v.tarih, yerel) },
            { ad: M('bg.rf-son-tarih'), deger: tarihYaz(v.sonCevap, yerel), sinif: 'kalin' },
            { ad: M('bg.rf-para'), deger: v.para },
          ]}
        />
        <div className="vh-bc-ikili vh-bc-taraflar">
          <Blok baslik={M('bg.rf-kime')}>
            <SatirIzgara
              satirlar={[
                [M('bg.sa-ad'), td.unvan || EKSIK],
                [M('bg.sa-yetkili'), td.yetkili || EKSIK],
                [M('bg.sa-eposta'), td.eposta || EKSIK],
              ]}
            />
          </Blok>
          <Blok baslik={M('bg.rf-kimden')}>
            <SatirIzgara
              satirlar={[
                [M('bg.sa-firma'), st.unvan || EKSIK],
                [M('bg.sa-adres'), st.adres || EKSIK],
                [M('bg.sa-yetkili'), yetkili],
                [M('bg.sa-eposta'), is.eposta || st.eposta || EKSIK],
              ]}
            />
          </Blok>
        </div>
        <div className="vh-bc-giris-blok">
          <p className="vh-bc-md">{M('bg.rf-giris')}</p>
        </div>
        <BolumBasligi baslik={M('bg.rf-kalemler')} sag={M('bg.rf-satir', { n: v.satirlar.length })} />
        <KalemTablosu
          bosSatir
          kolonlar={[
            { ad: M('bg.sira'), genislik: '3%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.kod'), genislik: '15%', sinif: 'vh-bc-mono vh-bc-kod' },
            { ad: M('bg.sa-aciklama') },
            { ad: M('bg.rf-miktar'), genislik: '7%', sag: true },
            { ad: M('bg.birim'), genislik: '7%', sinif: 'vh-bc-soluk' },
            { ad: M('bg.birim-fiyat'), genislik: '13%', sag: true },
            { ad: M('bg.rf-termin'), genislik: '12%', sag: true },
            { ad: M('bg.rf-moq'), genislik: '8%', sag: true },
          ]}
          satirlar={v.satirlar.map((s, i) => ({
            anahtar: String(s.no ?? i + 1),
            hucreler: [s.no ?? i + 1, s.kod ?? '', s.ad || EKSIK, miktarSayi(s.miktar, yerel), birimAdi(s.birim, M), '', '', ''],
          }))}
        />
        <div className="vh-bc-et vh-bc-bos-notu">{M('bg.rf-bos')}</div>
        {v.not?.trim() ? (
          <div className="vh-bc-kosul-izgara vh-bc-not-satiri">
            <div className="vh-bc-et">{M('bg.rf-not')}</div>
            <div>{v.not}</div>
          </div>
        ) : null}
        <div className="vh-bc-kosullar vh-bc-odeme">
          <h2>{M('bg.rf-belirtin')}</h2>
          <div className="vh-bc-kosul-izgara">
            {ISTEKLER.map((n) => (
              <React.Fragment key={n}>
                <div className="vh-bc-et">{M(`bg.rf-i${n}-ad`)}</div>
                <div>{M(`bg.rf-i${n}`)}</div>
              </React.Fragment>
            ))}
          </div>
        </div>
        <ImzaKutulari
          kutular={[
            {
              baslik: (
                <>
                  <span className="vh-bc-imza-marka">{marka}</span> · {M('bg.rf-isteyen')}
                </>
              ),
              aciklama: yetkili,
              cizgi: M('bg.sa-imza'),
            },
            {
              baslik: M('bg.rf-ted-ref'),
              aciklama: (
                <span className="vh-bc-bos-satirlar">
                  <span>{M('bg.rf-ted-no')}</span>
                  <span className="vh-bc-cizgi-bos" />
                  <span>{M('bg.rf-ted-gecerlilik')}</span>
                  <span className="vh-bc-cizgi-bos" />
                </span>
              ),
              cizgi: M('bg.sa-imza'),
            },
          ]}
        />
      </div>
    </BelgeSayfa>
  )
}
