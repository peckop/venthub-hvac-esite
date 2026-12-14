/** Tahsilat Makbuzu v1 (yön 'odeme' ise tedarikçiye ödeme dekontu). Mali belge değildir. */
import React from 'react'
import type { Sayisal } from '@/lib/alan/belge'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { EKSIK, kisaTarihYaz, kurusOku, kurusYaz, tarihYaz, tutarYaz, vergiSatiri, yaziylaTutar, yerelSec } from './hesap'
import { belgeM, type BelgeAnahtar, type BelgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, Blok, BolumBasligi, ImzaKutulari, KalemTablosu } from './parcalar'
import type { BelgeAlicisi, BelgeSaticisi } from './tipler'

export type OdemeSekli = 'nakit' | 'havale' | 'kredi_karti' | 'cek' | 'senet'

export interface TahsilatVeri {
  yon?: 'tahsilat' | 'odeme'
  no: string
  tarih: string
  para: string
  kur?: number
  tutar: Sayisal
  sekil?: OdemeSekli
  /** Kasa, banka hesabı ya da portföy adı. */
  hesap?: string
  cek?: { no?: string; banka?: string; kesideci?: string; vade?: string }
  senet?: { no?: string; borclu?: string; vade?: string; yer?: string }
  aciklama?: string
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  kapama?: ReadonlyArray<{ tur: string; no: string; tarih?: string; tutar: Sayisal }>
  imza?: { ad?: string; unvan?: string }
  kapali?: boolean
}

export interface TahsilatMakbuzuProps {
  veri: TahsilatVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

const SEKIL: Record<OdemeSekli, BelgeAnahtar> = {
  nakit: 'bg.th-sekil-nakit',
  havale: 'bg.th-sekil-havale',
  kredi_karti: 'bg.th-sekil-kredi-karti',
  cek: 'bg.th-sekil-cek',
  senet: 'bg.th-sekil-senet',
}
const PARA: ReadonlyMap<string, readonly [BelgeAnahtar, BelgeAnahtar]> = new Map([
  ['TRY', ['bg.th-birim-TRY', 'bg.th-alt-birim-TRY']],
  ['USD', ['bg.th-birim-USD', 'bg.th-alt-birim-USD']],
  ['EUR', ['bg.th-birim-EUR', 'bg.th-alt-birim-EUR']],
])
const TUR: ReadonlyMap<string, BelgeAnahtar> = new Map([
  ['fatura', 'bg.th-tur-fatura'],
  ['alis', 'bg.th-tur-alis'],
  ['iade_fatura', 'bg.th-tur-iade'],
])

/** Kaynaktaki yazım: bitişik küçük harf, baş harf büyük; kuruş sıfırsa "sıfır kuruş". Yalnız Türkçe. */
function yaziCumlesi(k: number, para: string, M: BelgeM): string {
  if (!Number.isFinite(k)) return EKSIK
  const { lira, kurus } = yaziylaTutar(k)
  const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR')
  const adlar = PARA.get(para)
  const birim = adlar ? M(adlar[0]) : para
  const alt = adlar ? M(adlar[1]) : ''
  const s = kucuk(lira) + ' ' + birim + ', ' + (kurus ? kucuk(kurus) : M('bg.th-sifir')) + ' ' + alt
  return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1).trimEnd() + '.'
}

