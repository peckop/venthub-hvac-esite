import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import type { Dil } from '@/lib/dil'

import { katalogIcerigiMetniDilden } from '../metin-dilden'
import { Bolum, SayfaBasligi, SayfaKabi } from '../ortak'
import { BolumlerBolumu, DuyuruBolumu, OneCikanBolumu, SekmeVerisi } from './bolumler'

/**
 * Panel › Katalog içeriği › Ana sayfa GÖVDESİ (URN-379; şartname KI-1, KI-3..KI-6): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function AnaSayfaIcerigiGovdesi({ supabase, lang }: { supabase: SupabaseClient<Database>; lang: Dil }) {
  const metin = katalogIcerigiMetniDilden(lang)

  return (
    <SayfaKabi>
      <SayfaBasligi baslik={metin['pn.anasayfa'] ?? ''} alt={metin['kt.alt-anasayfa'] ?? ''} metin={metin} />
      <BolumlerBolumu metin={metin} />
      <DuyuruBolumu metin={metin} />
      <OneCikanBolumu metin={metin} />
      <Bolum kimlik="sekmeler" baslik={metin['kt.sekmeler'] ?? ''} alt={metin['kt.sekmeler-alt']}>
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={5} etiket={metin['pu.yukleniyor']} />}>
          <SekmeVerisi supabase={supabase} dil={lang} metin={metin} />
        </Suspense>
      </Bolum>
    </SayfaKabi>
  )
}
