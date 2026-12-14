/**
 * Tedarikçi Uygunsuzluk Raporu (Supplier Non-Conformance Report v1). Kalite belgesidir: fiyat ve tutar yoktur. Bulgu ve
 * eylem anahtarları işaretlenir; anahtar olmayan değer serbest metin olarak yazılır.
 */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, miktarSayi, tarihSaatYaz, tarihYaz, yerelSec } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu, SatirIzgara } from './parcalar'
import type { Tedarikci } from './satinalma'
import type { BelgeSaticisi } from './tipler'

const BULGU: ReadonlyArray<readonly [string, BelgeAnahtar]> = [
  ['eksik', 'bg.ur-tip-eksik'],
  ['hasar', 'bg.ur-tip-hasar'],
  ['yanlis', 'bg.ur-tip-yanlis'],
  ['teknik', 'bg.ur-tip-teknik'],
  ['belge', 'bg.ur-tip-belge'],
  ['ambalaj', 'bg.ur-tip-ambalaj'],
]
const EYLEM: ReadonlyArray<readonly [string, BelgeAnahtar]> = [
  ['degistir', 'bg.ur-ey-degistir'],
  ['eksikGonder', 'bg.ur-ey-eksik'],
  ['iadeFatura', 'bg.ur-ey-iade-fatura'],
  ['iadeAl', 'bg.ur-ey-iade-al'],
  ['belgeGonder', 'bg.ur-ey-belge'],
]

export interface UygunsuzlukVeri {
  no: string
  tarih: string
  cevapTarihi?: string
  satici: BelgeSaticisi
  duzenleyen?: { ad?: string; unvan?: string }
  tedarikci: Pick<Tedarikci, 'unvan' | 'yetkili' | 'eposta'>
  siparisNo?: string
  malKabul?: { no?: string; irsaliyeNo?: string; tarih?: string }
  satirlar: ReadonlyArray<{ no?: number; kod?: string; ad?: string; siparis: number; gelen: number; kabul: number; red: number; neden?: string }>
  bulgu?: string | readonly string[]
  eylem?: string | readonly string[]
  bulguAciklama?: string
  not?: string
  kapali?: boolean
}

