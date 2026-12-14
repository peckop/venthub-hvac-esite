/**
 * E-Fatura görünümü v2 (kâğıt, e-Arşiv, e-Fatura temel/ticari). Entegratörün verdiği toplam varsa o basılır, yoksa satırlardan
 * kuruşla hesaplanır. Resmî belge elektronik nüshadır; bu yalnız görünümdür.
 */
import React from 'react'
import type { Sayisal } from '@/lib/alan/belge'
import { BelgeBaslik, BelgeKunye } from './BelgeKabugu'
import { BelgeSayfa } from './BelgeSayfa'
import { bankaSatirlari, bedelAdi, belgeToplami, EKSIK, fiyatYaz, iskontoYaz, kalemNetYaz, kartliMi, kurusOku, kurusYaz, miktarSayi, tarihYaz, tutarYaz, yerelSec, yuzdeYaz } from './hesap'
import { KareKod } from './KareKod'
import { belgeM, type BelgeAnahtar, type BelgeM, type BelgeMetni } from './metin'
import { BilgiSeridi, BolumBasligi, KalemTablosu, KosulListesi, ToplamBlogu } from './parcalar'
import { birimAdi } from './satinalma'
import type { BelgeAlicisi, BelgeKalemi, BelgeSaticisi } from './tipler'
import { yaziCumlesi } from './yazi'
import { satirTutar, toplamda } from '@/lib/alan/belge'

export type FaturaTipi = 'kagit' | 'earsiv' | 'efatura_temel' | 'efatura_ticari'

export interface FaturaKalemi extends BelgeKalemi {
  istisnaKod?: string
  istisnaSebep?: string
  tevkifatKod?: string
  /** "7/10" gibi oran ya da ondalık (0,7). */
  tevkifatOran?: string | number
  gtip?: string
  mensei?: string
}

export interface EFaturaToplami {
  ara: Sayisal
  iskonto?: Sayisal
  kdv: ReadonlyArray<{ oran: Sayisal; tutar: Sayisal }>
  tevkifat?: Sayisal
  genel: Sayisal
  yerelPara?: Sayisal
  yazi?: string
}

export interface InternetSatisi {
  ibare?: string
  web?: string
  odemeSekli?: string
  odemeKodu?: string
  odemeAracisi?: string
  odemeTarihi?: string
  /** false ise hizmet: taşıyan satırı yok, tarih "ifa" tarihidir. */
  mal?: boolean
  tasiyici?: string
  tasiyiciVkn?: string
  gonderimTarihi?: string
  iade?: boolean
}

export interface EFaturaVeri {
  no: string
  tarih: string
  vade?: string
  para: string
  kur?: number
  odeme?: string
  satici: BelgeSaticisi
  alici: BelgeAlicisi
  eBelge?: { tip?: FaturaTipi; resmiNo?: string; ettn?: string; senaryo?: string; faturaTipi?: string; kareKodMetni?: string }
  bagliBelgeler?: ReadonlyArray<{ tur: string; no: string; tarih?: string }>
  sevk?: { teslimSekli?: string; tasimaTipi?: 'kara' | 'deniz' | 'hava' | 'demir' | 'posta'; koli?: string }
  internet?: InternetSatisi
  kalemler: readonly FaturaKalemi[]
  toplam?: EFaturaToplami
  kapali?: boolean
}

export interface EFaturaProps {
  veri: EFaturaVeri
  metin: BelgeMetni
  dil?: 'tr' | 'en'
  yerel?: string
}

const TIP: Record<FaturaTipi, { ad: BelgeAnahtar; baslik: BelgeAnahtar; senaryo: string }> = {
  kagit: { ad: 'bg.ef-tip-kagit', baslik: 'bg.ef-baslik-kagit', senaryo: '' },
  earsiv: { ad: 'bg.ef-tip-earsiv', baslik: 'bg.ef-baslik-earsiv', senaryo: 'EARSIVFATURA' },
  efatura_temel: { ad: 'bg.ef-tip-temel', baslik: 'bg.ef-baslik-efatura', senaryo: 'TEMELFATURA' },
  efatura_ticari: { ad: 'bg.ef-tip-ticari', baslik: 'bg.ef-baslik-efatura', senaryo: 'TICARIFATURA' },
}
const TASIMA = { kara: 'bg.sv-tip-kara', deniz: 'bg.sv-tip-deniz', hava: 'bg.sv-tip-hava', demir: 'bg.sv-tip-demir', posta: 'bg.sv-tip-posta' } as const
const ISTISNA: ReadonlyMap<string, BelgeAnahtar> = new Map([
  ['301', 'bg.ef-ist-301'],
  ['302', 'bg.ef-ist-302'],
  ['350', 'bg.ef-ist-350'],
  ['351', 'bg.ef-ist-351'],
])
const TEVKIFAT: ReadonlyMap<string, BelgeAnahtar> = new Map(
  (['601', '602', '603', '612', '613', '614', '615', '624', '625', '626', '627'] as const).map((k) => [k, `bg.ef-tvk-${k}`] as const),
)

