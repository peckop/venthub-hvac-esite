import type { ReactNode } from 'react'

import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'

/**
 * Ortak listeler sayfa kabuğu (URN-413 B; şartname OL-4): ayar kalıbı. Kırıntı (Ayarlar › sayfa), başlık `ol.baslik`, alt satır `ol.alt`.
 * `AyarKabugu`'ndan (TSR-256) tek farkı: Kaydet ve Vazgeç YOKTUR, çünkü bu sayfada değişiklik hemen yazılır (prototip `PanelOrtakListe`, durum satırı yok);
 * yazma kapalı olduğu için sayfada kaydedilecek bir şey de yoktur. Panel layout'u `<main>` sarmaz: gövde `id="icerik"` ana bölgesidir.
 */
export function OrtakKabugu({ metin, sayfa, children }: { metin: OrtakMetni; sayfa: string; children: ReactNode }): ReactNode {
  return (
    <main id="icerik" data-sayfa={sayfa} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <nav aria-label={metin['pn.konum'] ?? ''}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          <li>{metin['pn.ayarlar']}</li>
          <li aria-current="page">
            <span aria-hidden="true">{'› '}</span>
            {metin['ol.baslik']}
          </li>
        </ol>
      </nav>
      <header>
        <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{metin['ol.baslik']}</h1>
        <p style={{ margin: 0 }}>{metin['ol.alt']}</p>
      </header>
      {children}
    </main>
  )
}
