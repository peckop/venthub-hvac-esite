import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import type { Dil } from '@/lib/dil'

import { TeknikVerisi } from './bolumler'
import { teknikMetniDilden } from './metin-dilden'

/**
 * Panel › Teknik alanlar sayfa GÖVDESİ (URN-378; şartname paneltekniğin TK-1..TK-10): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function TeknikAlanlarGovdesi({ supabase, lang }: { supabase: SupabaseClient<Database>; lang: Dil }) {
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
