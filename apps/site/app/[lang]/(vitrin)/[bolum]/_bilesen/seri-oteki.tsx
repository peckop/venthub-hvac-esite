import type { CSSProperties } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import type { Dil } from '@/lib/dil'
import type { SeriKarti } from '@/lib/katalog/sayfa/icerik'
import { yerelAd } from '@/lib/katalog/sayfa/metin'

/**
 * Seri sayfasının "Bu ürün X serisinden" bölümü (TSR-150, SR-87, SR-88): etiket "Bu ürün X serisinden", başlık "X serisinin öteki ürünleri"
 * (URN-260), altında aynı üst ailedeki öteki seriler, foto kartı (ad, "n model", bağlantı). Prototip koşulu: ailede ≥2 seri; koşul dışında bölüm
 * yoktur (yer tutucu çizilmez: başlık üst aile adını ister).
 * SUNUCU bileşenidir; kart istemci ucudur ama yalnız düz veri alır. Kartın kökü `data-etkin="cerceve"` taşır: üstüne gelince kenar petrol olur
 * (Tasarım kuralı #3147, `taban.css`; prototip TR-50/AR-17 kalıbı). Boş liste çizilmez.
 */

const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
  alignItems: 'stretch',
}

export function SeriOteki({ kartlar, etiket, baslik, dil, metin }: { kartlar: readonly SeriKarti[]; etiket: string; baslik: string; dil: Dil; metin: Record<string, string> }) {
  if (kartlar.length === 0) return null
  return (
    <section id="k-oteki" data-bolum="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', scrollMarginTop: 'var(--capa-pay)' }}>
      <SectionHeading etiket={etiket} baslik={baslik} />
      <ul style={IZGARA}>
        {kartlar.map((kart) => (
          <li key={kart.slug}>
            <CategoryCard
              kategori={{ slug: kart.slug, ad: kart.kisaAd ?? kart.ad, foto: kart.foto ?? null, ...(kart.modelSayisi === undefined ? {} : { modelSayisi: kart.modelSayisi }) }}
              {...(kart.href === undefined ? {} : { href: kart.href })}
              metin={metin}
              yerel={yerelAd(dil)}
              data-etkin="cerceve"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
