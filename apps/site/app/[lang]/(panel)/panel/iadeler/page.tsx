import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi, type Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { sayaclar, SUZGEC_KIMLIKLERI, suzgecCoz, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/iadeler/gorunum'
import { IADE_SAYFA_SINIRI, iadeleriOku } from '@/lib/panel/iadeler/okuma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { SiparisSuzgeci } from '../site-siparisleri/suzgec'
import { IadeKarti } from './iade-karti'
import { doldur } from '../site-siparisleri/metin-dilden'
import { type IadeMetni, iadeMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

const YOL = 'iadeler'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-acik' | 'sy.s-bitti' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-acik',
  kapanan: 'sy.s-bitti',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site › İadeler (şartname sartname-panelsite-iade-kupon-uye-sepet IA-1..IA-7): SALT OKUNUR. Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok. "+ Yeni iade" ve geçiş düğmeleri çizilir ama devre
 * dışıdır ("Henüz açık değil"). "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function IadelerSayfasi({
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
  const metin = iadeMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.site-iadeler']}</h1>
          <p style={{ margin: 0 }}>{metin['sy.alt-iade']}</p>
        </div>
        <Button tur="ana" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
          {metin['sy.yeni-iade']}
        </Button>
      </header>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <IadelerVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} />
      </Suspense>
    </main>
  )
}

async function IadelerVerisi({ supabase, metin, lang, suzgec }: { supabase: SupabaseClient<Database>; metin: IadeMetni; lang: Dil; suzgec: Suzgec }) {
  const okuma = await iadeleriOku(supabase)
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.iadeler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${panelAdresi(lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.iadeler.filter((i) => suzgecUyar(suzgec, i.durum)))
  return (
    <>
      <SiparisSuzgeci secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-iadeler']} />
      {okuma.kesildi ? <p role="status">{doldur(metin['sy.iade-kesildi'], { n: IADE_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{metin['sy.bos-iade']}</p>
          <p style={{ margin: 0 }}>{metin['sy.bos-ac-iade']}</p>
        </section>
      ) : (
        <ul aria-label={metin['pn.site-iadeler']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((i) => (
            <li key={i.id}>
              <IadeKarti i={i} dil={lang} metin={metin} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
