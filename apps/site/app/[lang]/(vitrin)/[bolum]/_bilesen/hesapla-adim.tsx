'use client'

import React from 'react'
import { PressureLoss } from '@/components/ds/data/basinc'
import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { CAPLAR, n, type HatSonucu } from '@/lib/hesaplayici/fan-secim'
import { GRES, MEKAN_TURLERI } from '@/lib/hesaplayici/hat-veri'
import { ondalikHane, SINIR, SINIR_ALT, sinirAltinda, sinirAsti, type SinirAlani, type SinirAltAlani } from '@/lib/hesaplayici/hesapla-sinir'
import { girdiYaz, MEVSIMLER, PERDE_CEPHELERI, type HatSatiri } from '@/lib/hesaplayici/hesap'
import { YANGIN_GUCLERI } from '@/lib/hesaplayici/tunel'
import { alanYaz, KULLANIMLAR, kullanimDegistir, mekanDegistir, MEKANLAR, dakikaOndalik, type MetinAlani } from './hesapla-durum'
import { IK, Yol } from './hesapla-ikon'
import { hatOzeti, hizYaz, mekanAdi } from './hesapla-yazi'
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
  /* TSR-330: üst sınırı aşan değer kırpılmaz; "En çok …" yazılır, hesap o girdiyle yapılmaz (hesapla-sinir.ts) */
  const asti = k in SINIR && sinirAsti(k as SinirAlani, v)
  /* TSR-334: alt sınır (yalnız perde girdileri) aynı kuralla "En az …" yazar */
  const alt = k in SINIR_ALT && sinirAltinda(k as SinirAltAlani, v) ? SINIR_ALT[k as SinirAltAlani] : null
  const hata = asti ? h.A('ha.sinir', { sinir: h.f0(SINIR[k as SinirAlani]), birim }) : alt !== null ? h.A('ha.sinir-alt', { sinir: h.f0(alt, ondalikHane(alt)), birim }) : v.trim() !== '' && !n(v) && !sifir ? h.A('ds.hesapla-sifir', { alan: et.replace(/[?:]\s*$/, '') }) : false
  return <TextField etiket={et} birim={birim} sayisal deger={girdiYaz(v, h.dil)} onDeger={(x) => h.koy((o) => alanYaz(o, k, x))} {...(kay ? { kaydirici: kay } : {})} hata={hata} />
}

/** Seçici: değer değişince seçili model sıfırlanır. */
export function Secici({ h, k, et, secenekler }: { h: HesapBaglam; k: MetinAlani; et: string; secenekler: ReadonlyArray<readonly [string, string]> }) {
  return <SelectField etiket={et} baslik={et} secenekler={secenekler.map(([d, a]) => ({ deger: d, ad: h.A(a) }))} secili={h.s[k]} onSec={(v) => h.koy((o) => alanYaz(o, k, v))} />
}

/** Hız uyarısı (HS2-32, HS2-127): hız satırın sınırını aşıyorsa; yuvarlak kanalda "Ø{c} yap" bağlantısı. */
export function HizUyarisi({ h }: { h: HesapBaglam }) {
  if (h.hizli === null) return null
  const { satir, hiz, sinir, cap } = h.hizli
  return (
    <p className="ha-uyari">
      {h.A('ha.pay-hiz-asim', { v: h.f0(hiz, 1), s: hizYaz(h.f0, sinir) })}
      {cap !== null ? <> <button type="button" className="ha-bag" onClick={() => h.koyR(satir.id, { cap: String(cap) })}>{h.A('ha.cap-yap', { cap })}</button></> : null}
    </p>
  )
}

/** Hattın uyarıları (TSR-336): hız, yetmeyen çap, gres kanalında yağ birikimi. Menfezin ses ve tablo uyarısı her zaman görünen menfez sonucundadır (`hesapla-hat-cubugu.tsx`). */
export function HatUyarilari({ h }: { h: HesapBaglam }) {
  const { A, agac, kanI, hs, s } = h, hiz = hs.satir[kanI]?.hiz ?? null
  const L = [
    agac && !agac.yeter ? A('ha.uy-cap') : null,
    s.cikis === 'kanal' && MEKAN_TURLERI[s.kullanim].gres && hiz !== null && hiz < GRES.enAz ? A('ha.uy-gres', { s: hizYaz(h.f0, GRES.enAz) }) : null,
  ].filter((x): x is string => x !== null)
  return <><HizUyarisi h={h} />{L.map((x) => <p key={x} className="ha-uyari">{x}</p>)}</>
}

