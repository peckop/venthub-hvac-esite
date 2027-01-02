'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import type { OtoparkBagi } from './hesapla-otopark-ortak'
import { Foto, urunBilgisi } from './hesapla-sonuc'

/** Uygun modeller (TSR-332; şartname HS3-183, HS3-131): seri başına bir jet fan, `radiogroup`, ok tuşlarıyla. Seçim elle yerleşimi bozmaz (HS3-170). */
export function OtoparkModelleri({ b }: { b: OtoparkBagi }) {
  const { A, f, aday, sec } = b
  const kapR = React.useRef<HTMLDivElement>(null)
  const git = (e: React.KeyboardEvent): void => {
    const y = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Readonly<Record<string, number>>)[e.key]
    if (y === undefined || sec === null || !(e.target as Element).matches('[role=radio]')) return
    e.preventDefault()
    const i = (aday.indexOf(sec) + y + aday.length) % aday.length, m = aday[i]
    if (m === undefined) return
    b.yap({ t: 'model', sku: m.model.sku })
    kapR.current?.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus()
  }
  return (
    <section className="ha-modeller ha-ot-modeller" aria-labelledby="ot-modeller-b">
      <div className="ha-mod-bas"><h2 className="ha-h2" id="ot-modeller-b">{A('hp.oner')}</h2></div>
      <p className="ha-not">{A('ha.ot-modeller-alt')} {A('ha.ot-ters-not')}</p>
      {b.durur || sec === null ? <p className="ha-bos">{b.durur ? A('ha.ot-olcu-duzelt') : A('ha.ot-bos-aday')}</p> : (
        <div ref={kapR} className="ha-ot-liste" role="radiogroup" aria-labelledby="ot-modeller-b" onKeyDown={git}>
          {aday.map((a) => {
            const on = a === sec, u = urunBilgisi(b.urunler, a.model.sku)
            return (
              <div key={a.model.sku} className={'ha-model' + (on ? ' on' : '')} role="presentation">
                <button type="button" className="ha-model-sec" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => b.yap({ t: 'model', sku: a.model.sku })}>
                  <Foto key={u.foto ?? ''} foto={u.foto} />
                  <span className="ha-model-yz">
                    <b>{u.ad === u.sku ? u.ad : `${u.ad} · ${u.sku}`}</b>
                    <span>{A('ha.ot-kart-alt', { itki: f(a.model.itki), hiz: f(a.model.jetHiz, 1), debi: f(a.model.debi), sinif: a.model.sinif })}</span>
                  </span>
                  <span className="ha-adet"><b>{f(a.n)}</b><small>{A(a.n === 1 ? 'ha.birim-adet-tek' : 'ha.birim-adet')}</small></span>
                </button>
                {u.href === undefined ? null : <span className="ha-model-ey"><Button tur="baglanti" href={u.href}>{A('ha.modeli-ac')}</Button></span>}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
