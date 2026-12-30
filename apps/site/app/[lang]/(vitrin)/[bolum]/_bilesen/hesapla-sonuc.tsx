'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { CompareButton } from '@/components/ds/button/CompareButton'
import { QuoteRequestButton } from '@/components/ds/button/QuoteRequestButton'
import { FanEgri, FanEgriIsaret } from '@/components/ds/data/FanEgri'
import { UST } from '@/lib/hesaplayici/fan-secim'
import { yaklasikYaz, type JetHata, type JetOneri, type JetSonuc, type PerdeHata, type PerdeOneri, type PerdeSonuc } from '@/lib/hesaplayici/hesap'
import type { SecSatir } from '@/lib/hesaplayici/hesapla-sec'
import { dakikaOndalik, zenginParcala } from './hesapla-durum'
import type { EylemUrun, Eylemler } from './hesapla-eylem'
import { IK, Yol } from './hesapla-ikon'
import { modelAdresi, sorguluAdres } from './hesapla-ortak'
import type { HesapBaglam } from './hesapla-tipler'
import { ayirtParcalari, egriIsaretMetni, nedenCumle, odaAdi, tipAdi } from './hesapla-yazi'
import { YerTut, Yuva } from './hesapla-yuva'

/**
 * Hesapla aracı sonuç kartı (TSR-311 dilim 2b; şartname HS2-51…HS2-59, HS2-86…HS2-90). Kaynak: çizim `app.jsx` satır 153-175.
 * Yalnız sunum: hesap `lib/hesaplayici/` ve uçtan gelen satırlardır. Metin yok: her yazı sözlükten (`h.A`).
 */

/** Model adının başındaki üretici adı çizimde kırpılır (kart dar). */
export const kisaAd = (s: string): string => s.replace(/^Vortice /, '')

/** `**kalın**` işaretli sözlük cümlesini çizer (çift sayılı parça düz, tek sayılı kalın). */
export function Zengin({ s }: { s: string }) {
  return <>{zenginParcala(s).map((p, i) => (i % 2 === 1 ? <b key={i}>{p}</b> : <React.Fragment key={i}>{p}</React.Fragment>))}</>
}

/** Model fotoğrafı; yoksa ya da yüklenemezse fan ikonu. `key={foto}` ile çağrılır (adres değişince hata durumu sıfırlanır). */
export function Foto({ foto, b = 'orta' }: { foto?: string | undefined; b?: 'orta' | 'buyuk' | 'kucuk' }) {
  const [hata, setHata] = React.useState(false)
  const boy = b === 'buyuk' ? 40 : 28
  return (
    <span className={'ha-foto ha-foto-' + b}>
      {foto && !hata ? <img src={foto} alt="" width={160} height={120} loading="lazy" onError={() => setHata(true)} /> : <span className="ha-foto-yok"><Yol d={IK.fan} b={boy} /></span>}
    </span>
  )
}

const ACIK: Readonly<Record<string, string>> = { 'm³/h': 'ha.acik-debi', Pa: 'ha.acik-basinc', 'm/s': 'ha.acik-hiz' }

/** İki büyük sayı (HS2-52). Sade'de altında kısa açıklama. */
export function Buyuk({ h, L }: { h: HesapBaglam; L: ReadonlyArray<readonly [string, string, string]> }) {
  return (
    <div className="ha-buyuk">
      {L.map(([e, d, b]) => (
        <div key={e}>
          <span>{e}</span>
          <b>{d}<small>{b}</small></b>
          {ACIK[b] ? <em className={h.sade ? undefined : 'ha-yuva-gizli'} aria-hidden={h.sade ? undefined : true}>{h.A(ACIK[b])}</em> : null}
        </div>
      ))}
    </div>
  )
}