export function TahsilatMakbuzu({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: TahsilatMakbuzuProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const od = v.yon === 'odeme'
  const al = v.alici
  const k = v.tutar == null || v.tutar === '' ? NaN : kurusOku(v.tutar)
  const kapama = v.kapama ?? []
  const tarih = (x: string | undefined) => tarihYaz(x, yerel)
  const odeme: Array<{ ad: string; deger: string }> = [
    { ad: M('bg.th-sekil'), deger: v.sekil ? M(SEKIL[v.sekil]) : '—' },
    ...(v.hesap ? [{ ad: M(v.cek || v.senet ? 'bg.th-portfoy' : 'bg.th-hesap'), deger: v.hesap }] : []),
    ...(v.cek
      ? [
          { ad: M('bg.th-cek-no'), deger: v.cek.no || '—' },
          { ad: M('bg.th-cek-banka'), deger: v.cek.banka || '—' },
          { ad: M('bg.th-kesideci'), deger: v.cek.kesideci || '—' },
          { ad: M('bg.vade-ad'), deger: tarih(v.cek.vade) },
        ]
      : []),
    ...(v.senet
      ? [
          { ad: M('bg.th-senet-no'), deger: v.senet.no || '—' },
          { ad: M('bg.th-borclu'), deger: v.senet.borclu || '—' },
          { ad: M('bg.vade-ad'), deger: tarih(v.senet.vade) },
          { ad: M('bg.th-odeme-yeri'), deger: v.senet.yer || '—' },
        ]
      : []),
    ...(v.aciklama ? [{ ad: M('bg.aciklama'), deger: v.aciklama }] : []),
  ]
  const yerelTutar = v.para !== 'TRY' && v.kur ? kurusYaz(Math.round(k * v.kur), yerel) : undefined

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={M(od ? 'bg.th-ref-odeme' : 'bg.th-ref', { no: v.no })} M={M} />}>
      <BelgeBaslik satici={v.satici} baslik={M(od ? 'bg.th-baslik-odeme' : 'bg.th-baslik')} altBaslik={M(od ? 'bg.th-alt-odeme' : 'bg.th-alt')} kapali={v.kapali} M={M} />
      <BilgiSeridi
        sutun={3}
        hucreler={[
          { ad: M(od ? 'bg.th-dekont-no' : 'bg.th-makbuz-no'), deger: v.no || '—', sinif: 'orta' },
          { ad: M('bg.tarih'), deger: tarih(v.tarih) },
          { ad: M('bg.para-birimi'), deger: v.para !== 'TRY' && v.kur ? M('bg.th-kur', { para: v.para, kur: tutarYaz(v.kur, yerel) }) : v.para },
        ]}
      />
      <div className="vh-bc-taraf-tek">
        <Blok baslik={M(od ? 'bg.th-taraf-odeme' : 'bg.th-taraf')}>
          <div className="vh-bc-kalin">{al.unvan || '—'}</div>
          <div className="vh-bc-soluk">{vergiSatiri(al, M)}</div>
          <div className="vh-bc-soluk">{al.adres}</div>
        </Blok>
      </div>
      <div className="vh-bc-tutar-kart">
        <div className="vh-bc-tutar-ust">
          <div className="vh-bc-et">{M(od ? 'bg.th-tutar-odeme' : 'bg.th-tutar')}</div>
          <div className="vh-bc-tutar-buyuk">{kurusYaz(k, yerel) + ' ' + v.para}</div>
        </div>
        {(dil === 'tr' || yerelTutar) && (
          <div className="vh-bc-kosul-izgara">
            {dil === 'tr' ? (
              <>
                <div className="vh-bc-et">{M('bg.th-yalniz')}</div>
                <div>{yaziCumlesi(k, v.para, M)}</div>
              </>
            ) : null}
            {yerelTutar ? (
              <>
                <div className="vh-bc-et">{M('bg.th-tl')}</div>
                <div>{yerelTutar + ' TRY'}</div>
              </>
            ) : null}
          </div>
        )}
      </div>
      <div className="vh-bc-kosullar vh-bc-odeme">
        <h2>{M('bg.th-odeme-bilgisi')}</h2>
        <div className="vh-bc-kosul-izgara">
          {odeme.map((o) => (
            <React.Fragment key={o.ad}>
              <div className="vh-bc-et">{o.ad}</div>
              <div className="vh-bc-kir">{o.deger}</div>
            </React.Fragment>
          ))}
        </div>
      </div>
      {kapama.length ? (
        <>
          <BolumBasligi baslik={M('bg.th-kapatilan')} />
          <KalemTablosu
            kolonlar={[{ ad: M('bg.belge') }, { ad: M('bg.tarih'), genislik: '22%' }, { ad: M('bg.th-kapatilan-tutar'), genislik: '22%', sag: true, sinif: 'vh-bc-toplam-hucre' }]}
            satirlar={kapama.map((b, i) => {
              const tur = TUR.get(b.tur)
              return { anahtar: b.no + i, hucreler: [(tur ? M(tur) : b.tur) + ' ' + b.no, kisaTarihYaz(b.tarih, yerel), kurusYaz(kurusOku(b.tutar), yerel)] }
            })}
          />
        </>
      ) : null}
      <ImzaKutulari
        kutular={[
          { baslik: M(od ? 'bg.th-imza-sol-odeme' : 'bg.th-imza-sol'), aciklama: [v.imza?.ad, v.imza?.unvan].filter(Boolean).join(' · ') || '—', cizgi: M('bg.th-cizgi-sol') },
          { baslik: M(od ? 'bg.th-imza-sag-odeme' : 'bg.th-imza-sag'), cizgi: M('bg.th-cizgi-sag') },
        ]}
      />
    </BelgeSayfa>
  )
}
