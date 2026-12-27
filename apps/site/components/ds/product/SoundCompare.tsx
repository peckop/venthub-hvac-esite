'use client'

import React from 'react'

/* SoundCompare — aynı çapta serilerin en yüksek hızdaki ses farkı (şartname AL-37, AL-38; prototip Aile.dc.html:29 "data-al-sesfark").
 * En çok iki kart yan yana (dar alanda alt alta); her kart bir çap ("Ø100 · 3 m, serbest alan"), içinde seri başına bir çubuk ve değer.
 * Çubuk ölçeği çağıranda hesaplanır (`oran`, 0-1; prototip değer/80); en sessiz seri lacivert, ötekiler nötr. Çubuk tıklanmaz.
 * Parça yazı tutmaz: kart başlığı, seri adı ve "dB(A)" yazısı çağıranın sözlüğünden gelir. */
export interface SoundCompareSatir {
  /** Seri adı: "Lineo Quiet". */
  ad: string
  /** Gösterilen değer, birimli: "25,0 dB(A)". */
  deger: string
  /** Çubuk doluluğu 0-1 (dışı kırpılır). Prototipte en az 0,04 (Math.max(4, değer/80·100)): çağıran verir. */
  oran: number
  /** Kartın en sessiz serisi: lacivert çubuk. */
  enSessiz?: boolean
}

export interface SoundCompareKart {
  /** "Ø100 · 3 m, serbest alan". */
  baslik: string
  satirlar: SoundCompareSatir[]
}

export interface SoundCompareProps {
  /** En çok iki kart çizilir. */
  kartlar: SoundCompareKart[]
  style?: React.CSSProperties
}

export function SoundCompare({ kartlar = [], style }: SoundCompareProps) {
  const liste = kartlar.filter((k) => k.satirlar.length > 0).slice(0, 2)
  if (!liste.length) return null
  return (
    <div data-al-sesfark="" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-kart)), 1fr))', gap: 'var(--bosluk-16)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {liste.map((k) => (
        <div key={k.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', background: 'hsl(var(--surface-card))', border: '1px solid hsl(var(--border-row))', borderRadius: 'var(--bosluk-16)', padding: 'var(--bosluk-18) var(--bosluk-20)' }}>
          <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{k.baslik}</span>
          {/* OPS-965: kartın bütün satırları TEK ızgarada (satır = display: contents); değer sütunu max-content, en uzun yazıya göre bir kez hesaplanır:
              çubuk alanı her satırda eşit (oranlar karşılaştırılabilir) ve değerler aynı sol kenardan başlar. Eskiden sütun 44 px sabitti, "39,4 dB(A)" 21 px taşıyordu. */}
          <div data-al-sesfark-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--kolon-mini) minmax(0, 1fr) max-content', columnGap: 'var(--bosluk-10)', rowGap: 'var(--bosluk-12)', alignItems: 'center' }}>
            {k.satirlar.map((s) => {
              const w = Math.max(0, Math.min(1, Number.isFinite(s.oran) ? s.oran : 0)) * 100
              return (
                <div key={s.ad} data-al-sesfark-satir="" style={{ display: 'contents' }}>
                  <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600 }}>{s.ad}</span>
                  <svg viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label={`${s.ad}: ${s.deger}`} style={{ width: '100%', height: 14, display: 'block' }}>
                    <rect x="0" y="0" width="100" height="14" rx="7" fill="hsl(var(--surface-subtle))" />
                    <rect x="0" y="0" width={w} height="14" rx="7" fill={s.enSessiz ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))'} />
                  </svg>
                  <b style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right', whiteSpace: 'nowrap' }}>{s.deger}</b>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
