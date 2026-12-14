/** Sipariş Onayı v2 (kayıttan basılan hâli; prototipin örnek-veri blokları taşınmadı). */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bankaSatirlari, bedelAdi, belgeNoYaz, belgeToplami, fiyatYaz, iskontoYaz, kalemNetYaz, kalemNotu, kartliMi,kosulSatirlari, kurusYaz, miktarYaz, tarihYaz, toplamSatirlari, tutarYaz, vergiSatiri, yerelKarsilik, yuzdeYaz, yerelSec } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaCizgisi, KalemTablosu, KosulListesi, ToplamBlogu } from './parcalar'
import type { BelgeAlicisi, BelgeKalemi, BelgeSaticisi, Kosul } from './tipler'

export type SiparisDurumu = 'taslak' | 'odeme_bekliyor' | 'acik' | 'kismi_sevk' | 'sevk_edildi' | 'faturalandi' | 'kapandi' | 'iptal'

const DURUM_ANAHTARI: Record<SiparisDurumu, BelgeAnahtar> = {
  taslak: 'bg.sp-durum-taslak',
  odeme_bekliyor: 'bg.sp-durum-odeme-bekliyor',
  acik: 'bg.sp-durum-acik',
  kismi_sevk: 'bg.sp-durum-kismi-sevk',
  sevk_edildi: 'bg.sp-durum-sevk-edildi',
  faturalandi: 'bg.sp-durum-faturalandi',
  kapandi: 'bg.sp-durum-kapandi',
  iptal: 'bg.sp-durum-iptal',
}

export interface SiparisOnayiVeri {
  no: string
  tarih: string
  para: string
  kur?: number
  revizyon?: number
  durum?: SiparisDurumu
  /** Ödeme yolu metni ("Havale / EFT ile ödendi" gibi). */
  odeme?: string
  vade?: string
  /** Kartlı ödemede banka/IBAN satırı basılmaz; verilmezse `odeme` metninde "kart" aranır. */
  kartli?: boolean
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  sevkAdresi?: string
  bagliBelgeler?: ReadonlyArray<{ tur: string; no: string; teklif?: boolean }>
  kalemler: readonly BelgeKalemi[]
  teslimSekli?: string
  kosullar?: readonly Kosul[]
  imza?: { ad?: string; unvan?: string }
  kapali?: boolean
}

