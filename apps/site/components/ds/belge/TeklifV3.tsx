/**
 * Teklif v3 (akan A4). Mantık kaynağı: prototip `_kart/teklif-belge-mantik.js` (kayıttan basım yolu); örnek-veri yolu taşınmadı.
 * Veri modeli ve cümleler Teklif v4 ile ortaktır (`teklifOrtak`).
 */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bankaSatirlari, bedelAdi, belgeNoYaz, belgeToplami, fiyatYaz, iskontoYaz, kalemNetYaz, kalemNotu, kosulSatirlari, kurusYaz, miktarYaz, tarihYaz, toplamSatirlari, tutarYaz, vergiSatiri, yerelKarsilik, yuzdeYaz, yerelSec } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaCizgisi, KalemTablosu, KosulListesi, ToplamBlogu } from './parcalar'
import type { BelgeAlicisi, BelgeKalemi, BelgeSaticisi, Kosul } from './tipler'

export type TeklifDurumu = 'taslak' | 'onay_bekliyor' | 'gonderildi' | 'kabul' | 'siparise_dondu' | 'kayip' | 'iptal' | 'suresi_doldu' | 'eski_surum'

export interface TeklifVeri {
  /** Numarasız taslakta boş: "numara gönderimde alınır" yazılır. */
  no?: string
  /** 1 = ilk yayım. */
  revizyon?: number
  durum: TeklifDurumu
  tarih: string
  gecerlilik: string
  para: string
  /** TL karşılığı için; yalnız para TRY değilse kullanılır. */
  kur?: number
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  projeAd?: string
  bagliBelgeler?: ReadonlyArray<{ tur: string; no: string }>
  kalemler: readonly BelgeKalemi[]
  teslimSekli?: string
  kosullar?: readonly Kosul[]
  imza?: { ad?: string; unvan?: string }
  kabul?: { tarih?: string; kanal?: string; revizyon?: number }
}

export interface TeklifProps<V> {
  veri: V
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

type Sinif = 'taslak' | 'gonderildi' | 'kabul' | 'kayip' | 'iptal' | 'suresi_doldu' | 'eski_surum'

const DURUM_SINIFI: Record<TeklifDurumu, Sinif> = {
  taslak: 'taslak',
  onay_bekliyor: 'taslak',
  gonderildi: 'gonderildi',
  kabul: 'kabul',
  siparise_dondu: 'kabul',
  kayip: 'kayip',
  iptal: 'iptal',
  suresi_doldu: 'suresi_doldu',
  eski_surum: 'eski_surum',
}

const DURUM_ANAHTARI: Record<Sinif, BelgeAnahtar> = {
  taslak: 'bg.tk-durum-taslak',
  gonderildi: 'bg.tk-durum-gonderildi',
  kabul: 'bg.tk-durum-kabul',
  kayip: 'bg.tk-durum-kayip',
  iptal: 'bg.tk-durum-iptal',
  suresi_doldu: 'bg.tk-durum-suresi-doldu',
  eski_surum: 'bg.tk-durum-eski-surum',
}

const KAPANIS_ANAHTARI: Partial<Record<Sinif, BelgeAnahtar>> = {
  kayip: 'bg.tk-kapanis-kayip',
  iptal: 'bg.tk-kapanis-iptal',
  suresi_doldu: 'bg.tk-kapanis-suresi-doldu',
  eski_surum: 'bg.tk-kapanis-eski-surum',
}

/** v3 ve v4'ün ortak türetilmiş değerleri. */
export function teklifOrtak(v: TeklifVeri, M: BelgeM, yerel: string) {
  const rev = v.revizyon || 1
  const sinif = DURUM_SINIFI[v.durum]
  const T = belgeToplami(v.kalemler)
  return {
    rev,
    sinif,
    T,
    no: belgeNoYaz(v.no, rev),
    durumMetni: M(DURUM_ANAHTARI[sinif]),
    genel: kurusYaz(T.genel, yerel) + (v.para !== 'TRY' ? ' ' + v.para : ''),
    kosullar: [
      ...(v.teslimSekli ? [{ ad: M('bg.teslim-sekli'), metin: v.teslimSekli }] : []),
      ...kosulSatirlari(v.kosullar, M),
      ...bankaSatirlari(v.satici.banka, v.para).map((metin, i) => ({ ad: i ? '' : M('bg.banka'), metin })),
    ] satisfies Kosul[],
    imzaAd: [v.imza?.ad, v.imza?.unvan].filter(Boolean).join(' · '),
  }
}

export function TeklifV3({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: TeklifProps<TeklifVeri>) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const { rev, sinif, T, no, durumMetni, genel, kosullar, imzaAd } = teklifOrtak(v, M, yerel)
  const al = v.alici
  const bagli = (v.bagliBelgeler ?? []).map((b) => b.tur + ' ' + b.no).join(' · ')
  const kapanis = KAPANIS_ANAHTARI[sinif]
  const kabulSatiri = [
    v.kabul?.tarih ? tarihYaz(v.kabul.tarih, yerel) : '',
    v.kabul?.kanal ? M('bg.tk-kanal', { kanal: v.kabul.kanal }) : '',
    belgeNoYaz(v.no, v.kabul?.revizyon || rev),
  ]
    .filter(Boolean)
    .join(' · ')
  const yerelTutar = yerelKarsilik(T.genel, v.para, v.kur, yerel)

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={no} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M('bg.tk-baslik')} altBaslik={durumMetni} M={M} />
      <BilgiSeridi
        hucreler={[
          { ad: M('bg.tk-no'), deger: no || M('bg.tk-numarasiz'), sinif: 'orta' },
          { ad: M('bg.iletim-tarihi'), deger: tarihYaz(v.tarih, yerel) },
          { ad: M('bg.gecerlilik'), deger: tarihYaz(v.gecerlilik, yerel), sinif: 'kalin' },
          { ad: M('bg.para-birimi'), deger: v.para },
        ]}
      />
      <div className="vh-bc-ikili vh-bc-taraflar">
        <Blok baslik={M('bg.muhatap')}>
          <div className="vh-bc-kalin">{al.unvan}</div>
          <div>{al.yetkili}</div>
          <div>{[al.eposta, al.tel].filter(Boolean).join(' · ')}</div>
        </Blok>
        <div className="vh-bc-yigin">
          <Blok baslik={M('bg.fatura-bilgisi')}>
            <div>{al.unvan}</div>
            <div className="vh-bc-soluk">{vergiSatiri(al, M)}</div>
            <div className="vh-bc-soluk">{al.adres}</div>
          </Blok>
          {v.projeAd ? (
            <Blok baslik={M('bg.proje')}>
              <div>{v.projeAd}</div>
            </Blok>
          ) : null}
          {bagli ? (
            <Blok baslik={M('bg.bagli-belgeler')}>
              <div>{bagli}</div>
            </Blok>
          ) : null}
        </div>
      </div>
      {rev > 1 && v.no ? (
        <div className="vh-bc-zincir">
          <div className="vh-bc-et">{M('bg.revizyon-zinciri')}</div>
          <div>{M('bg.tk-revizyon-metni', { no: belgeNoYaz(v.no, rev - 1) })}</div>
          <div className="vh-bc-soluk">{M('bg.tk-revizyon-ref', { no: v.no })}</div>
        </div>
      ) : null}

