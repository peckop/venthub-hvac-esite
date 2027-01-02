'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { CAPLAR, ELT } from '@/lib/hesaplayici/fan-secim'
import { CAP_OTO } from '@/lib/hesaplayici/hat-agaci'
import { MENFEZ_BOYLARI } from '@/lib/hesaplayici/hat-veri'
import { girdiYaz, kanalMi, yeniKanalSatiri, type HatSatiri, type HatTip } from '@/lib/hesaplayici/hesap'
import { HatUyarilari } from './hesapla-adim'
import { hatGuncelle } from './hesapla-durum'
import type { HesapBaglam } from './hesapla-tipler'
import { yuzdeYaz } from './hesapla-yazi'

/**
 * Hesapla aracı kanal hattı tablosu, "Detaylı seçim" içinde (TSR-311 dilim 2b, TSR-325, TSR-336; şartname HS2-60…HS2-67, HS2-128). Kaynak: çizim `app.jsx` satır 116-123.
 * "+ Satır ekle" ÇALIŞIR: yeni yuvarlak kanal satırı son satırdan (panjur) ÖNCE eklenir (HS2-60).
 * Erişilebilirlik (TSR-341): her satırın doğrudan çocuğu `cell` (başlıkta `columnheader`); birleşen hücre `aria-colspan` taşır, adsız iki sütunun adı gizli metindir.
 * Hesaplanan parçalar da satırdır: menfezin adedi ve boyutu, kolların çapı ve ölçüleri değiştirilebilir (bütün kollara uygulanır), kavşaklar arası ara kanal salt okunur.
 */
const TIPLER: readonly HatTip[] = ['yuvarlak', 'dikdortgen', ...ELT]
const SAYI_ALANLARI = ['boy', 'dirsek', 'te', 'damper', 'gc'] as const
type SayiAlani = (typeof SAYI_ALANLARI)[number]
/** Ölçüden hıza kadar birleşen hücrenin sütun sayısı (`.ha-el`: 3-9. sütun). */
const BIRLESIK = 7

export function HatTablosu({ h, kartsiz = false }: { h: HesapBaglam; kartsiz?: boolean }) {
  const Kap: React.ElementType = kartsiz ? 'div' : Card
  const { A, f0, hat, hs, kan, koy, koyR } = h
  const tipSec = TIPLER.map((k) => ({ deger: k, ad: A(k === 'yuvarlak' ? 'ds.bk-kanal-yuvarlak' : k === 'dikdortgen' ? 'ds.bk-kanal-dik' : 'ds.bk-el-' + k) }))
  const basliklar = [<span key="sira" className="sr-only">{A('ha.tablo-sira')}</span>, A('ds.bk-k-parca'), A('ds.bk-k-olcu'), A('ds.bk-k-boy'), A('ds.bk-k-dirsek'), A('ds.bk-k-te'), A('ds.bk-k-damper'), A('ds.bk-k-gc'), A('ha.tablo-hiz'), A('ha.tablo-pay'), <span key="sil" className="sr-only">{A('ha.tablo-sil')}</span>]
  const sayiAd: Readonly<Record<SayiAlani, string>> = { boy: A('ds.bk-k-boy'), dirsek: A('ds.bk-k-dirsek'), te: A('ds.bk-k-te'), damper: A('ds.bk-k-damper'), gc: A('ds.bk-k-gc') }
  const ekle = () => koy((x) => ({
    sira: x.sira + 1,
    hatlar: hatGuncelle(x, (L) => [...L.slice(0, -1), { ...yeniKanalSatiri(x.sira + 1), ...(kan?.cap ? { cap: kan.cap } : {}), ...(kan?.oto?.includes('cap') ? { oto: ['cap'] as const } : {}) }, ...L.slice(-1)]),
  }))
  const sil = (id: number) => koy((x) => ({ hatlar: hatGuncelle(x, (L) => L.filter((z) => z.id !== id)) }))
  const tc = (r: HatSatiri, k: SayiAlani) => (
    <span className="ha-h" role="cell">
      <label data-et={sayiAd[k]}>
        <TextField hucre etiket={sayiAd[k]} sayisal deger={girdiYaz(r[k], h.dil)} onDeger={(v) => { const o: Partial<HatSatiri> = {}; o[k] = v; koyR(r.id, o) }} />
      </label>
    </span>
  )
  const parca = (r: HatSatiri) => (r.parca
    ? <span className="ha-tp ha-parca" role="cell">{A(r.parca === 'kol' ? 'ha.tablo-kol' : 'ha.tablo-ara', { n: r.adet ?? 1 })}</span>
    : (
      <span className="ha-tp" role="cell">
        <SelectField hucre etiket={A('ds.bk-k-parca')} secenekler={tipSec} secili={r.tip} onSec={(v) => { const tip = TIPLER.find((k) => k === v); if (tip) koyR(r.id, { tip }) }} />
      </span>
    ))
  return (
    <Kap>
      <div className="ha-tablo-bas">
        <h2 className="ha-h2">{A('ha.tablo-baslik')}</h2>
        <Button tur="sade" onClick={ekle}>{A('ds.bk-satir-ekle')}</Button>
      </div>
      <div className="ha-tablo" role="table" aria-label={A('ds.bk-baslik')}>
        <div className="ha-tr ha-th" role="row">{basliklar.map((x, i) => <span key={i} role="columnheader">{x}</span>)}</div>
        {hat.map((r, i) => {
          const x = hs.satir[i]
          return (
            <div className="ha-tr" role="row" key={r.id} data-hat-satir={r.parca ?? r.tip}>
              <span className="ha-sn" role="cell">{i + 1}</span>
              {parca(r)}
              {r.parca === 'ara' ? (
                <span className="ha-el" role="cell" aria-colspan={BIRLESIK}>{A('ha.tablo-ara-olcu', { cap: r.cap ?? '–', boy: f0(Number(r.boy), 1), v: f0(r.hiz, 1) })}</span>
              ) : kanalMi(r) ? (
                <>
                  {r.tip === 'yuvarlak' ? <CapHucresi h={h} r={r} /> : (
                    <span className="ha-ol ha-ab" role="cell">
                      <TextField hucre etiket={A('ds.bk-genislik')} sayisal deger={girdiYaz(r.a, h.dil)} onDeger={(v) => koyR(r.id, { a: v })} yerTutucu="a" />
                      <i>×</i>
                      <TextField hucre etiket={A('ds.bk-yukseklik')} sayisal deger={girdiYaz(r.b, h.dil)} onDeger={(v) => koyR(r.id, { b: v })} yerTutucu="b" />
                    </span>
                  )}
                  {SAYI_ALANLARI.map((k) => <React.Fragment key={k}>{tc(r, k)}</React.Fragment>)}
                  <span className={'ha-sy' + (x?.hizli ? ' kotu' : '')} role="cell" data-et={A('ha.tablo-hiz')}>{x?.hiz ? f0(x.hiz, 1) : '–'}</span>
                </>
              ) : r.tip === 'menfez' && h.agac?.menfez ? <MenfezHucresi h={h} /> : <span className="ha-el" role="cell" aria-colspan={BIRLESIK}>{A('ha.tablo-sabit')}</span>}
              <span className="ha-sy ha-pp" role="cell" data-et={A('ha.tablo-pay')}>
                <i style={{ width: Math.max(2, (x?.pay ?? 0) * 100) + '%' }} />
                <b>{yuzdeYaz(h.dil, x?.yuz ?? 0)}</b>
              </span>
              <span className="ha-sil" role="cell">{r.parca ? null : <Button tur="baglanti" aria-label={A('ds.bk-sil-l')} style={{ justifyContent: 'center', textDecoration: 'none' }} onClick={() => sil(r.id)}>×</Button>}</span>
            </div>
          )
        })}
      </div>
      <HatUyarilari h={h} />
    </Kap>
  )
}

