import type { CSSProperties } from 'react'
import { guvenliAdres } from '@/components/ds/listing/guvenliAdres'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import type { SeriKarti } from '@/lib/katalog/sayfa/icerik'

/**
 * Seri sayfasının "Bu ürün X serisinden" bölümü (TSR-150, SR-87, SR-88; TSR-188 prototip kalıbı): kutulu bölüm, üstte etiket + başlık (URN-260),
 * altında aynı üst ailedeki öteki seriler küçük foto + ad bağlantısı (prototip Aile.dc.html:42: kutu 18 px iç boşluk, kenar --border-row, köşe 14;
 * foto 96×72, ad caption/600, "n model" yok). Prototip koşulu: ailede ≥2 seri; koşul dışında bölüm yoktur (yer tutucu çizilmez).
 * SUNUCU bileşenidir; foto istemci ucudur ama yalnız düz veri alır. Bağlantı `data-etkin="cerceve"` taşır (Tasarım kuralı #3147, `taban.css`).
 */

const KUTU: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-14)',
  padding: 'var(--bosluk-18)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-row))',
  borderRadius: 'var(--bosluk-14)',
  background: 'hsl(var(--surface-card))',
  scrollMarginTop: 'var(--capa-pay)',
}
const ETIKET: CSSProperties = {
  fontSize: 'var(--size-overline)',
  letterSpacing: 'var(--track-overline)',
  fontWeight: 'var(--weight-overline)',
  textTransform: 'uppercase',
  color: 'hsl(var(--text-body))',
}
const IZGARA: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: 'var(--bosluk-12)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(var(--kolon-mini), 1fr))',
}
const KART: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 'var(--bosluk-6)',
  minHeight: 'var(--hedef-min)',
  textDecoration: 'none',
  color: 'hsl(var(--text-strong))',
}
const AD: CSSProperties = { fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.25, textAlign: 'center' }

/** `dil` ve `metin` çağıran kodun (seri-govdesi) eski imzası için kabul edilir; kart artık "n model" yazmadığından kullanılmaz. */
export function SeriOteki({ kartlar, etiket, baslik, alt, id = 'k-oteki' }: { kartlar: readonly SeriKarti[]; etiket: string; baslik: string; alt?: string; id?: string; dil?: string; metin?: Record<string, string> }) {
  if (kartlar.length === 0) return null
  return (
    <section id={id} data-bolum="" style={KUTU}>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
        {etiket === '' ? null : <span style={ETIKET}>{etiket}</span>}
        <h2 style={{ margin: 0, fontSize: 'var(--size-h4)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>{baslik}</h2>
        {alt === undefined ? null : <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{alt}</span>}
      </span>
      <ul style={IZGARA}>
        {kartlar.map((kart) => {
          const ad = kart.kisaAd ?? kart.ad
          const href = guvenliAdres(kart.href)
          const icerik = (
            <>
              <PhotoStage src={kart.foto ?? null} bos={!kart.foto} alt="" boy="satir" genislik="96px" yukseklik={72} />
              <span style={AD}>{ad}</span>
            </>
          )
          return (
            <li key={kart.slug}>
              {href ? (
                <a href={href} data-etkin="cerceve" style={KART}>
                  {icerik}
                </a>
              ) : (
                <span style={KART}>{icerik}</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
