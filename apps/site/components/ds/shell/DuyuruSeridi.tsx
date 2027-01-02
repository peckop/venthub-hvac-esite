'use client';

import * as React from 'react';

export interface DuyuruSeridiProps {
  /** Tek satırlık duyuru metni (kiracı/kampanya verisinden ya da sözlükten). */
  metin: string;
  bag?: { ad: string; href?: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> } | null;
  mobil?: boolean;
  /** Bölgenin ve ✕ düğmesinin erişilebilir adı. */
  bolgeAdi: string;
  kapatAdi: string;
  onKapat: () => void;
}

/**
 * Başlığın üstündeki tek satır duyuru (Recep 10-28). `SiteShell` içinden aynen çıkarıldı; yeni sitenin kabuğu da bunu
 * çizer. Kapalı durumu çağıran tutar. Şerit 36 px kalır, basma alanı 44 px.
 */
export function DuyuruSeridi({ metin, bag, mobil = false, bolgeAdi, kapatAdi, onKapat }: DuyuruSeridiProps) {
  const basmaAlani = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>;
  return (
    <div role="region" data-koyu="" aria-label={bolgeAdi} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--bosluk-36, 36px)', padding: mobil ? '0 var(--bosluk-4) 0 var(--space-page-mobile)' : '0 max(var(--space-page), calc((100% - var(--icerik-max)) / 2))', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)' }}>
      <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: mobil ? 'flex-start' : 'center', gap: mobil ? 'var(--bosluk-2) var(--bosluk-10)' : 'var(--bosluk-10)', whiteSpace: mobil ? 'normal' : 'nowrap', flexWrap: mobil ? 'wrap' : 'nowrap', padding: mobil ? 'var(--bosluk-4) 0' : 0, overflow: 'hidden', lineHeight: 1.3 }}>
        {/* 375'te iki satır bilinçli (URN-422/12); prototipin tek satırı esas değil, değiştirme. Metin "…" ile kırpılmaz, en çok iki satır (271 px metin 205 px alana sığmıyordu) */}
        <span style={mobil ? { minWidth: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textWrap: 'balance' } : { overflow: 'hidden', textOverflow: 'ellipsis' }}>{metin}</span>
        {bag ? <a href={bag.href || '#'} onClick={bag.onClick} style={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--bosluk-36, 36px)', color: 'hsl(var(--text-on-dark))', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{basmaAlani}{bag.ad + ' →'}</a> : null}
      </span>
      <button data-vh-kapat="" type="button" aria-label={kapatAdi} onClick={onKapat} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--bosluk-36, 36px)', border: 0, background: 'transparent', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-body)', cursor: 'pointer' }}>{basmaAlani}×</button>
    </div>
  );
}
