/**
 * Belge kabuğu (kaynak: `templates/belge/Belge-Kabugu`): kimlik bloğu ve başlık (`BelgeBaslik`), alt künye (`BelgeKunye`).
 * Künye zorunludur: unvan, adres, VKN, vergi dairesi ve MERSİS ya da sicil no eksikse belge "basılmaz" şeridiyle işaretlenir.
 */
import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import type { BelgeM } from './metin'
import type { BelgeSaticisi } from './tipler'
import { vergiSatiri } from './hesap'
import { ISARET_TAMRENK as VARSAYILAN_ISARET } from './varlik/isaret'

export function eksikKunye(st: BelgeSaticisi): Array<'unvan' | 'adres' | 'vkn' | 'vergiDairesi' | 'mersis'> {
  const dolu = (x: string | undefined) => !!x?.trim()
  const eksik: Array<'unvan' | 'adres' | 'vkn' | 'vergiDairesi' | 'mersis'> = (['unvan', 'adres', 'vkn', 'vergiDairesi'] as const).filter((a) => !dolu(st[a]))
  if (!dolu(st.mersis) && !dolu(st.sicilNo)) eksik.push('mersis')
  return eksik
}

const ALAN_ADI = { unvan: 'bg.alan-unvan', adres: 'bg.alan-adres', vkn: 'bg.alan-vkn', vergiDairesi: 'bg.alan-vergi-dairesi', mersis: 'bg.alan-mersis' } as const

export interface BelgeBaslikProps {
  satici: BelgeSaticisi
  baslik: string
  altBaslik?: string
  /** Satış kipi kapalı belge şeridi (künye eksik şeridinden ayrı). */
  kapali?: boolean
  /** e-Belgede başlığın altına basılan kare kod. */
  kareKod?: React.ReactNode
  M: BelgeM
}

export function BelgeBaslik({ satici: st, baslik, altBaslik, kapali = false, kareKod, M }: BelgeBaslikProps) {
  const eksik = eksikKunye(st)
  const marka = st.marka || st.unvan || ''
  const ust = [st.unvan, st.adres, vergiSatiri(st, M), [st.tel, st.eposta].filter(Boolean).join(' · ')].filter((s): s is string => !!s)
  return (
    <div className="vh-bc-kimlik">
      {eksik.length || kapali ? (
        <div className="vh-bc-kapali" role="note">
          <div className="vh-bc-kapali-baslik">{M(eksik.length ? 'bg.eksik-baslik' : 'bg.kapali-baslik')}</div>
          <div className="vh-bc-kapali-not">{eksik.length ? M('bg.eksik-not', { L: eksik.map((a) => M(ALAN_ADI[a])).join(' · ') }) : M('bg.kapali-not')}</div>
        </div>
      ) : null}
      <div className="vh-bc-baslik">
        <div className="vh-bc-marka">
          <div className="vh-bc-marka-satir">
            <img src={guvenliAdres(st.logo) ?? VARSAYILAN_ISARET} alt={marka} width={36} height={36} />
            <div className="vh-bc-wordmark">{marka}</div>
          </div>
          {ust.length ? (
            <div className="vh-bc-ust-kunye">
              {ust.map((s) => (
                <div key={s}>{s}</div>
              ))}
            </div>
          ) : null}
        </div>
        <div className="vh-bc-baslik-sag">
          <h1>
            {/* Tireli sözcük bölünmez; U+2011 başlık yazı tipinde yok, yedek yazı tipine düşürür (TSR-121). */}
            {baslik.split(/(\s+)/).map((p, i) =>
              p.includes('-') ? (
                <span key={i} className="vh-bc-bolunmez">
                  {p}
                </span>
              ) : (
                p
              ),
            )}
          </h1>
          {altBaslik ? <div className="vh-bc-alt-baslik">{altBaslik}</div> : null}
          {kareKod}
        </div>
      </div>
    </div>
  )
}

export interface BelgeKunyeProps {
  satici: BelgeSaticisi
  belgeRef?: string
  /** Yalnız değeri bilen çağıran verir; tarayıcı yazdırmasında akan belgeye canlı sayfa no basılamaz. */
  sayfaNo?: string
  M: BelgeM
}

export function BelgeKunye({ satici: st, belgeRef, sayfaNo, M }: BelgeKunyeProps) {
  const sicil = st.mersis ? M('bg.mersis', { no: st.mersis }) : st.sicilNo ? M('bg.sicil', { no: st.sicilNo }) : ''
  const metin = st.kunye || [st.unvan, st.vkn ? M('bg.vkn', { no: st.vkn }) : '', sicil].filter(Boolean).join(' · ')
  return (
    <div className="vh-bc-kunye">
      <div className="vh-bc-kirp">{metin}</div>
      <div className="vh-bc-kunye-alt">
        <div className="vh-bc-kirp vh-bc-kunye-ref">{belgeRef}</div>
        {sayfaNo ? <div>{M('bg.sayfa', { no: sayfaNo })}</div> : null}
      </div>
    </div>
  )
}
