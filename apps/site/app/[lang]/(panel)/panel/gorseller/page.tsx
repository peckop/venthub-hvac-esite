import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { GorselListe } from '@/components/panel/gorseller/gorsel-liste'
import { SeciliGorsel } from '@/components/panel/gorseller/secili-gorsel'
import type { Dil } from '@/lib/dil'
import { dilMi } from '@/lib/dil'
import { gorselleriOku } from '@/lib/panel/gorseller/okuma'
import { type GorselMetni, metinDoldur } from '@/lib/panel/gorseller/metin'
import { GORSEL_BOYUT, gorselSayfasi, gorselSayimlari, gorselSorgusuUret, satirlariKur, secilenGorselKimligi } from '@/lib/panel/gorseller/sorgu'
import { adresiOku } from '@/lib/panel/liste/adres'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { gorselMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Görseller (URN-386; şartname sartname-panelgorsel GK-1..GK-9, prototip panel-gorsel/PanelGorsel.dc.html): SALT OKUNUR.
 * Kapı ilk satırda (page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle ve `katalog_model_gorsel` + `katalog_model` okumasıyla gelir
 * (`lib/panel/gorseller/okuma.ts`: sayfalı tarama, her sorguda kiracı süzgeci; kiracı yoksa sorgu atılmaz ve "yetkisiz" gösterilir). Yazma, RPC ve depolama yok.
 * Canlıda görsel KÜTÜPHANESİ tablosu yoktur; bu ekran model galerisini (`katalog_model_gorsel`) gösterir ve kayıtta OLMAYAN alanları (kod GR, ad, boyut, etiket,
 * yazı/sayfa/tema kullanımı) çizmez. Bir not bunu söyler; yükleme, silme, değiştirme, alt metin düzenleme, Kaydet ve Vazgeç "Henüz açık değil" kalır.
 * `?gorsel=<kimlik>`: o görsel varsa ayrıntısı üstte çerçevelenir, yoksa hiçbir şey seçilmez.
 */
export default async function GorsellerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = gorselSorgusuUret(await searchParams)
  const supabase = await supabaseSunucuIstemcisi()
  const metin = gorselMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.gorseller']}</h1>
          <p style={{ margin: 0 }}>{metin['gr.alt']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      <p data-kodda-not="">{metin['gr.kodda-not']}</p>
      <section data-gk-yukle="" aria-label={metin['gk.yukle']} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
        <strong>{metin['gk.yukle']}</strong>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['ic.dosya-sec']}
        </Button>
      </section>
      {/* Yükleniyor: yalnız veri bölümü akar; başlık ve eylemler hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['liste.yukleniyor']} />}>
        <GorsellerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} />
      </Suspense>
    </main>
  )
}

interface VeriProps {
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: GorselMetni
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz; ayrıntı kullanıcıya sızmaz. */
async function GorsellerVerisi({ supabase, sorgu, dil, metin }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await gorselleriOku(supabase, kiraci)
  if (okuma.durum !== 'tamam') {
    return (
      <GorselListe
        durum={okuma.durum}
        satirlar={[]}
        toplam={0}
        sayfa={1}
        boyut={GORSEL_BOYUT}
        sorgu={sorgu}
        sayimlar={gorselSayimlari([])}
        dil={dil}
        metin={metin}
      />
    )
  }
  const satirlar = satirlariKur(okuma.kayitlar, okuma.modeller, dil)
  const sayimlar = gorselSayimlari(satirlar)
  const sayfa = gorselSayfasi(satirlar, adresiOku(sorgu), dil)
  const secilenId = secilenGorselKimligi(sorgu)
  const secili = secilenId === null ? undefined : satirlar.find((s) => s.id === secilenId)
  return (
    <>
      <p data-gorsel-ozet="" data-alt-eksik={sayimlar.altEksik}>
        {metinDoldur(metin['gr.ozet'] ?? '', { n: sayimlar.toplam, m: sayimlar.altEksik })}
      </p>
      {secili === undefined ? null : <SeciliGorsel satir={secili} dil={dil} metin={metin} />}
      <GorselListe durum="tamam" satirlar={sayfa.satirlar} toplam={sayfa.toplam} sayfa={sayfa.sayfa} boyut={sayfa.boyut} sorgu={sorgu} sayimlar={sayimlar} dil={dil} metin={metin} />
    </>
  )
}
