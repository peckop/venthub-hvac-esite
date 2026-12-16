import type { CSSProperties } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { BrandTile } from '@/components/ds/home/BrandTile'
import { StepCard } from '@/components/ds/home/StepCard'
import type { MarkaKarosu } from '@/lib/katalog/sayfa/anasayfa'

/**
 * Ana sayfanın sunucu bölümleri (URN-212 D1). SUNUCU bileşenleridir: DS parçaları istemci ucudur ama yalnız düz veri alır
 * (işlev prop'u yok). Boş bölüm çizilmez. Prototip: `AnaSayfa.dc.html` Amazon düzeni, satır 23 (Nasıl teklif alınır) ve 25 (Markalar);
 * bölüm sırası satır 13'teki `order` kurallarından: adım → marka → ürün şeritleri.
 */

/**
 * Sayfa kabı: `[bolum]/_bilesen/liste-bolumleri.tsx` (#3030) ile aynı sınıflar ve üst boşluk; o PR birleşince tek yerden alınır.
 * Bölümler arası boşluk prototipteki `[data-oluk]{gap:var(--sayfa-ara)}` (olcu.css: masaüstü 56, `data-olcu="mobil"` altında 24).
 */
export const SAYFA_KABI_SINIFI = 'mx-auto flex w-full max-w-icerik flex-col px-page-mobile pb-block md:px-page'
export const SAYFA_KABI_STILI: CSSProperties = { paddingTop: 'var(--kapak-ust)', gap: 'var(--sayfa-ara)' }

const KART_BOYU: CSSProperties = { width: '100%', height: '100%' }

/** "Nasıl teklif alınır": üç numaralı adım (teklif kipi). Telefonda tek sütun (prototip satır 13). */
export function NasilTeklif({ baslik, adimlar }: { baslik: string; adimlar: readonly string[] }) {
  if (adimlar.length === 0) return null
  return (
    <section data-as="adim" className="flex flex-col gap-bosluk-14">
      <SectionHeading baslik={baslik} />
      <div data-izgara="adim" className="grid grid-cols-1 gap-bosluk-12 md:grid-cols-3">
        {adimlar.map((metin, i) => (
          <StepCard key={metin} no={String(i + 1)} metin={metin} style={KART_BOYU} />
        ))}
      </div>
    </section>
  )
}

/** Marka karoları grid'i: masaüstünde 7 sütun, telefonda 104 px karoluk yatay kayan şerit (prototip satır 13, 25). */
export function MarkaIzgarasi({
  baslik,
  tumu,
  karolar,
}: {
  baslik: string
  tumu?: { metin: string; href: string; aria: string }
  karolar: readonly MarkaKarosu[]
}) {
  if (karolar.length === 0) return null
  return (
    <section data-as="marka" className="flex flex-col gap-bosluk-14">
      <SectionHeading baslik={baslik} tumu={tumu} />
      <ul
        data-izgara="marka"
        className="m-0 grid list-none grid-cols-7 gap-bosluk-10 p-0 max-md:-mx-page-mobile max-md:snap-x max-md:snap-proximity max-md:scroll-px-page-mobile max-md:grid-flow-col max-md:grid-cols-none max-md:gap-bosluk-8 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-page-mobile"
        style={{ gridAutoColumns: '104px' }}
      >
        {karolar.map((karo) => (
          <li key={karo.slug} className="min-w-0 snap-start">
            <BrandTile ad={karo.ad} logo={karo.logo} href={karo.href} style={KART_BOYU} />
          </li>
        ))}
      </ul>
    </section>
  )
}