      <BolumBasligi baslik={M('bg.kalemler')} sag={M('bg.kalem-sayisi-kdvli', { n: v.kalemler.length, para: v.para })} />
      <KalemTablosu
        kolonlar={[
          { ad: M('bg.sira'), genislik: '4%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.kod'), genislik: '15%', sinif: 'vh-bc-kod' },
          { ad: M('bg.urun') },
          { ad: M('bg.adet'), genislik: '7%', sag: true },
          { ad: M('bg.birim-fiyat'), genislik: '14%', sag: true, sinif: 'vh-bc-nowrap' },
          { ad: M('bg.iskonto-kisa'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.kdv'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.tutar'), genislik: '15%', sag: true, sinif: 'vh-bc-toplam-hucre' },
        ]}
        satirlar={v.kalemler.map((k, i) => {
          const fiyatsiz = (k.bedel || 'fiyatli') !== 'fiyatli'
          const not = kalemNotu(k, M)
          return {
            anahtar: String(k.no ?? i + 1),
            grup: k.grup && k.grup !== v.kalemler[i - 1]?.grup ? k.grup : undefined,
            hucreler: [
              k.no ?? i + 1,
              k.kod,
              <React.Fragment key="ad">
                <div>{k.ad}</div>
                {not ? <div className="vh-bc-soluk vh-bc-kalem-not">{not}</div> : null}
              </React.Fragment>,
              miktarYaz(k.miktar, k.birim, yerel),
              fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel),
              fiyatsiz ? '–' : iskontoYaz(k.isk, yerel),
              yuzdeYaz(k.kdv, yerel),
              fiyatsiz ? bedelAdi(k.bedel!, M) : kalemNetYaz(k, yerel),
            ],
          }
        })}
      />
      <ToplamBlogu
        genis
        satirlar={toplamSatirlari(T, M, yerel)}
        genelAd={M('bg.genel-toplam')}
        genel={genel}
        yerel={yerelTutar ? { ad: M('bg.yerel', { kur: tutarYaz(v.kur!, yerel).replace(/[.,]00$/, '') }), tutar: yerelTutar } : undefined}
        not={M('bg.tk-toplam-notu')}
      />
      <KosulListesi baslik={M('bg.kosullar')} satirlar={kosullar} />
      <div className="vh-bc-ikili vh-bc-imzalar">
        <div className="vh-bc-imza-kart vh-bc-imza-genis">
          <div className="vh-bc-imza-ust">
            <span className="vh-bc-imza-marka">{v.satici.marka || v.satici.unvan}</span> · {M('bg.hazirlayan')}
          </div>
          <div className="vh-bc-soluk">{imzaAd}</div>
          <div className="vh-bc-esnek" />
          <ImzaCizgisi metin={M('bg.imza-kase')} />
        </div>
        <div className="vh-bc-imza-kart vh-bc-imza-genis">
          <div className="vh-bc-et">{M('bg.musteri-kabulu')}</div>
          {sinif === 'kabul' ? (
            <div>
              <div className="vh-bc-kalin">{durumMetni}</div>
              <div className="vh-bc-soluk">{kabulSatiri}</div>
            </div>
          ) : (
            <div className="vh-bc-soluk">{kapanis ? M(kapanis) : M('bg.tk-kabul-notu')}</div>
          )}
          <div className="vh-bc-esnek" />
          <ImzaCizgisi metin={M('bg.ad-tarih-imza')} />
        </div>
      </div>
    </BelgeSayfa>
  )
}
