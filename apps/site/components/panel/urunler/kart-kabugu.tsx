'use client'

import Link from 'next/link'
import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Segmented } from '@/components/ds/form/Segmented'
import { KART_SEKMELERI, type KartSekmesi } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı kabuğu (TSR-260 PR1; UK-1, UK-2, UK-4, UK-5): kırıntı, başlık, üst eylemler, kayıt çubuğu ve sekme şeridi. Etkileşimli tek uç: sekme
 * durumu (UK-2: adresteki `?sekme=` yalnız AÇILIŞTA okunur, sekme değişince adres değişmez). Sekme gövdeleri sunucuda çizilip `paneller` olarak gelir.
 * Kaydet ve Vazgeç PR1'de pasiftir ("Henüz açık değil"): yazma yolu yok, taslak değişiklik üreten alan yok, durum satırı hep kayıtlıdır (yeni üründe "kaydedilmedi").
 */

export interface KartKonumOgesi {
  ad: string
  href?: string
}

export interface KartKabuguProps {
  baslik: string
  alt: string
  konum: readonly KartKonumOgesi[]
  yeni: boolean
  /** UK-5: kaynağı elle eklenen kayıtlı üründe Föyden doldur, kayıtlıda Sitede gör ve Stok hareketi ekle yerinde (devre dışı) çizilir. */
  eylemler: readonly ('foyden' | 'sitede-gor' | 'stok-hareket')[]
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  /** Özet bandı (UK-3), sekme şeridinin üstünde; yeni üründe yok. */
  ozet?: ReactNode
  bant?: ReactNode
  paneller: Readonly<Record<KartSekmesi, ReactNode>>
}

const SEKME_ANAHTARI: Readonly<Record<KartSekmesi, string>> = {
  genel: 'pk.s-genel',
  teknik: 'pk.s-teknik',
  gorsel: 'pk.s-gorsel',
  satis: 'pk.s-satis',
  tedarik: 'pk.s-tedarik',
  iliski: 'pk.s-iliski',
  agac: 'pk.s-agac',
  gecmis: 'se.gecmis',
}

const EYLEM_ANAHTARI = { foyden: 'pk.foyden', 'sitede-gor': 'pk.sitede-gor', 'stok-hareket': 'pk.stok-hareket' } as const

export function KartKabugu(p: KartKabuguProps) {
  const M = (k: string): string => p.metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const [sekme, setSekme] = useState<KartSekmesi>(p.ilkSekme)
  return (
    <main id="icerik" data-sayfa="urun-karti" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <nav aria-label={M('pn.konum')}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          {p.konum.map((o, i) => (
            <li key={`${i}-${o.ad}`} aria-current={o.href === undefined ? 'page' : undefined}>
              {i > 0 ? <span aria-hidden="true">{'› '}</span> : null}
              {o.href === undefined ? o.ad : <Link href={o.href}>{o.ad}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{p.baslik}</h1>
          <p style={{ margin: 0 }}>{p.alt}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* K5: sayfada dolu kiremit düğme yok; arka ucu olmayan düğme gizlenmez, yerinde devre dışıdır (D-4, D-7). */}
          {p.eylemler.map((e) => (
            <Button key={e} tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {M(EYLEM_ANAHTARI[e])}
            </Button>
          ))}
          <span role="status">{M(p.yeni ? 'ma.yeni-kayitsiz' : 'ma.kayitli')}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('ma.kaydet')}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('tm.vazgec')}
          </Button>
        </div>
      </header>
      {p.bant}
      {p.ozet}
      <Segmented
        tur="sekme"
        etiket={M('ks.sekme')}
        digerAd={M('pk.b-diger')}
        secenekler={KART_SEKMELERI.map((id) => ({ id, ad: M(SEKME_ANAHTARI[id]) }))}
        secili={sekme}
        onSec={(id) => {
          const bulunan = KART_SEKMELERI.find((k) => k === id)
          if (bulunan !== undefined) setSekme(bulunan)
        }}
      />
      <div role="tabpanel" aria-label={M(SEKME_ANAHTARI[sekme])} data-sekme={sekme}>
        {p.paneller[sekme]}
      </div>
    </main>
  )
}
