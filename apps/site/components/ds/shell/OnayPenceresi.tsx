'use client'

import React from 'react';
import { Panel } from '../surface/Panel';
import { Button } from '../button/Button';
import type { VhPencere } from './vh-global';

/* OnayPenceresi · Onay penceresi (12-02 d-32 OPS): 'vh-onay-sor' olayını dinler (components/data/onay.jsx · teklif mantığı) ve sorar. PanelShell'den ayrıldı; PanelShell ve kabuksuz ekranlar (KalipKabuk) aynı parçayı kullanır. Davranış PanelShell'deki ile aynı. */
export interface OnayPenceresiProps { metin?: Record<string, string | null>; mobil?: boolean }
/** 'vh-onay-sor' olayının taşıdığı soru (components/data/onay). */
interface OnaySorusu { baslik?: string; metin?: string; evet?: string; n?: number; onEvet?: () => void }
export function OnayPenceresi({ metin, mobil = false }: OnayPenceresiProps) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : ''));
  const [onayS, setOnayS] = React.useState<OnaySorusu | null>(null);
  React.useEffect(() => { const VW = window as VhPencere; VW.__vhOnayKabuk = (VW.__vhOnayKabuk || 0) + 1; const f = (e: Event) => setOnayS((e as CustomEvent<OnaySorusu | null>).detail || null); window.addEventListener('vh-onay-sor', f); return () => { VW.__vhOnayKabuk = Math.max(0, (VW.__vhOnayKabuk || 1) - 1); window.removeEventListener('vh-onay-sor', f); }; }, []);
  return onayS ? <Panel acik={true} mobil={mobil} genislik={440} onKapat={() => setOnayS(null)} metin={metin} baslik={onayS.baslik || M('pn.sil-sor-b')} altBolum={<div data-panel-onay="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}><Button tur="ana" tam onClick={() => { const f = onayS.onEvet; setOnayS(null); if (f) f(); }}>{onayS.evet || M('pn.sil-sor-evet')}</Button><Button tur="sade" tam onClick={() => setOnayS(null)}>{M('pn.sor-vazgec')}</Button></div>}><p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-strong))', textWrap: 'pretty' }}>{onayS.metin || M('pn.sil-sor-m').replace('{n}', String(onayS.n || 1))}</p></Panel> : null;
}
