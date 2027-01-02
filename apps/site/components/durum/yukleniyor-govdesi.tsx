'use client'

import { useContext } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { useDurumMetni } from './durum-metni'

/**
 * Yükleniyor gövdesi (şartname ALT-370 DR-11..DR-13; prototip Durum.dc.html `yukleniyor` hâli): kap `aria-busy`, üstte durum yazısı
 * (`role=status`), altında DS `LoadingSkeleton` `tur="kart"` 6 kart. Metin sözlükte `tx.yukleniyor` ("Modeller yükleniyor…"); genel metin
 * sözlükte yok (GB-5), mevcut anahtar kullanılır. Yalnız dinamik, oturumlu segmentlerin `loading.tsx` dosyalarından çağrılır
 * (`loading-kapsami.test.ts`): `loading.tsx` sayfayı Suspense'e sarar ve statik sayfanın sunucu HTML'ini gizli akış bloğuna iter (kural 5).
 * Marka işareti (`isaret`) verilmez: kabuk işareti bu ağaçta yok; iskelet işaretsiz çizilir.
 */
export function YukleniyorGovdesi() {
  const m = useDurumMetni()
  const mobil = useContext(OlcuBaglam)
  return (
    <main id="icerik" data-tur="yukleniyor" className="w-full px-bosluk-16 pb-block md:px-page" style={{ paddingTop: 'var(--kapak-ust)' }}>
      <section data-screen-label="durum-yukleniyor" lang={m.dil} aria-busy="true" className="mx-auto flex w-full max-w-icerik flex-col gap-bosluk-16">
        <span role="status" style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {m.yukleniyor}
        </span>
        <LoadingSkeleton tur="kart" adet={6} mobil={mobil} />
      </section>
    </main>
  )
}
