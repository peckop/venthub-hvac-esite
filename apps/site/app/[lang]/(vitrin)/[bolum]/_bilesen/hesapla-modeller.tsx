'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { CompareButton } from '@/components/ds/button/CompareButton'
import { QuoteRequestButton } from '@/components/ds/button/QuoteRequestButton'
import { FanEgri } from '@/components/ds/data/FanEgri'
import { Chip } from '@/components/ds/surface/Chip'
import { UST } from '@/lib/hesaplayici/fan-secim'
import { P_AZAMI, Q_AZAMI } from '@/lib/hesaplayici/hesapla-sec'
import type { JetOneri, PerdeOneri } from '@/lib/hesaplayici/hesap'
import type { SecSatir } from '@/lib/hesaplayici/hesapla-sec'
import { HizUyarisi } from './hesapla-adim'
import type { EylemUrun, Eylemler } from './hesapla-eylem'
import { fanSinirAsimi } from './hesapla-durum'
import type { Oneri } from './hesapla-oneri'
import { modelAdresi, sorguluAdres } from './hesapla-ortak'
import type { HesapBaglam } from './hesapla-tipler'
import { ayirtParcalari, buyukHarf, icinMetni, kartCumle, kosulluYazi, mekanKaydiYok } from './hesapla-yazi'
import { Foto, kisaAd, urunBilgisi } from './hesapla-sonuc'
import { useSabitBoy } from './hesapla-sabit-boy'

/**
 * Hesapla aracı model bölümü (TSR-311 dilim 2b; şartname HS2-68…HS2-84). Kaynak: çizim `app.jsx` satır 137-149.
 * Fan önerisi `/api/hesapla-sec` yanıtından gelir (sınırlı özet); perde ve jet önerisi sayfadaki saf hesaptan. Metin yok: her yazı sözlükten.
 */

interface SatirProps {
  h: HesapBaglam
  e: Eylemler
  u: EylemUrun
  marka?: string | undefined
  seri?: string | undefined
  alt: string
  not?: string
  orta: React.ReactNode
  on: boolean
  onSec: () => void
  adet?: number
}

/** Model kartı (HS2-78): seçme düğmesi (foto, yazılar, küçük eğri ya da adet) + eylemler. */
function ModelSatiri({ h, e, u, marka, seri, alt, not, orta, on, onSec, adet = 1 }: SatirProps) {
  const { A } = h
  return (
    <article className={'ha-model' + (on ? ' on' : '')}>
      <button type="button" className="ha-model-sec" aria-pressed={on} aria-label={A(on ? 'ha.model-aria-var' : 'ha.model-aria-yok', { ad: u.ad })} onClick={onSec}>
        <Foto key={u.foto ?? ''} foto={u.foto} />
        <span className="ha-model-yz">
          <b>{u.ad}</b>
          <small>{[marka, seri].filter(Boolean).join(' · ')}</small>
          <span>{alt}</span>
          {not ? <small className="ha-ince">{not}</small> : null}
        </span>
        {orta}
      </button>
      <span className="ha-model-ey">
        <QuoteRequestButton
          metin={h.metin} listede={e.listede(u.sku)} urunAd={u.ad} {...(u.foto === undefined ? {} : { foto: u.foto })} onClick={() => e.ekle(u, adet)}
        />
        <CompareButton metin={h.metin} secili={e.kiyasta(u.sku)} urunAd={u.ad} onClick={() => e.kiyasla(u)} />
        {u.href ? <Button tur="baglanti" href={u.href}>{A('ha.modeli-ac')}</Button> : null}
      </span>
    </article>
  )
}

const ASAMA_SATIR = 5
const ASAMA_SATIR_TELEFON = 4

