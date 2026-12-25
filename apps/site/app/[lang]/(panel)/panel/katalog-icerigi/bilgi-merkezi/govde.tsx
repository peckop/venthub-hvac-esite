import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import type { Dil } from '@/lib/dil'

import { katalogIcerigiMetniDilden } from '../metin-dilden'
import { Bolum, SayfaBasligi, SayfaKabi } from '../ortak'
import { YaziVerisi } from './yazilar'

/**
 * Panel › Katalog içeriği › Bilgi Merkezi GÖVDESİ (URN-379; şartname KI-1, KI-7): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function BilgiMerkeziIcerigiGovdesi({ supabase, lang }: { supabase: SupabaseClient<Database>; lang: Dil }) {
  const metin = katalogIcerigiMetniDilden(lang)

  return (
    <SayfaKabi>
      <SayfaBasligi baslik={metin['pn.rehberler'] ?? ''} alt={metin['kt.alt-rehberler'] ?? ''} metin={metin} />
      <Bolum kimlik="rehber" baslik={metin['kt.rehber'] ?? ''} alt={metin['kt.rehber-alt']}>
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
          <YaziVerisi supabase={supabase} dil={lang} metin={metin} />
        </Suspense>
      </Bolum>
    </SayfaKabi>
  )
}
