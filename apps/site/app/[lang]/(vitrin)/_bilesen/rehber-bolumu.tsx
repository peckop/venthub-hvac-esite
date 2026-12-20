'use client'

import { useContext } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { GuideShowcase, type GuideShowcaseRehber } from '@/components/ds/home/GuideShowcase'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Ana sayfa Bilgi Merkezi bölümü (URN-212 D4; prototip `AnaSayfa.dc.html` satır 24). İstemci ucudur çünkü `GuideShowcase` telefon
 * kipini prop ile alır ve kip kabuktaki bağlamdadır; veri sunucudan düz olarak gelir. Rehber yoksa hiçbir şey çizilmez.
 */
export function RehberBolumu({
  baslik,
  tumu,
  rehberler,
  oklar,
  dil,
}: {
  baslik: string
  tumu?: { metin: string; href: string; aria: string }
  rehberler: GuideShowcaseRehber[]
  oklar: { onceki: string; sonraki: string }
  dil: 'TR' | 'EN'
}) {
  const mobil = useContext(OlcuBaglam)
  if (rehberler.length === 0) return null
  return (
    <section data-as="rehber" className="flex flex-col gap-bosluk-14">
      <SectionHeading baslik={baslik} tumu={tumu} />
      <GuideShowcase rehberler={rehberler} serit mobil={mobil} metin={{ 't.onceki': oklar.onceki, 't.sonraki': oklar.sonraki }} dil={dil} />
    </section>
  )
}
