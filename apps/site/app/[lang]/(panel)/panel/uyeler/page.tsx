import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { dilMi, type Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { adaGoreSirala, sayaclar, SUZGEC_KIMLIKLERI, suzgecCoz, suzgecUyar, type Suzgec } from '@/lib/panel/uyeler/gorunum'
import { UYE_SAYFA_SINIRI, uyeleriOku } from '@/lib/panel/uyeler/okuma'
import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { doldur } from '../site-siparisleri/metin-dilden'
import { SiparisSuzgeci } from '../site-siparisleri/suzgec'
import { type UyeMetni, uyeMetniDilden } from './metin-dilden'
import { UyeKarti } from './uye-karti'

export const dynamic = 'force-dynamic'

const YOL = 'uyeler'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-musteri' | 'sy.s-personel' | 'bb.s-hepsi'>> = {
  musteri: 'sy.s-musteri',
  personel: 'sy.s-personel',
  hepsi: 'bb.s-hepsi',
}

/**
 * Panel › Site › Site kullanıcıları (şartname sartname-panelsite-iade-kupon-uye-sepet UY-1..UY-5). Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok. Yazma YALNIZ "Rolü kaydet": oturum rolü `super_admin` ise kart rol formunu çizer
 * (sunucu eylemi `eylemler.ts` şartı ayrıca denetler); başka rolde rol seçici, Neden ve düğmeler kartta çizilir ama devre dışıdır ("Henüz açık değil").
 * "Personel ve roller" bağlantısı: panelin kullanıcılar ekranı henüz kurulu olmadığı için devre dışıdır. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function UyelerSayfasi({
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
  const metin = uyeMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.site-kullanicilar']}</h1>
          <p style={{ margin: 0 }}>{metin['sy.alt-uye']}</p>
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={metin['pu.henuz-acik-degil']}>
          {metin['sy.personel-git']}
        </Button>
      </header>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <UyelerVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} />
      </Suspense>
    </main>
  )
}

async function UyelerVerisi({ supabase, metin, lang, suzgec }: { supabase: SupabaseClient<Database>; metin: UyeMetni; lang: Dil; suzgec: Suzgec }) {
  const [okuma, rol] = await Promise.all([uyeleriOku(supabase), oturumRolu(supabase)])
  // Yazma yüzeyi yalnız firma sahibine açılır; bu yalnız GÖSTERİMDİR, asıl kapı sunucu eylemi ve veritabanıdır.
  const yazabilir = rol === ROL_YAZAN
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.uyeler)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${panelAdresi(lang, YOL)}?s=${k}`]))
  const gorunen = adaGoreSirala(okuma.uyeler.filter((u) => suzgecUyar(suzgec, u.rol)))
  return (
    <>
      <SiparisSuzgeci secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-kullanicilar']} />
      {okuma.kesildi ? <p data-kesildi>{doldur(metin['sy.uye-kesildi'], { n: UYE_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{metin['sy.bos-uye']}</p>
          <p style={{ margin: 0 }}>{metin['sy.bos-ac-uye']}</p>
        </section>
      ) : (
        <ul aria-label={metin['pn.site-kullanicilar']} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((u) => (
            <li key={u.id}>
              <UyeKarti u={u} dil={lang} metin={metin} yazabilir={yazabilir} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
