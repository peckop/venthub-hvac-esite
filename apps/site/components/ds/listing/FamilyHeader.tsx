import React from 'react'
import { LevelIcon } from '../hierarchy/LevelIcon'

/* FamilyHeader — ürün türü sayfasında 2+ serili ürün ailesinin başlığı (kart-dili-kararlar 10-24 · Kart Dili Akış v2 3a).
 * simge 22 · ÜRÜN AİLESİ (12.5/600, 0,08em, petrol) · ad (Schibsted 18/700) · "n seri · n model" (13 text-body). Satır kaydırılır (gap 6 12), üstte 6 px.
 * Seri kartı ızgarasında tam satır kaplar (grid-column 1/-1). Tek serili ailede çizilmez (tek seri aile değildir).
 * Sıra çağıranda: önce tek seriler, sonra aileler (her ailenin başlığı + kartları). */
export interface FamilyHeaderProps {
  ad: string
  seriSayisi: number
  modelSayisi?: number
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>
  style?: React.CSSProperties
}

export function FamilyHeader({ ad, seriSayisi, modelSayisi, metin, style }: FamilyHeaderProps) {
  if (!ad || !(seriSayisi >= 2)) return null
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s }
  const bilgi = [M('ds.n-seri', { n: seriSayisi }), typeof modelSayisi === 'number' ? M(modelSayisi === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model', { n: modelSayisi }) : null].filter(Boolean).join(' · ')
  return (
    <div role="heading" aria-level={3} style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-12)', marginTop: 'var(--bosluk-6)', fontFamily: 'var(--font-sans)', ...style }}>
      <LevelIcon seviye="urun-ailesi" boyut={22} />
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', color: 'hsl(var(--primary-navy))' }}>{M('ds.urun-ailesi-ust')}</span>
      <b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>{ad}</b>
      <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{bilgi}</span>
    </div>
  )
}
