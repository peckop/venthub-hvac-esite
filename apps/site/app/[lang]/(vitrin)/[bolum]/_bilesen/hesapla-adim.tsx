'use client'

import React from 'react'
import { PressureLoss } from '@/components/ds/data/basinc'
import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { CAPLAR, n } from '@/lib/hesaplayici/fan-secim'
import { alanYaz, mekanDegistir, MEKANLAR, dakikaOndalik, type MetinAlani } from './hesapla-durum'
import { IK, Yol } from './hesapla-ikon'
import { mekanAdi } from './hesapla-yazi'
import type { HesapBaglam } from './hesapla-tipler'

/**
 * Hesapla aracı girdi bölümü (TSR-311 dilim 2b; şartname HS2-15…HS2-34, HS2-85, HS2-89). Kaynak: çizim `app.jsx` satır 51-52 (Adim), 83-103, 192-193.
 * Metin yok: her yazı `h.A(...)` ile sözlükten gelir.
 */

/** Adım başlığı (HS2-17): son adımda açılır içerik yoktur ve `aria-expanded` verilmez. */
export function Adim({ no, ad, deger, acik, onAc, son, children }: { no: string; ad: string; deger: string; acik: boolean; onAc: () => void; son?: boolean; children?: React.ReactNode }) {
  return (
    <section className={'ha-adim' + (acik ? ' acik' : '')}>
      <button type="button" className="ha-adim-bas" aria-expanded={son ? undefined : acik} onClick={onAc}>
        <span className="ha-no">{no}</span>
        <span className="ha-adim-ad">{ad}</span>
        <b>{deger}</b>
        <Yol d={son || !acik ? IK.asagi : IK.yukari} b={18} k={2} />
      </button>
      {acik && children ? <div className="ha-adim-ic">{children}</div> : null}
    </section>
  )
}

/** Metin kutusu: ondalık nokta yerine virgül gösterilir; boş değer hata değildir; 0 ya da geçersiz sayıda alt hata (HS2-26). */
export function Alan({ h, k, et, birim, kay, sifir }: { h: HesapBaglam; k: MetinAlani; et: string; birim: string; kay?: { min: number; max: number; adim?: number }; sifir?: boolean }) {
  const v = h.s[k]
  const hata = v.trim() !== '' && !n(v) && !sifir ? h.A('ds.hesapla-sifir', { alan: et.replace(/[?:]\s*$/, '') }) : false
  return <TextField etiket={et} birim={birim} sayisal deger={v.replace('.', ',')} onDeger={(x) => h.koy((o) => alanYaz(o, k, x))} {...(kay ? { kaydirici: kay } : {})} hata={hata} />
}

/** Seçici: değer değişince seçili model sıfırlanır. */
export function Secici({ h, k, et, secenekler }: { h: HesapBaglam; k: MetinAlani; et: string; secenekler: ReadonlyArray<readonly [string, string]> }) {
  return <SelectField etiket={et} baslik={et} secenekler={secenekler.map(([d, a]) => ({ deger: d, ad: h.A(a) }))} secili={h.s[k]} onSec={(v) => h.koy((o) => alanYaz(o, k, v))} />
}

/** Hız uyarısı (HS2-32): hız > 8 m/s ise; yuvarlak kanalda "Ø{c} yap" bağlantısı. */
export function HizUyarisi({ h }: { h: HesapBaglam }) {
  if (!h.hizli) return null
  const { kan, oneriCap } = h
  return (
    <p className="ha-uyari">
      {h.A('ds.bk-hiz-uyari')}
      {oneriCap !== null && kan ? <> <button type="button" className="ha-bag" onClick={() => h.koyR(kan.id, { cap: String(oneriCap) })}>{h.A('ha.cap-yap', { cap: oneriCap })}</button></> : null}
    </p>
  )
}

