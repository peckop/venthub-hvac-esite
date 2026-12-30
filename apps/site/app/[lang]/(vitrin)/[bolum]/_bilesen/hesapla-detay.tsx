'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { IK, Yol } from './hesapla-ikon'
import type { HesapBaglam } from './hesapla-tipler'

/**
 * "Detaylı seçim" düğmesi ve bölümü (TSR-325, OPS-996; şartname HS2-10): Sade/Mühendis anahtarı yok, tek görünüm. Ayrıntı (fan: hat debisi, kanal tablosu, formül ve kaynak;
 * perde ve jet fan: teknik satırlar) bu düğmeyle açılır. Düğme açılınca yerinde kalır (yalnız yazısı "Kapat" olur), böylece klavye odağı kaybolmaz; `aria-expanded` ve
 * `aria-controls` bölüme bağlıdır. Açık/kapalı hâl tek yerde (`Durum.detay`, adreste `detay=1`) durur; fan, perde ve jet aynı davranır.
 */
export function DetayDugme({ h, kimlik }: { h: HesapBaglam; kimlik: string }) {
  const acik = h.s.detay
  return (
    <Button tur="baglanti" aria-expanded={acik} aria-controls={kimlik} onClick={() => h.detayAc(!acik)}>
      {h.A(acik ? 'ha.detay-kapat' : 'ha.detay-secim')}
      <Yol d={acik ? IK.yukari : IK.asagi} b={18} k={2} />
    </Button>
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
