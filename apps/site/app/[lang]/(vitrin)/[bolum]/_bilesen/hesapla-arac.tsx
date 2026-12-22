'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { SelectField } from '@/components/ds/form/SelectField'
import { SummaryCard, type SummaryCardOzet } from '@/components/ds/form/SummaryCard'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { jet, jetOner, perde, perdeOner, sayiYaz, yaklasikYaz, yerSecimi, type HesapVeri } from '@/lib/hesaplayici/hesap'
import { JET_KAYNAK_SIRASI, KAYNAK, PERDE_KAYNAK_SIRASI, type KaynakAnahtar } from '@/lib/hesaplayici/kaynak'
import type { HesaplaMetinFn, HesaplaUrun } from './hesapla-ortak'

/**
 * Hesapla: Hava perdesi ve Jet fan kartları (TSR-166, HS-59…HS-98; prototip H:32-51, H:68-108). Hesap `lib/hesaplayici/hesap.ts`'te; burada yalnız
 * girdi durumu ve gösterim. İstemci dosyasıdır: sözlük modülü içe alınmaz, metin `A` ile gelir. Hesap saftır, sunucudaki ilk çizimde de koşar.
 */

interface AracOrtak {
  A: HesaplaMetinFn
  dil: 'TR' | 'EN'
  /** Üretici verisi; `null` ise öneri kartları "model verisi okunamadı" der (HS-106). */
  veri: HesapVeri | null
  urunler: Readonly<Record<string, HesaplaUrun>>
}

const KART_ICI: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0 }
const SECICI_SATIRI: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,160px),1fr))', gap: 'var(--bosluk-12)' }

function kaynakListesi(A: HesaplaMetinFn, dil: 'TR' | 'EN', yer: string, sira: readonly KaynakAnahtar[]): { ozet: SummaryCardOzet; dil: 'TR' | 'EN' } {
  return {
    ozet: {
      baslik: A('hs.kaynaklar'),
      satirlar: sira.map((x) => {
        const K: { deger: number | null; birim: string; kaynak: string | null; varsayim?: boolean; ornek?: boolean } = KAYNAK[x]
        const on = K.deger == null ? '' : sayiYaz(K.deger, yer, String(K.deger).includes('.') ? (String(K.deger).split('.')[1] ?? '').length : 0) + ' ' + K.birim + ' · '
        const son = K.kaynak ? A('hk.' + x + '-k') + (K.ornek === true ? ' · ' + A('hs.ornek') : '') : A(K.varsayim === true ? 'hs.varsayim' : 'hs.kaynaksiz')
        return { ad: A('hk.' + x), deger: on + son }
      }),
    },
    dil,
  }
}

function KaynakAcici({ A, dil, yer, sira }: { A: HesaplaMetinFn; dil: 'TR' | 'EN'; yer: string; sira: readonly KaynakAnahtar[] }) {
  const [acik, setAcik] = React.useState(false)
  const kimlik = React.useId()
  return (
    <>
      <div>
        <Button tur="baglanti" onClick={() => setAcik(!acik)} aria-expanded={acik} aria-controls={kimlik}>
          {A(acik ? 'hs.kaynak-gizle' : 'hs.kaynak-goster')}
        </Button>
      </div>
      {acik ? (
        <div id={kimlik}>
          <SummaryCard {...kaynakListesi(A, dil, yer, sira)} />
        </div>
      ) : null}
    </>
  )
}

