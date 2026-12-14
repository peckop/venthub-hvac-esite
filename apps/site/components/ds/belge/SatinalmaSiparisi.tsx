/** Satınalma Siparişi (Purchase Order v1). Para birimi siparişten gelir, TL varsayılmaz. */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bedelAdi, belgeToplami, fiyatYaz, iskontoYaz, kalemNetYaz, kalemNotu, kurusYaz, miktarSayi, tarihYaz, toplamSatirlari, yerelSec, yuzdeYaz } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu, SatirIzgara, ToplamBlogu } from './parcalar'
import { birimAdi, tedarikciVergi, type Tedarikci } from './satinalma'
import type { BelgeKalemi, BelgeSaticisi } from './tipler'

export type SatinalmaDurumu = 'draft' | 'ordered' | 'partially_received' | 'received'

const DURUM: Record<SatinalmaDurumu, BelgeAnahtar> = {
  draft: 'bg.po-durum-draft',
  ordered: 'bg.po-durum-ordered',
  partially_received: 'bg.po-durum-partially',
  received: 'bg.po-durum-received',
}

export interface SatinalmaSiparisiVeri {
  no: string
  tarih: string
  termin?: string
  para: string
  durum: SatinalmaDurumu
  /** Alıcı biziz. */
  satici: BelgeSaticisi
  yetkili?: string
  teslimYeri?: string
  tedarikci: Tedarikci
  kalemler: readonly BelgeKalemi[]
  /** Yurt dışı tedarikte teslim şekli; verilmezse satır basılmaz. */
  incoterms?: string
  odeme?: string
  kapali?: boolean
}

export interface SatinalmaSiparisiProps {
  veri: SatinalmaSiparisiVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function SatinalmaSiparisi({ veri: v, metin, dil = 'en', yerel: verilenYerel }: SatinalmaSiparisiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const T = belgeToplami(v.kalemler)
  const t = v.tedarikci
  const st = v.satici
  const iskontoVar = v.kalemler.some((k) => (k.isk ?? []).some((x) => Number(x)))
  const marka = st.marka || st.unvan
  const kosullar: Array<[string, string]> = [
    ...(v.incoterms ? [[M('bg.po-incoterms'), v.incoterms] as [string, string]] : []),
    ...(v.odeme ? [[M('bg.odeme'), v.odeme] as [string, string]] : []),
    [M('bg.po-ambalaj'), M('bg.po-ambalaj-metni')],
    [M('bg.po-belgeler'), M('bg.po-belgeler-metni')],
    [M('bg.po-kabul'), M('bg.po-kabul-metni')],
    [M('bg.po-durum'), M(DURUM[v.durum])],
  ]

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={st} belgeRef={M('bg.po-ref', { no: v.no })} M={M} />}>
      <div className="vh-bc-satinalma">
        <BelgeBaslik satici={st} baslik={M('bg.po-baslik')} altBaslik={M('bg.po-alt')} kapali={v.kapali} M={M} />
        <BilgiSeridi
          hucreler={[
            { ad: M('bg.po-no'), deger: v.no || '—', sinif: 'orta' },
            { ad: M('bg.po-tarih'), deger: tarihYaz(v.tarih, yerel) },
            { ad: M('bg.po-termin'), deger: tarihYaz(v.termin, yerel), sinif: 'kalin' },
            { ad: M('bg.para-birimi'), deger: v.para },
          ]}
        />
        <div className="vh-bc-ikili vh-bc-taraflar">
          <Blok baslik={M('bg.sa-tedarikci')}>
            <SatirIzgara
              satirlar={[
                [M('bg.sa-ad'), t.unvan],
                [M('bg.sa-adres'), t.adres],
                [M('bg.sa-yetkili'), t.yetkili],
                [M('bg.sa-eposta'), t.eposta],
                [M('bg.sa-tel'), t.tel],
                [M('bg.sa-vergi-no'), tedarikciVergi(t, M)],
              ]}
            />
          </Blok>
          <Blok baslik={M('bg.po-alici')}>
            <SatirIzgara
              satirlar={[
                [M('bg.sa-firma'), st.unvan],
                [M('bg.sa-adres'), st.adres],
                [M('bg.sa-vkn'), tedarikciVergi(st, M)],
                [M('bg.sa-yetkili'), v.yetkili],
                [M('bg.po-teslim-yeri'), v.teslimYeri],
              ]}
            />
          </Blok>
        </div>
        <BolumBasligi baslik={M('bg.po-kalemler')} sag={M('bg.po-ozet', { n: v.kalemler.length, para: v.para })} />
        <KalemTablosu
          kolonlar={[
            { ad: M('bg.sira'), genislik: '3%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.kod'), genislik: '15%', sinif: 'vh-bc-mono vh-bc-kod' },
            { ad: M('bg.sa-aciklama') },
            { ad: M('bg.po-miktar'), genislik: '7%', sag: true },
            { ad: M('bg.birim'), genislik: '7%', sinif: 'vh-bc-soluk' },
            { ad: M('bg.birim-fiyat'), genislik: '12%', sag: true, sinif: 'vh-bc-nowrap' },
            ...(iskontoVar ? [{ ad: M('bg.iskonto-kisa'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' }] : []),
            { ad: M('bg.kdv'), genislik: '6%', sag: true, sinif: 'vh-bc-soluk' },
            { ad: M('bg.tutar'), genislik: '13%', sag: true, sinif: 'vh-bc-toplam-hucre' },
          ]}
          satirlar={v.kalemler.map((k, i) => {
            const fiyatsiz = (k.bedel || 'fiyatli') !== 'fiyatli'
            const not = kalemNotu(k, M)
            return {
              anahtar: String(k.no ?? i + 1),
              hucreler: [
                k.no ?? i + 1,
                k.kod ?? '',
                <React.Fragment key="ad">
                  <div>{k.ad}</div>
                  {not ? <div className="vh-bc-soluk vh-bc-kalem-not">{not}</div> : null}
                </React.Fragment>,
                miktarSayi(k.miktar, yerel),
                birimAdi(k.birim, M),
                fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel),
                ...(iskontoVar ? [fiyatsiz ? '–' : iskontoYaz(k.isk, yerel)] : []),
                yuzdeYaz(k.kdv, yerel),
                fiyatsiz ? bedelAdi(k.bedel!, M) : kalemNetYaz(k, yerel),
              ],
            }
          })}
        />
        <ToplamBlogu satirlar={toplamSatirlari(T, M, yerel, { ara: 'bg.ara-toplam', kdv: 'bg.kdv-oran' })} genelAd={M('bg.po-genel')} genel={kurusYaz(T.genel, yerel)} />
        <div className="vh-bc-kosullar vh-bc-odeme">
          <h2>{M('bg.kosullar')}</h2>
          <div className="vh-bc-kosul-izgara">
            {kosullar.map(([ad, metni]) => (
              <React.Fragment key={ad}>
                <div className="vh-bc-et">{ad}</div>
                <div>{metni}</div>
              </React.Fragment>
            ))}
          </div>
        </div>
        <ImzaKutulari
          kutular={[
            {
              baslik: (
                <>
                  <span className="vh-bc-imza-marka">{marka}</span> · {M('bg.po-onaylayan')}
                </>
              ),
              aciklama: v.yetkili,
              cizgi: M('bg.sa-imza'),
            },
            { baslik: M('bg.po-ted-onay'), aciklama: <span className="vh-bc-md">{M('bg.po-ted-onay-metni')}</span>, cizgi: M('bg.sa-imza') },
          ]}
        />
      </div>
    </BelgeSayfa>
  )
}