export interface SiparisOnayiProps {
  veri: SiparisOnayiVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

export function SiparisOnayi({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: SiparisOnayiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const T = belgeToplami(v.kalemler)
  const al = v.alici
  const yabanci = v.para !== 'TRY'
  const iskontoVar = v.kalemler.some((k) => (k.isk ?? []).some((x) => Number(x)))
  const odeme = [v.odeme, v.vade ? M('bg.vade', { tarih: tarihYaz(v.vade, yerel) }) : ''].filter(Boolean).join(' · ') || '—'
  const bag = v.bagliBelgeler ?? []
  const bankalar = bankaSatirlari(v.satici.banka, v.para)
  // Bayrak verilmezse ödeme metninden tanınır (kartlıda IBAN basılmasın); açık bayrak kazanır, "Kartal Şubesi" kart sayılmaz.
  const kartli = v.kartli ?? kartliMi(v.odeme)
  const no = belgeNoYaz(v.no, v.revizyon)
  const yerelTutar = yerelKarsilik(T.genel, v.para, v.kur, yerel)
  const kosullar: Kosul[] = [
    ...(v.teslimSekli ? [{ ad: M('bg.teslim-sekli'), metin: v.teslimSekli }] : []),
    ...kosulSatirlari(v.kosullar, M),
    ...(kartli
      ? []
      : bankalar.length
        ? bankalar.map((m, i) => ({ ad: i ? '' : M('bg.banka'), metin: m }))
        : [{ ad: M('bg.banka'), metin: M('bg.iban-eksik') }]),
  ]
  const imzaAd = [v.imza?.ad, v.imza?.unvan].filter(Boolean).join(' · ')

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.sp-ref', { no })} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M('bg.sp-baslik')} altBaslik={v.durum ? M(DURUM_ANAHTARI[v.durum]) : undefined} kapali={v.kapali} M={M} />
      <BilgiSeridi
        hucreler={[
          { ad: M('bg.siparis-no'), deger: no || '—', sinif: 'orta' },
          { ad: M('bg.tarih'), deger: tarihYaz(v.tarih, yerel) },
          { ad: M('bg.odeme'), deger: odeme },
          { ad: M('bg.para-birimi'), deger: v.para },
        ]}
      />
      <div className="vh-bc-uclu vh-bc-taraflar">
        <Blok baslik={M('bg.sp-sahibi')}>
          <div className="vh-bc-kalin">{al.unvan}</div>
          <div className="vh-bc-soluk">{al.yetkili}</div>
          <div className="vh-bc-soluk">{[al.eposta, al.tel].filter(Boolean).join(' · ')}</div>
        </Blok>
        <Blok baslik={M('bg.fatura-adresi')}>
          <div>{al.unvan}</div>
          <div className="vh-bc-soluk">{vergiSatiri(al, M)}</div>
          <div className="vh-bc-soluk">{al.adres}</div>
        </Blok>
        <Blok baslik={M('bg.teslim-adresi')}>
          <div className="vh-bc-soluk">{v.sevkAdresi || al.adres || '—'}</div>
        </Blok>
      </div>
      {bag.length ? (
        <div className="vh-bc-zincir">
          <div className="vh-bc-et">{M('bg.bagli-belgeler')}</div>
          <div>{bag.map((b) => b.tur + ' ' + b.no).join(' · ')}</div>
          {bag.some((b) => b.teklif) ? <div className="vh-bc-soluk">{M('bg.sp-fiyat-notu')}</div> : null}
        </div>
      ) : null}

      <BolumBasligi baslik={M('bg.kalemler')} sag={M('bg.kalem-sayisi', { n: v.kalemler.length, para: v.para })} />
      <KalemTablosu
        kolonlar={[
          { ad: M('bg.sira'), genislik: '4%', sag: true, sinif: 'vh-bc-soluk' },
          { ad: M('bg.kod'), genislik: '17%', sinif: 'vh-bc-kod' },
          { ad: M('bg.urun') },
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
        satirlar={toplamSatirlari(T, M, yerel)}
        genelAd={M('bg.genel-toplam')}
        genel={kurusYaz(T.genel, yerel) + (yabanci ? ' ' + v.para : '')}
        yerel={yerelTutar ? { ad: M('bg.yerel', { kur: tutarYaz(v.kur!, yerel).replace(/[.,]00$/, '') }), tutar: yerelTutar } : undefined}
      />
      <KosulListesi baslik={M('bg.kosullar')} satirlar={kosullar} />
      <div className="vh-bc-ikili vh-bc-imzalar vh-bc-imzalar-duz">
        <div className="vh-bc-sutun vh-bc-imza-duz">
          <div className="vh-bc-et">{M('bg.satici')}</div>
          <div className="vh-bc-kalin">{v.satici.marka || v.satici.unvan}</div>
          {imzaAd ? <div className="vh-bc-soluk">{imzaAd}</div> : null}
          <div className="vh-bc-imza-pay" />
          <ImzaCizgisi metin={M('bg.kase-imza')} />
        </div>
        <div className="vh-bc-sutun vh-bc-imza-duz">
          <div className="vh-bc-et">{M('bg.musteri-kabulu')}</div>
          <div className="vh-bc-soluk">{M('bg.sp-kabul-metni')}</div>
          <div className="vh-bc-imza-pay" />
          <ImzaCizgisi metin={M('bg.ad-tarih-kase-imza')} />
        </div>
      </div>
      <div className="vh-bc-mali-not">{M('bg.mali-degil')}</div>
    </BelgeSayfa>
  )
}