function Tablo({ L }: { L: ReadonlyArray<readonly [string, string]> }) {
  return <dl className="ha-dl">{L.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
}

/** Teklif listesine ekle + karşılaştır (HS2-58). `adet` > 1 ise etiket "{n} adet teklif listesine ekle". */
function Eylem({ h, e, u, adet = 1 }: { h: HesapBaglam; e: Eylemler; u: EylemUrun; adet?: number }) {
  return (
    <div className="ha-eylem">
      <QuoteRequestButton
        boyut="etiket" tam metin={h.metin} listede={e.listede(u.sku)} urunAd={u.ad}
        {...(u.foto === undefined ? {} : { foto: u.foto })} {...(adet > 1 ? { etiket: h.A('ha.n-adet-ekle', { n: adet }) } : {})}
        onClick={() => e.ekle(u, adet)}
      />
      <CompareButton boyut="etiket" metin={h.metin} secili={e.kiyasta(u.sku)} urunAd={u.ad} onClick={() => e.kiyasla(u)} />
    </div>
  )
}

function AltBag({ h, u, teklif }: { h: HesapBaglam; u: EylemUrun | null; teklif: boolean }) {
  return (
    <div className="ha-altbag">
      {u?.href ? <Button tur="baglanti" href={u.href}>{h.A('ha.modeli-ac')}</Button> : <span />}
      {teklif ? <Button tur="baglanti" href={sorguluAdres(h.teklifHref, { ihtD: h.Q ? String(h.Q) : undefined, ihtP: h.P ? String(h.P) : undefined })}>{h.A('ds.bk-teklif-iste')}</Button> : null}
    </div>
  )
}

/** Seçili model bandı (HS2-54, 86, 90): foto, etiket, ad, ek satır(lar). */
function Secili({ foto, etiket, ad, ince, ek }: { foto?: string | undefined; etiket: string; ad: string; ince?: string; ek: React.ReactNode }) {
  return (
    <div className="ha-secili">
      <Foto key={foto ?? ''} foto={foto} b="buyuk" />
      <div>
        <small>{etiket}</small>
        <b>{ad}</b>
        {ince ? <small>{ince}</small> : null}
        <span>{ek}</span>
      </div>
    </div>
  )
}

/** Fan aracı sonucu (HS2-52…HS2-59). */
export function FanSonuc({ h, e, secO, ilkMi }: { h: HesapBaglam; e: Eylemler; secO: SecSatir | null; ilkMi: boolean }) {
  const { A, f0, Q, P, I, s, sade } = h
  const dk = !I.kay && I.d ? 60 / I.d : null
  const dkYazi = dk !== null && !s.hDebi ? A('ha.cumle-dk', { x: f0(dk, dakikaOndalik(dk)) }) : ''
  /* Sade ve Mühendis cümleleri aynı yuvada üst üste: geçişte sonuç kartının altı yer değiştirmez (HS2-10, TSR-319). */
  const cumle = !Q
    ? A('ha.cumle-bos', { iht: h.ihtMetin })
    : <Yuva
      sade={sade}
      sadeIcerik={<Zengin s={A('ha.cumle-sade', { oda: odaAdi(A, s.mekan), q: f0(Q), dk: dkYazi })} />}
      muhIcerik={<>{I.kay || s.hDebi ? '' : `${f0(I.V, 1)} m³ × ${f0(I.d, I.d !== null && I.d % 1 ? 1 : 0)} 1/h · `}{A('ds.bk-nokta', { q: f0(Q) })}</>}
    />
  const u: EylemUrun | null = secO ? { sku: secO.sku, ad: kisaAd(secO.ad), foto: secO.gorsel, href: modelAdresi(secO.href, Q, P) } : null
  const uymaz = !secO ? null
    : s.cikis === 'duvar' ? (secO.tip === 'duvar' ? null : A('ha.uyari-duvar-degil', { tip: tipAdi(A, secO) }))
      : secO.tip === 'duvar' ? A('ha.uyari-duvar-tipi') : null
  const teklifAdres = sorguluAdres(h.teklifHref, { ihtD: Q ? String(Q) : undefined, ihtP: Q ? String(P) : undefined })
  return (
    <>
      <Buyuk h={h} L={[[A('t.debi'), Q ? f0(Q) : '–', 'm³/h'], [A('ha.sonuc-basinc'), Q ? f0(P) : '–', 'Pa']]} />
      <p className="ha-cumle" aria-live="polite">{cumle}</p>
      {secO && u ? (
        <>
          <Secili
            foto={secO.gorsel} etiket={A(secO.r > UST ? 'ha.sec-yakin-buyuk' : ilkMi ? 'ha.sec-onerilen' : 'ha.sec-sectiginiz')} ad={u.ad}
            ince={ayirtParcalari(A, f0, secO).slice(0, secO.agiz ? 2 : 1).join(' · ')} ek={<Yuva sade={sade} sadeIcerik={nedenCumle(A, f0, true, secO)} muhIcerik={nedenCumle(A, f0, false, secO)} />}
          />
          {uymaz ? <p className="ha-uyari">{uymaz}</p> : null}
          <div className="ha-grafik">
            <FanEgri
              kademeler={secO.kademeler} secili={secO.i} Q={Q ?? 0} P={P} calisma={{ q: secO.q, p: secO.p }} boy={h.mob ? 190 : 168} fmt={f0}
              metin={{ etiket: A('ha.egri-etiket', { q: f0(secO.q), p: f0(secO.p) }), birimDebi: 'm³/h', birimBasinc: 'Pa' }}
            />
            <Yuva sade={sade} sadeIcerik={<FanEgriIsaret metin={egriIsaretMetni(A)} sade />} muhIcerik={<FanEgriIsaret metin={egriIsaretMetni(A)} />} />
            <YerTut gorunur={sade}><p className="ha-not">{A('ha.egri-not')}</p></YerTut>
          </div>
          <Eylem h={h} e={e} u={u} />
          <AltBag h={h} u={u} teklif />
        </>
      ) : Q ? (
        <>
          <p className="ha-not">{A('ha.sec-egri-yok')}</p>
          <QuoteRequestButton boyut="etiket" tam metin={h.metin} etiket={A('ds.bk-teklif-iste')} eklendiGoster={false} onClick={() => e.ac(teklifAdres)} />
        </>
      ) : null}
    </>
  )
}

/** Perde ve jet satırının model bilgisi (ad kısa, foto ve adres ürün okumasından). */
export function urunBilgisi(urunler: HesapBaglam['urunler'], sku: string): EylemUrun {
  const b = urunler[sku]
  return { sku, ad: kisaAd(b?.ad ?? sku), foto: b?.foto, href: b?.href }
}

/** Hava perdesi sonucu (HS2-86…HS2-88). */
export function PerdeSonucu({ h, e, PY, PO, sec }: { h: HesapBaglam; e: Eylemler; PY: PerdeSonuc | PerdeHata; PO: PerdeOneri; sec: string | null }) {
  const { A, f0, sade, dil } = h
  if (PY.hata !== undefined) return <p className="ha-cumle">{A(PY.hata)}</p>
  const y = PY.yaklasik
  const L = PO.liste
  const pS = L.find((m) => m.sku === sec) ?? L[0]
  const yeter = A('hp.y-' + PY.yeterlilik)
  const u = pS ? urunBilgisi(h.urunler, pS.sku) : null
  const loc = dil === 'EN' ? 'en-GB' : 'tr-TR'
  return (
    <>
      <Buyuk h={h} L={[[A('t.debi'), yaklasikYaz(y.debi, f0(PY.debi)), 'm³/h'], [A('hp.cikis'), yaklasikYaz(y.cikisHiz, f0(PY.cikisHiz, 1)), 'm/s']]} />
      <p className="ha-cumle" aria-live="polite">
        <Yuva
          sade={sade}
          sadeIcerik={<Zengin s={A('ha.perde-cumle', { zemin: f0(PY.zeminHiz, 2), min: f0(PY.zeminMin, 1), sonuc: yeter.toLocaleLowerCase(loc) })} />}
          muhIcerik={<Zengin s={A('ha.perde-muh', { zemin: f0(PY.zeminHiz, 2), min: f0(PY.zeminMin, 1), hedef: f0(PY.zeminHedef, 2), sonuc: yeter })} />}
        />
      </p>
      {pS && u ? (
        <Secili foto={u.foto} etiket={A(pS === L[0] ? 'ha.sec-yakin-uygun' : 'ha.sec-sectiginiz')} ad={(pS.n > 1 ? pS.n + ' × ' : '') + u.ad} ek={A('ha.perde-secili', { q: f0(pS.toplamDebi), v: f0(pS.cikisHiz, 1) })} />
      ) : <p className="ha-not">{A(PO.yok ?? 'hp.oner-hiz')}</p>}
      {sade ? null : (
        <Tablo L={[
          [A('hp.zemin', { h: f0(PY.zeminHedef, 2), m: f0(PY.zeminMin, 1) }), yaklasikYaz(y.zeminHiz, f0(PY.zeminHiz, 2) + ' m/s')],
          [A('hp.guc'), yaklasikYaz(y.guc, f0(PY.guc) + ' W')],
          [A('hp.nozul-en'), f0(PY.nozulEn * 1000) + ' mm'],
          [A('hp.nozul-der'), yaklasikYaz(y.nozulDerinlik, f0(PY.nozulDerinlik) + ' mm')],
          [A('hp.yeterlilik'), yaklasikYaz(y.yeterlilik, yeter)],
        ]} />
      )}
      {PY.uyari.map((k) => <p key={k} className="ha-uyari">{A(k)}</p>)}
      <p className="ha-not">{A('hs.yaklasik-not')}</p>
      {pS && u ? (
        <>
          <Eylem h={h} e={e} u={u} adet={pS.n} />
          <AltBag h={h} u={u} teklif={false} />
        </>
      ) : null}
    </>
  )
}

/** Jet fan sonucu (HS2-90). */
export function JetSonucu({ h, e, J, JO, sec }: { h: HesapBaglam; e: Eylemler; J: JetSonuc | JetHata; JO: JetOneri; sec: string | null }) {
  const { A, f0, sade } = h
  if (J.hata !== undefined) return <p className="ha-cumle">{A(J.hata)}</p>
  const y = J.yaklasik
  const L = JO.liste
  const jS = L.find((m) => m.sku === sec) ?? L[0]
  const tun = J.girdi.tip === 'tunel'
  const u = jS ? urunBilgisi(h.urunler, jS.sku) : null
  return (
    <>
      <Buyuk h={h} L={[[A('jf.debi'), yaklasikYaz(y.debi, f0(J.debi)), 'm³/h'], [sade ? A('jf.baslik') : A('jf.itki'), sade ? (jS ? f0(jS.n) : '–') : yaklasikYaz(y.itki, f0(J.itki, 1)), sade ? A(jS && jS.n === 1 ? 'ha.birim-adet-tek' : 'ha.birim-adet') : 'N']]} />
      <p className="ha-cumle" aria-live="polite">
        <Yuva
          sade={sade}
          sadeIcerik={<Zengin s={A(tun ? 'ha.jet-cumle-tunel' : 'ha.jet-cumle-otopark', { debi: yaklasikYaz(y.debi, f0(J.debi)), n: jS ? jS.n : '–' })} />}
          muhIcerik={<>{A('jf.belirleyen')}: <b>{A('jf.b-' + J.belirleyen)}</b></>}
        />
      </p>
      {jS && u ? (
        <Secili foto={u.foto} etiket={A(jS === L[0] ? 'ha.sec-en-az' : 'ha.sec-sectiginiz')} ad={jS.n + ' × ' + u.ad} ek={A('jf.oner-n', { t: f0(jS.itki), s: jS.sinif })} />
      ) : <p className="ha-not">{A(JO.yok ?? 'jf.oner-yok')}</p>}
      {sade ? null : (
        <Tablo L={[
          [A('jf.hacim'), f0(J.hacim) + ' m³'],
          [A('jf.debi-co'), yaklasikYaz(y.debiCo, f0(J.debiCo) + ' m³/h')],
          [A('jf.arac'), yaklasikYaz(y.aracSayisi, f0(J.aracSayisi, 1))],
          [A('jf.ach'), yaklasikYaz(y.ach, f0(J.ach, 1) + ' 1/h')],
          [A('jf.hiz'), yaklasikYaz(y.hiz, f0(J.hiz, 2) + ' m/s')],
          ...(tun ? [] : [[A('jf.ana-fan'), yaklasikYaz(y.debi, f0(J.anaFanDebi) + ' m³/h')] as const]),
        ]} />
      )}
      {J.uyari.map((k) => <p key={k} className="ha-uyari">{A(k)}</p>)}
      <p className="ha-not">{sade ? null : A('hs.yaklasik-not') + ' '}{A('jf.cfd')}</p>
      {jS && u ? (
        <>
          <Eylem h={h} e={e} u={u} adet={jS.n} />
          <AltBag h={h} u={u} teklif={false} />
        </>
      ) : null}
    </>
  )
}