/** Fan modelleri ("Size uygun fanlar"): başlık, tür çipleri, boş durum, kartlar, notlar (HS2-69…HS2-81). */
export function FanModelleri({ h, e, oneri, sec, onSec }: { h: HesapBaglam; e: Eylemler; oneri: Oneri; sec: string | null; onSec: (sku: string) => void }) {
  const { A, f0, s, I, Q, koy, mob } = h
  const yanit = oneri.veri?.yanit ?? null
  /* TSR-333: girdi ya da hat değişince yeni öneri gelene dek eski öneri gösterilmez; yerinde sabit boylu bekleme hâli durur. */
  const bekliyor = Q !== null && oneri.durum === 'yukleniyor'
  const { ref: govdeRef, boy } = useSabitBoy<HTMLElement>(!bekliyor && oneri.durum !== 'hata')
  const icin = icinMetni(A, I.M.kul)
  /* URN-443: ticari davlumbazda uygun model yoksa uç "yedek" (en yakın üç) döndürür; yağlı hava için belgesiz yedek önerilmez: yedek de boş sayılır, "teklif isteyin" ekranı çıkar. */
  const davlumbazBos = s.kullanim === 'ticari-mutfak' && yanit !== null && (yanit.yedek || yanit.satirlar.length === 0)
  const satirlar = davlumbazBos ? [] : yanit?.satirlar ?? []
  const uygun = yanit !== null && !yanit.yedek && satirlar.length > 0
  const yedek = yanit !== null && yanit.yedek ? satirlar : []
  const secO: SecSatir | null = satirlar.find((o) => o.sku === sec) ?? satirlar[0] ?? null
  const turler = yanit?.turler ?? []
  const turOk = s.tur && turler.some((t) => t.d === s.tur) ? s.tur : null
  const nUy = yanit === null ? 0 : turOk ? yanit.nModel : yanit.say.nUygun
  const gorunen = s.hepsi ? satirlar : satirlar.slice(0, mob ? ASAMA_SATIR_TELEFON : ASAMA_SATIR)
  /* Kaydı olmayan seriler de listelenir (elenmez): "yalnız ... gösterdiği seriler" cümlesi yanlış olur, altta "üretici kaydı yok" notu var. */
  const kayitsizVar = (yanit?.say.kayitsiz ?? 0) > 0 || satirlar.some((o) => o.kayitYok)
  const hepsiKos = satirlar.length > 0 && satirlar.every((o) => kosulluYazi(A, o, icin) !== null)
  const toplamNot = yanit === null || !Q ? '' : [
    yanit.say.nSinir ? A('ha.sinirda', { n: yanit.say.nSinir }) : null,
    yanit.say.buyuk ? A('ha.buyuk', { n: yanit.say.buyuk }) : null,
    yanit.say.egrisiz ? A('ha.egrisiz', { n: yanit.say.egrisiz }) : null,
    yanit.say.kisa ? A('ha.kisa', { n: yanit.say.kisa }) : null,
    yanit.say.kayitsiz ? A('ha.kayitsiz', { n: yanit.say.kayitsiz }) : null,
  ].filter((x): x is string => x !== null).join(' ')
  const kan = h.kan
  const dahaDar = yanit?.dahaDar ?? null
  const baslikYazi = A(uygun ? 'ha.m-baslik-sade' : 'ha.adim-fan')
  const ozet = !Q ? h.ihtMetin : bekliyor ? A('ha.araniyor') : oneri.durum === 'hata' ? '\u00A0' : uygun && yanit ? <>{A('ha.m-ozet', { n: f0(nUy), s: turOk ? yanit.nSeri : satirlar.length })} <span>{A('ha.m-ozet-alt')}</span></> : A('ha.m-yok')
  return (
    <section ref={govdeRef} className="ha-modeller" id="ha-modeller" {...(boy === undefined ? {} : { style: { minHeight: boy } })}>
      <div className="ha-mod-bas">
        <h2 className="ha-h2">{baslikYazi}</h2>
        <p {...(bekliyor ? { role: 'status' } : {})}>{ozet}</p>
      </div>
      <div className="ha-mod-govde">
      {turler.length > 1 && yanit ? (
        <div className="ha-cip">
          {[{ d: null as string | null, ad: A('ha.tumu'), n: yanit.say.nUygun }, ...turler].map((t) => (
            <Chip key={t.d ?? 'hepsi'} secili={turOk === t.d} onClick={() => koy({ tur: t.d, sec: null, hepsi: false })}>{t.ad + ' ' + t.n}</Chip>
          ))}
        </div>
      ) : null}
      {fanSinirAsimi(s) ? <div className="ha-bos" role="alert"><span>{A('ha.debi-sinir', { q: f0(Q_AZAMI), p: f0(P_AZAMI) })}</span></div> : null}
      {Q && oneri.durum === 'hata' ? (
        <div className="ha-bos" role="alert">
          <span>{A('ha.yuklenemedi')}</span>
          <Button tur="sade" onClick={oneri.tekrar}>{A('ha.tekrar')}</Button>
        </div>
      ) : null}
      {!uygun && Q && yanit && davlumbazBos ? (
        <div className="ha-bos" data-teklif-isteyin>
          <b>{A('ha.bos-davlumbaz')}</b>
          <span>{A('ha.bos-davlumbaz-alt')}</span>
          <Button tur="baglanti" href={sorguluAdres(h.teklifHref, { ihtD: String(Q), ihtP: h.P ? String(h.P) : undefined })}>{A('ds.bk-teklif-iste')}</Button>
        </div>
      ) : null}
      {!uygun && Q && yanit && !davlumbazBos ? (
        <div className="ha-bos">
          <b>{yanit.say.bak ? (icin ? A('ha.bos-aralik', { q1: f0(Q), q2: f0(Q * UST), icin }) : A('ha.bos-aralik-kisa', { q1: f0(Q), q2: f0(Q * UST) })) : A('ha.bos-isaretli')}</b>
          <span>{A(yedek.length ? 'ha.bos-yedek' : 'ha.bos-oneri')}</span>
          <HizUyarisi h={h} />
          {I.M.kul ? <Button tur="sade" onClick={() => koy({ mekan: 'baska', yontem: s.yontem === 'davlumbaz' ? s.yontem : 'degisim', hDebi: s.yontem === 'kaynak' ? String(I.M.debi ?? '') : s.hDebi })}>{A('ha.bos-hepsi')}</Button> : null}
        </div>
      ) : null}
      {satirlar.length > 0 && icin && !kayitsizVar ? <p className="ha-not">{A('ha.liste-yalniz', { icin }) + (hepsiKos ? ' ' + A('ha.liste-kosullu') : '')}</p> : null}
      {satirlar.length > 0 && icin && kayitsizVar && hepsiKos ? <p className="ha-not">{A('ha.liste-kosullu')}</p> : null}
      {dahaDar !== null && kan?.tip === 'yuvarlak' ? (
        <p className="ha-not ha-ipucu">
          {A('ha.dar-ipucu', { mevcut: h.hatCap ?? '', cap: dahaDar })}{' '}
          <button type="button" className="ha-bag" onClick={() => h.koyR(kan.id, { cap: String(dahaDar) })}>{A('ha.cap-yap', { cap: dahaDar })}</button>
        </p>
      ) : null}
      <div className="ha-liste">
        {gorunen.map((o) => {
          const u: EylemUrun = { sku: o.sku, ad: kisaAd(o.ad), foto: o.gorsel, href: modelAdresi(o.href, Q, h.P) }
          const not = [
            ayirtParcalari(A, f0, o).join(' · '),
            hepsiKos ? null : kosulluYazi(A, o, icin),
            mekanKaydiYok(A, o, icin),
            o.oteki ? A('ha.seriden-daha', { n: o.oteki }) : null,
          ].filter((x): x is string => !!x).join(' · ')
          return (
            <ModelSatiri
              key={o.sku} h={h} e={e} u={u} marka={o.marka} seri={o.seri} on={secO === o} onSec={() => onSec(o.sku)} alt={kartCumle(A, f0, o)} not={not}
              orta={
                <span className="ha-egri-k">
                  <FanEgri
                    kucuk kademeler={o.kademeler} secili={o.i} Q={Q ?? 0} P={h.P} calisma={{ q: o.q, p: o.p }} fmt={f0}
                    metin={{ etiket: A('ha.egri-etiket', { q: f0(o.q, 1), p: f0(o.p) }), birimDebi: 'm³/h', birimBasinc: 'Pa' }}
                  />
                </span>
              }
            />
          )
        })}
      </div>
      {satirlar.length > gorunen.length ? <div><Button tur="cerceveli" onClick={() => koy({ hepsi: true })}>{A('ha.seri-daha', { n: satirlar.length - gorunen.length })}</Button></div> : null}
      {toplamNot ? <p className="ha-not">{toplamNot} {A('ds.egri-grafikten')}</p> : null}
      </div>
    </section>
  )
}

