'use client';

import { Button } from '../button/Button';
import type { QuotePanelUrun } from './QuotePanel';

export interface ListeTepsisiProps {
  urunler: QuotePanelUrun[];
  satis?: boolean;
  /** Kıyas tepsisi açıksa liste tepsisi onun üstünde durur. */
  kiyasVar?: boolean;
  /** Sözlük okuyucu (çağıranın `M`'i). */
  M: (anahtar: string, degisken?: Record<string, string | number>) => string;
  /** "Listeyi aç" (satışta "Sepete git"). */
  onAc: () => void;
  onKapat: () => void;
}

/**
 * Karar 26B (Recep 11-23): masaüstünde ana sayfada liste bandı yerine alt tepsi. Beyaz yüzey + ana düğme (header Sepet ile
 * aynı vurgu). `SiteShell` içinden aynen çıkarıldı; yeni sitenin kabuğu da bunu çizer. Ne zaman çizileceğine çağıran karar verir.
 */
export function ListeTepsisi({ urunler: LU, satis = false, kiyasVar = false, M, onAc, onKapat }: ListeTepsisiProps) {
  return (
    <div role="region" aria-label={M(satis ? 't.sepetiniz' : 't.teklif-listeniz')} data-liste-tepsi="" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: kiyasVar ? 'calc(24px + var(--kontrol-56) + var(--bosluk-12))' : '24px', zIndex: 46, minHeight: 'var(--kontrol-56)', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-6) var(--bosluk-6) var(--bosluk-6) var(--bosluk-10)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: 'var(--shadow-overlay)', fontFamily: 'var(--font-sans)' }}>
      <span style={{ display: 'flex' }}>{LU.slice(0, 4).map((x, i) => <span key={x.sku} title={x.ad} style={{ boxSizing: 'content-box' /* TSR-154: prototipte preflight yok, kenar genişliğe eklenir → 44 */, width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', marginLeft: i ? '-10px' : 0, borderRadius: 'var(--bosluk-12)', border: 'var(--cizgi-kalin) solid hsl(var(--surface-card))', background: 'hsl(var(--surface-page)) center / 80% no-repeat', backgroundImage: x.foto ? 'url(' + x.foto + ')' : 'none' }}></span>)}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap' }}>{M(satis ? 'ds.sepet-devam-alt' : 'ds.liste-devam-alt', { n: LU.reduce((t, y) => t + (y.adet || 1), 0) })}</span>
      <Button tur="ana" onClick={onAc}>{M(satis ? 't.sepete-git-2' : 'ds.liste-ac')}</Button>
      <Button tur="kapat" aria-label={M('t.kapat')} onClick={onKapat}>✕</Button>
    </div>
  );
}
