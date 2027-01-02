'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { CompareButton } from '@/components/ds/button/CompareButton'
import { QuoteRequestButton } from '@/components/ds/button/QuoteRequestButton'
import { FanEgri, FanEgriIsaret } from '@/components/ds/data/FanEgri'
import { UST } from '@/lib/hesaplayici/fan-secim'
import { yaklasikYaz, type JetHata, type JetOneri, type JetSonuc, type PerdeHata, type PerdeOneri, type PerdeSonuc } from '@/lib/hesaplayici/hesap'
import type { SecSatir } from '@/lib/hesaplayici/hesapla-sec'
import { ondalikHane, SINIR, SINIR_ALT } from '@/lib/hesaplayici/hesapla-sinir'
import { KAYNAK } from '@/lib/hesaplayici/kaynak'
import { dakikaOndalik, zenginParcala } from './hesapla-durum'
import type { EylemUrun, Eylemler } from './hesapla-eylem'
import { IK, Yol } from './hesapla-ikon'
import { modelAdresi, sorguluAdres } from './hesapla-ortak'
import type { OneriDurumu } from './hesapla-oneri'
import { useSabitBoy } from './hesapla-sabit-boy'
import type { HesapBaglam } from './hesapla-tipler'
import { ayirtParcalari, egriIsaretMetni, nedenCumle, odaAdi, tipAdi } from './hesapla-yazi'
import { DetayKutusu } from './hesapla-detay'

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

