import { Button } from '@/components/ds/button'

/**
 * Hesabım boş durum kartı (TSR-199, HT-9, HT-12, HT-17): başlık (kart başlığı 18/600; seviye varsayılan h2: sayfa h1'inden sonra başlık sırası atlamaz, Genel bakışta h2 bölüm başlığının altında h3 = prototip A1), açıklama ve çerçeveli tek eylem. Boş ekran gizlenmez, çizilir
 * (onaylı karar 6). Eylem adresi rota tablosundan gelir; yoksa (kayıt ya da dil sayfası yok) bağlantı çizilmez, kart yine görünür.
 * Sunucu ve istemci bileşenlerinden kullanılır (durumsuz).
 */
export interface BosDurumProps {
  baslik: string
  aciklama: string
  eylemAdi: string
  eylemHref: string | null
  /** Başlık seviyesi: sayfa h1'inden hemen sonra h2, bir h2 bölüm başlığının altında h3. */
  seviye?: 2 | 3
}

export function BosDurum({ baslik, aciklama, eylemAdi, eylemHref, seviye = 2 }: BosDurumProps) {
  const Baslik = seviye === 3 ? 'h3' : 'h2'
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
      <Baslik style={{ margin: 0, fontSize: 'var(--size-h3)', fontWeight: 600 }}>{baslik}</Baslik>
      <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{aciklama}</p>
      {eylemHref === null ? null : (
        <Button tur="cerceveli" href={eylemHref}>
          {eylemAdi}
        </Button>
      )}
    </div>
  )
}
