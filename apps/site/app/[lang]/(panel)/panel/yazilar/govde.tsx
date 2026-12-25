import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { YaziListesi } from '@/components/panel/yazilar/yazi-listesi'
import type { Dil } from '@/lib/dil'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { tarihiYaz, type YaziSatiri, yazilariOku } from '@/lib/panel/yazilar/okuma'
import type { YaziGorunumu } from '@/lib/panel/yazilar/suzgec'
import { konuAdiBul, type YaziMetni, yaziMetniDilden } from './metin-dilden'

/**
 * Panel › Yazılar sayfa GÖVDESİ (TSR-262; şartname sartname-panelyazi YZ-2, YZ-3, YZ-16): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler (üretimde oturumlu sunucu istemcisi, ölçüm yolunda yalnız üç kilitten sonra sahte örnek veri).
 * Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function YazilarGovdesi({ supabase, lang }: { supabase: SupabaseClient<Database>; lang: Dil }) {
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
  const okuma = await yazilariOku(supabase, await kiraciKimligiOku(supabase))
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
