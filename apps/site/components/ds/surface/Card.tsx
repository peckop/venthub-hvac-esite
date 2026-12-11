'use client'

import React from 'react';
import { AyarKalipCtx } from '../shell/ayarKalip';

/* Kart (kılavuz G): yalnız yüzey — beyaz, 1 px --border-hairline, köşe 16 (--radius-kart). Tıklanır kartta üstüne gelince --shadow-kart-hover + 2 px kalkma, 200 ms. Ölçek yok.
 * Seviye 2 kararı 10-26: ürün kartı alanları (gorsel, marka, baslik, ozet) kaldırıldı; içerik children'dan. Ürün/kategori kartları kart ailesinde (Seviye 3). */

/** Arşivdeki `...rest` kalıbı: kök öğeye geçen ek öznitelikler. */
type CardEk = Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'onClick' | 'children'>

export interface CardProps extends CardEk {
  children?: React.ReactNode;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  /** Gölge/kalkma tepkisini zorla aç/kapat. Varsayılan: href ya da onClick varsa açık. */
  etkilesimli?: boolean;
  /** İç dolgu. Varsayılan: ürün kartı 10/14 px, genel kart --space-card-loose (20 px). */
  dolgu?: string;
  style?: React.CSSProperties;
}

export function Card({ children, href, onClick, etkilesimli, dolgu, style, ...rest }: CardProps) {
  const ayarK = React.useContext(AyarKalipCtx);
  const [ust, setUst] = React.useState(false);
  if (ayarK && !href && !onClick) return <section className="pt-kutu" data-kart="" {...rest}>{children}</section> /* f-5 d-62: ayarlar kalıbında kalıbın kutusu */;
  const tik = etkilesimli ?? Boolean(href || onClick);
  const s: React.CSSProperties = {
    display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)', boxSizing: 'border-box', minWidth: 0,
    background: 'var(--kart-zemin, hsl(var(--surface-card)))', border: 'var(--kart-kenar, var(--cizgi-ince) solid hsl(var(--border-hairline)))' /* 11-30: kayıt kartı gövdesinde ([data-kayit-govde]) düz; değişken yoksa eski görünüş */,
    borderRadius: 'var(--radius-kart)', padding: dolgu ?? 'var(--kart-dolgu, var(--space-card-loose))',
    color: 'hsl(var(--text-strong))', textDecoration: 'none', fontFamily: 'var(--font-sans)',
    boxShadow: tik && ust ? 'var(--shadow-kart-hover)' : 'none', transform: tik && ust ? 'translateY(-2px)' : 'none',
    transition: 'box-shadow var(--hareket-normal) var(--hareket-egri), transform var(--hareket-normal) var(--hareket-egri)',
    cursor: tik ? 'pointer' : undefined, ...style
  };
  const ortak = { 'data-kart': '', style: s, onMouseEnter: () => setUst(true), onMouseLeave: () => setUst(false), onClick, ...rest };
  return href ? <a href={href} {...ortak}>{children}</a> : <div {...ortak}>{children}</div>;
}
