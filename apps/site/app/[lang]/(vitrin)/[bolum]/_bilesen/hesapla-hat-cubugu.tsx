'use client'

import React from 'react'
import { TextField } from '@/components/ds/form/TextField'
import type { HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import { GRES, MEKAN_TURLERI } from '@/lib/hesaplayici/hat-veri'
import type { MenfezSonucu } from '@/lib/hesaplayici/hat-yontemi'
import { girdiYaz } from '@/lib/hesaplayici/hesap'
import { alanYaz } from './hesapla-durum'
import { DetayDugme } from './hesapla-detay'
import { Formul } from './hesapla-formul'
import { HatTablosu } from './hesapla-tablo'
import type { HesapBaglam } from './hesapla-tipler'
import { hizYaz, kolluMu, type Bicim } from './hesapla-yazi'

/**
 * "Detaylı seçim" (TSR-325, OPS-996): çizimin altında TEK kart. Kapalıyken kanal hattı özeti; açılınca aynı kartın içinde hat debisi, kanal parçaları tablosu ve hesap ayrıntısı
 * (formül ve kaynak). Tek görünüm: Sade/Mühendis anahtarı yok. Açık/kapalı hâl adreste `detay=1` olarak saklanır; eski `gor=muh` adresi bölümü açık getirir.
 * Özet satırı boş ya da yanlış girişte de doğru kalır: debi 0 iken özet hat satırından gelir, kanal satırı yoksa "yok" der.
 */
/** Kartın ve başlığının kimliği: adım 2 bağlantısı kartı görünür getirir, klavyeyle basıldıysa odağı başlığa verir (`tabIndex=-1`). */
export const DETAY_KART_KIMLIGI = 'ha-detay-karti'
export const DETAY_BASLIK_KIMLIGI = 'ha-detay-baslik'

type Satir = readonly [string, string]
const Liste = ({ L }: { L: ReadonlyArray<Satir | null> }) => <dl className="ha-dl">{L.map((x) => (x ? <div key={x[0]}><dt>{x[0]}</dt><dd>{x[1]}</dd></div> : null))}</dl>

/** Katalog menfez sesini 20 dB(A) altında ölçmez ("<20"): bundan küçük hesap değeri sayı olarak yazılmaz. */
const SES_TABANI = 20
const sesYaz = (f0: Bicim, x: number): string => (x < SES_TABANI ? '< ' + f0(SES_TABANI) : '≈ ' + f0(x)) + ' dB(A)'

/**
 * Menfez sonucu (TSR-336, HS2-129): adet, boyut, debi, basınç kaybı ve ses. Hat hesabından gelir, fan önerisine bağlı değildir; "Detaylı seçim" kapalıyken
 * de görünür. Oda hacmi bilinmiyorsa (kaynaklı debi) odadaki ses hesaplanamaz, bir menfezin ses gücü yazılır.
 */
function MenfezSonuc({ h, m }: { h: HesapBaglam; m: MenfezSonucu }) {
  const { A, f0 } = h
  return (
    <div className="ha-menfez" data-ha="menfez-sonucu">
      <Liste L={[
        [A('ha.s-menfez'), A('ha.mb-menfez', { n: m.n, en: m.boy.en, boy: m.boy.boy })],
        [A('ha.mb-debi'), f0(m.q) + ' m³/h'],
        [A('ha.mb-dp'), '≈ ' + f0(m.dp, m.dp < 10 ? 1 : 0) + ' Pa'],
        m.oda === null ? [A('ha.mb-guc'), sesYaz(f0, m.lw)] : [A('ha.mb-ses'), sesYaz(f0, m.oda)],
      ]} />
      {m.uygun ? null : <p className="ha-uyari">{A('ha.uy-menfez')}</p>}
    </div>
  )
}

/** Hattın dayandığı öteki değerler (TSR-336, HS2-129): ses hedefi, hız sınırı, damper payı. Hedefi kaynaklı olmayan mekânda hedef satırı yoktur. */
function HatBilgisi({ h, agac }: { h: HesapBaglam; agac: HatAgaci }) {
  const { A, f0, s } = h, T = MEKAN_TURLERI[s.kullanim], kollu = kolluMu(agac.satirlar)
  const L: Array<Satir | null> = [
    agac.menfez && T.hedef !== null ? [A('ha.mb-hedef'), f0(T.hedef) + ' dB(A)'] : null,
    [A('ha.mb-hiz'), kollu ? A('ha.mb-hiz-iki', { a: hizYaz(f0, T.ana), k: hizYaz(f0, T.kol) }) : (T.gres ? hizYaz(f0, GRES.alt) + '–' : '') + hizYaz(f0, T.kol) + ' m/s'],
    agac.denge > 0 ? [A('ha.mb-damper'), '≈ ' + f0(agac.denge) + ' Pa'] : null,
    [A('ha.mb-parca'), A('ha.mb-teklif')],
  ]
  return <Liste L={L} />
}

export function HatCubugu({ h }: { h: HesapBaglam }) {
  const { A, f0, kan, s, I, koy, agac } = h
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
  const elleDebi = Number(s.hDebi.replace(',', '.')), m = agac?.menfez, kol = agac?.satirlar.find((r) => r.parca === 'kol')
  const ozetTam = ozet + (kol ? ' · ' + A('ha.oz-kol', { cap: kol.cap || '–' }) : '') + (m ? A('ha.hat-cubuk-menfez', { n: m.n }) : '')
    + (s.yontem !== 'davlumbaz' && elleDebi > 0 && Number.isFinite(elleDebi) ? A('ha.hat-cubuk-debi', { q: f0(elleDebi) }) : '')
  return (
    <div className="ha-hat" id={DETAY_KART_KIMLIGI}>
      <div className="ha-hat-bas">
        <span id={DETAY_BASLIK_KIMLIGI} tabIndex={-1}>{ozetTam}</span>
        <DetayDugme h={h} kimlik={kimlik} />
      </div>
      {m ? <MenfezSonuc h={h} m={m} /> : null}
      <div id={kimlik}>
        {s.detay ? (
          <div className="ha-hat-ic">
            <div className="ha-hat-ust">
              <div className="ha-hat-debi">
                <TextField
                  etiket={A('ds.bk-hat-debi')} birim="m³/h" sayisal deger={girdiYaz(s.hDebi, h.dil)} onDeger={(x) => koy((o) => alanYaz(o, 'hDebi', x))}
                  yerTutucu={I.Qh ? f0(I.Qh) : ''} {...(I.Qh ? { aciklama: A('ha.hat-debi-ust', { q: f0(I.Qh) }) } : {})}
                />
              </div>
              {agac && h.Q ? <HatBilgisi h={h} agac={agac} /> : null}
            </div>
            <HatTablosu h={h} kartsiz />
            <Formul h={h} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
