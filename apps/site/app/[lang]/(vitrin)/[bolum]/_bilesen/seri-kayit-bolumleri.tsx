import { CutawayView } from '@/components/ds/family/CutawayView'
import { FAQ } from '@/components/ds/content/FAQ'
import { Card } from '@/components/ds/surface/Card'
import { ExpandRow } from '@/components/ds/button/ExpandRow'
import type { SeriKaydiAksesuari, SeriKaydiBlogu, SeriKaydiSecimi, SeriKaydiSorusu, SeriKesidi } from '@/lib/katalog/sayfa/seri-kaydi'

/**
 * Seri sayfasının `seri_kaydi` bölümleri (URN-286; prototip `Aile.dc.html:34,36,37`). Ayrıntılar: her blok bir açılır satır (öğeler "başlık · metin",
 * altında kaynak). Aksesuarlar: yalnız `aksesuar` bölümünden madde listesi (bloktan üretilmez). SSS: kayıttaki sorular, DS `FAQ`.
 */

export function SeriAyrintilari({ bloklar }: { bloklar: readonly SeriKaydiBlogu[] }) {
  return (
    <div style={{ borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
      {bloklar.map((b) => (
        <ExpandRow key={b.baslik} baslik={b.baslik}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {b.ogeler.map((o) => (
              <p key={o.b} style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>
                <b style={{ color: 'hsl(var(--text-strong))' }}>{o.b}</b> · {o.t}
              </p>
            ))}
            {b.kaynak === undefined ? null : <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-muted))' }}>{b.kaynak}</span>}
          </div>
        </ExpandRow>
      ))}
    </div>
  )
}

export function SeriAksesuarlari({ aksesuar }: { aksesuar: SeriKaydiAksesuari }) {
  return (
    // SR-81 (prototip `Aile.dc.html` aksesuar listesi): satır 12 px dikey dolgu + ince alt çizgi, başlık 600, açıklama küçük gövde 1,5; liste okuma genişliğinde (760).
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', maxWidth: 'var(--okuma-max)' }}>
      {aksesuar.ogeler.map((o) => (
        <li key={o.b} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', padding: 'var(--bosluk-12) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', color: 'hsl(var(--text-body))' }}>
          <b style={{ fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{o.b}</b>
          <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, textWrap: 'pretty' }}>{o.t}</span>
        </li>
      ))}
    </ul>
  )
}

export function SeriSss({ baslik, sorular, dil }: { baslik: string; sorular: readonly SeriKaydiSorusu[]; dil: 'tr' | 'en' }) {
  return <FAQ baslik={baslik} sorular={sorular.map((q) => ({ soru: q.soru, cevap: q.cevap }))} tekAcik dil={dil === 'tr' ? 'TR' : 'EN'} />
}

/** "Hangisi bana göre" (prototip `Aile.dc.html:25`): kart ızgarası; her kartta başlık ve kısa açıklama. */
export function SeriHangisi({ secimler }: { secimler: readonly SeriKaydiSecimi[] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-dar)), 1fr))', gap: 'var(--bosluk-12)' }}>
      {secimler.map((h) => (
        <Card key={h.ad} dolgu="18px">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
            <b style={{ fontSize: 'var(--size-body)', color: 'hsl(var(--primary-navy))' }}>{h.ad}</b>
            <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{h.ne}</span>
          </div>
        </Card>
      ))}
    </div>
  )
}

/**
 * "Yapısı ve parçaları" (prototip DS `CutawayView`): kesit görseli, numaralı işaretler ve kısa açıklama listesi. Başlık bileşenin kendisindedir
 * (kayıttaki kesit başlığı, yoksa `baslikYedek`): bölüm kabı ayrıca başlık çizmez (SR-83).
 */
export function SeriKesit({ kesit, metin, baslikYedek }: { kesit: SeriKesidi; metin: Record<string, string>; baslikYedek?: string }) {
  const baslik = kesit.baslik ?? baslikYedek
  return (
    <CutawayView
      gorsel={kesit.gorsel}
      alt={kesit.alt}
      isaretler={kesit.isaretler.map((i) => ({ x: i.x, y: i.y, ad: i.ad, ...(i.aciklama === undefined ? {} : { aciklama: i.aciklama }) }))}
      {...(baslik === undefined ? {} : { baslik })}
      /* SR-56…59: prototip seri sayfasında kesit AÇIK başlar (`acik: this.state.kesitA !== false`, Aile.dc.html:46 kesit); ziyaretçi kapatabilir. */
      ilkAcik
      metin={metin}
    />
  )
}