export function PerdeKarti({ A, dil, veri, urunler }: AracOrtak) {
  const router = useRouter()
  const yer = yerSecimi(dil)
  const [en, setEn] = React.useState('1.5')
  const [boy, setBoy] = React.useState('2.5')
  const [uyg, setUyg] = React.useState('konfor')
  const [ruz, setRuz] = React.useState('yok')
  const [tra, setTra] = React.useState('orta')
  const P = perde({ en, boy, uygulama: uyg, ruzgar: ruz, trafik: tra })
  const PO = perdeOner(P, veri)
  const f1 = (x: number, n = 0): string => sayiYaz(x, yer, n)
  const satirlar = P.hata !== undefined ? [] : [
    { ad: A('hp.debi'), deger: yaklasikYaz(P.yaklasik.debi, f1(P.debi) + ' m³/h') },
    { ad: A('hp.cikis'), deger: yaklasikYaz(P.yaklasik.cikisHiz, f1(P.cikisHiz, 1) + ' m/s') },
    { ad: A('hp.zemin', { h: f1(P.zeminHedef, 2), m: f1(P.zeminMin, 1) }), deger: yaklasikYaz(P.yaklasik.zeminHiz, f1(P.zeminHiz, 2) + ' m/s') },
    { ad: A('hp.guc'), deger: yaklasikYaz(P.yaklasik.guc, f1(P.guc) + ' W') },
    { ad: A('hp.nozul-en'), deger: f1(P.nozulEn * 1000) + ' mm' },
    { ad: A('hp.nozul-der'), deger: yaklasikYaz(P.yaklasik.nozulDerinlik, f1(P.nozulDerinlik) + ' mm') },
    { ad: A('hp.yeterlilik'), deger: yaklasikYaz(P.yaklasik.yeterlilik, A('hp.y-' + P.yeterlilik)) },
  ]
  const ad = (sku: string): string => urunler[sku]?.ad ?? sku
  const ilk = PO.liste[0]
  const ilkHref = ilk === undefined ? undefined : urunler[ilk.sku]?.href
  const sec = (k: string, a: string) => ({ deger: k, ad: A(a) })
  return (
    <Card>
      <section data-hesap="hp" style={KART_ICI}>
        <PageTitle kart seviye={2} baslik={A('hp.baslik')} alt={A('hp.alt')} />
        <div style={SECICI_SATIRI}>
          <SelectField etiket={A('hp.uygulama')} baslik={A('hp.uygulama')} secenekler={[sec('konfor', 'hp.u-konfor'), sec('bocek', 'hp.u-bocek'), sec('soguk', 'hp.u-soguk')]} secili={uyg} onSec={setUyg} />
          <SelectField etiket={A('hp.ruzgar')} baslik={A('hp.ruzgar')} secenekler={[sec('yok', 'hp.r-yok'), sec('hafif', 'hp.r-hafif'), sec('orta', 'hp.r-orta'), sec('siddetli', 'hp.r-siddetli')]} secili={ruz} onSec={setRuz} />
          <SelectField etiket={A('hp.trafik')} baslik={A('hp.trafik')} secenekler={[sec('dusuk', 'hp.t-dusuk'), sec('orta', 'hp.t-orta'), sec('yuksek', 'hp.t-yuksek')]} secili={tra} onSec={setTra} />
        </div>
        <div style={SECICI_SATIRI}>
          <TextField etiket={A('hp.en')} birim="m" sayisal deger={en} onDeger={setEn} kaydirici={{ min: 0.5, max: 10, adim: 0.1 }} />
          <TextField etiket={A('hp.boy')} birim="m" sayisal deger={boy} onDeger={setBoy} kaydirici={{ min: 1.5, max: 6, adim: 0.1 }} />
        </div>
        <SummaryCard
          dil={dil}
          ozet={{
            baslik: A('ds.hesapla-sonuc'),
            satirlar,
            ...(P.hata !== undefined ? { bosMetin: A(P.hata) } : {}),
            alt: P.hata !== undefined ? [] : [...P.uyari.map((u) => ({ ad: A(u) })), { ad: A('hs.yaklasik-not') }],
          }}
        />
        <SummaryCard
          dil={dil}
          ozet={{
            baslik: A('hp.oner'),
            satirlar: PO.liste.map((m) => {
              const foto = urunler[m.sku]?.foto
              return { ad: ad(m.sku), alt: A('hp.oner-n', { q: f1(m.toplamDebi) }), deger: A('hs.adet', { n: m.n }), ...(foto === undefined ? {} : { foto }) }
            }),
            ...(PO.yok === null ? {} : { bosMetin: A(PO.yok) }),
            alt: [{ ad: A('hs.on-boyut') }],
            ...(ilk !== undefined && ilkHref !== undefined ? { eylem: { ad: A('hs.modeli-ac', { m: ad(ilk.sku) }), onClick: () => router.push(ilkHref) } } : {}),
          }}
        />
        <KaynakAcici A={A} dil={dil} yer={yer} sira={PERDE_KAYNAK_SIRASI} />
      </section>
    </Card>
  )
}

