import type { ReactNode } from 'react'

/**
 * Seri sayfasının bölüm sütunu (SR-32 / G-1; prototip `Aile.dc.html:22` `data-bolum-sutun`): kapaktan sonraki bölümler (Modeller … SSS) ortak bir
 * sütunda durur; geniş ekranda (1280 px ve üstü) sütun `--bolum-sutun` (960 px) ile sınırlıdır, daha dar ekranda kap kadar olur (kapakla yarım
 * hiza farkı kalmasın, `olcu.css:48`). Kapak, kasa/öteki ürün bölümleri ve "Sırada ne var?" sütunun dışındadır. Sınır CSS değişkeninden gelir
 * (kural 8: keyfi değer yok); eşik `min-width` olduğu için 1280 altında sınır hiç yazılmaz. SUNUCU bileşenidir.
 */
const SUTUN_KURALI = '@media (min-width:1280px){[data-bolum-sutun]{max-width:var(--bolum-sutun)}}'

export function BolumSutunu({ children }: { children: ReactNode }) {
  return (
    <div data-bolum-sutun="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sayfa-ara)', width: '100%', minWidth: 0, margin: 0 }}>
      <style>{SUTUN_KURALI}</style>
      {children}
    </div>
  )
}
