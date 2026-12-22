import { Button } from '@/components/ds/button'

/**
 * Hesabım boş durum kartı (TSR-199, HT-9, HT-12, HT-17): başlık (h2: başlık sırası h1 sonrası atlanmaz, axe heading-order), açıklama ve çerçeveli tek eylem. Boş ekran gizlenmez, çizilir
 * (onaylı karar 6). Eylem adresi rota tablosundan gelir; yoksa (kayıt ya da dil sayfası yok) bağlantı çizilmez, kart yine görünür.
 * Sunucu ve istemci bileşenlerinden kullanılır (durumsuz).
 */
export interface BosDurumProps {
  baslik: string
  aciklama: string
  eylemAdi: string
  eylemHref: string | null
}

export function BosDurum({ baslik, aciklama, eylemAdi, eylemHref }: BosDurumProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 'var(--space-grid)',
        padding: 'var(--bosluk-24)',
        boxSizing: 'border-box',
        background: 'hsl(var(--surface-card))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      <h2 style={{ margin: 0, fontSize: 'var(--size-h3)', fontWeight: 600 }}>{baslik}</h2>
      <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{aciklama}</p>
      {eylemHref === null ? null : (
        <Button tur="cerceveli" href={eylemHref}>
          {eylemAdi}
        </Button>
      )}
    </div>
  )
}
