'use client'

import { useParams } from 'next/navigation'
import { dilCoz } from '@/lib/dil'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'

/**
 * "Teklif bulunamadı" gövdesi (STS-52, TSR-200, TO-25). `not-found` dosyası parametre almaz: dil adresten (`useParams`) okunur,
 * iki dilin kısa metin tablosu ve destek adresi sunucuda hazırlanıp geçirilir (tam sözlük istemciye gitmez; INV-YENI-SITE-SOZLUK-3).
 * HTTP durumu 404'tür; bu dosya yalnız gövdeyi çizer (durumu sayfadaki `notFound()` verir). Kabuk (site menüsü, alt bilgi) SiteShell'in.
 */
export type TeklifYokMetni = Record<'tr' | 'en', { baslik: string; alt: string; destek: string; destekAdresi: string }>

export function YokGovdesi({ metin }: { metin: TeklifYokMetni }) {
  const { lang } = useParams<{ lang?: string }>()
  const dil = dilCoz(lang ?? '')?.dil ?? 'tr'
  const m = metin[dil]
  return (
    <main id="icerik" data-tur="teklif-onay-yok" className="w-full px-bosluk-16 pb-block md:px-page" style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div data-sayfa="teklif-onay-yok" lang={dil} className="mx-auto flex w-full max-w-icerik flex-col gap-bosluk-20">
        <PageTitle baslik={m.baslik} alt={m.alt} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" href={m.destekAdresi}>
            {m.destek}
          </Button>
        </div>
      </div>
    </main>
  )
}
