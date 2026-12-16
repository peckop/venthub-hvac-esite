'use client'

import React from 'react';
import { basaKaydir } from '../navigation/basaKaydir';

/* Başa dön (11-23 Recep, surec/sayfa-sonu-gorunum-2026-11-23.html): iki ekran aşağı inince ve sayfa en az dört ekran uzunsa sağ altta 48 px; basınca yumuşak kayar.
 * DS SiteShell ve vitrin kabuğu aynı parçayı kullanır (TSR-133: kabuk için ayrı dosyaya alındı). */
export function BasaDon({ metin }: { metin?: Record<string, string | null | undefined> }) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => { const f = () => { const h = window.innerHeight || 1, d = document.documentElement.scrollHeight; setOn(window.scrollY > h * 2 && d > h * 4); }; f(); window.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f); return () => { window.removeEventListener('scroll', f); window.removeEventListener('resize', f); }; }, []);
  const ad = (metin && metin['ss.basa-don']) || '';
  return <button type="button" data-vh-basa-don="" aria-label={ad} title={ad} tabIndex={on ? 0 : -1} aria-hidden={on ? undefined : 'true'} onClick={(e) => basaKaydir(e.currentTarget)} style={{ position: 'fixed', right: 'var(--bosluk-24)', bottom: 'var(--bosluk-24)', zIndex: 40, width: 'var(--hedef-48, 48px)', height: 'var(--hedef-48, 48px)', borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', boxShadow: 'var(--golge-yuzen)', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-h4, 20px)', cursor: 'pointer', opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(8px)', pointerEvents: on ? 'auto' : 'none', transition: 'opacity var(--hareket-normal, 250ms) var(--hareket-egri), transform var(--hareket-normal, 250ms) var(--hareket-egri)' }}><span aria-hidden="true">↑</span></button>;
}