/** Adım 1: mekân, ihtiyaç (HS2-20, 24, 25, 27, 28). */
export function Adim1({ h }: { h: HesapBaglam }) {
  const { A, s, I, Q, sade, f0, koy } = h
  const dk = !I.kay && I.d ? 60 / I.d : null
  const alanEt = s.mekan === 'ev' ? A('ha.alan-ev') : s.mekan === 'depo' ? A('ha.alan-depo') : A('ds.hesapla-alan')
  const kaynakli = I.M.debi !== undefined && s.yontem === 'kaynak'
  return (
    <>
      <div className="ha-mekan" role="radiogroup" aria-label={A('ha.mekan-soru')}>
        {MEKANLAR.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={s.mekan === id} data-etkin="secim" onClick={() => koy((x) => mekanDegistir(x, id))}>
            <Yol d={IK[id]} />
            {mekanAdi(A, id)}
          </button>
        ))}
      </div>
      {kaynakli ? (
        <div className="ha-kaynak">
          <b>{A('ha.kay-baslik', { ad: mekanAdi(A, s.mekan), debi: f0(I.M.debi) })}</b>
          <span>{A(sade ? 'ha.kay-sade' : 'ha.kay-muh')}</span>
          <span className="ha-kucuk">{A('ha.kay-kaynak', { kaynak: I.M.kaynak ?? '' })}</span>
          <Button tur="baglanti" onClick={() => koy({ yontem: 'degisim' })}>{A('ha.kay-kendim')}</Button>
        </div>
      ) : (
        <>
          <div className="ha-iki">
            <Alan h={h} k="alan" et={alanEt} birim="m²" kay={s.mekan === 'depo' ? { min: 5, max: 5000, adim: 5 } : { min: 5, max: 300, adim: 1 }} />
            <Alan h={h} k="yuk" et={A('ds.hesapla-yukseklik')} birim="m" kay={s.mekan === 'depo' ? { min: 2, max: 15, adim: 0.5 } : { min: 2, max: 6, adim: 0.1 }} />
          </div>
          <Alan h={h} k="deg" et={A('ds.hesapla-degisim')} birim="1/h" kay={{ min: 1, max: 20, adim: 1 }} />
          <p className="ha-not">
            {dk !== null && Q ? <><b>{A('ha.dk-cumle', { x: f0(dk, dakikaOndalik(dk)) }).split('**').join('')}</b>{' '}</> : null}
            {I.M.deg !== undefined && s.deg === I.M.deg ? A('ha.not-kaynak', { kaynak: I.M.kaynak ?? '' }) : I.M.debi !== undefined ? (
              <>{A('ha.not-kaynakli', { debi: f0(I.M.debi) })} <button type="button" className="ha-bag" onClick={() => koy({ yontem: 'kaynak', hDebi: '' })}>{A('ha.not-kullan')}</button></>
            ) : A('ha.not-degisir')}
          </p>
        </>
      )}
      {sade ? null : (
        <TextField
          etiket={A('ds.bk-hat-debi')} birim="m³/h" sayisal deger={s.hDebi} onDeger={(x) => koy((o) => alanYaz(o, 'hDebi', x))}
          yerTutucu={I.Qh ? f0(I.Qh) : ''} {...(I.Qh ? { aciklama: A('ha.hat-debi-ust', { q: f0(I.Qh) }) } : {})}
        />
      )}
    </>
  )
}

/** Adım 2: çıkış, kanal alanları (HS2-29…HS2-32). */
export function Adim2({ h }: { h: HesapBaglam }) {
  const { A, s, sade, kan, kanI, hs, f0, koy, koyR } = h
  const kanalAd = sade && s.cikis === 'kanal' ? A('ha.kanal-cap') : A('ds.bk-cap')
  const capSec = kan && kan.tip === 'yuvarlak'
    ? <SelectField etiket={kanalAd} baslik={kanalAd} secenekler={CAPLAR.map((c) => ({ deger: String(c), ad: 'Ø' + c + ' mm' }))} secili={kan.cap ?? ''} onSec={(v) => koyR(kan.id, { cap: v })} aranir={false} />
    : null
  const alanR = (k: 'boy' | 'dirsek', et: string, birim: string, kd: { min: number; max: number; adim: number }) => (
    <TextField etiket={et} birim={birim} sayisal deger={(kan?.[k] ?? '').replace('.', ',')} onDeger={(v) => { if (kan) koyR(kan.id, { [k]: v }) }} kaydirici={kd} />
  )
  const cikislar: ReadonlyArray<readonly ['kanal' | 'duvar', string, string]> = [['kanal', 'ha.cikis-kanal', 'ha.cikis-kanal-alt'], ['duvar', 'ha.cikis-duvar', 'ha.cikis-duvar-alt']]
  const kanHiz = hs.satir[kanI]?.hiz
  return (
    <>
      <div className="ha-cikis" role="radiogroup" aria-label={A('ha.cikis-soru')}>
        {cikislar.map(([id, a, b]) => (
          <button key={id} type="button" role="radio" aria-checked={s.cikis === id} data-etkin="secim" onClick={() => koy({ cikis: id, sec: null, tur: null })}>
            <Yol d={IK[id]} b={28} />
            <span><b>{A(a)}</b><small>{A(b)}</small></span>
          </button>
        ))}
      </div>
      {!kan ? <p className="ha-not">{A('ha.hat-bos')}</p> : s.cikis === 'duvar' ? (
        <>
          <div className="ha-iki">{capSec}</div>
          <p className="ha-not">{A('ha.duvar-not')}</p>
        </>
      ) : (
        <>
          <div className="ha-iki">
            {alanR('boy', sade ? A('ha.kanal-boy') : A('ds.bk-boy'), 'm', { min: 0, max: 60, adim: 0.5 })}
            {alanR('dirsek', sade ? A('ha.kanal-dirsek') : A('ds.bk-dirsek'), A('ha.birim-adet'), { min: 0, max: 12, adim: 1 })}
          </div>
          <div className="ha-iki">
            {capSec}
            {sade ? null : <div className="ha-olc"><span>{A('ha.kanal-hiz')}</span><b>{kanHiz ? f0(kanHiz, 1) + ' m/s' : '–'}</b></div>}
          </div>
        </>
      )}
      <HizUyarisi h={h} />
    </>
  )
}

