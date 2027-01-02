'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { YANGIN_YONETMELIGI_ADRESI } from '@/lib/hesaplayici/kaynak'
import { kapsamaYuzdesi, yonetmelikEsigiAsildi, type Kip } from '@/lib/hesaplayici/otopark'
import type { EylemUrun } from './hesapla-eylem'
import { useOtoparkListeEylemi } from './hesapla-otopark-eylem'
import { Ikili, type OtoparkBagi } from './hesapla-otopark-ortak'
import { EgzozSimgesi } from './hesapla-otopark-cizim'
import { kisaAd, urunBilgisi, Zengin } from './hesapla-sonuc'
import { yuzdeYaz } from './hesapla-yazi'

/**
 * Otopark sonucu (TSR-332; şartname HS3-172…HS3-188). Hatalı girdide her sayı "–"dir, eski sonuç kalmaz (HS3-120, HS3-247). Fiyat hiçbir yerde yazılmaz.
 * Kiremit dolu düğme sayfada tektir: "Teklif listesine ekle" (Design K5).
 */
const BOS = '–'
type EkDurumu = { bag: string; tur: 'eklendi' | 'guncel' | 'hata'; n: number }

export function OtoparkSonucu({ b, listeHref, teklifHref }: { b: OtoparkBagi; listeHref: string; teklifHref: string }) {
  const { A, f, d, hesap, sec, fanlar, durur, ana } = b
  const n = fanlar.length, u = sec === null ? null : urunBilgisi(b.urunler, sec.model.sku), yuzde = kapsamaYuzdesi(b.kap), sayiVar = !durur && sec !== null
  const yak = (k: Kip): string => (hesap[k].belirleyen === 'co' ? '≈\u00A0' : '')
  const Q = (k: Kip): string => (durur ? BOS : yak(k) + f(hesap[k].Q))
  const bel = (k: Kip): string => A('ha.ot-bel-' + hesap[k].belirleyen)
  const g = hesap.gunluk

  const listeyeYaz = useOtoparkListeEylemi(A)
  const ogeler: { urun: EylemUrun; adet: number }[] = []
  if (sayiVar && u !== null && n > 0) {
    ogeler.push({ urun: u, adet: n })
    if (ana !== null) ogeler.push({ urun: { sku: ana.model.sku, ad: kisaAd(ana.model.ad), foto: ana.model.foto, href: ana.model.href }, adet: ana.n })
  }
  /* İleti yazıldığı plana bağlıdır: adet ya da model değişince eski ileti kalmaz. */
  const bag = ogeler.map((o) => o.urun.sku + '×' + o.adet).join()
  const [ek, setEk] = React.useState<EkDurumu | null>(null)
  const ekle = (): void => {
    if (ogeler.length === 0) return
    const s = listeyeYaz(ogeler)
    if (!s.tamam) { setEk({ bag, tur: 'hata', n: 0 }); return }
    const yeni = s.satirlar.filter((x) => x.sonuc === 'eklendi').length
    setEk({ bag, tur: yeni > 0 ? 'eklendi' : 'guncel', n: yeni })
  }
  const ileti = ek !== null && ek.bag === bag && ogeler.length > 0 ? ek : null

  return (
    <section className="ha-sonuc ha-ot-sonuc" aria-label={A('ds.hesapla-sonuc')}>
      <h2 className="ha-h2">{A('ds.hesapla-sonuc')}</h2>
      <div className="ha-buyuk">
        <div><span>{A('ha.ot-debi')}</span><Ikili kip={d.kip} gunluk={<b>{Q('gunluk')}</b>} yangin={<b>{Q('yangin')}</b>} /><Ikili kip={d.kip} gunluk={<em>{durur ? '\u00A0' : bel('gunluk')}</em>} yangin={<em>{durur ? '\u00A0' : bel('yangin')}</em>} /></div>
        <div><span>{A('jf.baslik')}</span><b data-olcu="adet">{sayiVar ? f(n) : BOS}</b><em>{!sayiVar ? '\u00A0' : n === sec.n && d.elle === null ? A('ha.ot-oneri') : A('ha.ot-oneri-n', { n: f(sec.n) })}</em></div>
      </div>
      {!durur && sec === null ? (
        <div className="ha-bos" role="status"><p>{A('ha.ot-bos-aday')}</p><Button tur="baglanti" href={teklifHref}>{A('ha.ot-teklif-sayfasi')}</Button></div>
      ) : (
        <p className="ha-not">
          <b>{sayiVar && u !== null ? (u.ad === sec.model.sku ? u.ad : `${u.ad} · ${sec.model.sku}`) : BOS}</b><br />
          {sayiVar ? A('ha.ot-model-alt', { itki: f(sec.model.itki), debi: f(sec.model.debi), sinif: sec.model.sinif }) : BOS}
        </p>
      )}
      {sayiVar && d.elle === null && n > b.ni ? <p className="ha-not">{A('ha.ot-oneri-neden', { n: b.ni })}</p> : null}

      {sayiVar ? <p className="ha-not">{A('ha.ot-itki-not')}</p> : null}

      <div className="ha-ot-olcer">
        <p className="ha-ot-oku"><span>{A('ha.ot-kapsam')}</span><b data-olcu="kapsama">{sayiVar ? yuzdeYaz(b.dil, yuzde) : BOS}</b></p>
        <div className="ha-ot-bar" data-bos={sayiVar ? undefined : ''} aria-hidden="true"><i style={{ width: (sayiVar ? b.kap.oran * 100 : 0) + '%' }} /></div>
        <p className="ha-not">{!sayiVar ? BOS : b.kap.bos.length === 0 && n > 0 ? A('ha.ot-kapsam-tam') : A('ha.ot-kapsam-eksik', { x: f(Math.max(1, b.kap.bosAlan)) })}</p>
      </div>

      <div className="ha-ot-ana">
        <svg width="36" height="36" viewBox="-18 -18 36 36" aria-hidden="true"><EgzozSimgesi /></svg>
        <h3><Ikili kip={d.kip} gunluk={A('ha.ot-ana-gunluk')} yangin={A('ha.ot-ana')} /></h3>
        <p className="ha-ot-sayi"><Ikili kip={d.kip} gunluk={durur ? BOS : A('ha.ot-q', { q: Q('gunluk') })} yangin={durur ? BOS : A('ha.ot-q', { q: Q('yangin') })} /></p>
        <p className="ha-not">{A('ha.ot-ana-not')}{durur ? null : ' ' + A('ha.ot-secim-debisi', { x: yak('yangin') + f(b.pay) })} {A('ha.ot-uretici-not')}</p>
        {durur ? <p className="ha-not">{BOS}</p> : ana === null ? <p className="ha-not"><b>{A('ha.ot-ana-yok')}</b></p> : (
          <p className="ha-not" data-olcu="ana">
            <b>{`${ana.n > 1 ? ana.n + ' × ' : ''}${kisaAd(ana.model.ad)}${ana.model.ad === ana.model.sku ? '' : ' · ' + ana.model.sku}`}</b><br />
            {A(ana.n > 1 ? 'ha.ot-ana-cok-n' : 'ha.ot-ana-cok', { x: f(ana.model.debi) })}. {A('ha.ot-ana-on')}
            {ana.neden === null ? null : <> {ana.neden === 'iki-devir' ? A('ha.ot-iki-devir', { x: f(g.Q) }) : A('ha.ot-tek-yetmez')}</>}
          </p>
        )}
      </div>

      {sayiVar && n < b.ni ? <p className="ha-uyari" role="status">{A('ha.ot-uyari-itki', { n: b.ni })}</p> : null}
      {!durur && b.yakin !== null ? <p className="ha-uyari" role="status">{A('ha.ot-uyari-yakin', { x: f(b.yakin) })} {A('ha.ot-uyari-ornek')}</p> : null}

      <Button tur="ana" tam disabled={ogeler.length === 0} onClick={ekle}>{A('t.teklif-listesine-ekle')}</Button>
      {sayiVar && ana === null ? <p className="ha-not">{A('ha.ot-ana-teklif')}</p> : null}
      <div role="status" className="ha-ot-ileti">
        {ileti === null ? null : ileti.tur === 'hata' ? <p className="ha-uyari">{A('ha.ot-ekle-hata')}</p> : (
          <p className="ha-not"><b>{ileti.tur === 'eklendi' ? A('ha.ot-eklendi', { n: ileti.n }) : A('ha.ot-guncel')}</b> <a href={listeHref}>{A('ha.ot-liste-ac')}</a></p>
        )}
      </div>

      <Ikili
        kip={d.kip} className="ha-ot-kipnot"
        gunluk={(
          <span className="ha-ot-notlar">
            <b>{A('ha.ot-g-baslik')}</b>
            <span>{A('ha.ot-g-hesap')}</span>
            <span><Zengin s={A('ha.ot-g-ach', { x: durur ? BOS : f(g.ach, 1) })} /></span>
            <span><Zengin s={A(g.belirleyen === 'co' && !durur ? 'ha.ot-g-gerek' : 'ha.ot-g-yeter', { x: durur ? BOS : f(g.Qco) })} /></span>
          </span>
        )}
        yangin={(
          <span className="ha-ot-notlar">
            <b>{A('ha.ot-y-baslik')}</b>
            <span><Zengin s={A('ha.ot-y-hesap', { x: durur ? BOS : f(hesap.yangin.ach, 1) })} /></span>
            <span data-olcu="yonetmelik">{b.toplam === null || durur ? BOS : A(yonetmelikEsigiAsildi(b.toplam) ? 'ha.ot-yon-60-2' : 'ha.ot-yon-alt')}</span>
            <span><a href={YANGIN_YONETMELIGI_ADRESI} target="_blank" rel="noopener noreferrer" tabIndex={d.kip === 'yangin' ? undefined : -1}>{A('ha.ot-yon-bag')}<span className="ha-ot-so"> ({A('ha.ot-yeni-sekme')})</span></a></span>
          </span>
        )}
      />
    </section>
  )
}
