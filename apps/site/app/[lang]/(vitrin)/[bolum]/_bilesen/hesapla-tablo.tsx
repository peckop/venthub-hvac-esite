'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { CAPLAR, ELT } from '@/lib/hesaplayici/fan-secim'
import { girdiYaz, kanalMi, turDegistir, yeniKanalSatiri, type HatSatiri, type HatTip } from '@/lib/hesaplayici/hesap'
import { hatGuncelle } from './hesapla-durum'
import type { HesapBaglam } from './hesapla-tipler'
import { yuzdeYaz } from './hesapla-yazi'

/**
 * Hesapla aracı kanal hattı tablosu, "Detaylı seçim" içinde (TSR-311 dilim 2b, TSR-325; şartname HS2-60…HS2-67). Kaynak: çizim `app.jsx` satır 116-123.
 * "+ Satır ekle" ÇALIŞIR: yeni yuvarlak kanal satırı son satırdan (panjur) ÖNCE eklenir (HS2-60).
 */
const TIPLER: readonly HatTip[] = ['yuvarlak', 'dikdortgen', ...ELT]
const SAYI_ALANLARI = ['boy', 'dirsek', 'te', 'damper', 'gc'] as const
type SayiAlani = (typeof SAYI_ALANLARI)[number]

export function HatTablosu({ h, kartsiz = false }: { h: HesapBaglam; kartsiz?: boolean }) {
  const Kap: React.ElementType = kartsiz ? 'div' : Card
  const { A, f0, hat, hs, kan, koy, koyR } = h
  const tipSec = TIPLER.map((k) => ({ deger: k, ad: A(k === 'yuvarlak' ? 'ds.bk-kanal-yuvarlak' : k === 'dikdortgen' ? 'ds.bk-kanal-dik' : 'ds.bk-el-' + k) }))
  const basliklar = ['', A('ds.bk-k-parca'), A('ds.bk-k-olcu'), A('ds.bk-k-boy'), A('ds.bk-k-dirsek'), A('ds.bk-k-te'), A('ds.bk-k-damper'), A('ds.bk-k-gc'), A('ha.tablo-hiz'), A('ha.tablo-pay'), '']
  const sayiAd: Readonly<Record<SayiAlani, string>> = { boy: A('ds.bk-k-boy'), dirsek: A('ds.bk-k-dirsek'), te: A('ds.bk-k-te'), damper: A('ds.bk-k-damper'), gc: A('ds.bk-k-gc') }
  const ekle = () => koy((x) => ({
    sira: x.sira + 1,
    hatlar: hatGuncelle(x, (L) => [...L.slice(0, -1), { ...yeniKanalSatiri(x.sira + 1), ...(kan?.cap ? { cap: kan.cap } : {}) }, ...L.slice(-1)]),
  }))
  const sil = (id: number) => koy((x) => ({ hatlar: hatGuncelle(x, (L) => L.filter((z) => z.id !== id)) }))
  const tc = (r: HatSatiri, k: SayiAlani) => (
    <label className="ha-h" data-et={sayiAd[k]}>
      <TextField hucre etiket={sayiAd[k]} sayisal deger={girdiYaz(r[k], h.dil)} onDeger={(v) => { const o: Partial<HatSatiri> = {}; o[k] = v; koyR(r.id, o) }} />
    </label>
  )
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
          const K = kanalMi(r)
          return (
            <div className="ha-tr" role="row" key={r.id} data-hat-satir="">
              <span className="ha-sn" role="cell">{i + 1}</span>
              <span className="ha-tp">
                <SelectField
                  hucre etiket={A('ds.bk-k-parca')} secenekler={tipSec} secili={r.tip}
                  onSec={(v) => { const t = TIPLER.find((k) => k === v); if (t) koyR(r.id, turDegistir(r, t)) }}
                />
              </span>
              {K ? (
                <>
                  {r.tip === 'yuvarlak' ? (
                    <span className="ha-ol">
                      <SelectField hucre etiket={A('ds.bk-cap')} secenekler={CAPLAR.map((c) => ({ deger: String(c), ad: 'Ø' + c }))} secili={r.cap ?? ''} onSec={(v) => koyR(r.id, { cap: v })} />
                    </span>
                  ) : (
                    <span className="ha-ol ha-ab">
                      <TextField hucre etiket={A('ds.bk-genislik')} sayisal deger={girdiYaz(r.a, h.dil)} onDeger={(v) => koyR(r.id, { a: v })} yerTutucu="a" />
                      <i>×</i>
                      <TextField hucre etiket={A('ds.bk-yukseklik')} sayisal deger={girdiYaz(r.b, h.dil)} onDeger={(v) => koyR(r.id, { b: v })} yerTutucu="b" />
                    </span>
                  )}
                  {SAYI_ALANLARI.map((k) => <React.Fragment key={k}>{tc(r, k)}</React.Fragment>)}
                  <span className={'ha-sy' + (x?.hizli ? ' kotu' : '')} role="cell" data-et={A('ha.tablo-hiz')}>{x?.hiz ? f0(x.hiz, 1) : '–'}</span>
                </>
              ) : <span className="ha-el" role="cell">{A('ha.tablo-sabit')}</span>}
              <span className="ha-sy ha-pp" role="cell" data-et={A('ha.tablo-pay')}>
                <i style={{ width: Math.max(2, (x?.pay ?? 0) * 100) + '%' }} />
                <b>{yuzdeYaz(h.dil, x?.yuz ?? 0)}</b>
              </span>
              <Button tur="baglanti" aria-label={A('ds.bk-sil-l')} style={{ justifyContent: 'center', textDecoration: 'none' }} onClick={() => sil(r.id)}>×</Button>
            </div>
          )
        })}
      </div>
      {hs.satir.some((x) => x.hizli) ? <p className="ha-uyari">{A('ds.bk-hiz-uyari')}</p> : null}
    </Kap>
  )
}
