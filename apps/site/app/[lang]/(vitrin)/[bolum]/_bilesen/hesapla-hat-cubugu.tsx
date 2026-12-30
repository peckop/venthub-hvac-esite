'use client'

import React from 'react'
import { TextField } from '@/components/ds/form/TextField'
import { girdiYaz } from '@/lib/hesaplayici/hesap'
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
/** Kartın ve başlığının kimliği: adım 2 bağlantısı kartı görünür getirir, klavyeyle basıldıysa odağı başlığa verir (`tabIndex=-1`). */
export const DETAY_KART_KIMLIGI = 'ha-detay-karti'
export const DETAY_BASLIK_KIMLIGI = 'ha-detay-baslik'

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
  /* Elle girilen hat debisi sonucu değiştirir (HS2-27); kapalıyken de görünür, boşken ya da geçersizken eklenmez. */
  const elleDebi = Number(s.hDebi.replace(',', '.'))
  const ozetTam = elleDebi > 0 && Number.isFinite(elleDebi) ? ozet + A('ha.hat-cubuk-debi', { q: f0(elleDebi) }) : ozet
  return (
    <div className="ha-hat" id={DETAY_KART_KIMLIGI}>
      <div className="ha-hat-bas">
        <span id={DETAY_BASLIK_KIMLIGI} tabIndex={-1}>{ozetTam}</span>
        <DetayDugme h={h} kimlik={kimlik} />
      </div>
      <div id={kimlik}>
        {s.detay ? (
          <div className="ha-hat-ic">
            <div className="ha-hat-debi">
              <TextField
                etiket={A('ds.bk-hat-debi')} birim="m³/h" sayisal deger={girdiYaz(s.hDebi, h.dil)} onDeger={(x) => koy((o) => alanYaz(o, 'hDebi', x))}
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
