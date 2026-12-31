'use client'

import React from 'react'
import { UST } from '@/lib/hesaplayici/fan-secim'
import { sayiYaz, yerSecimi } from '@/lib/hesaplayici/hesap'
import { JET_KAYNAK_SIRASI, KAYNAK, PERDE_KAYNAK_SIRASI, type KaynakAnahtar } from '@/lib/hesaplayici/kaynak'
import { IK, Yol } from './hesapla-ikon'
import { kaynakAnahtari } from './hesapla-ortak'
import type { HesapBaglam } from './hesapla-tipler'

/**
 * Hesapla aracı formül bölümü, "Nasıl hesapladık?" (TSR-311 dilim 2b; şartname HS2-92…HS2-94). Kaynak: çizim `app.jsx` satır 179-185.
 * Fan: dört adımlı açıklama; perde ve jet: kaynak listesi (`kaynak.ts`, 20 ve 23 satır). Formül sembolleri kodda, cümleler sözlükte.
 */
export function Formul({ h }: { h: HesapBaglam }) {
  const { A, s, I, Q, P, dil, koy } = h
  const fan = s.arac === 'fan'
  const kimlik = React.useId()
  return (
    <section className="ha-formul">
      <button type="button" className="ha-formul-bas" aria-expanded={s.formul} aria-controls={kimlik} onClick={() => koy({ formul: !s.formul })}>
        <span>
          <b>{fan ? A('ha.f-ac-fan') : A(s.formul ? 'hs.kaynak-gizle' : 'hs.kaynak-goster')}</b>
          <small>{fan ? A('ha.f-alt-fan') : A('ha.f-alt-hs')}</small>
        </span>
        <Yol d={s.formul ? IK.yukari : IK.asagi} b={22} k={2} />
      </button>
      <div id={kimlik}>
        {s.formul ? (fan ? <FanFormulu h={h} Q={Q} P={P} I={I} /> : <KaynakListesi h={h} yer={yerSecimi(dil)} sira={s.arac === 'perde' ? PERDE_KAYNAK_SIRASI : JET_KAYNAK_SIRASI} />) : null}
      </div>
    </section>
  )
}

function FanFormulu({ h, Q, P, I }: { h: HesapBaglam; Q: number | null; P: number; I: HesapBaglam['I'] }) {
  const { A, s, f0 } = h
  const dav = s.yontem === 'davlumbaz'
  const q = I.kay || dav
    ? A('ha.f-q-kaynakli', { q: f0(dav ? Q : I.M.debi) })
    : A('ha.f-q', { a: f0(I.a, I.a !== null && I.a % 1 ? 1 : 0), h: f0(I.h, 1), d: f0(I.d, I.d !== null && I.d % 1 ? 1 : 0), v: f0(I.V && I.d ? I.V * I.d : null, 1), q: f0(I.Qo) })
  const qNot = dav ? A('ha.f-q-not-dav') : I.kay
    ? A('ha.not-kaynak', { kaynak: I.M.kaynak ?? '' })
    : I.M.deg !== undefined && s.deg === I.M.deg ? A('ha.f-q-not-a', { kaynak: I.M.kaynak ?? '' }) : A('ha.f-q-not-b')
  return (
    <div className="ha-formul-ic">
      <div><h3>{A('ha.f-1')}</h3><code>{q}</code><p>{qNot}</p></div>
      <div><h3>{A('ha.f-2')}</h3><code>{A('ha.f-p', { p: f0(P) })}</code><p>{A('ha.f-p-not') + (h.agac ? ' ' + A('ha.f-hat-not') : '')}</p></div>
      <div><h3>{A('ha.f-3')}</h3><code>{`p = ${f0(P)} × (q / ${f0(Q)})²`}</code><p>{A('ha.f-n-not') + ' ' + A('ds.egri-grafikten')}</p></div>
      <div><h3>{A('ha.f-4')}</h3><code>{Q ? `${f0(Q)} ≤ q ≤ ${f0(Q * UST)} m³/h` : '–'}</code><p>{A('ha.f-s-not')}</p></div>
    </div>
  )
}

function KaynakListesi({ h, yer, sira }: { h: HesapBaglam; yer: string; sira: readonly KaynakAnahtar[] }) {
  const { A } = h
  return (
    <dl className="ha-dl ha-kay">
      {sira.map((x) => {
        const K: { deger: number | null; birim: string; kaynak: string | null; varsayim?: boolean; ornek?: boolean } = KAYNAK[x]
        const on = K.deger == null ? '' : sayiYaz(K.deger, yer, String(K.deger).includes('.') ? (String(K.deger).split('.')[1] ?? '').length : 0) + ' ' + K.birim + ' · '
        const ad = kaynakAnahtari(x)
        const son = K.kaynak ? A(ad + '-k') + (K.ornek === true ? ' · ' + A('hs.ornek') : '') : A(K.varsayim === true ? 'hs.varsayim' : 'hs.kaynaksiz')
        return <div key={x}><dt>{A(ad)}</dt><dd>{on + son}</dd></div>
      })}
    </dl>
  )
}
