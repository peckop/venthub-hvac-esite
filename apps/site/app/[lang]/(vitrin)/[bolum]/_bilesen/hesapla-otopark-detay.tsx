'use client'

import React from 'react'
import { SelectField } from '@/components/ds/form/SelectField'
import { mevsimBul, MEVSIMLER } from '@/lib/hesaplayici/hesap'
import { DetayDugme } from './hesapla-detay'
import { Kutu, type OtoparkBagi } from './hesapla-otopark-ortak'
import { ekranYeri, yonAdi } from './hesapla-otopark-plan'

/** Kaynak satırları (HS3-203): ad ve metin anahtarı. "≈ işaretli" satırı kaynaksız katsayıları sayar (HS3-204). */
const KAYNAKLAR: ReadonlyArray<readonly [string, string]> = [
  ['ha.ot-k-etki', 'ha.ot-k-etki-c'], ['ha.ot-k-itki', 'ha.ot-k-itki-c'], ['ha.ot-k-gun', 'ha.ot-k-gun-c'], ['ha.ot-k-duman', 'ha.ot-k-duman-c'], ['ha.ot-k-kablo', 'ha.ot-k-kablo-c'],
  ['ha.ot-k-trafik', 'ha.ot-k-trafik-c'], ['ha.ot-k-ana', 'ha.ot-k-ana-c'], ['ha.ot-k-yak', 'ha.ot-k-yak-c'], ['ha.ot-k-dis', 'ha.ot-k-dis-c'],
]

