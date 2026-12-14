/**
 * Sevk İrsaliyesi v1 (e-İrsaliye ya da kâğıt). Fiyatsızdır. Düzenleme tarihi ile fiili sevk tarihi ayrı yazılır; e-İrsaliye
 * iptal edilmez, red durumu başlığın altına yazılır.
 */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, miktarSayi, tarihYaz, vergiSatiri, yerelSec } from './hesap'
import { KareKod } from './KareKod'
import { belgeM, type BelgeAnahtar, type BelgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu } from './parcalar'
import { birimAdi } from './satinalma'
import type { BelgeAlicisi, BelgeSaticisi } from './tipler'

export type TasimaTipi = 'kara' | 'deniz' | 'hava' | 'demir' | 'posta'

export interface SevkKalemi {
  no?: number
  kod?: string
  ad?: string
  miktar: number
  birim?: string
  gtip?: string
  mensei?: string
  not?: string
}

export interface SevkIrsaliyesiVeri {
  no: string
  tarih: string
  durum?: 'taslak' | 'kesildi' | 'reddedildi'
  eBelge?: { tip: 'eirsaliye' | 'kagit'; resmiNo?: string; ettn?: string; senaryo?: string; irsaliyeTipi?: string; kareKodMetni?: string }
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  sevkAdresi?: string
  sevk: { tarih?: string; saat?: string; koli?: string; tasiyici?: string; plaka?: string; sofor?: string; teslimSekli?: string; tasimaTipi?: TasimaTipi }
  bagliBelgeler?: ReadonlyArray<{ tur: string; no: string }>
  kalemler: readonly SevkKalemi[]
  not?: string
  kapali?: boolean
}

