import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { metinDoldur } from '@/components/panel/liste/metin'
import type { SeoMetni } from '@/components/panel/site-seo/metin'
import { SeoListe } from '@/components/panel/site-seo/seo-liste'
import { YonlendirmeListe } from '@/components/panel/site-seo/yonlendirme-liste'
import type { Dil } from '@/lib/dil'
import { seoSayfalariOku } from '@/lib/panel/site-seo/okuma'
import type { SeoBolumu } from '@/lib/panel/site-seo/tipler'
import { yonlendirmeSatirlari } from '@/lib/panel/site-seo/yonlendirme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'

import { aramaMotoruMetniDilden } from './metin-dilden'

/**
 * Panel › Mağaza › Arama motoru ve Yönlendirmeler sayfa GÖVDESİ (URN-390; şartname panelsiteseo SS-1..SS-16): üretim sayfası (`page.tsx`) ve ölçüm yolu
 * (`(panel-olcum)`) AYNI gövdeyi çizer. İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam
 * bayrağı okumaz. İki bölüm tek şablondur (`bolum`: `seo` | `yonlendirme`).
 */
export function AramaMotoruGovdesi({ supabase, lang, bolum, sorgu }: { supabase: SupabaseClient<Database>; lang: Dil; bolum: SeoBolumu; sorgu: string }) {
  const metin = aramaMotoruMetniDilden(lang)
  const seo = bolum === 'seo'
  const HAD = metin['pu.henuz-acik-degil'] ?? ''

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{seo ? metin['pn.site-seo'] : metin['pn.site-yonlendirme']}</h1>
          <p style={{ margin: 0 }}>{seo ? metin['seo.alt-okunur'] : metin['yon.alt-okunur']}</p>
        </div>
        {seo ? null : (
          // Yönlendirme yazma yolu yok (kayıt tablosu ve proxy uygulaması ayrı iş): düğme çizilir ama devre dışıdır, nedeni başlıkta yazar.
          <Button tur="ana" disabled aria-disabled="true" title={HAD}>
            {metin['yon.ekle']}
          </Button>
        )}
      </header>
      {seo ? (
        // Kural 5: sınır yalnız veri bölümünü sarar; başlık ve eylemler hemen gelir.
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
          <SeoVerisi supabase={supabase} lang={lang} metin={metin} sorgu={sorgu} />
        </Suspense>
      ) : (
        <YonlendirmeVerisi lang={lang} metin={metin} sorgu={sorgu} />
      )}
    </main>
  )
}

async function SeoVerisi({ supabase, lang, metin, sorgu }: { supabase: SupabaseClient<Database>; lang: Dil; metin: SeoMetni; sorgu: string }) {
  const okuma = await seoSayfalariOku(supabase, await kiraciKimligiOku(supabase))
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  if (okuma.durum === 'bos') return <p>{metin['seo.bos']}</p>
  // SS-1: N bütün sayfa sayısı (süzgeçten bağımsız), O durumu Varsayılan olmayan sayfalar (kayıt tablosu olmadığı için "özel" yalnız Uzun'dur).
  const ozel = okuma.sayfalar.filter((s) => s.durum !== 'varsayilan').length
  return (
    <>
      <p role="status" style={{ margin: 0 }}>
        {metinDoldur(metin['seo.durum'] ?? '', { n: okuma.sayfalar.length, o: ozel })} · {metin['seo.salt-okunur']}
      </p>
      <SeoListe sayfalar={okuma.sayfalar} dil={lang} metin={metin} sorgu={sorgu} />
    </>
  )
}

function YonlendirmeVerisi({ lang, metin, sorgu }: { lang: Dil; metin: SeoMetni; sorgu: string }) {
  const okuma = yonlendirmeSatirlari()
  if (okuma.durum === 'bos') return <p>{metin['yon.bos']}</p>
  return (
    <>
      <p role="status" style={{ margin: 0 }}>
        {metinDoldur(metin['yon.durum'] ?? '', { n: okuma.satirlar.length })} · {metin['yon.salt-okunur']}
      </p>
      <YonlendirmeListe satirlar={okuma.satirlar} dil={lang} metin={metin} sorgu={sorgu} />
    </>
  )
}
