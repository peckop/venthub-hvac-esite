/** Mal Kabul Fişi (Goods Receipt Note v1). Teslim kanıtıdır; fiyat basılmaz. Kalan = sipariş − önceki − (bu − red). */
import React from 'react'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, miktarSayi, tarihSaatYaz, tarihYaz, yerelSec } from './hesap'
import { belgeM, type BelgeMetni } from './metin'
import { BolumBasligi, ImzaKutulari, KalemTablosu, SatirIzgara } from './parcalar'
import { birimAdi, tedarikciVergi, type Tedarikci } from './satinalma'
import type { BelgeSaticisi } from './tipler'

export interface MalKabulKalemi {
  no?: number
  kod?: string
  ad: string
  birim?: string
  siparis: number
  oncekiKabul: number
  bu: number
  red?: number
}

export interface MalKabulVeri {
  /** Tedarikçinin irsaliye numarası; aynı irsaliye iki kez işlenmez. */
  irsaliyeNo: string
  fisNo?: string
  ettn?: string
  depo?: string
  /** Tarih ya da saatli zaman damgası (İstanbul saatiyle basılır). */
  kabulZamani: string
  kabulEden?: string
  siparisNo?: string
  siparisTarihi?: string
  tasiyici?: string
  not?: string
  satici: BelgeSaticisi
  tedarikci: Tedarikci
  kalemler: readonly MalKabulKalemi[]
  kapali?: boolean
}

