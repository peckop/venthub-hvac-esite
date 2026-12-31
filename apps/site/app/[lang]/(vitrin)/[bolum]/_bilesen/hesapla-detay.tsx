'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { IK, Yol } from './hesapla-ikon'
import type { HesapBaglam } from './hesapla-tipler'

/** "Detaylı seçim" açık/kapalı hâlini adrese yazar (`detay=1`; kapalıyken parametre yok; eski `gor=muh` da kalkar). Geçmişe kayıt eklenmez. */
export const detayAdreseYaz = (acik: boolean): void => {
  const u = new URL(window.location.href)
  if (acik) u.searchParams.set('detay', '1')
  else u.searchParams.delete('detay')
  if (u.searchParams.get('gor') === 'muh') u.searchParams.delete('gor')
  window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
}

/**
 * "Detaylı seçim" düğmesi ve bölümü (TSR-325, OPS-996; şartname HS2-10): Sade/Mühendis anahtarı yok, tek görünüm. Ayrıntı (fan: hat debisi, kanal tablosu, formül ve kaynak;
 * perde ve jet fan: teknik satırlar) bu düğmeyle açılır. Düğme açılınca yerinde kalır (yalnız yazısı "Kapat" olur), böylece klavye odağı kaybolmaz; `aria-expanded` ve
 * `aria-controls` bölüme bağlıdır. Açık/kapalı hâl tek yerde (`Durum.detay`, adreste `detay=1`) durur; fan, perde ve jet aynı davranır.
 */
export function DetayDugme({ h, kimlik }: { h: Pick<HesapBaglam, 'A' | 'detayAc'> & { s: Pick<HesapBaglam['s'], 'detay'> }; kimlik: string }) {
  const acik = h.s.detay
  /* Aç/kapatta sayfa ZIPLAMASIN: düğmenin ekrandaki yeri korunur (kapanınca alttaki içerik yukarı kayar, çizim görünür kalır). */
  const dugme = React.useRef<HTMLSpanElement>(null)
  const once = React.useRef<number | null>(null)
  React.useLayoutEffect(() => {
    const y = once.current
    once.current = null
    const e = dugme.current?.querySelector('button')
    if (y === null || !e) return
    const fark = e.getBoundingClientRect().top - y
    if (Math.abs(fark) > 1) window.scrollBy({ top: fark, behavior: 'auto' })
  }, [acik])
  return (
    <span ref={dugme} style={{ display: 'contents' }}>
    <Button
      tur="baglanti" aria-expanded={acik} aria-controls={kimlik}
      onClick={(e) => { once.current = (e.currentTarget as HTMLElement).getBoundingClientRect().top; h.detayAc(!acik) }}
    >
      {h.A(acik ? 'ha.detay-kapat' : 'ha.detay-secim')}
      <Yol d={acik ? IK.yukari : IK.asagi} b={18} k={2} />
    </Button>
    </span>
  )
}

/** Perde ve jet fan sonuç kartındaki "Detaylı seçim": düğme sağda, açılınca teknik satırlar kartın içinde. */
export function DetayKutusu({ h, children }: { h: HesapBaglam; children: React.ReactNode }) {
  const kimlik = React.useId()
  return (
    <div className="ha-detay">
      <div className="ha-detay-bas"><DetayDugme h={h} kimlik={kimlik} /></div>
      <div id={kimlik} className="ha-detay-ic">{h.s.detay ? children : null}</div>
    </div>
  )
}