export interface UygunsuzlukRaporuProps {
  veri: UygunsuzlukVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

const liste = (x: string | readonly string[] | undefined): readonly string[] => (typeof x === 'string' ? (x ? [x] : []) : (x ?? []))
const serbest = (secilen: readonly string[], sozluk: typeof BULGU): string[] => secilen.filter((x) => x.trim() && !sozluk.some(([a]) => a === x))

function Kutular({ sozluk, secilen, M }: { sozluk: typeof BULGU; secilen: readonly string[]; M: BelgeM }) {
  return (
    <div className="vh-bc-kontroller">
      {sozluk.map(([anahtar, ad]) => (
        <div key={anahtar} className="vh-bc-secenek">
          <span className="vh-bc-kutucuk vh-bc-kutucuk-isaret">{secilen.includes(anahtar) ? '✓' : ''}</span>
          <div className="vh-bc-md">{M(ad)}</div>
        </div>
      ))}
    </div>
  )
}

export function UygunsuzlukRaporu({ veri: v, metin, dil = 'en', yerel: verilenYerel }: UygunsuzlukRaporuProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const st = v.satici
  const du = v.duzenleyen ?? {}
  const td = v.tedarikci
  const mk = v.malKabul ?? {}
  const bulgu = liste(v.bulgu)
  const eylem = liste(v.eylem)
  const bulguMetni = [v.bulguAciklama, serbest(bulgu, BULGU).join(' · '), v.not].filter((x) => x?.trim()).join(' — ')
  const eylemNotu = serbest(eylem, EYLEM).join(' · ')
  const mik = (n: number) => miktarSayi(n, yerel)

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={st} belgeRef={M('bg.ur-ref', { no: v.no })} M={M} />}>
      <div className="vh-bc-satinalma">
        <BelgeBaslik satici={st} baslik={M('bg.ur-baslik')} altBaslik={M('bg.ur-alt')} kapali={v.kapali} M={M} />
        <BilgiSeridi
          hucreler={[
            { ad: M('bg.ur-no'), deger: v.no || EKSIK, sinif: 'orta' },
            { ad: M('bg.ur-tarih'), deger: tarihYaz(v.tarih, yerel) },
            { ad: M('bg.ur-acan'), deger: du.ad || EKSIK },
            { ad: M('bg.ur-cevap'), deger: tarihYaz(v.cevapTarihi, yerel), sinif: 'kalin' },
          ]}
        />
        <div className="vh-bc-ikili vh-bc-taraflar">
          <Blok baslik={M('bg.sa-tedarikci')}>
            <SatirIzgara
              satirlar={[
                [M('bg.sa-ad'), td.unvan || EKSIK],
                [M('bg.sa-yetkili'), td.yetkili || EKSIK],
                [M('bg.sa-eposta'), td.eposta || EKSIK],
              ]}
            />
          </Blok>
          <Blok baslik={M('bg.ur-dayanak')}>
            <SatirIzgara
              satirlar={[
                [M('bg.po-no'), v.siparisNo || EKSIK],
                [M('bg.ur-mk-no'), mk.no || EKSIK],
                [M('bg.ur-irs'), mk.irsaliyeNo || EKSIK],
                [M('bg.gr-kabul-zamani'), tarihSaatYaz(mk.tarih, yerel)],
              ]}
            />
          </Blok>
        </div>
        <BolumBasligi baslik={M('bg.ur-kalemler')} sag={M('bg.ur-kaynak')} />
        <KalemTablosu
          bosSatir
          kolonlar={[
            { ad: M('bg.sira'), genislik: '3%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.kod'), genislik: '15%', sinif: 'vh-bc-mono vh-bc-kod' },
            { ad: M('bg.sa-aciklama') },
            { ad: M('bg.gr-siparis'), genislik: '8%', sag: true, sinif: 'vh-bc-soluk' },
            { ad: M('bg.ur-gelen'), genislik: '8%', sag: true },
            { ad: M('bg.ur-kabul'), genislik: '8%', sag: true },
            { ad: M('bg.gr-red'), genislik: '8%', sag: true, sinif: 'vh-bc-kalin' },
            { ad: M('bg.ur-neden'), genislik: '20%' },
          ]}
          satirlar={v.satirlar.map((s, i) => ({
            anahtar: String(s.no ?? i + 1),
            hucreler: [s.no ?? i + 1, s.kod ?? '', s.ad || EKSIK, mik(s.siparis), mik(s.gelen), mik(s.kabul), mik(s.red), s.neden ?? ''],
          }))}
        />
        <div className="vh-bc-kosullar vh-bc-odeme">
          <h2>{M('bg.ur-nitelik')}</h2>
          <Kutular sozluk={BULGU} secilen={bulgu} M={M} />
          <div className="vh-bc-blok">
            <div className="vh-bc-et">{M('bg.ur-bulgu')}</div>
            <div className="vh-bc-not-kutusu">{bulguMetni}</div>
          </div>
        </div>
        <div className="vh-bc-kosullar vh-bc-odeme">
          <h2>{M('bg.ur-eylem')}</h2>
          <Kutular sozluk={EYLEM} secilen={eylem} M={M} />
          {eylemNotu ? <div className="vh-bc-kalin">{eylemNotu}</div> : null}
          <p className="vh-bc-md">{M('bg.ur-eylem-metni')}</p>
        </div>
        <ImzaKutulari
          kutular={[
            {
              baslik: (
                <>
                  <span className="vh-bc-imza-marka">{st.marka || st.unvan}</span> · {M('bg.ur-acan-b')}
                </>
              ),
              aciklama: [du.ad, du.unvan].filter(Boolean).join(' · ') || EKSIK,
              cizgi: M('bg.sa-imza'),
            },
            {
              baslik: M('bg.ur-ted-cevap'),
              aciklama: (
                <span className="vh-bc-bos-satirlar">
                  <span>{M('bg.ur-ted-ref')}</span>
                  <span className="vh-bc-cizgi-bos" />
                  <span>{M('bg.ur-onlem')}</span>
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
