import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi, type Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { gecmisAdresi, sayaclar, seciliCoz, SUZGEC_KIMLIKLERI, suzgecCoz, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/kuponlar/gorunum'
import { KUPON_SAYFA_SINIRI, kuponGecmisiOku, kuponlariOku } from '@/lib/panel/kuponlar/okuma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { doldur } from '../site-siparisleri/metin-dilden'
import { SiparisSuzgeci } from '../site-siparisleri/suzgec'
import { KuponKarti } from './kupon-karti'
import { type KuponMetni, kuponMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

const YOL = 'kuponlar'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-aktif' | 'sy.s-pasif' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-aktif',
  pasif: 'sy.s-pasif',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site › Kuponlar (şartname sartname-panelsite-iade-kupon-uye-sepet KP-1..KP-7): SALT OKUNUR. Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok. "+ Yeni kupon", Kaydet, Durdur/Etkinleştir ve düzenleme
 * alanları çizilir ama devre dışıdır ("Henüz açık değil"); Deneme alanı yazma olmadığı için çalışır. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function KuponlarSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  const suzgec = suzgecCoz(sorgu?.s)
  const secili = seciliCoz(sorgu?.k)
  const supabase = await supabaseSunucuIstemcisi()
  const metin = kuponMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.site-kuponlar']}</h1>
          <p style={{ margin: 0 }}>{metin['sy.alt-kupon']}</p>
        </div>
        <Button tur="ana" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
          {metin['sy.yeni-kupon']}
        </Button>
      </header>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <KuponlarVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} secili={secili} />
      </Suspense>
    </main>
  )
}

async function KuponlarVerisi({ supabase, metin, lang, suzgec, secili }: { supabase: SupabaseClient<Database>; metin: KuponMetni; lang: Dil; suzgec: Suzgec; secili: string | null }) {
  const okuma = await kuponlariOku(supabase)
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.kuponlar)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${panelAdresi(lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.kuponlar.filter((k) => suzgecUyar(suzgec, k.aktif)))
  // Geçmiş yalnız seçili (görünen) kupon için okunur: kart başına ayrı okuma yok. Okuma hatası boş geçmiş sayılmaz (kartta ayrı metin).
  const seciliKupon = secili === null ? undefined : gorunen.find((k) => k.id === secili)
  const gecmis = seciliKupon === undefined ? undefined : await kuponGecmisiOku(supabase, seciliKupon.kod)
  return (
    <>
      <SiparisSuzgeci secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-kuponlar']} />
      {okuma.kesildi ? <p data-kesildi>{doldur(metin['sy.kupon-kesildi'], { n: KUPON_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{metin['sy.bos-kupon']}</p>
          <p style={{ margin: 0 }}>{metin['sy.bos-ac-kupon']}</p>
        </section>
      ) : (
        <ul aria-label={metin['pn.site-kuponlar']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((k) => (
            <li key={k.id}>
              <KuponKarti k={k} dil={lang} metin={metin} gecmis={k.id === seciliKupon?.id ? gecmis : undefined} gecmisAdresi={gecmisAdresi(panelAdresi(lang, YOL), suzgec, k.id)} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