/** Perde ve jet fan önerileri (HS2-82): fan eğrisi yerine adet. */
export function AracModelleri({ h, e, PO, JO, sec, onSec }: { h: HesapBaglam; e: Eylemler; PO: PerdeOneri; JO: JetOneri; sec: string | null; onSec: (sku: string) => void }) {
  const { A, f0, s, dil } = h
  const perde = s.arac === 'perde'
  const O = perde ? PO : JO
  const L = O.liste
  const ilk = L[0]
  return (
    <section className="ha-modeller" id="ha-modeller">
      <div className="ha-mod-bas">
        <h2 className="ha-h2">{A(perde ? 'hp.oner' : 'jf.oner')}</h2>
        <p><span>{A('hs.on-boyut')}</span></p>
      </div>
      {O.yok ? <div className="ha-bos"><b>{A(O.yok)}</b></div> : null}
      <div className="ha-liste">
        {L.map((m) => {
          const u = urunBilgisi(h.urunler, m.sku)
          const acik = (sec ?? ilk?.sku) === m.sku
          const jetAralik = 'aralik' in m && m.aralik ? buyukHarf(A('jf.oner-aralik', { y: f0(m.aralik.yan), a: f0(m.aralik.seri) }), dil) + '.' : null
          const alt = 'toplamDebi' in m
            ? A('ha.perde-satir', { n: m.n, z: f0(m.zeminHiz, 2), sonuc: A('ha.perde-h-' + m.hukum) })
            : A('nKap' in m && m.nKap > m.nItki ? 'ha.jet-satir-aralik' : 'ha.jet-satir-itki', { n: m.n, t: A('jf.oner-n', { t: f0(m.itki), s: m.sinif }) })
          const not = 'toplamDebi' in m ? A('ha.perde-satir-not', { q: f0(m.toplamDebi), v: f0(m.cikisHiz, 1) }) : jetAralik
          return (
            <ModelSatiri
              key={m.sku} h={h} e={e} u={u} marka={h.urunler[m.sku]?.marka} seri={h.urunler[m.sku]?.seri} on={acik} onSec={() => onSec(m.sku)} adet={m.n} alt={alt} {...(not ? { not } : {})}
              orta={<span className="ha-adet"><b>{m.n}</b><small>{A(m.n === 1 ? 'ha.birim-adet-tek' : 'ha.birim-adet')}</small></span>}
            />
          )
        })}
      </div>
    </section>
  )
}
