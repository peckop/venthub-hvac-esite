import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { Suspense } from 'react'
import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import type { UrunMetni } from '@/components/panel/urunler/metin'
import { SeriListe, type SeriListeDurumu } from '@/components/panel/urunler/seri-liste'
import { UrunlerListe, type UrunListeDurumu } from '@/components/panel/urunler/urunler-liste'
import type { Dil } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { URUN_BOYUT, urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { agaciOku, serileriOku, urunleriOku } from '@/lib/panel/urunler/okuma'
import { serileriListele } from '@/lib/panel/urunler/seri-okuma'
import { seriSorgusu, seviyeOku, siteKipiMi } from '@/lib/panel/urunler/seri-esleme'

import { urunMetniDilden } from './metin-dilden'

/**
 * Panel › Ürünler sayfa GÖVDESİ (TSR-259, URN-380, URN-384): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve temiz `sorgu` (sayfanın `urunSorgusuUret`ten geçirdiği adres sorgusu) PARAMETREDİR; seri adresinin yönlendirmesi çağıran sayfadadır.
 * Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function UrunlerGovdesi({ supabase, lang, sorgu }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string }) {
  const seviye = seviyeOku(sorgu)
  const metin = urunMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  // Site kipi (URN-384, `?kip=site`): yalnız görünüş; başlık "Sitede ürünler", Ekle/İçe/Dışa aktar ve başlangıç kartları yok (prototip urunler-mantik.js:97, :121).
  const siteKipi = siteKipiMi(sorgu)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{siteKipi ? metin['pn.site-urunler'] : seviye === 'seri' ? metin['pn.seriler'] : metin['pu.baslik']}</h1>
          <p style={{ margin: 0 }}>{siteKipi ? metin['pu.alt-site'] : metin['pu.alt-katalog']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* Üst eylemler (UL-74..76): yazma/aktarma arka ucu yok; prototipteki yerinde, devre dışı. K5: sayfada dolu kiremit düğme yok. Site kipinde hiç çizilmez. */}
          {(siteKipi ? [] : (['pu.ekle', 'pu.ice', 'pu.disa'] as const)).map((anahtar) => (
            <Button key={anahtar} tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {metin[anahtar]}
            </Button>
          ))}
          {/* Kayıt çubuğu (UL-8): taslak değişiklik üreten eylem olmadığından durum hep "Kayıtlı". */}
          <span role="status">{metin['ma.kayitli']}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      {/* Yükleniyor (UL-85): yalnız veri bölümü akar; başlık ve eylemler hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
        {seviye === 'seri' ? <SerilerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} /> : <UrunlerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} />}
      </Suspense>
    </main>
  )
}

interface UrunlerVerisiProps {
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: UrunMetni
}

/** Seri seviyesinin veri bileşeni (Suspense içinde): `katalog_aile` sayfa başına okunur; hatalar durum olarak döner, fırlatmaz. */
async function SerilerVerisi({ supabase, sorgu, dil, metin }: UrunlerVerisiProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await serileriListele(supabase, kiraci, seriSorgusu(adresiOku(sorgu), dil))
  const durum: SeriListeDurumu = okuma.durum
  return (
    <SeriListe
      durum={durum}
      satirlar={okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []}
      toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
      sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
      boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
      sorgu={sorgu}
      dil={dil}
      metin={metin}
    />
  )
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz. */
async function UrunlerVerisi({ supabase, sorgu, dil, metin }: UrunlerVerisiProps) {
  const rpc = urunSorgusu(adresiOku(sorgu))
  // Kiracı önce: seri okuması da kiracı süzgeciyle gider (URN-382); kiracı yoksa hiçbir okuma sorgu atmaz.
  const kiraci = await kiraciKimligiOku(supabase)
  const [seriler, okuma, agac] = await Promise.all([serileriOku(supabase, kiraci), urunleriOku(supabase, kiraci, rpc), agaciOku(supabase, kiraci)])
  const durum: UrunListeDurumu = okuma.durum
  return (
    <UrunlerListe
      durum={durum}
      satirlar={okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []}
      toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
      sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
      boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
      sorgu={sorgu}
      seriler={seriler.durum === 'tamam' ? seriler.seriler : []}
      seriDurumu={seriler.durum}
      agac={agac}
      dil={dil}
      metin={metin}
    />
  )
}
