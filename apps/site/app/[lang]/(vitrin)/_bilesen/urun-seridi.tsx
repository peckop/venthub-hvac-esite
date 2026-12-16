'use client'

import { useContext, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { ProductCard } from '@/components/ds/listing/ProductCard'
import { ScrollArrows } from '@/components/ds/navigation/ScrollArrows'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { UrunKartiVerisi } from '@/lib/katalog/sayfa/anasayfa'

/**
 * Ana sayfa ürün şeridi (URN-212 D2; prototip `AnaSayfa.dc.html` satır 18, 35, 56): bölüm başlığı + "Tümü →", son şeritte devam
 * bağlantısı, masaüstünde taşma varken ‹ › okları, yatay kayan kart şeridi. İSTEMCİ ucu: oklar şeridin kaydırma kutusunu
 * yönetir (ölçü + kaydırma) ve `ProductCard` işlev prop'u (`onAc`) ister; RSC'den yalnız düz veri gelir. Kart bağlantısı
 * `ProductCard`ta `href` olmadığı için `onAc` ile sayfa geçişidir (DS'te `href` prop'u eksik, rapora yazıldı).
 *
 * Ölçüler (prototip satır 13): masaüstünde ekranda en çok 4 kart (`(genişlik − 3 boşluk) / 4`), telefonda 176 px kart; ikisi
 * `max()` ile tek ifadede (medya sorgusu gerekmez, ilk çizimde sıçrama yok). Oklar yalnız masaüstünde ve içerik kutudan genişken
 * (prototip `tasmaOlc`: `scrollWidth > clientWidth + 4`); kaydırma görünür genişliğin %80'i, en az 200 px (prototip `kay`).
 */
export interface UrunSeridiProps {
  id: string
  /** Sayfadaki ilk şerit (prototipte `grup1`: sıra sayfa düzeninde ayrıdır). */
  ilk: boolean
  baslik: string
  tumu?: { metin: string; href: string; aria: string }
  /** Yalnız son şeritte: "Tüm ürün ağacı →". */
  devam?: { ad: string; href: string }
  kartlar: readonly UrunKartiVerisi[]
  /** `ProductCard` sözcükleri (sözlük parçası, bkz. `anasayfa-metin.ts`). */
  metin: Record<string, string>
  oklar: { onceki: string; sonraki: string }
  yerel: string
}

const IZ_STILI: CSSProperties = {
  gridAutoColumns: 'max(176px, calc((100% - 3 * var(--bosluk-16)) / 4))',
  scrollbarWidth: 'none',
}

const KARTA_ENI_STILI: CSSProperties = { width: '100%' }
const BASLIK_STILI: CSSProperties = { flex: '1 1 320px', minWidth: 0 }

export function UrunSeridi({ id, ilk, baslik, tumu, devam, kartlar, metin, oklar, yerel }: UrunSeridiProps) {
  const yonlendirici = useRouter()
  const mobil = useContext(OlcuBaglam)
  const iz = useRef<HTMLDivElement>(null)
  const [tasiyor, setTasiyor] = useState(false)

  useEffect(() => {
    const kutu = iz.current
    if (kutu === null || typeof ResizeObserver === 'undefined') return
    // İlk ölçüm de bu geri çağrıdır (gözlem başlayınca bir kez tetiklenir); kutu genişliği değişince yeniden ölçülür.
    const gozlemci = new ResizeObserver(() => setTasiyor(kutu.scrollWidth > kutu.clientWidth + 4))
    gozlemci.observe(kutu)
    return () => gozlemci.disconnect()
  }, [])

  const kaydir = (yon: 1 | -1) => {
    const kutu = iz.current
    if (kutu !== null) kutu.scrollBy({ left: yon * Math.max(200, kutu.clientWidth * 0.8), behavior: 'smooth' })
  }

  return (
    <section data-as={ilk ? 'grup1' : 'grup'} aria-label={baslik} className="flex min-w-0 flex-col gap-bosluk-12">
      <div className="flex items-center justify-between gap-x-bosluk-16 gap-y-bosluk-8">
        <div className="flex min-w-0 flex-1 flex-col gap-bosluk-4">
          <SectionHeading baslik={baslik} tumu={tumu} mobil={mobil} style={BASLIK_STILI} />
        </div>
        <div className="flex items-center gap-bosluk-10">
          {devam === undefined ? null : (
            <Button tur="baglanti" href={devam.href}>
              {devam.ad}
            </Button>
          )}
          {!mobil && tasiyor ? (
            <ScrollArrows onOnceki={() => kaydir(-1)} onSonraki={() => kaydir(1)} oncekiEtiket={oklar.onceki} sonrakiEtiket={oklar.sonraki} />
          ) : null}
        </div>
      </div>
      <div
        ref={iz}
        id={id}
        data-serit=""
        className="grid min-w-0 grid-flow-col snap-x snap-mandatory gap-bosluk-12 overflow-x-auto overflow-y-hidden pb-bosluk-6 md:gap-bosluk-16"
        style={IZ_STILI}
      >
        {kartlar.map((kart) => {
          const { href, seriHref } = kart
          const urun = seriHref === undefined ? kart.urun : { ...kart.urun, onSeri: () => yonlendirici.push(seriHref) }
          return (
            <div key={kart.urun.sku} className="flex min-w-0 snap-start self-stretch">
              <ProductCard urun={urun} ayrinti metin={metin} yerel={yerel} onAc={href === undefined ? undefined : () => yonlendirici.push(href)} style={KARTA_ENI_STILI} />
            </div>
          )
        })}
      </div>
    </section>
  )
}