/** "7/10" ya da ondalık ("0,7") → 0,7; boşsa `undefined`; okunamayan ya da 0..1 dışı NaN (toplamlar tire olur). */
function oranOku(x: string | number | undefined): number | undefined {
  const metin = String(x ?? '').trim()
  if (!metin) return undefined
  const parcalar = metin.split('/').map((p) => (p.trim() ? Number(p.trim().replace(',', '.')) : NaN))
  const [pay = NaN, payda = 1] = parcalar
  const oran = parcalar.length > 2 ? NaN : pay / payda
  return oran >= 0 && oran <= 1 ? oran : NaN
}

const istisnaMetni = (k: FaturaKalemi, M: BelgeM): string => {
  const anahtar = ISTISNA.get(k.istisnaKod ?? '')
  return k.istisnaSebep || (anahtar ? M(anahtar) : '')
}
const benzersiz = (x: readonly string[]): string => [...new Set(x)].join(' · ')

interface Toplamlar {
  ara: number
  iskonto: number
  net: number
  kdv: ReadonlyArray<{ oran: string; tutar: number }>
  tevkifat: number
  genel: number
  yerel?: number
}

/** Kuruş toplamları: entegratör toplamı varsa o, yoksa satırlardan. */
function toplamlariBul(v: EFaturaVeri, kalemler: readonly BelgeKalemi[]): Toplamlar {
  const yabanci = v.para !== 'TRY'
  const t = v.toplam
  if (t && t.genel != null && t.genel !== '') {
    const ara = kurusOku(t.ara)
    const iskonto = kurusOku(t.iskonto)
    return {
      ara,
      iskonto,
      net: ara - iskonto,
      kdv: (t.kdv || []).map((k) => ({ oran: String(k.oran), tutar: kurusOku(k.tutar) })),
      tevkifat: kurusOku(t.tevkifat),
      genel: kurusOku(t.genel),
      yerel: t.yerelPara != null && t.yerelPara !== '' ? kurusOku(t.yerelPara) : undefined,
    }
  }
  const T = belgeToplami(kalemler)
  return {
    ara: T.brut,
    iskonto: T.iskonto,
    net: T.net,
    kdv: Object.keys(T.kdvOran)
      .sort((a, b) => Number(a) - Number(b))
      .map((oran) => ({ oran, tutar: T.kdvOran[oran] ?? 0 })),
    tevkifat: T.tevkifat,
    genel: T.genel,
    yerel: yabanci && v.kur ? Math.round(T.genel * v.kur) : undefined,
  }
}

