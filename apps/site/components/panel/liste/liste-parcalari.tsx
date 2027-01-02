import type { ReactNode } from 'react'

import { Card } from '@/components/ds/surface/Card'

/**
 * Liste sayfası kalıbının sunucu-güvenli parçaları (TSR-277; prototip PanelSite.dc.html 22-25): kart yığını (kartlar arası 16),
 * kart başlığı (altı çizili bağlantı-düğme biçimi, 13/600) ve kart içinde boş hâl (başlık 13/600 + açıklama 13/400). Durum yok.
 */

/** Kart yığını: her çocuk bir `<li>`; kartlar arası boşluk 16 (prototip gap). */
export function ListeKartlari({ etiket, children }: { etiket: string; children: ReactNode }) {
  return (
    <ul aria-label={etiket} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', margin: 0, padding: 0, listStyle: 'none' }}>
      {children}
    </ul>
  )
}

/**
 * Kart başlığı: DS `Button tur="baglanti"` görünümü (petrol, altı çizili, 13/600, 36 px satır). `<summary>` içinde kullanılır:
 * özetin kendisi tıklanır ve klavyeyle açılır; içine ikinci bir düğme konmaz.
 */
export function ListeKartBasligi({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 'var(--hedef-min)',
        color: 'hsl(var(--primary-navy))',
        fontFamily: 'var(--font-sans)',
        fontSize: 'var(--size-caption)',
        fontWeight: 600,
        lineHeight: 1,
        textDecoration: 'underline',
        textUnderlineOffset: '3px',
      }}
    >
      {children}
    </span>
  )
}

/** Boş hâl: kart içinde başlık + açıklama (kartsız düz metin değil). Süzgeçte kayıt yokken çağıran bunu çizer. */
export function ListeBosKart({ baslik, aciklama }: { baslik: string; aciklama?: string }) {
  return (
    <Card>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <p style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600 }}>{baslik}</p>
        {aciklama === undefined ? null : <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{aciklama}</p>}
      </div>
    </Card>
  )
}