/** Adım 1: mekân, ihtiyaç (HS2-20, 24, 25, 27, 28). */
export function Adim1({ h }: { h: HesapBaglam }) {
  const { A, s, I, Q, f0, koy } = h
  const dk = !I.kay && I.d ? 60 / I.d : null
  const alanEt = s.mekan === 'ev' ? A('ha.alan-ev') : s.mekan === 'depo' ? A('ha.alan-depo') : A('ds.hesapla-alan')
  const kaynakli = I.M.debi !== undefined && s.yontem === 'kaynak', kullanimlar = KULLANIMLAR[s.mekan]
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
      {kullanimlar.length > 1 ? (
        <SelectField
          etiket={A('ha.kullanim')} baslik={A('ha.kullanim')} secili={s.kullanim}
          secenekler={kullanimlar.map((k) => ({ deger: k, ad: A(s.mekan === 'mutfak' && k === 'konut' ? 'ha.kul-ev-mutfagi' : 'ha.kul-' + k) }))}
          onSec={(v) => { const k = kullanimlar.find((x) => x === v); if (k) koy((x) => kullanimDegistir(x, k)) }}
        />
      ) : null}
      {s.yontem === 'davlumbaz' ? (
        <>
          <Alan h={h} k="hDebi" et={A('ha.dav-debi')} birim="m³/h" kay={{ min: 100, max: 10000, adim: 50 }} />
          <p className="ha-not">{A('ha.dav-not', { a: hizYaz(f0, GRES.alt), b: hizYaz(f0, GRES.ust) })}</p>
        </>
      ) : kaynakli ? (
        <div className="ha-kaynak">
          <b>{A('ha.kay-baslik', { ad: mekanAdi(A, s.mekan), debi: f0(I.M.debi) })}</b>
          <span>{A('ha.kay-sade')}</span>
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
    </>
  )
}

/** Adım 2: çıkış, kanal alanları (HS2-29…HS2-32). */
export function Adim2({ h }: { h: HesapBaglam }) {
  const { A, s, kan, agac, koy, koyR, detayGit } = h
  const capSec = kan && kan.tip === 'yuvarlak'
    ? <SelectField etiket={A('ds.bk-cap')} baslik={A('ds.bk-cap')}secenekler={CAPLAR.map((c) => ({ deger: String(c), ad: 'Ø' + c + ' mm' }))} secili={kan.cap ?? ''} onSec={(v) => koyR(kan.id, { cap: v })} aranir={false} />
    : null
  const cikislar: ReadonlyArray<readonly ['kanal' | 'duvar', string, string]> = [['kanal', 'ha.cikis-kanal', 'ha.cikis-kanal-alt'], ['duvar', 'ha.cikis-duvar', 'ha.cikis-duvar-alt']]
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
        <p className="ha-not">{agac && h.Q ? <><b data-ha="hat-ozeti">{hatOzeti(A, agac, kan).join(' · ')}.</b>{' '}</> : null}{A('ha.adim2-detay')}{' '}<button type="button" className="ha-bag" onClick={(e) => detayGit(e.detail === 0)}>{A('ha.detay-secim')}</button></p>
      )}
      <HatUyarilari h={h} />
    </>
  )
}

