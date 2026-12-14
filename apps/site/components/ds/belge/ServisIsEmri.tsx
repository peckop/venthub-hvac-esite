/** Servis İş Emri v1. Garanti kapsamındaki satır bedelsizdir; toplam yalnız fiyatlı satırdan. */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bedelAdi, belgeToplami, EKSIK, fiyatYaz, kalemNetYaz, kurusYaz, miktarYaz, tarihYaz, toplamSatirlari, yerelSec, yuzdeYaz } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu, ToplamBlogu } from './parcalar'
import type { BelgeAlicisi, BelgeKalemi, BelgeSaticisi } from './tipler'

export type ServisDurumu = 'taslak' | 'planlandi' | 'sahada' | 'tamamlandi' | 'iptal'

const DURUM: Record<ServisDurumu, BelgeAnahtar> = {
  taslak: 'bg.se-durum-taslak',
  planlandi: 'bg.se-durum-planlandi',
  sahada: 'bg.se-durum-sahada',
  tamamlandi: 'bg.se-durum-tamamlandi',
  iptal: 'bg.se-durum-iptal',
}

export interface ServisIsEmriVeri {
  no: string
  tarih: string
  durum?: ServisDurumu
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  /** Verilmezse alıcı adresi basılır. */
  sevkAdresi?: string
  servis: {
    cihaz?: string
    model?: string
    seriNo?: string
    kurulum?: string
    garantiBitis?: string
    garantide?: boolean
    ariza?: string
    /** Boşsa sahada elle doldurulacak kutu çizilir. */
    yapilan?: string
    teknisyen?: string
    planTarihi?: string
    tamamlanma?: string
  }
  kalemler: readonly BelgeKalemi[]
  kapali?: boolean
}

export interface ServisIsEmriProps {
  veri: ServisIsEmriVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function ServisIsEmri({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: ServisIsEmriProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const s = v.servis
  const al = v.alici
  const tarih = (x: string | undefined) => tarihYaz(x, yerel)
  // Garanti hâli bitiş tarihiyle tutarlıdır: bitiş açılıştan önceyse bayrak ne derse desin garanti dışıdır.
  const garantide = !!s.garantide && !(!!s.garantiBitis && s.garantiBitis < v.tarih)
  const garantiMetni = garantide
    ? M('bg.se-garantide', { tarih: tarih(s.garantiBitis) })
    : s.garantiBitis
      ? M('bg.se-garanti-disi-bitti', { tarih: tarih(s.garantiBitis) })
      : M('bg.se-garanti-disi')
  const T = belgeToplami(v.kalemler)
  const altBaslik = [v.durum ? M(DURUM[v.durum]) : '', M(garantide ? 'bg.se-alt-garanti' : 'bg.se-alt-ucretli')].filter(Boolean).join(' · ')
  const cihaz = [
    { ad: M('bg.se-cihaz'), deger: [s.cihaz, s.model].filter(Boolean).join(' · ') || EKSIK, sinif: 'vh-bc-kalin' },
    { ad: M('bg.se-seri'), deger: s.seriNo || EKSIK, sinif: 'vh-bc-orta' },
    { ad: M('bg.se-kurulum'), deger: tarih(s.kurulum) },
    { ad: M('bg.se-garanti'), deger: garantiMetni },
  ]

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.se-ref', { no: v.no })} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M('bg.se-baslik')} altBaslik={altBaslik} kapali={v.kapali} M={M} />
      <BilgiSeridi
        hucreler={[
          { ad: M('bg.se-no'), deger: v.no || EKSIK, sinif: 'orta' },
          { ad: M('bg.se-acilis'), deger: tarih(v.tarih) },
          { ad: M('bg.se-plan'), deger: tarih(s.planTarihi), sinif: 'kalin' },
          { ad: M('bg.se-tamamlanma'), deger: tarih(s.tamamlanma) },
        ]}
      />
      <div className="vh-bc-ikili vh-bc-taraflar">
        <Blok baslik={M('bg.musteri')}>
          <div className="vh-bc-kalin">{al.unvan || EKSIK}</div>
          <div className="vh-bc-soluk">{[al.yetkili, al.tel].filter(Boolean).join(' · ')}</div>
        </Blok>
        <Blok baslik={M('bg.se-yeri')}>
          <div>{v.sevkAdresi || al.adres || EKSIK}</div>
        </Blok>
      </div>
      <div className="vh-bc-bolum-blok">
        <h2>{M('bg.se-cihaz')}</h2>
        <div className="vh-bc-kosul-izgara vh-bc-servis-izgara">
          {cihaz.map((c) => (
            <React.Fragment key={c.ad}>
              <div className="vh-bc-et">{c.ad}</div>
              <div className={c.sinif}>{c.deger}</div>
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="vh-bc-bolum-blok vh-bc-bolum-blok-son">
        <h2>{M('bg.se-ariza-baslik')}</h2>
        <div className="vh-bc-kosul-izgara vh-bc-servis-izgara">
          <div className="vh-bc-et">{M('bg.se-ariza')}</div>
          <div>{s.ariza || EKSIK}</div>
          <div className="vh-bc-et">{M('bg.se-yapilan')}</div>
          {s.yapilan ? <div>{s.yapilan}</div> : <div className="vh-bc-bos-kutu" />}
        </div>
      </div>
      <BolumBasligi baslik={M('bg.se-parca')} sag={M('bg.kalem-sayisi', { n: v.kalemler.length, para: 'TRY' })} />
      <KalemTablosu
        kolonlar={[
          { ad: M('bg.sira'), genislik: '4%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.kod'), genislik: '16%', sinif: 'vh-bc-kod' },
          { ad: M('bg.sa-aciklama') },
          { ad: M('bg.po-miktar'), genislik: '9%', sag: true, sinif: 'vh-bc-nowrap' },
          { ad: M('bg.birim-fiyat'), genislik: '13%', sag: true, sinif: 'vh-bc-nowrap' },
          { ad: M('bg.kdv'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.tutar'), genislik: '14%', sag: true, sinif: 'vh-bc-toplam-hucre' },
        ]}
        satirlar={v.kalemler.map((k, i) => {
          const fiyatsiz = (k.bedel || 'fiyatli') !== 'fiyatli'
          return {
            anahtar: String(k.no ?? i + 1),
            hucreler: [
              k.no ?? i + 1,
              k.kod ?? '',
              k.ad || EKSIK,
              miktarYaz(k.miktar, k.birim, yerel),
              fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel),
              fiyatsiz ? '–' : yuzdeYaz(k.kdv, yerel),
              fiyatsiz ? (k.bedel === 'bedelsiz' && garantide ? M('bg.se-garanti-satiri') : bedelAdi(k.bedel!, M)) : kalemNetYaz(k, yerel),
            ],
          }
        })}
      />
      <ToplamBlogu satirlar={toplamSatirlari(T, M, yerel)} genelAd={M('bg.se-toplam')} genel={kurusYaz(T.genel, yerel)} not={M(garantide ? 'bg.se-not-garanti' : 'bg.se-not-ucretli')} />
      <ImzaKutulari
        kutular={[
          { baslik: M('bg.se-teknisyen'), aciklama: s.teknisyen || EKSIK, cizgi: M('bg.se-cizgi-teknisyen') },
          { baslik: M('bg.se-onay'), aciklama: M('bg.se-onay-metni'), cizgi: M('bg.ad-tarih-imza') },
        ]}
      />
    </BelgeSayfa>
  )
}
