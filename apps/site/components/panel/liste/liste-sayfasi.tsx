'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { Segmented } from '@/components/ds/form/Segmented'

import { useDarEkran } from './dar-ekran'

/**
 * Panel "liste sayfası" kalıbı (TSR-277; prototip PanelSite.dc.html 14-25): Satış ve Ürün ekranlarının ortak sayfa kabuğu.
 * Parçalar: `ListeSayfasi` (H1 + alt yazı, yan boşluk 24), `ListeSuzgecSatiri` (kısa hap süzgeç + ana düğme + durum iletisi),
 * `liste-parcalari.tsx` (kart yığını, kart başlığı, boş kart). Veriyi çekmez; metinleri çağıranın sözlükten verdiği hazır dizgilerdir
 * (istemci bileşeni `@/i18n` almaz). Kırıntı bu kalıpta YOKTUR.
 */

export interface ListeSayfasiProps {
  baslik: string
  /** Başlığın altındaki tek satır açıklama. */
  alt?: string
  /** Sayfa gövdesi: süzgeç satırı ve liste (çağıranın Suspense sınırı burada olur, başlık hemen gelir). */
  children: ReactNode
}

export function ListeSayfasi({ baslik, alt, children }: ListeSayfasiProps) {
  const dar = useDarEkran()
  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-16) var(--bosluk-24)' }}>
      <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      {children}
    </main>
  )
}

export interface ListeSuzgecSatiriProps {
  secenekler: ReadonlyArray<{ id: string; ad: string }>
  /** Seçili sekme; çağıran varsayılan olarak İLK sekmeyi verir ("Hepsi" değil). */
  secili: string
  /** Sekme kimliği → gidilecek adres (sunucu süzgeci adreste durur). */
  adresler: Readonly<Record<string, string>>
  /** Süzgecin erişilebilir adı. */
  etiket: string
  /** Ana düğme (dolu kiremit, sayfada tek). `onClick` yoksa düğme etkin görünür, basılınca `henuzAcik` iletisi çıkar. */
  eylem?: { ad: string; onClick?: () => void }
  /** "Henüz açık değil" (sözlük `pu.henuz-acik-degil`). */
  henuzAcik: string
}

export function ListeSuzgecSatiri({ secenekler, secili, adresler, etiket, eylem, henuzAcik }: ListeSuzgecSatiriProps) {
  const yonlendirici = useRouter()
  const [ileti, setIleti] = useState('')
  const tikla = (): void => {
    if (eylem?.onClick === undefined) setIleti(henuzAcik)
    else {
      setIleti('')
      eylem.onClick()
    }
  }
  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <Segmented
          secenekler={secenekler.map((s) => ({ id: s.id, ad: s.ad }))}
          secili={secili}
          etiket={etiket}
          onSec={(id) => {
            const adres = adresler[id]
            if (adres !== undefined) yonlendirici.push(adres)
          }}
        />
        {eylem === undefined ? null : (
          <Button tur="ana" onClick={tikla}>
            {eylem.ad}
          </Button>
        )}
      </div>
      {/* Durum iletisi yalnız basılınca eklenir: sayfada başka `role="status"` (ör. kesildi uyarısı) varsa boş bölge onu bozmasın. */}
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, marginTop: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
    </div>
  )
}