export function JetKarti({ A, dil, veri, urunler }: AracOrtak) {
  const router = useRouter()
  const yer = yerSecimi(dil)
  const [tip, setTip] = React.useState('otopark')
  const [mod, setMod] = React.useState('normal')
  const [boy, setBoy] = React.useState('50')
  const [en, setEn] = React.useState('20')
  const [yuk, setYuk] = React.useState('3')
  const [kap, setKap] = React.useState('40')
  const [tra, setTra] = React.useState('100')
  const tunel = tip === 'tunel'
  const J = jet({ tip, mod, boy, en, yukseklik: yuk, kapasite: kap, trafik: tra })
  const JO = jetOner(J, veri)
  const f1 = (x: number, n = 0): string => sayiYaz(x, yer, n)
  const satirlar = J.hata !== undefined ? [] : [
    { ad: A('jf.hacim'), deger: f1(J.hacim) + ' m³' },
    { ad: A('jf.debi'), deger: yaklasikYaz(J.yaklasik.debi, f1(J.debi) + ' m³/h') },
    { ad: A('jf.belirleyen'), deger: A('jf.b-' + J.belirleyen) },
    { ad: A('jf.debi-co'), deger: yaklasikYaz(J.yaklasik.debiCo, f1(J.debiCo) + ' m³/h') },
    { ad: A('jf.arac'), deger: yaklasikYaz(J.yaklasik.aracSayisi, f1(J.aracSayisi, 1)) },
    { ad: A('jf.ach'), deger: yaklasikYaz(J.yaklasik.ach, f1(J.ach, 1) + ' 1/h') },
    { ad: A('jf.hiz'), deger: yaklasikYaz(J.yaklasik.hiz, f1(J.hiz, 2) + ' m/s') },
    { ad: A('jf.itki'), deger: yaklasikYaz(J.yaklasik.itki, f1(J.itki, 1) + ' N') },
    ...(tunel ? [] : [{ ad: A('jf.ana-fan'), deger: yaklasikYaz(J.yaklasik.debi, f1(J.anaFanDebi) + ' m³/h') }]),
  ]
  const ad = (sku: string): string => urunler[sku]?.ad ?? sku
  const ilk = JO.liste[0]
  const ilkHref = ilk === undefined ? undefined : urunler[ilk.sku]?.href
  const sec = (k: string, a: string) => ({ deger: k, ad: A(a) })
  return (
    <Card>
      <section data-hesap="jf" style={KART_ICI}>
        <PageTitle kart seviye={2} baslik={A('jf.baslik')} alt={A('jf.alt')} />
        <div style={SECICI_SATIRI}>
          <SelectField etiket={A('jf.tip')} baslik={A('jf.tip')} secenekler={[sec('otopark', 'jf.t-otopark'), sec('tunel', 'jf.t-tunel')]} secili={tip} onSec={setTip} />
          <SelectField etiket={A('jf.mod')} baslik={A('jf.mod')} secenekler={[sec('normal', 'jf.m-normal'), sec('duman', 'jf.m-duman')]} secili={mod} onSec={setMod} />
        </div>
        <div style={SECICI_SATIRI}>
          <TextField etiket={A('jf.boy')} birim="m" sayisal deger={boy} onDeger={setBoy} kaydirici={{ min: 10, max: 2000, adim: 5 }} />
          <TextField etiket={A('jf.en')} birim="m" sayisal deger={en} onDeger={setEn} kaydirici={{ min: 3, max: 200, adim: 1 }} />
          <TextField etiket={A('jf.yukseklik')} birim="m" sayisal deger={yuk} onDeger={setYuk} kaydirici={{ min: 2, max: 12, adim: 0.1 }} />
          <TextField etiket={A(tunel ? 'jf.kapasite-tunel' : 'jf.kapasite')} birim={A('jf.birim-arac')} sayisal deger={kap} onDeger={setKap} kaydirici={{ min: 0, max: 2000, adim: 5 }} />
          <TextField etiket={A('jf.trafik')} birim={A('jf.birim-trafik')} sayisal deger={tra} onDeger={setTra} kaydirici={{ min: 0, max: 6000, adim: 10 }} />
        </div>
        <SummaryCard
          dil={dil}
          ozet={{
            baslik: A('ds.hesapla-sonuc'),
            satirlar,
            ...(J.hata !== undefined ? { bosMetin: A(J.hata) } : {}),
            alt: J.hata !== undefined ? [] : [...J.uyari.map((u) => ({ ad: A(u) })), { ad: A('hs.yaklasik-not') }, { ad: A('jf.cfd') }],
          }}
        />
        <SummaryCard
          dil={dil}
          ozet={{
            baslik: A('jf.oner'),
            satirlar: JO.liste.map((m) => {
              const foto = urunler[m.sku]?.foto
              const aralik = m.aralik ? ' · ' + A('jf.oner-aralik', { y: f1(m.aralik.yan), a: f1(m.aralik.seri) }) : ''
              return { ad: ad(m.sku), alt: A('jf.oner-n', { t: f1(m.itki), s: m.sinif }) + aralik, deger: A('hs.adet', { n: m.n }), ...(foto === undefined ? {} : { foto }) }
            }),
            ...(JO.yok === null ? {} : { bosMetin: A(JO.yok) }),
            alt: [{ ad: A('hs.on-boyut') }],
            ...(ilk !== undefined && ilkHref !== undefined ? { eylem: { ad: A('hs.modeli-ac', { m: ad(ilk.sku) }), onClick: () => router.push(ilkHref) } } : {}),
          }}
        />
        <KaynakAcici A={A} dil={dil} yer={yer} sira={JET_KAYNAK_SIRASI} />
      </section>
    </Card>
  )
}