export function EFatura({ veri: v, metin, dil = 'tr', yerel: verilenYerel }: EFaturaProps) {
  const M = belgeM(metin)
  const yerel = yerelSec(dil, verilenYerel)
  const al = v.alici
  const eb = v.eBelge ?? {}
  const tip = TIP[eb.tip ?? 'earsiv']
  const eBelgeMi = eb.tip !== 'kagit'
  const sv = v.sevk ?? {}
  const tarih = (x: string | undefined) => tarihYaz(x, yerel)
  // Oran boşsa satırın kendi `tevkifat` alanı korunur.
  const kalemler = v.kalemler.map((k) => {
    const oran = oranOku(k.tevkifatOran)
    return oran === undefined ? k : { ...k, tevkifat: oran }
  })
  const T = toplamlariBul(v, kalemler)
  const pr = (k: number) => kurusYaz(k, yerel) + (v.para !== 'TRY' && Number.isFinite(k) ? ' ' + v.para : '')

  const istisnalar = kalemler.filter((k) => k.istisnaKod && k.istisnaKod !== '351')
  const kodsuz = kalemler.filter((k) => Number(k.kdv) === 0 && !k.istisnaKod)
  const tevkifatli = kalemler.filter((k) => k.tevkifatKod)
  const faturaTipi = eb.faturaTipi || (istisnalar.length ? 'ISTISNA' : tevkifatli.length ? 'TEVKIFAT' : 'SATIS')
  const altBaslik = [M(tip.ad), eb.senaryo || tip.senaryo, faturaTipi].filter(Boolean).join(' · ')
  const iskontoVar = kalemler.some((k) => (k.isk ?? []).some((x) => Number(x)))

  const bag = v.bagliBelgeler ?? []
  const irsaliyeler = bag.filter((b) => b.tur === 'irsaliye')
  const siparisler = bag.filter((b) => b.tur === 'siparis')
  const bankalar = bankaSatirlari(v.satici.banka, v.para)
  const I = v.internet

  const hucreler = [
    { ad: M('bg.ef-fatura-no'), deger: eb.resmiNo || v.no || EKSIK, sinif: 'orta' as const },
    { ad: M('bg.sv-duzenleme'), deger: tarih(v.tarih) },
    ...(eBelgeMi ? [{ ad: M('bg.sv-ettn'), deger: eb.ettn || M('bg.ef-ettn-bekliyor') }] : []),
    { ad: M('bg.ef-irs-no'), deger: irsaliyeler.map((b) => b.no).join(' · ') || EKSIK },
    { ad: M('bg.ef-irs-tarih'), deger: irsaliyeler.map((b) => tarih(b.tarih)).join(' · ') || EKSIK },
    { ad: M('bg.para-birimi'), deger: v.para !== 'TRY' && v.kur ? M('bg.th-kur', { para: v.para, kur: tutarYaz(v.kur, yerel) }) : v.para },
  ]

  const vergiEtiketi = al.vkn?.length === 11 ? M('bg.tckn', { no: al.vkn }) : al.vkn ? M('bg.vkn', { no: al.vkn }) : M('bg.ef-vergi-no') + ' ' + M('bg.ef-yurtdisi')

  const internetNotlari = I
    ? [
        { ad: M('bg.ef-internet'), metin: I.ibare || M('bg.ef-internet-ibare') },
        { ad: M('bg.ef-web'), metin: I.web || EKSIK },
        {
          ad: M('bg.odeme'),
          metin: [I.odemeSekli || EKSIK, I.odemeKodu ? '(' + I.odemeKodu + ')' : '', I.odemeAracisi ? M('bg.ef-araci', { ad: I.odemeAracisi }) : '', I.odemeTarihi ? M('bg.ef-odeme-tarihi', { tarih: tarih(I.odemeTarihi) }) : '']
            .filter(Boolean)
            .join(' · '),
        },
        ...(I.mal === false
          ? []
          : [{ ad: M('bg.ef-tasiyan'), metin: [I.tasiyici || EKSIK, I.tasiyiciVkn ? M(I.tasiyiciVkn.length === 11 ? 'bg.tckn' : 'bg.vkn', { no: I.tasiyiciVkn }) : ''].filter(Boolean).join(' · ') }]),
        { ad: M(I.mal === false ? 'bg.ef-ifa' : 'bg.ef-gonderim'), metin: I.gonderimTarihi ? tarih(I.gonderimTarihi) : EKSIK },
      ]
    : []

  const notlar = [
    { ad: M('bg.odeme'), metin: [v.odeme ?? '', v.vade ? M('bg.vade', { tarih: tarih(v.vade) }) : ''].filter(Boolean).join(' · ') || EKSIK },
    ...(kartliMi(v.odeme) ? [] : bankalar.length ? bankalar.map((m, i) => ({ ad: i ? '' : M('bg.banka'), metin: m })) : [{ ad: M('bg.banka'), metin: M('bg.iban-eksik') }]),
    ...(siparisler.length ? [{ ad: M('bg.ef-sip'), metin: siparisler.map((b) => b.no + (b.tarih ? ' · ' + tarih(b.tarih) : '')).join(' · ') }] : []),
    ...(istisnalar.length ? [{ ad: M('bg.ef-istisna'), metin: M('bg.ef-istisna-not', { liste: benzersiz(istisnalar.map((k) => k.istisnaKod + ' · ' + istisnaMetni(k, M))) }) }] : []),
    ...(kodsuz.length ? [{ ad: M('bg.ef-istisna'), metin: M('bg.ef-kodsuz', { satirlar: kodsuz.map((k) => k.no ?? kalemler.indexOf(k) + 1).join(', ') }) }] : []),
    ...(tevkifatli.length ? [{ ad: M('bg.ef-tevkifat'), metin: M('bg.ef-tevkifat-not', { liste: benzersiz(tevkifatli.map((k) => k.tevkifatKod + ' · ' + (k.tevkifatOran ?? ''))) }) }] : []),
    ...(sv.teslimSekli || sv.tasimaTipi
      ? [{ ad: M('bg.teslim'), metin: [sv.teslimSekli, sv.tasimaTipi ? M(TASIMA[sv.tasimaTipi]) : '', sv.koli ? M('bg.ef-koli', { n: sv.koli }) : ''].filter(Boolean).join(' · ') }]
      : []),
    ...internetNotlari,
    { ad: M('bg.belge'), metin: M(!eBelgeMi ? 'bg.ef-belge-kagit' : (eb.tip ?? 'earsiv') === 'earsiv' ? 'bg.ef-belge-earsiv' : 'bg.ef-belge-efatura') },
  ]

  const ekler = (k: FaturaKalemi): string[] => {
    const tevkifatAdi = TEVKIFAT.get(k.tevkifatKod ?? '')
    return [
      k.istisnaKod ? M('bg.ef-istisna-satiri', { kod: k.istisnaKod, sebep: istisnaMetni(k, M) }) : '',
      Number(k.kdv) === 0 && !k.istisnaKod ? M('bg.ef-istisna-eksik') : '',
      k.tevkifatKod ? [M('bg.ef-tevkifat-satiri', { kod: k.tevkifatKod }), String(k.tevkifatOran ?? ''), tevkifatAdi ? M(tevkifatAdi) : ''].filter(Boolean).join(' · ') : '',
      [k.gtip ? M('bg.sv-gtip', { no: k.gtip }) : '', k.mensei ? M('bg.sv-mensei', { ulke: k.mensei }) : ''].filter(Boolean).join(' · '),
      k.not ?? '',
    ].filter(Boolean)
  }

  return (
    <BelgeSayfa dil={dil} altbilgi={<BelgeKunye satici={v.satici} belgeRef={eb.resmiNo || v.no} M={M} />}>
      <div className="vh-bc-mono-etiket">
        <BelgeBaslik
          satici={v.satici}
          baslik={M(tip.baslik)}
          altBaslik={altBaslik}
          kapali={v.kapali}
          kareKod={eBelgeMi ? <KareKod metin={eb.kareKodMetni} not={M('bg.sv-kare')} /> : undefined}
          M={M}
        />
        <BilgiSeridi sutun={3} hucreler={hucreler} />
        <div className="vh-bc-taraf-tek">
          <div className="vh-bc-blok">
            <div className="vh-bc-et">{M('bg.ef-alici')}</div>
            <div className="vh-bc-alici-izgara">
              <div>
                <div className="vh-bc-kalin">{al.unvan || EKSIK}</div>
                <div className="vh-bc-soluk">{al.adres}</div>
                <div className="vh-bc-soluk">{[al.eposta, al.tel].filter(Boolean).join(' · ')}</div>
              </div>
              <div>
                <div className="vh-bc-mono">{vergiEtiketi}</div>
                {al.vergiDairesi ? <div className="vh-bc-mono">{M('bg.ef-vergi-dairesi') + ' ' + al.vergiDairesi}</div> : null}
              </div>
            </div>
          </div>
        </div>
        <BolumBasligi baslik={M('bg.ef-kalemler')} />
        <KalemTablosu
          kolonlar={[
            { ad: M('bg.sira'), genislik: '3%', sag: true, sinif: 'vh-bc-soluk vh-bc-mono' },
            { ad: M('bg.ef-aciklama') },
            { ad: M('bg.po-miktar'), genislik: '9%', sag: true, sinif: 'vh-bc-nowrap' },
            { ad: M('bg.birim-fiyat'), genislik: '12%', sag: true, sinif: 'vh-bc-nowrap' },
            ...(iskontoVar ? [{ ad: M('bg.iskonto-kisa'), genislik: '7%', sag: true, sinif: 'vh-bc-soluk' }] : []),
            { ad: M('bg.kdv'), genislik: '6%', sag: true, sinif: 'vh-bc-soluk' },
            { ad: M('bg.ef-kdv-tutari'), genislik: '12%', sag: true, sinif: 'vh-bc-nowrap' },
            { ad: M('bg.tutar'), genislik: '13%', sag: true, sinif: 'vh-bc-toplam-hucre' },
          ]}
          satirlar={kalemler.map((k, i) => {
            const fiyatsiz = !toplamda({ bedel: k.bedel })
            const net = kalemNetYaz(k, yerel)
            return {
              anahtar: String(k.no ?? i + 1),
              hucreler: [
                k.no ?? i + 1,
                <React.Fragment key="ad">
                  <div>{k.ad || EKSIK}</div>
                  <div className="vh-bc-mono vh-bc-soluk vh-bc-kalem-not">{k.kod}</div>
                  {ekler(k).map((m) => (
                    <div key={m} className="vh-bc-soluk vh-bc-kalem-not">
                      {m}
                    </div>
                  ))}
                </React.Fragment>,
                miktarSayi(k.miktar, yerel) + ' ' + birimAdi(k.birim, M),
                fiyatsiz ? '–' : fiyatYaz(k.fiyat, yerel),
                ...(iskontoVar ? [fiyatsiz ? '–' : iskontoYaz(k.isk, yerel)] : []),
                yuzdeYaz(k.kdv, yerel),
                fiyatsiz ? '–' : net === EKSIK ? EKSIK : kurusYaz(satirTutar(k).kdv, yerel),
                fiyatsiz ? bedelAdi(k.bedel!, M) : net,
              ],
            }
          })}
        />
        <ToplamBlogu
          genis
          sol={
            dil === 'tr' ? (
              <>
                <div className="vh-bc-et">{M('bg.ef-yalniz')}</div>
                <div className="vh-bc-deger">{v.toplam?.yazi || yaziCumlesi(T.genel, v.para, M)}</div>
              </>
            ) : undefined
          }
          satirlar={[
            { ad: M('bg.ef-ara'), tutar: pr(T.ara) },
            { ad: M('bg.ef-iskonto'), tutar: pr(T.iskonto) },
            { ad: M('bg.ef-matrah'), tutar: pr(T.net) },
            ...T.kdv.map((k) => ({ ad: M('bg.hesaplanan-kdv', { oran: k.oran }), tutar: pr(k.tutar) })),
            { ad: M('bg.ef-vergili'), tutar: pr(T.net + T.kdv.reduce((a, k) => a + k.tutar, 0)) },
            ...(T.tevkifat !== 0 ? [{ ad: M('bg.ef-tevkifat-toplam'), tutar: '− ' + pr(T.tevkifat) }] : []),
          ]}
          genelAd={M('bg.odenecek')}
          genel={pr(T.genel)}
          yerel={T.yerel !== undefined && v.kur ? { ad: M('bg.yerel', { kur: tutarYaz(v.kur, yerel) }), tutar: kurusYaz(T.yerel, yerel) + ' TRY' } : undefined}
        />
        <KosulListesi baslik={M('bg.ef-notlar')} satirlar={notlar} />
        {I?.iade ? (
          <div className="vh-bc-kosullar" data-iade-bolumu="">
            <h2>{M('bg.ef-iade')}</h2>
            <div className="vh-bc-kosul-izgara">
              {(['bg.ef-iade-ad', 'bg.ef-iade-adres', 'bg.ef-iade-imza'] as const).map((a) => (
                <React.Fragment key={a}>
                  <div className="vh-bc-et">{M(a)}</div>
                  <div className="vh-bc-cizgi-bos" />
                </React.Fragment>
              ))}
            </div>
            <div className="vh-bc-iade-tablo">
              {(['bg.ef-iade-cinsi', 'bg.ef-iade-miktar', 'bg.ef-iade-fiyat', 'bg.ef-iade-tutar'] as const).map((a) => (
                <div key={a} className="vh-bc-iade-baslik">
                  {M(a)}
                </div>
              ))}
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="vh-bc-iade-bos" />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </BelgeSayfa>
  )
}
