import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { AyarDurumu } from '@/components/panel/ayar/ayar-durumu'
import { FirmaEkrani } from '@/components/panel/ayar/firma-ekrani'
import type { FirmaMetni } from '@/components/panel/ayar/firma-metin'
import type { Dil } from '@/lib/dil'
import { dilMi } from '@/lib/dil'
import { firmaAyariniOku } from '@/lib/panel/ayar/firma-okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { FIRMA_KAYDI_ACIK } from '@/lib/panel/ayar/firma-kayit-bayragi'

import { kaydetFirma } from './eylemler'
import { firmaMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

const SAYFA = 'ayar-firma'

/**
 * Panel › Ayarlar › Firma bilgileri (TSR-256 PR1: okuma ve çizim; şartname MagazaAyar sekme 1, MA-1..MA-8, MM-1, MM-4). Kapı ilk satırda
 * (INV-YENI-SITE-PANEL-KAPI-1). Veri yalnız oturumlu sunucu istemcisiyle `firma_ayar`'dan okunur; yönetici anahtarı yok, kiracı yalnız belirteçten.
 * Kaydetme bu PR'da YOK (düğmeler devre dışı). Okunamadı ve yetkisiz ayrı kartlardır, boş kayıt hata değil: varsayılanlarla çizilir.
 * Yükleniyor: veri bölümü Suspense içinde (`loading.tsx` panel segmentinde zaten vardır).
 */
export default async function FirmaBilgileriSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin = firmaMetniDilden(lang)
  const supabase = await supabaseSunucuIstemcisi()
  return (
    <Suspense
      fallback={
        <main id="icerik" data-sayfa={SAYFA} data-durum="yukleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
          <h1 style={{ margin: 0 }}>{metin['ds.konum-yuk']}</h1>
          <LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />
        </main>
      }
    >
      <FirmaVerisi supabase={supabase} dil={lang} metin={metin} />
    </Suspense>
  )
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz. */
async function FirmaVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: FirmaMetni }) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await firmaAyariniOku(supabase, kiraci)
  if (okuma.durum !== 'tamam') return <AyarDurumu durum={okuma.durum} metin={metin} sayfa={SAYFA} />
  return (
    <FirmaEkrani
      baslik={metin['pn.firma'] ?? ''}
      alt={metin['ma.alt-firma'] ?? ''}
      sayfa={SAYFA}
      ayar={okuma.ayar}
      damga={okuma.damga}
      dil={dil}
      metin={metin}
      kaydet={FIRMA_KAYDI_ACIK ? kaydetFirma : undefined}
    />
  )
}