/** İki büyük sayı (HS2-52); altında kısa açıklama (tek görünüm, TSR-325). */
export function Buyuk({ h, L }: { h: HesapBaglam; L: ReadonlyArray<readonly [string, string, string]> }) {
  return (
    <div className="ha-buyuk">
      {L.map(([e, d, b]) => (
        <div key={e}>
          <span>{e}</span>
          <b>{d}<small>{b}</small></b>
          {ACIK[b] ? <em>{h.A(ACIK[b])}</em> : null}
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
export function FanSonuc({ h, e, secO, ilkMi, oneriDurum }: { h: HesapBaglam; e: Eylemler; secO: SecSatir | null; ilkMi: boolean; oneriDurum: OneriDurumu }) {
  const { A, f0, Q, P, I, s } = h
  /* TSR-333: yeni öneri gelene dek (ve hatada) eski model, yargı cümlesi, eğri ve "Teklif listesine ekle" gösterilmez; yerinde sabit boylu bekleme hâli durur. */
  const bekliyor = !!Q && oneriDurum === 'yukleniyor'
  const hatali = !!Q && oneriDurum === 'hata'
  const { ref: altRef, boy } = useSabitBoy<HTMLDivElement>(!bekliyor && !hatali)
  const dk = !I.kay && I.d ? 60 / I.d : null
  const dkYazi = dk !== null && !s.hDebi ? A('ha.cumle-dk', { x: f0(dk, dakikaOndalik(dk)) }) : ''
  const cumle = !Q
    ? A('ha.cumle-bos', { iht: h.ihtMetin })
    : <Zengin s={A('ha.cumle-sade', { oda: odaAdi(A, s.mekan), q: f0(Q), dk: dkYazi })} />
  const u: EylemUrun | null = secO ? { sku: secO.sku, ad: kisaAd(secO.ad), foto: secO.gorsel, href: modelAdresi(secO.href, Q, P) } : null
  const uymaz = !secO ? null
    : s.cikis === 'duvar' ? (secO.tip === 'duvar' ? null : A('ha.uyari-duvar-degil', { tip: tipAdi(A, secO) }))
      : secO.tip === 'duvar' ? A('ha.uyari-duvar-tipi') : null
  const teklifAdres = sorguluAdres(h.teklifHref, { ihtD: Q ? String(Q) : undefined, ihtP: Q ? String(P) : undefined })
  return (
    <>
      <Buyuk h={h} L={[[A('t.debi'), Q ? f0(Q) : '–', 'm³/h'], [A('ha.sonuc-basinc'), Q ? f0(P) : '–', 'Pa']]} />
      <p className="ha-cumle" aria-live="polite">{cumle}</p>
      {Q ? (
        <div ref={altRef} className="ha-sonuc-alt" {...(boy === undefined ? {} : { style: { minHeight: boy } })}>
      {bekliyor ? <p className="ha-not ha-bekle" role="status">{A('ha.araniyor')}</p> : hatali ? <p className="ha-not ha-bekle" role="status">{A('ha.yuklenemedi')}</p> : secO && u ? (
        <>
          <Secili
            foto={secO.gorsel} etiket={A(secO.r > UST ? 'ha.sec-yakin-buyuk' : ilkMi ? 'ha.sec-onerilen' : 'ha.sec-sectiginiz')} ad={u.ad}
            ince={ayirtParcalari(A, f0, secO).slice(0, secO.agiz ? 2 : 1).join(' · ')} ek={nedenCumle(A, f0, secO)}
          />
          {uymaz ? <p className="ha-uyari">{uymaz}</p> : null}
          <div className="ha-grafik">
            <FanEgri
              kademeler={secO.kademeler} secili={secO.i} Q={Q ?? 0} P={P} calisma={{ q: secO.q, p: secO.p }} boy={h.mob ? 190 : 168} fmt={f0}
              metin={{ etiket: A('ha.egri-etiket', { q: f0(secO.q), p: f0(secO.p) }), birimDebi: 'm³/h', birimBasinc: 'Pa' }}
            />
            <FanEgriIsaret metin={egriIsaretMetni(A)} sade />
            <p className="ha-not">{A('ha.egri-not')}</p>
          </div>
          <Eylem h={h} e={e} u={u} />
          <AltBag h={h} u={u} teklif />
        </>
      ) : (
        <>
          <p className="ha-not">{A('ha.sec-egri-yok')}</p>
          <QuoteRequestButton boyut="etiket" tam metin={h.metin} etiket={A('ds.bk-teklif-iste')} eklendiGoster={false} onClick={() => e.ac(teklifAdres)} />
        </>
      )}
        </div>
      ) : null}
    </>
  )
}

/** Perde ve jet satırının model bilgisi (ad kısa, foto ve adres ürün okumasından). */
export function urunBilgisi(urunler: HesapBaglam['urunler'], sku: string): EylemUrun {
  const b = urunler[sku]
  return { sku, ad: kisaAd(b?.ad ?? sku), foto: b?.foto, href: b?.href }
}

/**
 * Hava perdesi sonucu (HS2-86…HS2-88, HS2-131…HS2-135). Ana cümlenin hükmü zemin hızı, hedef ve rüzgâr sınavını BİRLİKTE söyler (TSR-341); zeminden 15 cm,
 * sıcak-soğuk göstergesi ve rüzgârın sayıları ayrı satırlardır. Önerilecek model yoksa cümlenin yerine tek hüküm olarak nedeni (`PO.yok`) yazılır.
 */
export function PerdeSonucu({ h, e, PY, PO, sec }: { h: HesapBaglam; e: Eylemler; PY: PerdeSonuc | PerdeHata; PO: PerdeOneri; sec: string | null }) {
  const { A, f0 } = h
  /* TSR-334: aralık sayıları sınırlardan gelir (üretilmiş `hp.hata-olcu` 0,5 m yazıyordu) */
  const sn = (x: number): string => f0(x, ondalikHane(x))
  if (PY.hata !== undefined) return <p className="ha-cumle">{A('ha.perde-olcu', { enaz: sn(SINIR_ALT.hpEn), encok: sn(SINIR.hpEn), boyaz: sn(SINIR_ALT.hpBoy), boycok: sn(SINIR.hpBoy) })}</p>
  const L = PO.liste, c = PY.cephe
  const pS = L.find((m) => m.sku === sec) ?? L[0]
  /* Sayılar seçili cihazındır; hiçbiri yetmiyorsa zemine en hızlı ulaşanın (önerilmez, listeye eklenmez) */
  const C = pS ?? PO.enYakin
  const u = pS ? urunBilgisi(h.urunler, pS.sku) : null
  return (
    <>
      <Buyuk h={h} L={[[A('t.debi'), C ? f0(C.toplamDebi) : '–', 'm³/h'], [A('ha.perde-zemin'), C ? '≈ ' + f0(C.zeminHiz, 2) : '–', 'm/s']]} />
      <p className="ha-cumle" aria-live="polite">
        {pS ? <Zengin s={A('ha.perde-cumle', { zemin: f0(pS.zeminHiz, 2), hedef: sn(PY.hedef), sonuc: A('ha.perde-h-' + pS.hukum + (c?.yetmez ? '-ruzgar' : '')) })} /> : PO.yok ? <b>{A(PO.yok)}</b> : null}
      </p>
      {pS && u ? (
        <Secili foto={u.foto} etiket={A(pS === L[0] ? 'ha.sec-yakin-uygun' : 'ha.sec-sectiginiz')} ad={(pS.n > 1 ? pS.n + ' × ' : '') + u.ad} ek={A('ha.perde-secili', { q: f0(pS.toplamDebi), v: f0(pS.cikisHiz, 1) })} />
      ) : null}
      {C ? <p className="ha-not"><Zengin s={A(C.hiz15 >= PY.zeminMin ? 'ha.perde-15-var' : 'ha.perde-15-yok', { v: f0(C.hiz15, 2), min: f0(PY.zeminMin, 1) })} /></p> : null}
      {C ? <p className="ha-not"><Zengin s={C.dm === null ? A('ha.perde-dm-yok') : A('ha.perde-dm', { dm: f0(C.dm, 2) })} /></p> : null}
      {c ? <p className={c.yetmez ? 'ha-uyari' : 'ha-not'}>{A(c.tur === 'korunakli' ? (c.yetmez ? 'ha.perde-korunakli-yetmez' : 'ha.perde-korunakli-uygun') : c.yetmez ? 'ha.perde-ruzgar-yetmez' : 'ha.perde-ruzgar-uygun', { v: sn(c.ruzgar), p: f0(c.basinc, 1), vs: sn(KAYNAK.hpRuzgarMax.deger), ps: sn(KAYNAK.hpBasincMax.deger) })}</p> : null}
      {C ? (
        <DetayKutusu h={h}>
          <Tablo L={[
            [A('ha.perde-hedef'), `${sn(PY.hedef)} ± ${sn(PY.pay)} m/s`],
            [A('ha.perde-cikis'), sn(C.cikisHiz) + ' m/s'],
            [A('ha.perde-govde'), (C.n > 1 ? C.n + ' × ' : '') + sn(C.govdeM) + ' m'],
            [A('ha.perde-agiz'), '≈ ' + f0(C.agizM * 1000) + ' mm'],
            ...(C.guc === null ? [] : [[A(C.isitici ? 'ha.perde-guc-isitici' : 'ha.perde-guc'), f0(C.guc) + ' W'] as const]),
            ...(c ? [[A('ha.perde-basinc'), '≈ ' + f0(c.basinc, 1) + ' Pa'] as const] : []),
          ]} />
        </DetayKutusu>
      ) : null}
      <p className="ha-not">{A('ha.perde-yaklasik')}</p>
      {pS && u ? (
        <>
          <Eylem h={h} e={e} u={u} adet={pS.n} />
          <AltBag h={h} u={u} teklif={false} />
        </>
      ) : null}
    </>
  )
}

/** Jet fan sonucu (HS2-90, TSR-340). Tünelde duman adedi alt sınırdır ve öyle yazılır; otoparkta adedi fan aralığının belirlediği, itkinin ölçüt olmadığı yazılır. */
export function JetSonucu({ h, e, J, JO, sec }: { h: HesapBaglam; e: Eylemler; J: JetSonuc | JetHata; JO: JetOneri; sec: string | null }) {
  const { A, f0 } = h
  if (J.hata !== undefined) return <p className="ha-cumle">{A(J.hata)}</p>
  const y = J.yaklasik
  const L = JO.liste
  const jS = L.find((m) => m.sku === sec) ?? L[0]
  const tun = J.girdi.tip === 'tunel', K = J.kritik, D = J.kayip
  const u = jS ? urunBilgisi(h.urunler, jS.sku) : null
  return (
    <>
      <Buyuk h={h} L={[[A('jf.debi'), yaklasikYaz(y.debi, f0(J.debi)), 'm³/h'], [A('jf.baslik'), jS ? f0(jS.n) : '–', A(jS && K ? 'ha.jet-n-alt' : jS && jS.n === 1 ? 'ha.birim-adet-tek' : 'ha.birim-adet')]]} />
      <p className="ha-cumle" aria-live="polite">
        <Zengin s={A(K ? 'ha.jet-cumle-duman' : tun ? 'ha.jet-cumle-tunel' : 'ha.jet-cumle-otopark', { debi: yaklasikYaz(y.debi, f0(J.debi)), n: jS ? jS.n : '–', ...(K ? { mw: f0(J.girdi.MW) } : {}) })} />
      </p>
      {jS && u ? (
        <Secili foto={u.foto} etiket={A(jS === L[0] ? 'ha.sec-en-az' : 'ha.sec-sectiginiz')} ad={jS.n + ' × ' + u.ad} ek={A('jf.oner-n', { t: f0(jS.itki), s: jS.sinif })} />
      ) : <p className="ha-not">{A(JO.yok ?? 'jf.oner-yok')}</p>}
      <DetayKutusu h={h}>
        <Tablo L={[
          [A('jf.belirleyen'), A('jf.b-' + J.belirleyen)],
          [A('jf.itki'), yaklasikYaz(y.itki, f0(J.itki, 1) + ' N')],
          ...(K ? [[A('ha.jet-kritik'), '≈ ' + f0(K.li, 2) + ' m/s'], [A('ha.jet-kritik-yan'), '≈ ' + f0(K.kennedy, 2) + ' m/s']] as const : []),
          ...(D ? [
            [A('ha.jet-k-tunel'), '≈ ' + f0(D.tunel, 1) + ' Pa'],
            ...(K ? [[A('ha.jet-k-yangin'), yaklasikYaz(D.yanginVarsayim, f0(D.yangin) + ' Pa')] as const] : []),
            [A('ha.jet-karsi'), f0(D.karsi, D.karsi % 1 ? 1 : 0) + ' Pa'], [A('ha.jet-k-toplam'), '≈ ' + f0(D.toplam, 1) + ' Pa'],
          ] as const : []),
          [A('jf.hacim'), f0(J.hacim) + ' m³'],
          [A('jf.debi-co'), yaklasikYaz(y.debiCo, f0(J.debiCo) + ' m³/h')],
          [A('jf.arac'), yaklasikYaz(y.aracSayisi, f0(J.aracSayisi, 1))],
          [A('jf.ach'), yaklasikYaz(y.ach, f0(J.ach, 1) + ' 1/h')],
          [A('jf.hiz'), yaklasikYaz(y.hiz, f0(J.hiz, 2) + ' m/s')],
          ...(tun ? [] : [[A('jf.ana-fan'), yaklasikYaz(y.debi, f0(J.anaFanDebi) + ' m³/h')] as const]),
        ]} />
        <p className="ha-not">{A('hs.yaklasik-not')}</p>
      </DetayKutusu>
      {J.uyari.map((k) => <p key={k} className="ha-uyari">{A(k)}</p>)}
      {D?.yanginVarsayim ? <p className="ha-not">{A('ha.jet-yangin-varsayim', { p: f0(D.yangin) })}</p> : null}
      <p className="ha-not">{tun ? A('ha.jet-tunel-not') : A('ha.ot-itki-not') + ' ' + A('ha.ot-uretici-not')}</p>
      <p className="ha-not">{A('jf.cfd')}</p>
      {jS && u ? (
        <>
          <Eylem h={h} e={e} u={u} adet={jS.n} />
          <AltBag h={h} u={u} teklif={false} />
        </>
      ) : null}
    </>
  )
}