export interface MalKabulFisiProps {
  veri: MalKabulVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

/** Sipariş durumu satırlardan türer; miktarlardan biri geçersizse hüküm verilmez. */
function durumAnahtari(kalanlar: readonly number[]): 'bg.gr-kismi' | 'bg.gr-tam' | null {
  if (kalanlar.some((k) => !Number.isFinite(k))) return null
  return kalanlar.some((k) => k > 0) ? 'bg.gr-kismi' : 'bg.gr-tam'
}

/** Miktarlar üç ondalığa yuvarlanır: 1 - 0,9 - 0,1 sıfırdır (`+ 0`: eksi sıfır basılmaz). */
const yuvarla = (n: number): number => Math.round(n * 1000) / 1000 + 0

export function MalKabulFisi({ veri: v, metin, dil = 'en', yerel: verilenYerel }: MalKabulFisiProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const t = v.tedarikci
  // Aşırı kabul veritabanında imkânsızdır; negatif kalan geçersiz veridir ve basılmaz.
  // Veri önizlemeden `unknown` gelir: metin miktar birleştirilip sayı sanılmasın, tire basılsın.
  const sayi = (n: unknown): number => (typeof n === 'number' ? n : NaN)
  const kalanlar = v.kalemler.map((k) => {
    const kalan = yuvarla(sayi(k.siparis) - sayi(k.oncekiKabul) - sayi(k.bu) + sayi(k.red ?? 0))
    return kalan < 0 ? NaN : kalan
  })
  const toplamBu = yuvarla(v.kalemler.reduce((s, k) => s + sayi(k.bu), 0))
  const kabul = yuvarla(v.kalemler.reduce((s, k) => s + sayi(k.bu) - sayi(k.red ?? 0), 0))
  const durum = durumAnahtari(kalanlar)
  const miktar = (n: number) => miktarSayi(n, yerel)

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M('bg.gr-ref', { no: v.fisNo || v.irsaliyeNo })} M={M} />}>
      <div className="vh-bc-satinalma">
        <BelgeBaslik satici={v.satici} baslik={M('bg.gr-baslik')} altBaslik={M('bg.gr-alt')} kapali={v.kapali} M={M} />
        <div className="vh-bc-ikili vh-bc-taraflar">
          <div className="vh-bc-blok vh-bc-blok-genis">
            <div className="vh-bc-blok">
              <div className="vh-bc-et">{M('bg.gr-irs-no')}</div>
              <div className="vh-bc-belge-no">{v.irsaliyeNo || EKSIK}</div>
              <div className="vh-bc-et vh-bc-et-dar">{M('bg.gr-irs-not')}</div>
            </div>
            <SatirIzgara
              satirlar={[
                [M('bg.gr-fis-no'), v.fisNo],
                [M('bg.gr-ettn'), v.ettn],
                [M('bg.gr-depo-yeri'), v.depo],
                [M('bg.gr-kabul-zamani'), tarihSaatYaz(v.kabulZamani, yerel)],
                [M('bg.gr-kabul-eden'), v.kabulEden],
              ]}
            />
          </div>
          <div className="vh-bc-blok vh-bc-blok-genis">
            <SatirIzgara
              satirlar={[
                [M('bg.gr-po-no'), v.siparisNo],
                [M('bg.gr-po-tarih'), v.siparisTarihi ? tarihYaz(v.siparisTarihi, yerel) : undefined],
                [M('bg.sa-tedarikci'), t.unvan],
                [M('bg.sa-vergi-no'), tedarikciVergi(t, M)],
                [M('bg.sa-adres'), t.adres],
                [M('bg.gr-tasiyici'), v.tasiyici],
              ]}
            />
            <div className="vh-bc-blok">
              <div className="vh-bc-et">{M('bg.gr-son-durum')}</div>
              <div className="vh-bc-deger vh-bc-kalin">{durum ? M(durum) : EKSIK}</div>
            </div>
          </div>
        </div>
        <BolumBasligi baslik={M('bg.gr-kalemler')} sag={M('bg.gr-satir', { n: v.kalemler.length })} />
        <KalemTablosu
          kolonlar={[
            { ad: M('bg.sira'), genislik: '3%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.kod'), genislik: '15%', sinif: 'vh-bc-mono vh-bc-kod' },
            { ad: M('bg.sa-aciklama') },
            { ad: M('bg.birim'), genislik: '7%', sinif: 'vh-bc-soluk' },
            { ad: M('bg.gr-siparis'), genislik: '9%', sag: true },
            { ad: M('bg.gr-once'), genislik: '12%', sag: true, sinif: 'vh-bc-soluk' },
            { ad: M('bg.gr-bu'), genislik: '10%', sag: true, sinif: 'vh-bc-toplam-hucre' },
            { ad: M('bg.gr-red'), genislik: '10%', sag: true },
            { ad: M('bg.gr-acik'), genislik: '8%', sag: true },
          ]}
          satirlar={v.kalemler.map((k, i) => ({
            anahtar: String(k.no ?? i + 1),
            hucreler: [k.no ?? i + 1, k.kod ?? '', k.ad, birimAdi(k.birim, M), miktar(k.siparis), miktar(k.oncekiKabul), miktar(k.bu), k.red ? miktar(k.red) : '–', miktar(kalanlar[i]!)],
          }))}
        />
        <div className="vh-bc-sayaclar">
          <div>
            <span className="vh-bc-soluk">{M('bg.gr-satir-say')}</span> {v.kalemler.length}
          </div>
          <div>
            <span className="vh-bc-soluk">{M('bg.gr-adet-say')}</span> {miktar(toplamBu)}
          </div>
          <div>
            <span className="vh-bc-soluk">{M('bg.gr-kabul-adet')}</span> {miktar(kabul)}
          </div>
        </div>
        <div className="vh-bc-kosullar vh-bc-odeme">
          <h2>{M('bg.gr-kontrol')}</h2>
          <div className="vh-bc-kontroller">
            {(['bg.gr-k1', 'bg.gr-k2', 'bg.gr-k3', 'bg.gr-k4'] as const).map((a) => (
              <div key={a} className="vh-bc-secenek">
                <span className="vh-bc-kutucuk" aria-hidden="true" />
                <div className="vh-bc-md">{M(a)}</div>
              </div>
            ))}
          </div>
          <div className="vh-bc-blok">
            <div className="vh-bc-et">{M('bg.gr-notlar')}</div>
            <div className="vh-bc-not-kutusu">{v.not}</div>
            <div className="vh-bc-et vh-bc-et-dar">{M('bg.gr-not-notu')}</div>
          </div>
        </div>
        <ImzaKutulari
          kutular={[
            { baslik: M('bg.gr-depo'), aciklama: v.kabulEden, cizgi: M('bg.sa-imza') },
            { baslik: M('bg.gr-kontrol-eden'), cizgi: M('bg.sa-imza') },
          ]}
        />
        <div className="vh-bc-kanit">{M('bg.gr-kanit')}</div>
      </div>
    </BelgeSayfa>
  )
}
