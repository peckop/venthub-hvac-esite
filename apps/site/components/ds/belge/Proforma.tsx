/**
 * Proforma v2: tek taraflı bildirim. Satır işaretleme ve toplam satırları Teklif ile ortaktır: alternatif, opsiyonel
 * ve fiyatsız satır işaretlenir; iskonto ve tevkifat varsa toplam bloğunda görünür (kaynak örnekte ikisi de yoktur).
 */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bedelAdi, belgeToplami, EKSIK, fiyatYaz, iskontoYaz, kalemNetYaz, kalemNotu, kurusYaz, miktarYaz, tarihYaz, toplamSatirlari, vergiSatiri, yuzdeYaz, yerelSec } from './hesap'
import { belgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaCizgisi, KalemTablosu, KosulListesi, ToplamBlogu } from './parcalar'
import type { BelgeAlicisi, BelgeKalemi, BelgeSaticisi } from './tipler'

export interface ProformaVeri {
  no: string
  tarih: string
  siparisNo: string
  para: string
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  teslimAdresi?: string
  dayanakTeklif?: string
  kalemler: readonly BelgeKalemi[]
  /** Yalnız metin ("Alıcıya ait"); toplama girmez, rakam içerirse tire basılır. Tutarlı kargo kalem satırı olur. */
  kargo?: string
  gecerlilik?: string
  odemeMetni?: string
  teslimMetni?: string
  hazirlayan?: string
  kapali?: boolean
}

export interface ProformaProps {
  veri: ProformaVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function Proforma({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: ProformaProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const T = belgeToplami(v.kalemler)
  const iskontoVar = v.kalemler.some((k) => (k.isk ?? []).some((x) => Number(x)))
  const kargo = v.kargo && /\d/.test(v.kargo) ? EKSIK : v.kargo
  const kosullar = [
    { ad: M('bg.gecerlilik'), metin: v.gecerlilik ?? '' },
    { ad: M('bg.odeme'), metin: v.odemeMetni ?? '' },
    { ad: M('bg.teslim'), metin: v.teslimMetni ?? '' },
    { ad: M('bg.belge-niteligi'), metin: M('bg.pf-nitelik') },
  ].filter((k) => k.metin)

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.pf-ref', { no: v.no })} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M('bg.pf-baslik')} altBaslik={M('bg.pf-alt-baslik')} kapali={v.kapali} M={M} />
      <BilgiSeridi
        hucreler={[
          { ad: M('bg.pf-no'), deger: v.no, sinif: 'orta' },
          { ad: M('bg.tarih'), deger: tarihYaz(v.tarih, yerel) },
          { ad: M('bg.siparis-no'), deger: v.siparisNo },
          { ad: M('bg.para-birimi'), deger: v.para },
        ]}
      />
      <div className="vh-bc-ikili vh-bc-taraflar">
        <Blok baslik={M('bg.satici')}>
          <div className="vh-bc-kalin">{v.satici.unvan}</div>
          <div className="vh-bc-soluk">{v.satici.adres}</div>
          <div className="vh-bc-soluk">{[vergiSatiri(v.satici, M), v.satici.mersis ? M('bg.mersis', { no: v.satici.mersis }) : ''].filter(Boolean).join(' · ')}</div>
        </Blok>
        <Blok baslik={M('bg.alici')}>
          <div className="vh-bc-kalin">{v.alici.unvan}</div>
          <div>{vergiSatiri(v.alici, M)}</div>
          <div className="vh-bc-soluk">{v.alici.adres}</div>
          <div className="vh-bc-soluk">{[v.alici.yetkili, v.alici.tel].filter(Boolean).join(' · ')}</div>
        </Blok>
      </div>
      {v.teslimAdresi || v.dayanakTeklif ? (
        <div className="vh-bc-ikili">
          {v.teslimAdresi ? (
            <Blok baslik={M('bg.teslim-adresi')}>
              <div className="vh-bc-soluk">{v.teslimAdresi}</div>
            </Blok>
          ) : null}
          {v.dayanakTeklif ? (
            <Blok baslik={M('bg.dayanak-teklif')}>
              <div>{v.dayanakTeklif}</div>
            </Blok>
          ) : null}
        </div>
      ) : null}

      <BolumBasligi baslik={M('bg.kalemler')} sag={M('bg.kalem-sayisi', { n: v.kalemler.length, para: v.para })} />
      <KalemTablosu
        kolonlar={[
          { ad: M('bg.sira'), genislik: '4%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.kod'), genislik: '17%', sinif: 'vh-bc-kod' },
          { ad: M('bg.mal-hizmet') },
          { ad: M('bg.adet'), genislik: '7%', sag: true },
          { ad: M('bg.birim'), genislik: '13%', sag: true, sinif: 'vh-bc-nowrap' },
          ...(iskontoVar ? [{ ad: M('bg.iskonto-kisa'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' }] : []),
          { ad: M('bg.kdv'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.tutar'), genislik: '14%', sag: true, sinif: 'vh-bc-toplam-hucre' },
        ]}
        satirlar={v.kalemler.map((k, i) => {
          const fiyatsiz = (k.bedel || 'fiyatli') !== 'fiyatli'
          const not = kalemNotu(k, M)
          return {
            anahtar: String(k.no ?? i + 1),
            hucreler: [
              k.no ?? i + 1,
              k.kod,
              <React.Fragment key="ad">
                <div>{k.ad}</div>
                {not ? <div className="vh-bc-soluk vh-bc-kalem-not">{not}</div> : null}
              </React.Fragment>,
              miktarYaz(k.miktar, k.birim, yerel),
              fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel),
              ...(iskontoVar ? [fiyatsiz ? '–' : iskontoYaz(k.isk, yerel)] : []),
              yuzdeYaz(k.kdv, yerel),
              fiyatsiz ? bedelAdi(k.bedel!, M) : kalemNetYaz(k, yerel),
            ],
          }
        })}
      />
      <ToplamBlogu
        satirlar={[
          ...toplamSatirlari(T, M, yerel, { ara: 'bg.mal-toplami', kdv: 'bg.hesaplanan-kdv' }),
          ...(kargo ? [{ ad: M('bg.kargo'), tutar: kargo }] : []),
        ]}
        genelAd={M('bg.odenecek')}
        genel={kurusYaz(T.genel, yerel)}
      />
      <KosulListesi baslik={M('bg.kosullar')} satirlar={kosullar} />
      <div className="vh-bc-imza-tek">
        <div className="vh-bc-imza-kart">
          <div className="vh-bc-imza-ust">
            <span className="vh-bc-imza-marka">{v.satici.marka || v.satici.unvan}</span> · {M('bg.duzenleyen')}
          </div>
          {v.hazirlayan ? <div className="vh-bc-soluk">{v.hazirlayan}</div> : null}
          <div className="vh-bc-esnek" />
          <ImzaCizgisi metin={M('bg.imza-kase')} />
        </div>
      </div>
    </BelgeSayfa>
  )
}
