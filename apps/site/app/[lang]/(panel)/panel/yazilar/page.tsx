import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { YaziListesi } from '@/components/panel/yazilar/yazi-listesi'
import { type Dil, dilMi } from '@/lib/dil'
import { tarihiYaz, type YaziSatiri, yazilariOku } from '@/lib/panel/yazilar/okuma'
import type { YaziGorunumu } from '@/lib/panel/yazilar/suzgec'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { konuAdiBul, type YaziMetni, yaziMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Yazılar (TSR-262; şartname sartname-panelyazi YZ-2, YZ-3, YZ-16; prototip PanelYazi.dc.html 42-53, 77-86): SALT OKUNUR liste kipi.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok.
 * Canlıda `icerik_yazi` okuma politikası yalnız YAYINDAKİ yazıları verir (25 Aralık ölçümü): taslak ve arşiv görünmez ve ekran bunu söyler;
 * "Panelde yazılanlar" ile "Sitedeki yazılar" ayrımı bu yüzden çizilemez (kaynak kolonu da okunamıyor), tek liste çizilir. Yeni yazı, düzenleme, silme,
 * yayımlama yoktur ("Henüz açık değil"); liste kipinde Kaydet çubuğu da yoktur (YZ-12).
 */
export default async function YazilarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const metin = yaziMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header>
        <h1 style={{ margin: 0 }}>{metin['pn.yazilar']}</h1>
        <p style={{ margin: 0 }}>{metin['ic.alt-liste']}</p>
      </header>
      <p data-yalniz-yayinda="">{metin['yz.yalniz-yayinda']}</p>
      {/* "Panelde yazılanlar" (YZ-3): taslakların var olup olmadığı bu oturumda görülemez; "yok" ya da "0" denmez (OPS şartı). */}
      <section aria-labelledby="yz-panelde" data-panelde-yazilanlar="">
        <h2 id="yz-panelde" style={{ margin: 0 }}>{metin['ic.panelde']}</h2>
        <p style={{ margin: 0 }}>{metin['pu.henuz-acik-degil']}</p>
      </section>
      <h2 style={{ margin: 0 }}>{metin['ic.sitede']}</h2>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık ve not hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
        <YazilarVerisi supabase={supabase} dil={lang} metin={metin} />
      </Suspense>
    </main>
  )
}

function gorunumeCevir(y: YaziSatiri, metin: YaziMetni): YaziGorunumu {
  const durumAd = y.durum === 'yayinda' ? metin['ic.d-yayinda'] : y.durum === 'taslak' ? metin['ic.d-taslak'] : metin['yz.d-arsiv']
  const tarih = tarihiYaz(y.tarih)
  return {
    id: y.id,
    kod: y.kod,
    ad: y.ad,
    adEn: y.adEn,
    durumAd: durumAd ?? '',
    durum: y.durum,
    konuAd: konuAdiBul(metin, y.konu),
    tarihMetni: tarih === '' ? '' : (metin['ic.guncel'] ?? '').replace('{t}', tarih),
    dilMetni: y.enEksik ? (metin['ic.en-eksik'] ?? '') : 'TR · EN',
    enEksik: y.enEksik,
  }
}

async function YazilarVerisi({ supabase, dil, metin }: { supabase: SupabaseClient<Database>; dil: Dil; metin: YaziMetni }) {
  const okuma = await yazilariOku(supabase)
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['liste.yetkisiz']}</p>
  return (
    <YaziListesi
      satirlar={okuma.yazilar.map((y) => gorunumeCevir(y, metin))}
      dil={dil}
      metin={{
        ara: metin['ic.ara'] ?? '',
        yeni: metin['ic.yeni'] ?? '',
        bos: metin['yz.liste-bos'] ?? '',
        hicYok: metin['yz.hic-yok'] ?? '',
        acikDegil: metin['pu.henuz-acik-degil'] ?? '',
        baslik: metin['ic.sitede'] ?? '',
      }}
    />
  )
}