/** Hava perdesi girdisi (HS2-85, TSR-338): ölçü, iki sıcaklık, cephenin rüzgâra açıklığı, tasarım rüzgârı, ısıtma. Sıcaklıkta 0 ve eksi değer hata değildir. */
export function PerdeGirdi({ h }: { h: HesapBaglam }) {
  const { A } = h
  return (
    <>
      <h2 className="ha-h2">{A('hp.baslik')}</h2>
      <p className="ha-not">{A('ha.perde-not')}</p>
      <div className="ha-iki">
        <Alan h={h} k="hpEn" et={A('hp.en')} birim="m" kay={{ min: SINIR_ALT.hpEn, max: SINIR.hpEn, adim: 0.1 }} />
        <Alan h={h} k="hpBoy" et={A('hp.boy')} birim="m" kay={{ min: SINIR_ALT.hpBoy, max: SINIR.hpBoy, adim: 0.1 }} />
      </div>
      <div className="ha-iki">
        <Alan h={h} k="hpIc" et={A('ha.perde-ic')} birim="°C" kay={{ min: SINIR_ALT.hpIc, max: SINIR.hpIc, adim: 1 }} sifir />
        <Alan h={h} k="hpDis" et={A('ha.perde-dis')} birim="°C" kay={{ min: SINIR_ALT.hpDis, max: SINIR.hpDis, adim: 1 }} sifir />
      </div>
      <p className="ha-not">{A('ha.perde-sicaklik-not')}</p>
      <Secici h={h} k="hpCep" et={A('ha.perde-cephe')} secenekler={PERDE_CEPHELERI.map((c) => [c, 'ha.perde-c-' + c] as const)} />
      <Alan h={h} k="hpVw" et={A('ha.perde-vw')} birim="m/s" kay={{ min: SINIR_ALT.hpVw, max: SINIR.hpVw, adim: 0.5 }} sifir />
      <Secici h={h} k="hpIsi" et={A('ha.perde-isitma')} secenekler={[['yok', 'ha.perde-isitmasiz'], ['var', 'ha.perde-isitmali']]} />
    </>
  )
}

/** Jet fan girdisi (HS2-89, TSR-340): kapasite, trafik ve karşı basınçta 0 ve boş "hata" değildir. Otoparkta hareket payı ve mevsim, tünelde trafik, karşı basınç ve (dumanda) yangın gücü sorulur. */
export function JetGirdi({ h }: { h: HesapBaglam }) {
  const { A, s } = h, tunel = s.jfTip === 'tunel'
  return (
    <>
      <h2 className="ha-h2">{A('jf.baslik')}</h2>
      <p className="ha-not">{A('ha.jet-not')}</p>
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
        <Alan h={h} k="jfKap" et={A(tunel ? 'jf.kapasite-tunel' : 'jf.kapasite')} birim={A('jf.birim-arac')} sifir />
      </div>
      {tunel ? (
        <>
          <Alan h={h} k="jfTra" et={A('jf.trafik')} birim={A('jf.birim-trafik')} kay={{ min: 0, max: SINIR.jfTra, adim: 10 }} sifir />
          {s.jfMod === 'duman' ? (
            <>
              <SelectField
                etiket={A('ha.jet-guc')} baslik={A('ha.jet-guc')} secili={s.jfGuc} secenekler={YANGIN_GUCLERI.map((g) => ({ deger: String(g.MW), ad: h.f0(g.MW) + ' MW' }))}
                onSec={(v) => h.koy((o) => alanYaz(o, 'jfGuc', v))}
              />
              <p className="ha-not">{A('ha.jet-guc-not')}</p>
            </>
          ) : null}
          <Alan h={h} k="jfKarsi" et={A('ha.jet-karsi')} birim="Pa" sifir />
          <p className="ha-not">{A('ha.jet-karsi-not')}</p>
        </>
      ) : (
        <>
          <Alan h={h} k="jfPay" et={A('ha.ot-pay')} birim="%" kay={{ min: SINIR_ALT.jfPay, max: SINIR.jfPay, adim: 1 }} />
          <p className="ha-not">{A('ha.ot-pay-not')}</p>
          <Secici h={h} k="jfMev" et={A('ha.ot-mevsim')} secenekler={MEVSIMLER.map((m) => [m, 'ha.ot-m-' + m] as const)} />
          <p className="ha-not">{A('ha.ot-salim-not')}</p>
        </>
      )}
    </>
  )
}

/** Sınırını aşan ilk hat satırı ve hızı sınıra indiren ilk daha büyük çap (HS2-32, HS2-127). Çapı elle verilmeyen ara kanala çap önerilmez. */
export function hizliBul(hat: readonly HatSatiri[], hs: HatSonucu, Q: number | null): HesapBaglam['hizli'] {
  const i = hs.satir.findIndex((x) => x.hizli), satir = hat[i], x = hs.satir[i]
  if (!satir || !x || x.hiz === null || !Q) return null
  const cap = satir.tip === 'yuvarlak' && satir.pa === undefined ? CAPLAR.find((c) => c > Number(satir.cap) && PressureLoss.kanalKaybi({ debi: satir.debi ?? Q, cap: c }).hiz <= x.sinir) ?? null : null
  return { satir, hiz: x.hiz, sinir: x.sinir, cap }
}