/** Hava perdesi girdisi (HS2-85). */
export function PerdeGirdi({ h }: { h: HesapBaglam }) {
  const { A, sade } = h
  return (
    <>
      <h2 className="ha-h2">{A('hp.baslik')}</h2>
      <p className="ha-not">{sade ? A('ha.perde-not') : A('hp.alt')}</p>
      <div className="ha-iki">
        <Alan h={h} k="hpEn" et={A('hp.en')} birim="m" kay={{ min: 0.5, max: 10, adim: 0.1 }} />
        <Alan h={h} k="hpBoy" et={A('hp.boy')} birim="m" kay={{ min: 1.5, max: 6, adim: 0.1 }} />
      </div>
      <Secici h={h} k="hpUyg" et={sade ? A('ha.perde-uyg') : A('hp.uygulama')} secenekler={[['konfor', 'hp.u-konfor'], ['bocek', 'hp.u-bocek'], ['soguk', 'hp.u-soguk']]} />
      <Secici h={h} k="hpRuz" et={A('hp.ruzgar')} secenekler={[['yok', 'hp.r-yok'], ['hafif', 'hp.r-hafif'], ['orta', 'hp.r-orta'], ['siddetli', 'hp.r-siddetli']]} />
      <Secici h={h} k="hpTra" et={A('hp.trafik')} secenekler={[['dusuk', 'hp.t-dusuk'], ['orta', 'hp.t-orta'], ['yuksek', 'hp.t-yuksek']]} />
    </>
  )
}

/** Jet fan girdisi (HS2-89): kapasite ve trafik alanlarında 0 ve boş "hata" değildir. */
export function JetGirdi({ h }: { h: HesapBaglam }) {
  const { A, sade, s } = h
  return (
    <>
      <h2 className="ha-h2">{A('jf.baslik')}</h2>
      <p className="ha-not">{sade ? A('ha.jet-not') : A('jf.alt')}</p>
      <div className="ha-ust-uste">
        <Secici h={h} k="jfTip" et={A('jf.tip')} secenekler={[['otopark', 'jf.t-otopark'], ['tunel', 'jf.t-tunel']]} />
        <Secici h={h} k="jfMod" et={A('jf.mod')} secenekler={[['normal', 'jf.m-normal'], ['duman', 'jf.m-duman']]} />
      </div>
      <div className="ha-iki">
        <Alan h={h} k="jfBoy" et={A('jf.boy')} birim="m" kay={{ min: 10, max: 2000, adim: 5 }} />
        <Alan h={h} k="jfEn" et={A('jf.en')} birim="m" kay={{ min: 3, max: 200, adim: 1 }} />
      </div>
      <div className="ha-iki">
        <Alan h={h} k="jfYuk" et={A('jf.yukseklik')} birim="m" />
        <Alan h={h} k="jfKap" et={A(s.jfTip === 'tunel' ? 'jf.kapasite-tunel' : 'jf.kapasite')} birim={A('jf.birim-arac')} sifir />
      </div>
      <Alan h={h} k="jfTra" et={A('jf.trafik')} birim={A('jf.birim-trafik')} kay={{ min: 0, max: 6000, adim: 10 }} sifir />
    </>
  )
}

/** Hız uyarısı için yardımcı: hızı ≤ 8 yapan ilk daha büyük çap (HS2-32). Gövde `hizli` durumunda hesaplar. */
export function oneriCapBul(Q: number | null, kan: { tip: string; cap?: string | undefined } | undefined): number | null {
  if (!kan || kan.tip !== 'yuvarlak' || !Q) return null
  const mevcut = Number(kan.cap)
  return CAPLAR.find((c) => c > mevcut && PressureLoss.kanalKaybi({ debi: Q, cap: c }).hiz <= 8) ?? null
}
