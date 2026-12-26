import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ComponentProps, ReactNode } from 'react'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { AyarDurumu } from '@/components/panel/ayar/ayar-durumu'
import type { AyarKirintisi } from '@/components/panel/ayar/ayar-kabugu'
import { FirmaEkrani } from '@/components/panel/ayar/firma-ekrani'
import type { FirmaMetni } from '@/components/panel/ayar/firma-metin'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { firmaAyariniOku } from '@/lib/panel/ayar/firma-okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'

import { firmaMetniDilden } from './metin-dilden'

const SAYFA = 'ayar-firma'

/**
 * Panel › Ayarlar › Firma bilgileri sayfa GÖVDESİ (TSR-256; şartname MA-1..MA-8, MM-1, MM-4): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve kaydetme eylemi PARAMETREDİR: üretim sayfası gerçek istemciyi ve (bayrak açıksa) eylemi verir; ölçüm yolu eylemsiz çağırır (salt okunur).
 * Bu dosya kapı çağırmaz, istemci kurmaz, sunucu eylemi içe almaz ve ortam bayrağı okumaz.
 */
export function firmaGovdesi(supabase: SupabaseClient<Database>, dil: Dil, kaydet?: ComponentProps<typeof FirmaEkrani>['kaydet'], taban: string = PANEL_KOKU): ReactNode {
  const metin = firmaMetniDilden(dil)
  // Ana sayfa kırıntısı ve telefon geri oku (prototip başlık satırı): adres tabanı çağıranındır (üretimde `/<dil>/panel`, ölçüm yolunda `/<dil>/panel-olcum`).
  const kirinti = { ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, dil), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }
  return (
    <Suspense
      fallback={
        <main id="icerik" data-sayfa={SAYFA} data-durum="yukleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
          <h1 style={{ margin: 0 }}>{metin['ds.konum-yuk']}</h1>
          <LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />
        </main>
      }
    >
      <FirmaVerisi supabase={supabase} dil={dil} metin={metin} kaydet={kaydet} kirinti={kirinti} />
    </Suspense>
  )
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz. */
async function FirmaVerisi({ supabase, dil, metin, kaydet, kirinti }: { supabase: SupabaseClient<Database>; dil: Dil; metin: FirmaMetni; kaydet?: ComponentProps<typeof FirmaEkrani>['kaydet']; kirinti: AyarKirintisi }) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await firmaAyariniOku(supabase, kiraci)
  if (okuma.durum !== 'tamam') return <AyarDurumu durum={okuma.durum} metin={metin} sayfa={SAYFA} />
  return (
    <FirmaEkrani
      baslik={metin['pn.firma'] ?? ''}
      alt={metin['ma.alt-firma'] ?? ''}
      kirinti={kirinti}
      sayfa={SAYFA}
      ayar={okuma.ayar}
      damga={okuma.damga}
      dil={dil}
      metin={metin}
      kaydet={kaydet}
    />
  )
}
