import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'

import type { FirmaMetni } from './firma-metin'

/**
 * Ayar sayfası kabuğu (TSR-256 PR1; MA-1): kırıntı (Ayarlar › sayfa), başlık, alt satır, durum satırı ve Kaydet / Vazgeç.
 * Yazma sonraki PR'dadır: iki düğme de yerinde DEVRE DIŞIDIR ve "Henüz açık değil" açıklaması taşır (gizlenmez); durum her zaman "Kayıtlı".
 * K5: sayfanın tek dolu düğmesi Kaydet. Sunucu bileşeni (durum yok); form durumu sonraki PR'da bu kabuğun içine kurulur.
 * Panel layout'u zaten `<main>` sarmaz: gövde `id="icerik"` ana bölgesidir (atlama bağlantısı hedefi).
 */
export interface AyarKabuguProps {
  baslik: string
  alt: string
  /** `data-sayfa` değeri (ölçüm ve test seçicisi). */
  sayfa: string
  metin: FirmaMetni
  children: ReactNode
}

export function AyarKabugu({ baslik, alt, sayfa, metin, children }: AyarKabuguProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  return (
    <main id="icerik" data-sayfa={sayfa} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <nav aria-label={M('pn.konum')}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          <li>{M('pn.ayarlar')}</li>
          <li aria-current="page">
            <span aria-hidden="true">{'› '}</span>
            {baslik}
          </li>
        </ol>
      </nav>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{baslik}</h1>
          <p style={{ margin: 0 }}>{alt}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <span role="status" data-durum-satiri="ma.kayitli">
            {M('ma.kayitli')}
          </span>
          <Button tur="ana" disabled aria-disabled="true" title={HAD}>
            {M('ma.kaydet')}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M('tm.vazgec')}
          </Button>
        </div>
      </header>
      {children}
    </main>
  )
}