/** Detaylı seçim (TSR-332; şartname HS3-198…HS3-204, HS3-189): trafik, egzoz kanalı, hesap değerleri, yerleşim ölçüleri, kaynaklar. */
export function OtoparkDetayi({ b, detayAc }: { b: OtoparkBagi; detayAc: (acik: boolean) => void }) {
  const { A, f, d, H, hesap, sec, ar, kanal } = b
  const kimlik = React.useId(), h = hesap[d.kip], bos = '–', q = (x: number): string => A('ha.ot-q', { q: f(x) })
  const hata = b.durur ? bos : A('ha.ot-d-kutu'), kd = b.durur ? null : kanal
  const K: ReadonlyArray<readonly [string, string]> = [
    ['ha.ot-d-hiz', kd === null ? hata : f(kd.hiz, 1) + ' m/s'], ['ha.ot-d-duz', kd === null ? hata : '≈ ' + f(kd.duz, 1) + ' Pa'],
    ['ha.ot-d-yerel', kd === null ? hata : '≈ ' + f(kd.yerel, 1) + ' Pa'], ['ha.ot-d-toplam', kd === null ? hata : '≈ ' + f(kd.toplam, 1) + ' Pa'],
  ]
  const modelVar = !b.durur && sec !== null && ar !== null
  const D: ReadonlyArray<readonly [string, string]> = [
    ['ha.ot-d-qa', b.durur ? bos : q(h.Qalan)], ['ha.ot-d-qc', b.durur ? bos : '≈ ' + q(h.Qco)], ['ha.ot-d-qd', b.durur ? bos : d.kip === 'yangin' ? q(h.Qduman) : A('ha.ot-d-yalniz')],
    ['ha.ot-d-ana', b.durur ? bos : q(b.pay)], ['ha.ot-d-u', b.durur ? bos : '≈ ' + f(h.u, 2) + ' m/s'], ['ha.ot-d-itki', b.durur ? bos : '≈ ' + f(h.itki, 1) + ' N'],
    ['ha.ot-d-top-itki', modelVar ? f(b.fanlar.length * sec.model.itki) + ' N' : bos], ['ha.ot-d-ni', modelVar ? '≈ ' + f(b.ni) + ' ' + A(b.ni === 1 ? 'ha.birim-adet-tek' : 'ha.birim-adet') : bos],
    ['ha.ot-d-yan', modelVar ? (ar.altinda ? '≈ ' : '') + f(ar.yan) + ' m' : bos], ['ha.ot-d-seri', modelVar ? (ar.altinda ? '≈ ' : '') + f(ar.seri) + ' m' : bos],
  ]
  const satirlar = (L: ReadonlyArray<readonly [string, string]>, sinif = 'ha-dl'): React.ReactNode => <dl className={sinif}>{L.map(([k, v]) => <div key={k}><dt>{A(k)}</dt><dd>{v}</dd></div>)}</dl>
  const ornek = d.trafikElle ? '' : ` (${A('ha.ot-ornek')})`
  return (
    <section className="ha-hat ha-ot-detay" aria-labelledby={kimlik + 'b'}>
      <div className="ha-hat-bas ha-ot-detay-bas">
        <div><h2 className="ha-h2" id={kimlik + 'b'}>{A('ha.detay-secim')}</h2><p className="ha-not">{A('ha.ot-detay-alt')}</p></div>
        <DetayDugme h={{ A, s: { detay: d.detay }, detayAc }} kimlik={kimlik} />
      </div>
      <div id={kimlik} hidden={!d.detay}>
        {d.detay ? (
          <div className="ha-ot-detay-ic">
            <section>
              <h3>{A('ha.ot-trafik-b')}</h3>
              <div className="ha-iki">
                <Kutu b={b} alan="c" ad={A('jf.kapasite') + ornek} birim={A('jf.birim-arac')} />
                <Kutu b={b} alan="pay" ad={A('ha.ot-pay')} birim="%" />
              </div>
              {b.sigmaz && H.c === undefined ? <p className="ha-uyari" role="status">{A('jf.uy-kapasite')} {A('ha.ot-sigmaz-ornek')}</p> : null}
              <p className="ha-not">{d.trafikElle ? null : A('ha.ot-trafik-ornek') + ' '}{A('ha.ot-pay-not')} {A('ha.ot-trafik-not')}</p>
              <SelectField
                baslik={A('ha.ot-mevsim')} secili={d.trafik.mevsim} secenekler={MEVSIMLER.map((m) => ({ deger: m, ad: A('ha.ot-m-' + m) }))}
                onSec={(v) => b.yap({ t: 'mevsim', mevsim: mevsimBul(v) })}
              />
              <p className="ha-not">{A('ha.ot-salim-not')}</p>
              <h3>{A('ha.ot-kanal-b')}</h3>
              <div className="ha-iki">
                <Kutu b={b} alan="kanalEn" ad={A('ha.ot-kanal-en')} birim="m" />
                <Kutu b={b} alan="kanalBoy" ad={A('ha.ot-kanal-boy')} birim="m" />
                <Kutu b={b} alan="hat" ad={A('ha.ot-hat')} birim="m" />
                <Kutu b={b} alan="dirsek" ad={A('ds.bk-k-dirsek')} birim={A('ha.birim-adet')} />
              </div>
              {satirlar(K)}
            </section>
            <section>
              <h3>{A('ha.ot-d-b')}</h3>
              {satirlar(D)}
              <h3>{A('ha.ot-tablo-b')}</h3>
              {b.durur || b.fanlar.length === 0 ? <p className="ha-not">{bos}</p> : (
                <table className="ha-ot-tablo">
                  <thead><tr>{[A('ha.s-fan'), A('ha.ot-tablo-sol'), A('ha.ot-tablo-ust'), A('ha.ot-tablo-yon')].map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead>
                  <tbody>{b.fanlar.map((y, i) => { const e = ekranYeri(d.kat, y, b.dik); return <tr key={i}><td>{i + 1}</td><td>{f(e.sol, 1)} m</td><td>{f(e.ust, 1)} m</td><td>{yonAdi(A, y.yon, b.dik)}</td></tr> })}</tbody>
                </table>
              )}
            </section>
            <section>
              <h3>{A('ha.ot-k-b')}</h3>
              {satirlar(KAYNAKLAR.map(([ad, c]) => [ad, A(c)] as const), 'ha-dl ha-ot-kay')}
            </section>
          </div>
        ) : null}
      </div>
    </section>
  )
}
