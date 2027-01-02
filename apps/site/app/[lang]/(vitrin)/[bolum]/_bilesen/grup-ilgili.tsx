'use client'

import React from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupIlgiliTur } from '@/lib/katalog/sayfa/grup-ilgili'

/**
 * Ürün grubu sayfasının "İlgili ürün türleri" bölümü (TSR-150, GR-52/53; prototip `UrunGrubu.dc.html` `k-baglanti`): başka gruplarda duran,
 * bu ihtiyaçla birlikte seçilen türlerin kartları. Kart gerçek bağlantıdır (tek serili türde seri sayfası); kart ızgarası tür kartlarıyla
 * aynıdır. Türü olmayan grupta bölüm çizilmez (yalnız konut grubunda vardır).
 */
export interface GrupIlgiliProps {
  dil: 'tr' | 'en'
  baslik: string
  alt: string
  turler: readonly GrupIlgiliTur[]
  /** Kart metni (`turBolumuMetni`). */
  metin: Record<string, string>
}

export function GrupIlgili({ dil, baslik, alt, turler, metin }: GrupIlgiliProps) {
  const mobil = React.useContext(OlcuBaglam)
  if (turler.length === 0) return null
  return (
    <section id="k-baglanti" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
      <SectionHeading baslik={baslik} alt={alt} mobil={mobil} />
      {/* GR-53 (c): prototip `[data-vh-urun-grubu][data-mob="1"] [data-vh-izgara]` telefonda kartları 2 sütun ve 10 px aralıkla yan yana dizer (auto-fill 220 px telefonda tek sütun verirdi). */}
      <div data-vh-izgara="" style={{ display: 'grid', gridTemplateColumns: mobil ? 'repeat(2, minmax(0, 1fr))' : 'var(--izgara-kategori)', gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-16)', alignItems: 'stretch' }}>
        {turler.map((t) => (
          <CategoryCard
            key={t.kod}
            kategori={{ slug: t.slug, ad: t.ad, foto: t.foto ?? null, modelSayisi: t.modelSayisi }}
            {...(t.href === undefined ? {} : { href: t.href })}
            mobil={mobil}
            metin={metin}
            yerel={dil === 'tr' ? 'tr-TR' : 'en-US'}
          />
        ))}
      </div>
    </section>
  )
}