export interface SevkIrsaliyesiProps {
  veri: SevkIrsaliyesiVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

const TIP: Record<TasimaTipi, BelgeAnahtar> = {
  kara: 'bg.sv-tip-kara',
  deniz: 'bg.sv-tip-deniz',
  hava: 'bg.sv-tip-hava',
  demir: 'bg.sv-tip-demir',
  posta: 'bg.sv-tip-posta',
}
const TUR: ReadonlyMap<string, BelgeAnahtar> = new Map([
  ['teklif', 'bg.sv-tur-teklif'],
  ['siparis', 'bg.sv-tur-siparis'],
  ['irsaliye', 'bg.sv-tur-irsaliye'],
  ['fatura', 'bg.sv-tur-fatura'],
])

const bagMetni = (bag: SevkIrsaliyesiVeri['bagliBelgeler'], M: BelgeM): string =>
  (bag ?? [])
    .map((b) => {
      const tur = TUR.get(b.tur)
      return (tur ? M(tur) : b.tur) + ' ' + b.no
    })
    .join(' · ')

/** Birim başına toplam miktar ("12 adet · 2,5 m"). */
function birimToplamlari(kalemler: readonly SevkKalemi[], M: BelgeM, yerel: string): string {
  const toplam = new Map<string, number>()
  for (const k of kalemler) {
    const birim = birimAdi(k.birim, M)
    toplam.set(birim, (toplam.get(birim) ?? 0) + k.miktar)
  }
  return [...toplam].map(([birim, n]) => miktarSayi(n, yerel) + ' ' + birim).join(' · ')
}

export function SevkIrsaliyesi({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: SevkIrsaliyesiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const eb = v.eBelge
  const e = eb?.tip === 'eirsaliye'
  const sv = v.sevk
  const al = v.alici
  const tarih = (x: string | undefined) => tarihYaz(x, yerel)
  const bag = bagMetni(v.bagliBelgeler, M)
  const no = eb?.resmiNo || v.no
  const durum = v.durum === 'taslak' ? M('bg.sv-durum-taslak') : v.durum === 'reddedildi' ? M('bg.sv-durum-reddedildi') : ''
  const hucreler = [
    { ad: M('bg.sv-no'), deger: no || EKSIK, sinif: 'orta' as const },
    { ad: M('bg.sv-duzenleme'), deger: tarih(v.tarih) },
    { ad: M('bg.sv-sevk-tarih'), deger: tarih(sv.tarih), sinif: 'kalin' as const },
    { ad: M('bg.sv-saat'), deger: sv.saat || EKSIK },
    ...(e
      ? [
          { ad: M('bg.sv-ettn'), deger: eb.ettn || M('bg.sv-ettn-bekliyor') },
          { ad: M('bg.sv-senaryo'), deger: (eb.senaryo || 'TEMELIRSALIYE') + ' · ' + (eb.irsaliyeTipi || 'SEVK') },
        ]
      : [
          { ad: M('bg.sv-kayit-no'), deger: v.no || EKSIK },
          { ad: M('bg.sv-bagli'), deger: bag || EKSIK },
        ]),
  ]
  const tasima: Array<[string, string]> = [
    ...(sv.tasiyici
      ? [[M('bg.sv-tasiyici'), sv.tasiyici] as [string, string]]
      : [[M('bg.sv-plaka'), sv.plaka || EKSIK] as [string, string], [M('bg.sv-sofor'), sv.sofor || EKSIK] as [string, string]]),
    ...(sv.koli ? [[M('bg.sv-koli'), sv.koli] as [string, string]] : []),
    ...(sv.teslimSekli ? [[M('bg.teslim'), sv.teslimSekli] as [string, string]] : []),
    ...(sv.tasimaTipi ? [[M('bg.sv-tasima'), M(TIP[sv.tasimaTipi])] as [string, string]] : []),
  ]
  const notlar: Array<[string, string]> = [
    ...(!e || bag ? [[M('bg.sv-dayanak'), bag || EKSIK] as [string, string]] : []),
    ...(v.not ? [[M('bg.sv-not'), v.not] as [string, string]] : []),
    [M('bg.sv-belge'), M(e ? 'bg.sv-belge-e' : 'bg.sv-belge-kagit')],
  ]

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.sv-ref', { no })} M={M} />}>
      <div className="vh-bc-mono-etiket">
        <BelgeBaslik
          satici={v.satici}
          baslik={M(e ? 'bg.sv-baslik-e' : 'bg.sv-baslik')}
          altBaslik={[M(e ? 'bg.sv-alt-e' : 'bg.sv-alt'), durum].filter(Boolean).join(' · ')}
          kapali={v.kapali}
          kareKod={e ? <KareKod metin={eb.kareKodMetni} not={M('bg.sv-kare')} /> : undefined}
          M={M}
        />
        <BilgiSeridi sutun={3} hucreler={hucreler} />
        <div className="vh-bc-uclu vh-bc-taraflar">
          <Blok baslik={M('bg.sv-alici')}>
            <div className="vh-bc-kalin">{al.unvan || EKSIK}</div>
            <div className="vh-bc-soluk">{vergiSatiri(al, M)}</div>
            <div className="vh-bc-soluk">{al.adres}</div>
          </Blok>
          <Blok baslik={M('bg.sv-sevk-adresi')}>
            <div>{v.sevkAdresi || al.adres || EKSIK}</div>
            {/* bölünmez boşluk: ayraç satır sonunda kalmasın */}
            <div className="vh-bc-soluk">{[al.yetkili, al.tel].filter(Boolean).join(' · ')}</div>
          </Blok>
          <Blok baslik={M('bg.sv-tasima')}>
            <div className="vh-bc-tasima">
              {tasima.map(([ad, deger]) => (
                <React.Fragment key={ad}>
                  <div className="vh-bc-mono vh-bc-soluk">{ad}</div>
                  <div className="vh-bc-kir">{deger}</div>
                </React.Fragment>
              ))}
            </div>
          </Blok>
        </div>
        <BolumBasligi baslik={M('bg.sv-mallar')} sag={M('bg.sv-ozet', { n: v.kalemler.length, toplamlar: birimToplamlari(v.kalemler, M, yerel) })} />
        <KalemTablosu
          kolonlar={[
            { ad: M('bg.sira'), genislik: '4%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.kod'), genislik: '18%', sinif: 'vh-bc-mono vh-bc-kod' },
            { ad: M('bg.sv-cinsi') },
            { ad: M('bg.po-miktar'), genislik: '11%', sag: true, sinif: 'vh-bc-toplam-hucre' },
            { ad: M('bg.birim'), genislik: '10%', sinif: 'vh-bc-soluk' },
          ]}
          satirlar={v.kalemler.map((k, i) => {
            const ekler = [[k.gtip ? M('bg.sv-gtip', { no: k.gtip }) : '', k.mensei ? M('bg.sv-mensei', { ulke: k.mensei }) : ''].filter(Boolean).join(' · '), k.not ?? ''].filter(Boolean)
            return {
              anahtar: String(k.no ?? i + 1),
              hucreler: [
                k.no ?? i + 1,
                k.kod ?? '',
                <React.Fragment key="ad">
                  <div>{k.ad || EKSIK}</div>
                  {ekler.map((m) => (
                    <div key={m} className="vh-bc-soluk vh-bc-kalem-not">
                      {m}
                    </div>
                  ))}
                </React.Fragment>,
                miktarSayi(k.miktar, yerel),
                birimAdi(k.birim, M),
              ],
            }
          })}
        />
        <div className="vh-bc-kosullar">
          <h2>{M('bg.sv-notlar')}</h2>
          <div className="vh-bc-kosul-izgara">
            {notlar.map(([ad, m]) => (
              <React.Fragment key={ad}>
                <div className="vh-bc-et">{ad}</div>
                <div>{m}</div>
              </React.Fragment>
            ))}
          </div>
        </div>
        <ImzaKutulari
          kutular={[
            { baslik: M('bg.sv-teslim-eden'), aciklama: v.satici.marka || v.satici.unvan, cizgi: M('bg.sv-cizgi-eden') },
            { baslik: M('bg.sv-teslim-alan'), aciklama: M('bg.sv-beyan'), cizgi: M('bg.sv-cizgi-alan') },
          ]}
        />
      </div>
    </BelgeSayfa>
  )
}
