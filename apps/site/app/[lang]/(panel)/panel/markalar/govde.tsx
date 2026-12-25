import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { Chip } from '@/components/ds/surface/Chip'
import type { Dil } from '@/lib/dil'
import { markalariOku } from '@/lib/panel/markalar/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { type MarkaMetni, markaMetniDilden } from './metin-dilden'

/**
 * Panel › Markalar sayfa GÖVDESİ (URN-375; şartname sartname-panelkatalogicerik KI-1, KI-2): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function MarkalarGovdesi({ supabase, lang }: { supabase: SupabaseClient<Database>; lang: Dil }) {
  const metin = markaMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil']

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.markalar']}</h1>
          <p style={{ margin: 0 }}>{metin['kt.alt-markalar']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* Kayıt çubuğu (KI-1): değişiklik üreten eylem olmadığından durum hep "Kayıtlı"; Kaydet ve Vazgeç arka ucu olmadığı için devre dışı. */}
          <span role="status">{metin['ma.kayitli']}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık ve eylemler hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
        <MarkalarVerisi supabase={supabase} metin={metin} />
      </Suspense>
    </main>
  )
}

async function MarkalarVerisi({ supabase, metin }: { supabase: SupabaseClient<Database>; metin: MarkaMetni }) {
  const okuma = await markalariOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  if (okuma.markalar.length === 0) return <p>{metin['liste.bos-deger']}</p>
  return (
    <ul aria-label={metin['pn.markalar']} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none' }}>
      {okuma.markalar.map((m) => (
        <li key={m.id}>
          <Chip secili={m.gorunur} disabled title={metin['pu.henuz-acik-degil']}>
            {m.ad}
          </Chip>
        </li>
      ))}
    </ul>
  )
}