/**
 * Hesaplanan değeri de sunan seçici. Kutuda yalnız ölçü yazar ("Ø400"); "hesaplanan" etiketi kutunun ALTINDADIR, çünkü dar sütunda "Ø400 (hesap)" kırpılıyordu.
 * Hesaplanan ölçü seçiliyken aynı ölçü listede ikinci kez yazılmaz.
 */
function OtoSecici({ h, etiket, oto, ad, deger, secenekler, onSec }: { h: HesapBaglam; etiket: string; oto: boolean; ad: string; deger: string; secenekler: Array<{ deger: string; ad: string }>; onSec: (v: string) => void }) {
  return (
    <span className="ha-secim">
      <SelectField
        hucre etiket={etiket} secili={oto ? CAP_OTO : deger} onSec={onSec}
        secenekler={[...(h.agac ? [{ deger: CAP_OTO, ad: oto ? ad : h.A('ha.oto') }] : []), ...secenekler.filter((x) => !(oto && x.ad === ad))]}
      />
      {oto ? <small>{h.A('ha.hesaplanan')}</small> : null}
    </span>
  )
}

/** Çap seçici: kanalla dışarı hattında ilk seçenek hesaplanan çaptır; başka çap seçilince hesap onu değiştirmez (HS2-125). */
function CapHucresi({ h, r }: { h: HesapBaglam; r: HatSatiri }) {
  return (
    <span className="ha-ol" role="cell">
      <OtoSecici
        h={h} etiket={h.A('ds.bk-cap')} oto={r.oto?.includes('cap') === true} ad={'Ø' + (r.cap ?? '–')} deger={String(r.cap ?? '')} onSec={(v) => h.koyR(r.id, { cap: v })}
        secenekler={CAPLAR.map((c) => ({ deger: String(c), ad: 'Ø' + c }))}
      />
    </span>
  )
}

/** Menfez satırı: boyut ve adet; boş adet ve ilk seçenek hesaplanandır (HS2-128). */
function MenfezHucresi({ h }: { h: HesapBaglam }) {
  const { A, s, agac, koy } = h, m = agac?.menfez
  if (!m) return null
  const olcu = (b: { en: number; boy: number }): string => `${b.en} × ${b.boy} mm`, adet = s.menfez.adet.trim()
  return (
    <span className="ha-el ha-mf" role="cell" aria-colspan={BIRLESIK}>
      <OtoSecici
        h={h} etiket={A('ha.menfez-boy')} oto={!s.menfez.boy} ad={olcu(m.boy)} deger={s.menfez.boy} onSec={(v) => koy((x) => ({ sec: null, menfez: { ...x.menfez, boy: v === CAP_OTO ? '' : v } }))}
        secenekler={MENFEZ_BOYLARI.map((b) => ({ deger: b.id, ad: olcu(b) }))}
      />
      <TextField
        hucre etiket={A('ha.menfez-adet')} sayisal deger={s.menfez.adet} yerTutucu={String(m.n)} hata={adet !== '' && adet !== String(m.n)}
        onDeger={(v) => koy((x) => ({ sec: null, menfez: { ...x.menfez, adet: v } }))}
      />
      <span>{A('ha.birim-adet')}</span>
    </span>
  )
}
