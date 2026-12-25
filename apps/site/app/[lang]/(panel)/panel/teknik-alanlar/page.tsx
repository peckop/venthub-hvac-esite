import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { TeknikVerisi } from './bolumler'
import { teknikMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Teknik alanlar (URN-378; şartname paneltekniğin TK-1..TK-10): SALT OKUNUR sözlük ekranı. Kapı ilk satırda (bunu page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS; yönetici kiracısı canlı profilden, yönetici anahtarı yok); hiçbir yazma çağrılmaz. "Yeni alan iste" ve talep paneli
 * arka ucu olmadığı için devre dışıdır ("Henüz açık değil"). Suspense yalnız veri bölümünü sarar (kural 5).
 */
export default async function TeknikAlanlarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const metin = teknikMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.teknik']}</h1>
          <p style={{ margin: 0 }}>{metin['pt.alt']}</p>
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['pt.talep']}
        </Button>
      </header>
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={3} etiket={metin['pu.yukleniyor']} />}>
        <TeknikVerisi supabase={supabase} dil={lang} metin={metin} />
      </Suspense>
    </main>
  )
}
