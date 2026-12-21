'use client'

import { useRouter } from 'next/navigation'
import { ChoiceRow } from '@/components/ds/form/ChoiceRow'

/**
 * İletişim konu satırları (URN-240). DS `ChoiceRow` eylem satırı düğmedir; gezinme burada bağlanır (`HakkimizdaSonraki` ile aynı
 * kalıp). Satır tıklanınca konunun kendi sayfası açılır; İletişim'de ikinci bir form çizilmez (prototip).
 */
export function IletisimKonulari({
  baslik,
  konular,
}: {
  baslik: string
  konular: readonly { no: string; baslik: string; alt: string; sag: string; href: string }[]
}) {
  const router = useRouter()
  return (
    <div
      role="list"
      aria-label={baslik}
      data-il="konu"
      style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-iletisim-konu)', gap: 'var(--bosluk-8)' }}
    >
      {konular.map((k) => (
        <div role="listitem" key={k.no} style={{ display: 'flex' }}>
          <ChoiceRow tur="eylem" no={k.no} baslik={k.baslik} alt={k.alt} sag={k.sag} boy="buyuk" onClick={() => router.push(k.href)} />
        </div>
      ))}
    </div>
  )
}
