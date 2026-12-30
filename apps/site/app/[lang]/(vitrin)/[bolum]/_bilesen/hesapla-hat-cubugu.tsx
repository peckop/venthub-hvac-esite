'use client'

import React from 'react'
import { TextField } from '@/components/ds/form/TextField'
import { alanYaz } from './hesapla-durum'
import { DetayDugme } from './hesapla-detay'
import { Formul } from './hesapla-formul'
import { HatTablosu } from './hesapla-tablo'
import type { HesapBaglam } from './hesapla-tipler'

/**
 * "Detaylı seçim" (TSR-325, OPS-996): çizimin altında TEK kart. Kapalıyken kanal hattı özeti; açılınca aynı kartın içinde hat debisi, kanal parçaları tablosu ve hesap ayrıntısı
 * (formül ve kaynak). Tek görünüm: Sade/Mühendis anahtarı yok. Açık/kapalı hâl adreste `detay=1` olarak saklanır; eski `gor=muh` adresi bölümü açık getirir.
 * Özet satırı boş ya da yanlış girişte de doğru kalır: debi 0 iken özet hat satırından gelir, kanal satırı yoksa "yok" der.
 */
export function HatCubugu({ h }: { h: HesapBaglam }) {
  const { A, f0, kan, s, I, koy } = h
  const kimlik = React.useId()
  const bm = kan ? Number(String(kan.boy ?? '').replace(',', '.')) || 0 : 0
  const boy = f0(bm, bm % 1 ? 1 : 0)
  const n = kan ? Number(kan.dirsek ?? 0) || 0 : 0
  const ozet = !kan
    ? A('ha.hat-cubuk-yok')
    : kan.tip === 'yuvarlak'
      ? A('ha.hat-cubuk', { cap: kan.cap || '–', boy, n })
      : A('ha.hat-cubuk-dik', { a: kan.a || '–', b: kan.b || '–', boy, n })
  return (
    <div className="ha-hat">
      <div className="ha-hat-bas">
        <span>{ozet}</span>
        <DetayDugme h={h} kimlik={kimlik} />
      </div>
      <div id={kimlik}>
        {s.detay ? (
          <div className="ha-hat-ic">
            <div className="ha-hat-debi">
              <TextField
                etiket={A('ds.bk-hat-debi')} birim="m³/h" sayisal deger={s.hDebi} onDeger={(x) => koy((o) => alanYaz(o, 'hDebi', x))}
                yerTutucu={I.Qh ? f0(I.Qh) : ''} {...(I.Qh ? { aciklama: A('ha.hat-debi-ust', { q: f0(I.Qh) }) } : {})}
              />
            </div>
            <HatTablosu h={h} kartsiz />
            <Formul h={h} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
