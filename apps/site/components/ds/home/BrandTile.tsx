'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { Card } from '../surface/Card'
import { kartOznitelikleri } from './kartBaglanti'

/* BrandTile — marka logosu kutusu (ana sayfa "Markalar"). Kart yüzeyi Card'dan; logo alt metni markanın adıdır. */
export interface BrandTileProps {
  ad: string
  logo: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
  mobil?: boolean
  style?: React.CSSProperties
}

export function BrandTile({ ad, logo, href, onClick, mobil = false, style }: BrandTileProps) {
  const MOB = React.useContext(OlcuBaglam)
  return (
    <Card {...kartOznitelikleri(href, onClick)} title={ad} dolgu={MOB ? 'var(--bosluk-12)' : '12px 16px'} style={{ alignItems: 'center', justifyContent: 'center', height: MOB ? 'var(--bosluk-72, 72px)' : mobil ? '64px' : '96px', borderRadius: MOB ? 'var(--radius-kart)' : undefined, ...style }}>
      <img src={guvenliAdres(logo)} alt={ad} loading="lazy" decoding="async" style={MOB ? { width: '82%', height: '32px', objectFit: 'contain' } : { width: '100%', height: '48px', objectFit: 'contain' }} />
    </Card>
  )
}
