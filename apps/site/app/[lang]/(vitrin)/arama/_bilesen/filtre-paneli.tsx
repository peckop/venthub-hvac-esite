'use client'

import { useRouter } from 'next/navigation'
import type { CSSProperties } from 'react'
import { Chip } from '@/components/ds/surface/Chip'

/**
 * Arama süzgeci (URN-203 AR-10..13): ürün türü ve marka çipleri + Temizle. Her çipin adresi sunucuda hesaplanır (`?q` korunur, `tur`/`marka`
 * yazılır, sayfa 1'e döner); tıklama yalnız o adrese gider, süzme sunucuda yapılır (liste ve sayaç anında değil, sayfa yenilenince değişir).
 * Seçili çip `aria-pressed` + "✓" (DS `Chip`), sayısı 0 olan seçili olmayan çip `disabled`. Bir grupta 2'den az çip varsa panel çizilmez.
 */

export interface SuzgecCipi {
  deger: string
  ad: string
  sayi: number
  secili: boolean
  /** Bu çipe basınca gidilecek adres (seçiliyse seçimi kaldıran adres). */
  href: string
}

const KUTU: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-12)',
  padding: 'var(--bosluk-16) var(--bosluk-18)',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--bosluk-16)',
}
const SATIR: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }
const ETIKET: CSSProperties = { fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }
const SAYI: CSSProperties = { fontWeight: 400, fontVariantNumeric: 'tabular-nums' }

export function FiltrePaneli({
  turler,
  markalar,
  temizleAdresi,
  metin,
}: {
  turler: readonly SuzgecCipi[]
  markalar: readonly SuzgecCipi[]
  /** Seçim varsa Temizle'nin adresi (yalnız `?q` kalır); yoksa `null` ve düğme çizilmez (AR-11). */
  temizleAdresi: string | null
  metin: Record<string, string>
}) {
  const yonlendirici = useRouter()
  // AR-10: panel yalnız bir grupta ≥2 çip varken anlamlıdır.
  if (turler.length < 2 && markalar.length < 2) return null
  const git = (href: string) => () => yonlendirici.push(href, { scroll: false })
  const grup = (ad: string, cipler: readonly SuzgecCipi[]) =>
    cipler.length < 2 ? null : (
      <div role="group" aria-label={ad} style={SATIR}>
        <span style={ETIKET}>{ad}</span>
        {cipler.map((c) => (
          <Chip key={c.deger} secili={c.secili} disabled={c.sayi === 0 && !c.secili} onClick={git(c.href)}>
            {c.ad} <span style={SAYI}>{c.sayi}</span>
          </Chip>
        ))}
      </div>
    )
  return (
    <section aria-labelledby="arama-filtre" style={KUTU} data-arama-filtre="">
      <div style={{ ...SATIR, justifyContent: 'space-between' }}>
        <h2 id="arama-filtre" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600 }}>
          {metin['ds.filtrele']}
        </h2>
        {temizleAdresi === null ? null : (
          <Chip onClick={git(temizleAdresi)} data-arama-temizle="">
            {metin['t.temizle']}
          </Chip>
        )}
      </div>
      {grup(metin['ds.urun-turu'] ?? '', turler)}
      {grup(metin['t.marka'] ?? '', markalar)}
    </section>
  )
}
