import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi, type Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { sayaclar, SUZGEC_KIMLIKLERI, suzgecCoz, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/site-siparisleri/gorunum'
import { SIPARIS_SAYFA_SINIRI, siparisleriOku } from '@/lib/panel/site-siparisleri/okuma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { doldur, type SiparisMetni, siparisMetniDilden } from './metin-dilden'
import { SiparisKarti } from './siparis-karti'
import { SiparisSuzgeci } from './suzgec'

export const dynamic = 'force-dynamic'

const YOL = 'site-siparisleri'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-acik' | 'sy.s-kargo' | 'sy.s-bitti' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-acik',
  kargoda: 'sy.s-kargo',
  kapanan: 'sy.s-bitti',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site siparişleri (STS-107; şartname sartname-panelsite-siparisler A1-A18, prototip PanelSite.dc.html): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok.
 * Durum değiştiren her düğme ve alan çizilir ama devre dışıdır ("Henüz açık değil"). "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function SiteSiparisleriSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const suzgec = suzgecCoz((await searchParams)?.s)
  const supabase = await supabaseSunucuIstemcisi()
  const metin = siparisMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.site-siparis-durum']}</h1>
          <p style={{ margin: 0 }}>{metin['sy.alt-siparis']}</p>
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
          {metin['kh.csv']}
        </Button>
      </header>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <SiparislerVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} />
      </Suspense>
    </main>
  )
}

async function SiparislerVerisi({ supabase, metin, lang, suzgec }: { supabase: SupabaseClient<Database>; metin: SiparisMetni; lang: Dil; suzgec: Suzgec }) {
  const okuma = await siparisleriOku(supabase)
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.siparisler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${panelAdresi(lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.siparisler.filter((s) => suzgecUyar(suzgec, s.durum)))
  return (
    <>
      <SiparisSuzgeci secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-siparis-durum']} />
      {okuma.kesildi ? <p role="status">{doldur(metin['sy.siparis-kesildi'], { n: SIPARIS_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{metin['sy.bos-siparis']}</p>
          <p style={{ margin: 0 }}>{metin['sy.bos-ac-siparis']}</p>
        </section>
      ) : (
        <ul aria-label={metin['pn.site-siparis-durum']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((s) => (
            <li key={s.id}>
              <SiparisKarti s={s} dil={lang} metin={metin} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
