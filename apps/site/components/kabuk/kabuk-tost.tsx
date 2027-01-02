'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ToastBaglam, type TostIstek } from '../ds/shell/KiyasBaglam'
import { useMobil } from './mobil-mi'

/**
 * Vitrin kabuğunun bildirimi (prototip, DS `SiteShell` tostu): ürün kartı "Teklif listesine ekle"ye basınca masaüstünde sağ
 * üstte (380 px), telefonda üstte tam genişlikte kısa bildirim ve "Geri al"; 6 sn sonra kapanır. `ToastBaglam` yoksa kartlar
 * bildirim göstermez, bu parça o bağlamı yeni kabuğa kurar. `metin`: yalnız `ds.teklif-geri-al` okunur.
 */
export function KabukTost({ children, metin }: { children: ReactNode; metin: Record<string, string> }) {
  const mobil = useMobil()
  const [tost, setTost] = useState<(TostIstek & { k: number }) | null>(null)
  const deger = useMemo(() => ({ goster: (t: TostIstek) => setTost({ ...t, k: Date.now() }) }), [])
  useEffect(() => {
    if (!tost || tost.dinle) return undefined
    const z = setTimeout(() => setTost(null), 6000)
    return () => clearTimeout(z)
  }, [tost])
  return (
    <ToastBaglam.Provider value={deger}>
      {children}
      {tost ? (
        <div
          key={tost.k}
          role="status"
          style={{
            position: 'fixed',
            left: mobil ? 'var(--bosluk-14)' : 'auto',
            right: mobil ? 'var(--bosluk-14)' : 'max(var(--bosluk-24), calc((100vw - var(--icerik-max)) / 2 + var(--bosluk-24)))',
            width: mobil ? undefined : '380px',
            top: 'calc(var(--kabuk-ust, 0px) + var(--bosluk-10))',
            zIndex: 70,
            borderRadius: 'var(--bosluk-16)',
            background: 'hsl(var(--text-strong))',
            color: 'hsl(var(--text-on-dark))',
            overflow: 'hidden',
            fontFamily: 'var(--font-sans)',
            boxShadow: '0 var(--bosluk-12) var(--bosluk-24) calc(-1 * var(--bosluk-10)) hsl(var(--text-strong) / 0.5)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-10) var(--bosluk-8) var(--bosluk-10) var(--bosluk-14)' }}>
            {tost.foto ? <span style={{ flex: 'none', width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', borderRadius: 'var(--bosluk-8)', background: 'hsl(var(--surface-card)) center / 80% no-repeat', backgroundImage: `url(${tost.foto})` }} /> : null}
            {/* Kabul turu D · TR-82: satır yüksekliği sabit 1,2 → iki satırlı yazı bile 36 px'lik Geri al düğmesinin altında kalır; tost 59 px (prototip), yazının satır yüksekliğine bağlı büyümez. */}
            <span data-tost-yazi="" style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.2 }}>{tost.metin}</span>
            {tost.geri ? (
              <button
                type="button"
                onClick={() => {
                  tost.geri?.()
                  setTost(null)
                }}
                style={{ height: 'var(--kontrol-36)', padding: '0 var(--bosluk-12)', border: 0, borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--text-on-dark) / 0.14)', color: 'hsl(var(--brand-cyan))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, cursor: 'pointer' }}
              >
                {metin['ds.teklif-geri-al']}
              </button>
            ) : null}
          </div>
          <div style={{ height: '3px', background: 'hsl(var(--brand-cyan))', animation: 'vhTostSure 6s linear forwards', transformOrigin: 'left' }} />
          <style>{'@keyframes vhTostSure{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
        </div>
      ) : null}
    </ToastBaglam.Provider>
  )
}
