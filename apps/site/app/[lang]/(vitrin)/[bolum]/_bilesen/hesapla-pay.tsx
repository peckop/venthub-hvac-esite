'use client'

import React from 'react'
import { kanalMi, type HatSatiri } from '@/lib/hesaplayici/hesap'
import type { HesapBaglam } from './hesapla-tipler'
import { kolluMu, parcaAdi, yuzdeYaz } from './hesapla-yazi'

/** Parçanın şeritteki ve listedeki rengi: ana kanal, kol ve ara kanal ayrı tonda; menfez düz, öteki elemanlar çizgili. */
const renk = (r: HatSatiri): string => (kanalMi(r) ? (r.parca ?? 'ana') : r.tip === 'menfez' ? 'mf' : 'el')

/**
 * Basınç payı şeridi (HS2-48, TSR-336): şeritte yazı YOKTUR, dilim ne kadar daralırsa daralsın kırpılacak içerik kalmaz. Her parçanın adı, yüzdesi ve
 * Pa değeri altındaki listededir; liste şeritle aynı sıradadır ve sığmayınca satıra sarar. Liste düğmesi adım 2'yi açar.
 */
export function PaySeridi({ h }: { h: HesapBaglam }) {
  const { A, dil, f0, hat, hs, P, s, koy } = h, kollu = kolluMu(hat)
  const L = hs.satir.flatMap((x, i) => {
    const r = hat[i]
    return r && x.pay > 0 ? [{ r, x }] : []
  })
  return (
    <>
      <div className="ha-pay-bar" aria-hidden="true">
        {L.map(({ r, x }) => <i key={r.id} data-renk={renk(r)} style={{ flexGrow: x.pay }} />)}
      </div>
      <ul className="ha-pay-liste">
        {L.map(({ r, x }) => (
          <li key={r.id}>
            <button type="button" onClick={() => koy({ adim: 2 })}>
              <i aria-hidden="true" data-renk={renk(r)} />
              <span>{parcaAdi(A, r, s.cikis, kollu)}</span>
              <b>{yuzdeYaz(dil, x.yuz) + ' · ' + f0(x.pay * P) + ' Pa'}</b>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
