import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { BirimListe } from '@/components/panel/olcu-birimleri/birim-liste'
import { YeniBirim } from '@/components/panel/olcu-birimleri/yeni-birim'
import type { Dil } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { BirimMetni } from '@/lib/panel/olcu-birimleri/metin'
import { olcuBirimleriniOku } from '@/lib/panel/olcu-birimleri/okuma'
import { birimSayfasi, birimSorgusuUret } from '@/lib/panel/olcu-birimleri/sorgu'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'

import { birimMetniDilden } from './metin-dilden'

/**
 * Panel › Ölçü birimleri sayfa GÖVDESİ (URN-389; prototip Ortak listeler › Ölçü birimleri): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve `searchParams` PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 * SALT OKUNUR: yeni birim alanı ve düğmesi "Henüz açık değil" olarak devre dışıdır. Kiracı yalnız doğrulanmış belirteçten gelir (`kiraciKimligiOku`); yoksa okuma atılmaz ve
 * "yetkisiz" gösterilir. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır; hata ayrıntısı ekrana yazılmaz. Arama, sıralama ve sayfa adrestedir (`lk-` parametreleri).
 */
export function OlcuBirimleriGovdesi({ supabase, lang, arama }: { supabase: SupabaseClient<Database>; lang: Dil; arama?: Record<string, string | string[] | undefined> }) {
  const sorgu = birimSorgusuUret(arama)
  const metin = birimMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header>
        <h1 style={{ margin: 0 }}>{metin['pn.k-birim']}</h1>
        <p style={{ margin: 0 }}>{metin['ol.birim-ac']}</p>
      </header>
      <YeniBirim metin={metin} />
      {/* Yükleniyor: yalnız veri bölümü akar; başlık hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['liste.yukleniyor']} />}>
        <BirimVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} />
      </Suspense>
    </main>
  )
}

interface VeriProps {
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: BirimMetni
}

/** Veriyi hazırlayan sunucu bileşeni (Suspense içinde). Okuma durumları fırlatmaz; ayrıntı kullanıcıya sızmaz. */
async function BirimVerisi({ supabase, sorgu, dil, metin }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await olcuBirimleriniOku(supabase, kiraci)
  const satirlar = okuma.durum === 'tamam' ? okuma.satirlar : []
  const sayfa = birimSayfasi(satirlar, adresiOku(sorgu), dil)
  return <BirimListe durum={okuma.durum} satirlar={sayfa.satirlar} toplam={sayfa.toplam} sayfa={sayfa.sayfa} boyut={sayfa.boyut} sorgu={sorgu} dil={dil} metin={metin} />
}
